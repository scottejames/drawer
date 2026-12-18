// Slice 3a on the server, against the in-memory store: dates, Waiting on and For Jo, with the
// races and the clock moments the proposal names (rounds/slice-3-proposal.md, "Real moments"),
// as the line-model reset left them (#95): a date is only a field, and the menu's one Save changes it.
import { describe, expect, test, vi } from "vitest";
import { decide, serverTime, type Accepted, type Command, type Decision, type LocalDate, type Line, type Position, type ServerTime } from "../../../src/domain";
import { commandId, home, homeWith, izzy, jo, kit, lineId, lineOn, now, nowMs, positions, projectBy, sam } from "../../../src/domain/fixtures";
import { answer, type UserPool } from "./api";
import { fakeRepository, type FakeRepository } from "./fake-repository";

const people = { "sub-sam": sam.personId, "sub-jo": jo.personId, "sub-izzy": izzy.personId, "sub-kit": kit };
const accepted = { outcome: "accepted" };
const notFound = { outcome: "refused", reason: "notFound" };
const changedSince = { outcome: "refused", reason: "changedSince" };
const invalid = { outcome: "refused", reason: "invalid" };
const userPool: UserPool = {
  verifiedEmail: () => Promise.reject(new Error("Cognito was asked for an email")),
  letSignIn: () => Promise.reject(new Error("Cognito was asked to let someone in")),
};
const day = (date: string) => date as LocalDate;

const samsProject = projectBy(sam, 1, "Christmas");
const josProject = projectBy(jo, 2, "Garden");
const dentist = lineOn(samsProject, 1, { kind: "date", words: "Dentist", date: day("2027-01-02") });
const waiting = lineOn(samsProject, 2, { kind: "waitingOn", words: "about the quote", waitOn: "Dan", since: day("2026-12-10") });
const forSam = lineOn(samsProject, 3, { kind: "tick", words: "Ring the vet", todo: sam.personId });
const campsite = lineOn(samsProject, 4, { kind: "plain", words: "", link: { url: "https://pitchup.com/x", title: "Pitchup" } });
const page = (lines: Line[] = [dentist, waiting, forSam, campsite]) => homeWith({ projects: [samsProject, josProject], lines });
const on = (line: Line) => ({ circleId: home.id, projectId: samsProject.id, lineId: line.id });

const ask = (repository: FakeRepository, sub: string, fieldName: string, args: Record<string, unknown>, at: ServerTime = now) =>
  answer({ typeName: "Query", fieldName, arguments: args, identity: { sub } }, repository, at, userPool);
const act = (repository: FakeRepository, sub: string, command: Command, at: ServerTime = now) => ask(repository, sub, "act", { command }, at);
const lineNow = (repository: FakeRepository, line: Line) => repository.stored(home.id).lines.find((each) => each.id === line.id);
const forYou = async (repository: FakeRepository, sub = "sub-sam") => {
  const view = (await ask(repository, sub, "projects", { circleId: home.id })) as { projects: { title: string; forYou: number }[] };
  return Object.fromEntries(view.projects.map((project) => [project.title, project.forYou]));
};

/** The menu's one Save on the Dentist, opened with no change on it yet: its text and a new day. */
const changeDate = (id = commandId(1), date = "2027-01-09"): Command => ({ type: "changeLine", id, ...on(dentist), words: "Dentist", date: day(date) });
const chase = (id = commandId(2)): Command => ({ type: "chase", id, ...on(waiting) });
const stopWaiting = (id = commandId(3)): Command => ({ type: "stopWaiting", id, ...on(waiting) });
const takeBack = (activityId: Command["id"], id = commandId(20)): Command => ({ type: "takeBack", id, circleId: home.id, activityId });

function landsFirst(repository: FakeRepository, person: typeof sam, command: Command) {
  repository.beforeNextWrite = () => repository.land(acceptedOf(decide(command, person.personId, repository.stored(home.id), now)));
}

function acceptedOf(decision: Decision): Accepted {
  if (decision.outcome !== "accepted") throw new Error(`The racing command should have been accepted, not ${JSON.stringify(decision)}`);
  return decision;
}

