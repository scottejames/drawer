import { expect, test } from "vitest";
import type { ActivityId, IdeaId, LineId, Position, ProjectId } from "./domain";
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
