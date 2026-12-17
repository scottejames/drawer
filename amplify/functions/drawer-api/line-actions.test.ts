// Slice 3a on the server, against the in-memory store: dates, Waiting on and For Jo, with the
// races and the clock moments the proposal names (rounds/slice-3-proposal.md, "Real moments").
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
const dentist = lineOn(samsProject, 1, { kind: "date", words: "Dentist Sat 2 Jan", date: day("2027-01-02"), dateText: "Sat 2 Jan" });
const waiting = lineOn(samsProject, 2, { kind: "waitingOn", words: "Dan about the quote", waitOn: "Dan", since: day("2026-12-10") });
const forSam = lineOn(samsProject, 3, { kind: "tick", words: "@Sam ring the vet", todo: sam.personId });
const page = (lines: Line[] = [dentist, waiting, forSam]) => homeWith({ projects: [samsProject, josProject], lines });
const on = (line: Line) => ({ circleId: home.id, projectId: samsProject.id, lineId: line.id });

const ask = (repository: FakeRepository, sub: string, fieldName: string, args: Record<string, unknown>, at: ServerTime = now) =>
  answer({ typeName: "Query", fieldName, arguments: args, identity: { sub } }, repository, at, userPool);
const act = (repository: FakeRepository, sub: string, command: Command, at: ServerTime = now) => ask(repository, sub, "act", { command }, at);
const lineNow = (repository: FakeRepository, line: Line) => repository.stored(home.id).lines.find((each) => each.id === line.id);
const forYou = async (repository: FakeRepository, sub = "sub-sam") => {
  const view = (await ask(repository, sub, "projects", { circleId: home.id })) as { projects: { title: string; forYou: number }[] };
  return Object.fromEntries(view.projects.map((project) => [project.title, project.forYou]));
};

/** From the Dentist's date when the menu opened, 2 Jan. */
const changeDate = (id = commandId(1), date = "2027-01-09", dateText = "Sat 9 Jan"): Command => ({ type: "changeDate", id, ...on(dentist), from: day("2027-01-02"), date: day(date), dateText });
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
      lines: [dentist, waiting, forSam],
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
  test("Change date rewrites the date in the words; Undo puts them back", async () => {
    const repository = fakeRepository(people, [page()]);
    expect(await act(repository, "sub-jo", changeDate())).toEqual(accepted);
    expect(lineNow(repository, dentist)).toMatchObject({ words: "Dentist Sat 9 Jan", date: "2027-01-09", dateText: "Sat 9 Jan" });
    expect(await act(repository, "sub-jo", takeBack(commandId(1)))).toEqual(accepted);
    expect(lineNow(repository, dentist)).toMatchObject({ words: "Dentist Sat 2 Jan", date: "2027-01-02", dateText: "Sat 2 Jan" });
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
    landsFirst(repository, jo, changeDate(commandId(9), "2027-01-16", "Sat 16 Jan"));
    expect(await act(repository, "sub-sam", changeDate())).toEqual(changedSince);
    expect(lineNow(repository, dentist)).toMatchObject({ words: "Dentist Sat 16 Jan", date: "2027-01-16" });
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
    ["a Change date to a day that isn't real", changeDate(commandId(1), "2027-02-30"), invalid],
    ["a chase of a line that isn't a Waiting on", { type: "chase", id: commandId(2), ...on(dentist) } as Command, changedSince],
    ["Still waiting? No on a line on another page", { ...stopWaiting(), projectId: josProject.id } as Command, notFound],
  ])("%s", async (_what, command, reason) => {
    const repository = fakeRepository(people, [page()]);
    expect(await act(repository, "sub-sam", command)).toEqual(reason);
    expect(repository.writes).toBe(0);
  });

  test("a Change date whose date isn't a day is refused at the boundary, before any read", async () => {
    const repository = fakeRepository(people, [page()]);
    expect(await act(repository, "sub-sam", { ...changeDate(), date: "9 Jan" } as unknown as Command)).toEqual(invalid);
    expect(repository.reads).toEqual([]);
  });
});

describe("when storage fails, the answer is the one plain error, for each new command", () => {
  test.each([
    ["changeDate", changeDate()],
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

test("a new line's fields reach storage as the label showed them, and a Waiting on's since is the server's", async () => {
  const repository = fakeRepository(people, [page([])]);
  const add = { type: "addLine", id: commandId(1), circleId: home.id, projectId: samsProject.id, lineId: lineId(9), words: "Dan about the quote", kind: "waitingOn", waitOn: "Dan", position: positions[0] as Position } as const;
  expect(await act(repository, "sub-sam", add)).toEqual(accepted);
  expect(lineNow(repository, lineOn(samsProject, 9))).toMatchObject({ kind: "waitingOn", waitOn: "Dan", since: "2026-12-15" });
});