describe("the reads bring what a phone needs to read a line as it's typed", () => {
  test("the page has each line's fields, the Circle's time zone, and who has left", async () => {
    const repository = fakeRepository(people, [page()]);
    expect(await ask(repository, "sub-jo", "project", { circleId: home.id, projectId: samsProject.id })).toMatchObject({
      lines: [dentist, waiting, forSam, campsite],
      timeZone: "Europe/London",
      names: [{ name: "Sam" }, { name: "Jo" }, { name: "Izzy", leftAt: izzy.leftAt }],
    });
  });

  test("the list counts each reader's own open Ticks, in the order it always had", async () => {
    const forJo = lineOn(josProject, 4, { kind: "tick", words: "@Jo dig", todo: jo.personId });
    const repository = fakeRepository(people, [homeWith({ projects: [samsProject, { ...josProject, lastActivityAt: now }], lines: [forSam, forJo, { ...forJo, id: lineId(5), done: { by: jo.personId, at: now } }] })]);
    expect(await ask(repository, "sub-sam", "projects", { circleId: home.id })).toMatchObject({ projects: [{ title: "Garden", forYou: 0 }, { title: "Christmas", forYou: 1 }], timeZone: "Europe/London" });
    expect(await forYou(repository, "sub-jo")).toEqual({ Garden: 1, Christmas: 0 });
  });
});

describe("each new command is written, and its Undo too", () => {
  test("the menu's Save moves a Date's day and leaves its words; Undo puts the day back", async () => {
    const repository = fakeRepository(people, [page()]);
    expect(await act(repository, "sub-jo", changeDate())).toEqual(accepted);
    expect(lineNow(repository, dentist)).toMatchObject({ words: "Dentist", date: "2027-01-09" });
    expect(await act(repository, "sub-jo", takeBack(commandId(1)))).toEqual(accepted);
    expect(lineNow(repository, dentist)).toMatchObject({ words: "Dentist", date: "2027-01-02" });
  });

  test("a Waiting on's new name replaces the old; Undo puts Dan back, and it's still waiting since the day it began", async () => {
    const repository = fakeRepository(people, [page()]);
    expect(await act(repository, "sub-jo", { type: "changeLine", id: commandId(1), ...on(waiting), words: "about the quote", waitOn: "the plumber" })).toEqual(accepted);
    expect(lineNow(repository, waiting)).toMatchObject({ waitOn: "the plumber", since: "2026-12-10" });
    expect(await act(repository, "sub-jo", takeBack(commandId(1)))).toEqual(accepted);
    expect(lineNow(repository, waiting)).toMatchObject({ words: "about the quote", waitOn: "Dan", since: "2026-12-10" });
  });

  test("a bare link's mistyped address is changed: the new one has no title, so it's fetched again; Undo puts the old title back", async () => {
    const repository = fakeRepository(people, [page()]);
    expect(await act(repository, "sub-sam", { type: "changeLine", id: commandId(1), ...on(campsite), words: "", url: "https://pitchup.com/y" })).toEqual(accepted);
    expect(lineNow(repository, campsite)?.link).toStrictEqual({ url: "https://pitchup.com/y" });
    expect(await act(repository, "sub-sam", takeBack(commandId(1)))).toEqual(accepted);
    expect(lineNow(repository, campsite)?.link).toStrictEqual({ url: "https://pitchup.com/x", title: "Pitchup" });
  });

  test("a link is never taken away by a Save: one with no address is refused, and the link stays", async () => {
    const repository = fakeRepository(people, [page()]);
    expect(await act(repository, "sub-sam", { type: "changeLine", id: commandId(1), ...on(campsite), words: "Campsite" })).toEqual(invalid);
    expect(lineNow(repository, campsite)).toStrictEqual(campsite);
  });
});

