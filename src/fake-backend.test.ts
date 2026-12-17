import { describe, expect, test, vi } from "vitest";
import type { ActivityId, Command, IdeaId, LineId, LocalDate, Position, ProjectId } from "./domain";
import { fakeBackend, fakeHome, fakeJo, fakeSam } from "./fake-backend";
import { freshId } from "./fresh-id";

/** One server, kept in shared storage, as two pages of one browser are in the e2e build. */
function oneServer() {
  const kept = new Map<string, string>();
  return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
}

test("two phones on one server: what Jo makes, Sam reads, with who's who, through the real rules", async () => {
  const storage = oneServer();
  const sam = fakeBackend({ signedInAs: "sam@example.com", withJo: true }, storage);
  const jo = fakeBackend({ signedInAs: "jo@example.com", withJo: true }, storage);
  const projectId = freshId<ProjectId>();
  const lineId = freshId<LineId>();

  const ideaId = freshId<IdeaId>();
  expect(await jo.api.act({ type: "captureIdea", id: freshId<ActivityId>(), circleId: fakeHome.id, ideaId, text: "Winter tyres" })).toEqual({ outcome: "accepted" });
  expect(await jo.api.act({ type: "makeProject", id: freshId<ActivityId>(), circleId: fakeHome.id, projectId, ideaId })).toEqual({ outcome: "accepted" });
  expect(await jo.api.act({ type: "addLine", id: freshId<ActivityId>(), circleId: fakeHome.id, projectId, lineId, words: "Ring Smiths Garage", kind: "tick", position: "i" as Position })).toEqual({ outcome: "accepted" });
  expect(await sam.api.act({ type: "tickLine", id: freshId<ActivityId>(), circleId: fakeHome.id, projectId, lineId })).toEqual({ outcome: "accepted" });
  // Refused as drawer-api would: Jo's untick names a line on a page that isn't there.
  expect(await jo.api.act({ type: "untickLine", id: freshId<ActivityId>(), circleId: fakeHome.id, projectId: freshId<ProjectId>(), lineId })).toEqual({ outcome: "refused", reason: "notFound" });

  const list = await sam.api.projects(fakeHome.id);
  expect(list).toMatchObject({ outcome: "found", reader: fakeSam, projects: [{ id: projectId, title: "Winter tyres" }] });
  const page = await sam.api.project(fakeHome.id, projectId);
  expect(page).toMatchObject({ outcome: "found", lines: [{ id: lineId, createdBy: fakeJo, done: { by: fakeSam } }] });
  expect(page.outcome === "found" && page.names.map((member) => member.name)).toEqual(["Sam", "Jo"]);
});

test("a page that doesn't exist is notFound, and a dropped connection fails once", async () => {
  const sam = fakeBackend({ signedInAs: "sam@example.com" });
  expect(await sam.api.project(fakeHome.id, freshId<ProjectId>())).toEqual({ outcome: "refused", reason: "notFound" });
  sam.failNext(1);
  expect(await sam.api.projects(fakeHome.id)).toEqual({ outcome: "failed" });
  expect(await sam.api.projects(fakeHome.id)).toMatchObject({ outcome: "found", projects: [] });
});

describe("slice 3a's commands through the fake, as drawer-api answers them", () => {
  async function samsPage() {
    const sam = fakeBackend({ signedInAs: "sam@example.com", withJo: true });
    const at = { circleId: fakeHome.id, projectId: freshId<ProjectId>() };
    const ideaId = freshId<IdeaId>();
    await sam.api.act({ type: "captureIdea", id: freshId<ActivityId>(), circleId: fakeHome.id, ideaId, text: "Christmas" });
    await sam.api.act({ type: "makeProject", id: freshId<ActivityId>(), ...at, ideaId });
    const lines = { ring: freshId<LineId>(), dentist: freshId<LineId>(), dan: freshId<LineId>() };
    await sam.api.act({
      type: "addLines",
      id: freshId<ActivityId>(),
      ...at,
      lines: [
        { lineId: lines.ring, words: "@Sam ring the vet", kind: "tick", todo: fakeSam, position: "i" as Position },
        { lineId: lines.dentist, words: "Dentist 12 Jan", kind: "date", date: "2099-01-12" as LocalDate, dateText: "12 Jan", position: "j" as Position },
        { lineId: lines.dan, words: "Dan", kind: "waitingOn", waitOn: "Dan", position: "k" as Position },
      ],
    });
    const commands: Command[] = [
      { type: "changeDate", id: freshId<ActivityId>(), ...at, lineId: lines.dentist, from: "2099-01-12" as LocalDate, date: "2099-01-19" as LocalDate, dateText: "19 Jan" },
      { type: "chase", id: freshId<ActivityId>(), ...at, lineId: lines.dan },
      { type: "stopWaiting", id: freshId<ActivityId>(), ...at, lineId: lines.dan },
      { type: "hideTillTomorrow", id: freshId<ActivityId>(), ...at, lineId: lines.ring },
      { type: "undoHide", id: freshId<ActivityId>(), ...at, lineId: lines.ring },
    ];
    return { sam, commands };
  }

  test("each is accepted, and Hide till tomorrow takes the Tick out of the list's count", async () => {
    const { sam, commands } = await samsPage();
    expect(await sam.api.projects(fakeHome.id)).toMatchObject({ projects: [{ forYou: 1 }], timeZone: "Europe/London" });
    for (const command of commands.slice(0, 4)) expect(await sam.api.act(command)).toEqual({ outcome: "accepted" });
    expect(await sam.api.projects(fakeHome.id)).toMatchObject({ projects: [{ forYou: 0 }] });
    expect(await sam.api.act(commands[4] as Command)).toEqual({ outcome: "accepted" });
    expect(await sam.api.projects(fakeHome.id)).toMatchObject({ projects: [{ forYou: 1 }] });
  });

  test.each([0, 1, 2, 3, 4])("command %i on a dropped connection fails, and nothing is written", async (n) => {
    const { sam, commands } = await samsPage();
    const before = sam.stored();
    sam.failNext(1);
    expect(await sam.api.act(commands[n] as Command)).toEqual({ outcome: "failed" });
    expect(sam.stored()).toEqual(before);
  });

  test.each([0, 1, 2, 3, 4])("command %i sent offline never answers, as the live site didn't", async (n) => {
    const { sam, commands } = await samsPage();
    const offline = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const answered = vi.fn();
    void sam.api.act(commands[n] as Command).then(answered);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(answered).not.toHaveBeenCalled();
    offline.mockRestore();
  });
});