describe("Undo of your own Add, to type a line again as another kind (R4, decision 74)", () => {
  const add = (id = commandId(1)): Command => ({ type: "addLine", id, circleId: home.id, projectId: samsProject.id, lineId: lineId(9), words: "Milk", kind: "tick", position: positions[0] as Position });
  const added = lineOn(samsProject, 9);
  const pageRead = async (repository: FakeRepository) => (await ask(repository, "sub-jo", "project", { circleId: home.id, projectId: samsProject.id })) as { lines: Line[] };

  test("Sam takes back his own Add: the line is hidden, with no trace on the page", async () => {
    const repository = fakeRepository(people, [page([])]);
    expect(await act(repository, "sub-sam", add())).toEqual(accepted);
    expect(await act(repository, "sub-sam", takeBack(commandId(1)))).toEqual(accepted);
    expect(lineNow(repository, added)).toMatchObject({ removedAt: now });
    expect((await pageRead(repository)).lines).toEqual([]);
  });

  test("once Jo has changed it, Sam's take-back is changedSince and the line stays: he Drops it instead", async () => {
    const repository = fakeRepository(people, [page([])]);
    expect(await act(repository, "sub-sam", add())).toEqual(accepted);
    expect(await act(repository, "sub-jo", { type: "changeLine", id: commandId(2), circleId: home.id, projectId: samsProject.id, lineId: lineId(9), words: "Oat milk" })).toEqual(accepted);
    expect(await act(repository, "sub-sam", takeBack(commandId(1)))).toEqual(changedSince);
    expect(lineNow(repository, added)).not.toHaveProperty("removedAt");
  });

  test("once Jo has ticked it and unticked it, Sam's take-back is changedSince: the page's actions are read for it", async () => {
    const repository = fakeRepository(people, [page([])]);
    expect(await act(repository, "sub-sam", add())).toEqual(accepted);
    expect(await act(repository, "sub-jo", { type: "tickLine", id: commandId(2), circleId: home.id, projectId: samsProject.id, lineId: lineId(9) })).toEqual(accepted);
    expect(await act(repository, "sub-jo", { type: "untickLine", id: commandId(3), circleId: home.id, projectId: samsProject.id, lineId: lineId(9) })).toEqual(accepted);
    expect(await act(repository, "sub-sam", takeBack(commandId(1)))).toEqual(changedSince);
    expect(lineNow(repository, added)).not.toHaveProperty("removedAt");
  });

  test("Sam's own paste is taken back whole; once Jo has chased one of its lines, even undone, it's changedSince", async () => {
    const paste = (id: Command["id"]): Command => ({
      type: "addLines",
      id,
      circleId: home.id,
      projectId: samsProject.id,
      lines: [
        { lineId: lineId(9), words: "Milk", kind: "plain", position: positions[0] as Position },
        { lineId: lineId(10), words: "about the quote", waitOn: "Dan", kind: "waitingOn", position: positions[1] as Position },
      ],
    });
    const repository = fakeRepository(people, [page([])]);
    expect(await act(repository, "sub-sam", paste(commandId(1)))).toEqual(accepted);
    expect(await act(repository, "sub-sam", takeBack(commandId(1)))).toEqual(accepted);
    expect(repository.stored(home.id).lines.map((line) => line.removedAt)).toEqual([now, now]);

    const again = fakeRepository(people, [page([])]);
    expect(await act(again, "sub-sam", paste(commandId(1)))).toEqual(accepted);
    expect(await act(again, "sub-jo", { type: "chase", id: commandId(2), circleId: home.id, projectId: samsProject.id, lineId: lineId(10) })).toEqual(accepted);
    expect(await act(again, "sub-jo", takeBack(commandId(2), commandId(3)))).toEqual(accepted);
    expect(await act(again, "sub-sam", takeBack(commandId(1)))).toEqual(changedSince);
  });

  test("Jo's take-back of Sam's Add is still accepted on the server, as decision 33 lets anyone undo anything; only the menu offers it to Sam alone", async () => {
    const repository = fakeRepository(people, [page([])]);
    expect(await act(repository, "sub-sam", add())).toEqual(accepted);
    expect(await act(repository, "sub-jo", takeBack(commandId(1)))).toEqual(accepted);
    expect(lineNow(repository, added)).toMatchObject({ removedAt: now });
  });

  test("I chased them, then Still waiting? No, then Bring back", async () => {
    const repository = fakeRepository(people, [page()]);
    expect(await act(repository, "sub-sam", chase())).toEqual(accepted);
    expect(await act(repository, "sub-jo", stopWaiting())).toEqual(accepted);
    expect(lineNow(repository, waiting)).toMatchObject({ chased: "2026-12-15", ended: { by: jo.personId, at: now } });
    expect(await act(repository, "sub-sam", takeBack(commandId(3)))).toEqual(accepted);
    expect(lineNow(repository, waiting)).not.toHaveProperty("ended");
  });
});

describe("two people at once", () => {
  test("Jo changes the date while Sam chases on the same page: Sam's write loses the race, is decided again, and both are kept", async () => {
    const repository = fakeRepository(people, [page()]);
    landsFirst(repository, jo, changeDate(commandId(9)));
    expect(await act(repository, "sub-sam", chase())).toEqual(accepted);
    expect(lineNow(repository, dentist)).toMatchObject({ date: "2027-01-09" });
    expect(lineNow(repository, waiting)).toMatchObject({ chased: "2026-12-15" });
    expect(repository.writes).toBe(2);
  });

  test("Jo changes the date while Sam changes it too: Sam's is changedSince, and Jo's date stays", async () => {
    const repository = fakeRepository(people, [page()]);
    landsFirst(repository, jo, changeDate(commandId(9), "2027-01-16"));
    expect(await act(repository, "sub-sam", changeDate())).toEqual(changedSince);
    expect(lineNow(repository, dentist)).toMatchObject({ words: "Dentist", date: "2027-01-16" });
  });

  test("Sam's Undo of a chase after Jo has chased them the next day is changedSince", async () => {
    const tomorrow = serverTime(nowMs + 24 * 60 * 60_000);
    const repository = fakeRepository(people, [page()]);
    expect(await act(repository, "sub-sam", chase())).toEqual(accepted);
    expect(await act(repository, "sub-jo", chase(commandId(6, Date.parse(tomorrow))), tomorrow)).toEqual(accepted);
    expect(await act(repository, "sub-sam", takeBack(commandId(2), commandId(7, Date.parse(tomorrow))), tomorrow)).toEqual(changedSince);
    expect(lineNow(repository, waiting)).toMatchObject({ chased: "2026-12-16" });
  });

});

describe("refusals have the usual shapes", () => {
  test.each([
    ["a Save that takes the date off a Date", { type: "changeLine", id: commandId(1), ...on(dentist), words: "Dentist" } as Command, invalid],
    ["a Save that gives a Date someone to do it", { ...changeDate(), todo: jo.personId } as Command, invalid],
    ["a chase of a line that isn't a Waiting on", { type: "chase", id: commandId(2), ...on(dentist) } as Command, changedSince],
    ["Still waiting? No on a line on another page", { ...stopWaiting(), projectId: josProject.id } as Command, notFound],
    // Words nobody can see are sent as "", so these are refused rather than shown as an empty name or " · Tue 12 Jan".
    ["an Add of a link with invisible words", { type: "addLine", id: commandId(1), circleId: home.id, projectId: samsProject.id, lineId: lineId(9), words: "\u200b", url: "https://pitchup.com", kind: "plain", position: positions[0] } as Command, invalid],
    ["a Save of a Date with invisible words", { ...changeDate(), words: "\u200b" } as Command, invalid],
  ])("%s", async (_what, command, reason) => {
    const repository = fakeRepository(people, [page()]);
    expect(await act(repository, "sub-sam", command)).toEqual(reason);
    expect(repository.writes).toBe(0);
  });

  test.each([
    ["whose date isn't a day", { ...changeDate(), date: "2027-02-30" }],
    ["whose date is as typed, not a day", { ...changeDate(), date: "9 Jan" }],
    ["whose year was half typed", { ...changeDate(), date: "0999-01-09" }],
    ["that is Change date, which is gone (#95)", { type: "changeDate", id: commandId(1), ...on(dentist), from: "2027-01-02", date: "2027-01-09", dateText: "Sat 9 Jan" }],
  ])("a Save %s is refused at the boundary, before any read", async (_what, sent) => {
    const repository = fakeRepository(people, [page()]);
    expect(await act(repository, "sub-sam", sent as unknown as Command)).toEqual(invalid);
    expect(repository.reads).toEqual([]);
  });
});

describe("when storage fails, the answer is the one plain error, for each new command", () => {
  test.each([
    ["changeLine", changeDate()],
    ["chase", chase()],
    ["stopWaiting", stopWaiting()],
  ])("%s", async (_type, command) => {
    const repository = fakeRepository(people, [page()]);
    const failing = () => Promise.reject(new Error("DynamoDB is down"));
    repository.write = failing;
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(act(repository, "sub-sam", command)).rejects.toThrow(/^Something went wrong\. Try again\.$/);
    log.mockRestore();
  });
});

test("a new line's fields reach storage as the preview showed them, and a Waiting on's since is the server's", async () => {
  const repository = fakeRepository(people, [page([])]);
  const add = { type: "addLine", id: commandId(1), circleId: home.id, projectId: samsProject.id, lineId: lineId(9), words: "about the quote", kind: "waitingOn", waitOn: "Dan", position: positions[0] as Position } as const;
  expect(await act(repository, "sub-sam", add)).toEqual(accepted);
  expect(lineNow(repository, lineOn(samsProject, 9))).toMatchObject({ kind: "waitingOn", waitOn: "Dan", since: "2026-12-15" });
});
