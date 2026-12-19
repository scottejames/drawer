// The handler's Project pages (slice 2 PR 2) against the in-memory store, including the proposal's real
// moments the server can show: two people at once, and a reload after losing a race.
import { describe, expect, test, vi } from "vitest";
import { decide, positionBetween, serverTime, type Accepted, type ActivityId, type CircleSnapshot, type Command, type Decision, type Line, type PageActivity, type Position } from "../../../src/domain";
import { commandId, home, homeWith, ideaBy, izzy, jo, kit, lineId, lineOn, minutes, now, nowMs, positions, projectBy, projectId, sam } from "../../../src/domain/fixtures";
import { answer, type UserPool } from "./api";
import { fakeRepository, type FakeRepository } from "./fake-repository";

const people = { "sub-sam": sam.personId, "sub-jo": jo.personId, "sub-izzy": izzy.personId, "sub-kit": kit };
const notFound = { outcome: "refused", reason: "notFound" };
const changedSince = { outcome: "refused", reason: "changedSince" };
const accepted = { outcome: "accepted" };
/** Nothing here invites or joins, so asking Cognito anything is a failure. */
const userPool: UserPool = {
  verifiedEmail: () => Promise.reject(new Error("Cognito was asked for an email")),
  letSignIn: () => Promise.reject(new Error("Cognito was asked to let someone in")),
};

const samsProject = projectBy(sam, 1, "Winter tyres");
const tick = (n: number, fields: Partial<Line> = {}) => lineOn(samsProject, n, { kind: "tick", words: `Tick ${n}`, ...fields });
const page = (lines: Line[], more: Partial<CircleSnapshot> = {}) => homeWith({ projects: [samsProject], lines, ...more });
const on = { circleId: home.id, projectId: samsProject.id };
const ask = (repository: FakeRepository, sub: string, fieldName: string, args: Record<string, unknown>) =>
  answer({ typeName: "Query", fieldName, arguments: args, identity: { sub } }, repository, now, userPool);
const act = (repository: FakeRepository, sub: string, command: Command) => ask(repository, sub, "act", { command });
const add = (n: number, id: ActivityId, project = samsProject.id): Command => ({ type: "addLine", id, ...on, projectId: project, lineId: lineId(n), words: `Line ${n}`, kind: "plain", position: positions[5] as Position });
const mark = (type: "tickLine" | "untickLine" | "dropLine", n: number, id: ActivityId, project = samsProject.id): Command => ({ type, id, ...on, projectId: project, lineId: lineId(n) });
const takeBack = (activityId: ActivityId, id = commandId(20)): Command => ({ type: "takeBack", id, circleId: home.id, activityId });

/** Another person's command, landing between this one's load and its write. */
function landsFirst(repository: FakeRepository, person: typeof sam, command: Command) {
  repository.beforeNextWrite = () => repository.land(acceptedOf(decide(command, person.personId, repository.stored(home.id), now)));
}

function acceptedOf(decision: Decision): Accepted {
  if (decision.outcome !== "accepted") throw new Error(`The racing command should have been accepted, not ${JSON.stringify(decision)}`);
  return decision;
}

const linesOf = (repository: FakeRepository) => repository.stored(home.id).lines;

describe("the projects query", () => {
  const josLater = { ...projectBy(jo, 2, "Christmas"), lastActivityAt: now };
  const hidden = { ...projectBy(sam, 3), removedAt: now };

  test("lists every Project in the Circle but hidden ones, newest action first, by the server's time", async () => {
    const repository = fakeRepository(people, [homeWith({ projects: [samsProject, hidden, josLater] })]);
    expect(await ask(repository, "sub-jo", "projects", { circleId: home.id })).toMatchObject({ outcome: "found", projects: [josLater, samsProject], reader: jo.personId, names: [{ name: "Sam" }, { name: "Jo" }, { name: "Izzy" }] });
  });

  test.each([
    ["Izzy, who has left", "sub-izzy", home.id],
    ["Kit, who never joined", "sub-kit", home.id],
    ["a Circle id that isn't one", "sub-sam", "C#home"],
  ])("%s gets notFound, after reading at most the Member item", async (_who, sub, circleId) => {
    const repository = fakeRepository(people, [homeWith({ projects: [samsProject] })]);
    expect(await ask(repository, sub, "projects", { circleId })).toEqual(notFound);
    expect(repository.reads.filter(([read]) => read !== "member")).toEqual([]);
  });
});

describe("the project query", () => {
  const idea = ideaBy(sam, 1);
  const adding = (by: typeof sam, n: number): PageActivity => ({
    id: commandId(n), circleId: home.id, by: by.personId, at: serverTime(nowMs - n * minutes), verb: "line.added", projectId: samsProject.id, lineId: lineId(n), after: { kind: "plain" },
  });
  const fromIdea = { ...adding(sam, 2), idea: { id: idea.id, before: { state: "unsorted" as const }, after: { state: "added" as const } } };
  const repository = () => fakeRepository(people, [page([lineOn(samsProject, 2), lineOn(samsProject, 1), lineOn(samsProject, 3, { removedAt: now })], { ideas: [{ ...idea, state: "added" }], activity: [adding(jo, 1), fromIdea] })]);

  test("gives the page: the Project, its lines in order without removed ones, and its actions newest first", async () => {
    expect(await ask(repository(), "sub-sam", "project", { circleId: home.id, projectId: samsProject.id })).toEqual({
      outcome: "found",
      project: samsProject,
      lines: [lineOn(samsProject, 1), lineOn(samsProject, 2)],
      activity: [adding(jo, 1), fromIdea],
      reader: sam.personId,
      names: [sam, jo, izzy].map(({ circleId: _circle, ...member }) => member),
      timeZone: "Europe/London",
    });
  });

  test("names the Idea an action sorted only to that Idea's author", async () => {
    const view = await ask(repository(), "sub-jo", "project", { circleId: home.id, projectId: samsProject.id });
    expect(JSON.stringify(view)).not.toContain(idea.id);
    expect(view).toMatchObject({ outcome: "found", activity: [adding(jo, 1), { id: fromIdea.id, lineId: lineId(2) }] });
  });

  test("a missing Project and a hidden one answer alike, after the same calls, though not the same work", async () => {
    const hidden = fakeRepository(people, [homeWith({ projects: [{ ...samsProject, removedAt: now }], lines: [lineOn(samsProject, 1)] })]);
    const missing = fakeRepository(people, [homeWith()]);
    expect(await ask(hidden, "sub-jo", "project", { circleId: home.id, projectId: samsProject.id })).toEqual(notFound);
    expect(await ask(missing, "sub-jo", "project", { circleId: home.id, projectId: samsProject.id })).toEqual(notFound);
    expect(hidden.reads.map(([read]) => read)).toEqual(missing.reads.map(([read]) => read));
    // The hidden page's lines are read; a missing one has none. Accepted in slice 2, where every Member sees
    // every Project and ids can't be guessed. Slice 4 (Only for) closes it or says why not: src/domain/README.md.
    expect(hidden.reads).not.toEqual(missing.reads);
  });

  test.each([
    ["Izzy, who has left", "sub-izzy", samsProject.id],
    ["a Project id that isn't one", "sub-sam", "PROJECT#1"],
  ])("%s gets notFound, reading nothing of the page", async (_who, sub, sentProjectId) => {
    const fake = repository();
    expect(await ask(fake, sub, "project", { circleId: home.id, projectId: sentProjectId })).toEqual(notFound);
    expect(fake.reads.filter(([read]) => read === "projects" || read === "lines" || read === "activityOn")).toEqual([]);
  });
});

describe("a paste is saved all or nothing, and taken back in one step (Scott, 16 Dec)", () => {
  const pasted = (ns: number[], id = commandId(1)): Command => ({
    type: "addLines",
    id,
    ...on,
    lines: ns.map((n) => ({ lineId: lineId(n), words: `Line ${n}`, kind: "plain" as const, position: positions[n] as Position })),
  });
  const josPage = (repository: FakeRepository) => ask(repository, "sub-jo", "project", { circleId: home.id, projectId: samsProject.id });

  test("one write: Jo's page shows every line of it at once, under one action", async () => {
    const repository = fakeRepository(people, [page([])]);

    expect(await act(repository, "sub-sam", pasted([1, 2, 3]))).toEqual(accepted);
    expect(repository.writes).toBe(1);
    expect(await josPage(repository)).toMatchObject({ lines: [{ id: lineId(1) }, { id: lineId(2) }, { id: lineId(3) }], activity: [{ verb: "lines.added", lineIds: [lineId(1), lineId(2), lineId(3)] }] });
  });

  test("a write that fails on one line part-way (its id taken meanwhile, the Project untouched) leaves nothing of the paste saved", async () => {
    const repository = fakeRepository(people, [page([])]);
    // Only the second line's condition fails: the Project's newest action is as Sam's decision saw it.
    repository.beforeNextWrite = () => repository.meanwhile(home.id, (stored) => void stored.lines.push(lineOn(samsProject, 2)));

    expect(await act(repository, "sub-sam", pasted([1, 2, 3]))).toEqual(notFound);
    expect(repository.writes).toBe(1);
    expect(linesOf(repository).map((line) => line.id)).toEqual([lineId(2)]);
    expect(repository.stored(home.id)).toMatchObject({ projects: [samsProject], activity: [] });
  });

  test("a resend whose first delivery lands between its reads and its write is answered as done: every line once, one action", async () => {
    const repository = fakeRepository(people, [page([])]);
    landsFirst(repository, sam, pasted([1, 2, 3]));

    expect(await act(repository, "sub-sam", pasted([1, 2, 3]))).toEqual(accepted);
    expect(linesOf(repository).map((line) => line.id)).toEqual([lineId(1), lineId(2), lineId(3)]);
    expect(repository.stored(home.id).activity.map((action) => action.verb)).toEqual(["lines.added"]);
  });

  test("Jo ticks a line while the paste is on its way: it's decided again and lands whole, once", async () => {
    const repository = fakeRepository(people, [page([tick(9)])]);
    landsFirst(repository, jo, mark("tickLine", 9, commandId(2)));

    expect(await act(repository, "sub-sam", pasted([1, 2, 3]))).toEqual(accepted);
    expect(repository.writes).toBe(2);
    expect(linesOf(repository).map((line) => line.id)).toEqual([lineId(9), lineId(1), lineId(2), lineId(3)]);
  });

  test("Undo takes back every line in one write, and Redo brings them all back", async () => {
    const repository = fakeRepository(people, [page([])]);
    expect(await act(repository, "sub-sam", pasted([1, 2, 3]))).toEqual(accepted);

    expect(await act(repository, "sub-sam", takeBack(commandId(1)))).toEqual(accepted);
    expect(await josPage(repository)).toMatchObject({ lines: [] });
    expect(await act(repository, "sub-sam", takeBack(commandId(20), commandId(21)))).toEqual(accepted);
    expect(await josPage(repository)).toMatchObject({ lines: [{ id: lineId(1) }, { id: lineId(2) }, { id: lineId(3) }] });
    expect(repository.writes).toBe(3);
  });
});

describe("moving lines (ADR 0007): one write, decided again when someone else got there first", () => {
  const food = lineOn(samsProject, 1, { kind: "heading", words: "Food" });
  const bread = lineOn(samsProject, 2, { words: "Bread" });
  const kitHeading = lineOn(samsProject, 3, { kind: "heading", words: "Kit" });
  const stove = lineOn(samsProject, 4, { words: "Stove" });
  const atEnd = [positionBetween(positions[4], undefined), positionBetween(positionBetween(positions[4], undefined), undefined)];
  const moving = (lines: Line[], to: Position[], id = commandId(1)): Command => ({ type: "moveLines", id, ...on, lines: lines.map((line, n) => ({ lineId: line.id, from: line.position, to: to[n] as Position })) });
  const josWords = async (repository: FakeRepository) => ((await ask(repository, "sub-jo", "project", { circleId: home.id, projectId: samsProject.id })) as { lines: Line[] }).lines.map((line) => line.words);
  const camping = () => fakeRepository(people, [page([food, bread, kitHeading, stove])]);

  test("Food with Bread to the end: one write, and Jo's page shows the new order under one action", async () => {
    const repository = camping();

    expect(await act(repository, "sub-sam", moving([food, bread], atEnd))).toEqual(accepted);
    expect(repository.writes).toBe(1);
    expect(await josWords(repository)).toEqual(["Kit", "Stove", "Food", "Bread"]);
    expect(await ask(repository, "sub-jo", "project", { circleId: home.id, projectId: samsProject.id })).toMatchObject({ activity: [{ verb: "line.moved", lineIds: [food.id, bread.id] }] });
  });

  test("Jo adds a line under Food while Sam's move of Food is on its way: decided again, it's changedSince, and nothing moves", async () => {
    const repository = camping();
    landsFirst(repository, jo, { type: "addLine", id: commandId(2), ...on, lineId: lineId(9), words: "Milk", kind: "plain", position: positionBetween(positions[2], positions[3]) });

    expect(await act(repository, "sub-sam", moving([food, bread], atEnd))).toEqual(changedSince);
    expect(await josWords(repository)).toEqual(["Food", "Bread", "Milk", "Kit", "Stove"]);
  });

  test("Jo moves Stove to the top while Sam moves Food: decided again, and both land", async () => {
    const repository = camping();
    landsFirst(repository, jo, moving([stove], [positionBetween(undefined, positions[1])], commandId(2)));

    expect(await act(repository, "sub-sam", moving([food, bread], atEnd))).toEqual(accepted);
    expect(repository.writes).toBe(2);
    expect(await josWords(repository)).toEqual(["Stove", "Kit", "Food", "Bread"]);
  });

  test("Undo puts every line back in one write", async () => {
    const repository = camping();
    expect(await act(repository, "sub-sam", moving([food, bread], atEnd))).toEqual(accepted);

    expect(await act(repository, "sub-jo", takeBack(commandId(1)))).toEqual(accepted);
    expect(repository.writes).toBe(2);
    expect(await josWords(repository)).toEqual(["Food", "Bread", "Kit", "Stove"]);
  });
});

describe("acting on a page", () => {
  test("making a Project, adding a line and ticking it: each is written, and the page shows it", async () => {
    const idea = { ...ideaBy(sam, 1), text: "Tyres" };
    const repository = fakeRepository(people, [homeWith({ ideas: [idea] })]);
    const create: Command = { type: "makeProject", id: commandId(1, nowMs - 3 * minutes), circleId: home.id, projectId: projectId(5), ideaId: idea.id };
    const line: Command = { type: "addLine", id: commandId(2, nowMs - 2 * minutes), circleId: home.id, projectId: projectId(5), lineId: lineId(1), words: "Fit chains", kind: "tick", position: positions[0] as Position };
    const ticking: Command = { type: "tickLine", id: commandId(3, nowMs - minutes), circleId: home.id, projectId: projectId(5), lineId: lineId(1) };

    for (const command of [create, line, ticking]) expect(await act(repository, "sub-sam", command)).toEqual(accepted);
    const view = await ask(repository, "sub-jo", "project", { circleId: home.id, projectId: projectId(5) });
    expect(view).toMatchObject({
      outcome: "found",
      project: { title: "Tyres", lastActivity: ticking.id, lastActivityAt: now },
      lines: [{ id: lineId(1), words: "Fit chains", kind: "tick", done: { by: sam.personId, at: now } }],
      activity: [{ id: ticking.id }, { id: line.id }, { id: create.id }],
    });
  });

  test("Sam and Jo add lines at the same place at once: Sam's write loses the race, is decided again, and both are kept", async () => {
    const repository = fakeRepository(people, [page([])]);
    landsFirst(repository, jo, add(2, commandId(2)));

    expect(await act(repository, "sub-sam", add(1, commandId(1)))).toEqual(accepted);
    expect(repository.writes).toBe(2);
    // Same position: the line made first (Sam's, the smaller id) comes first.
    expect(await ask(repository, "sub-jo", "project", { circleId: home.id, projectId: samsProject.id })).toMatchObject({ lines: [{ id: lineId(1) }, { id: lineId(2) }] });
  });

  test("Jo ticks a line while Sam changes its words: both are kept", async () => {
    const repository = fakeRepository(people, [page([tick(1)])]);
    landsFirst(repository, jo, mark("tickLine", 1, commandId(2)));
    const change: Command = { type: "changeLine", id: commandId(1), ...on, lineId: lineId(1), words: "Fit snow chains" };

    expect(await act(repository, "sub-sam", change)).toEqual(accepted);
    expect(linesOf(repository)).toEqual([{ ...tick(1), words: "Fit snow chains", earlier: [{ words: "Tick 1", activityId: change.id }], done: { by: jo.personId, at: now } }]);
  });

  test("Sam drops a line Jo has open: her Save is changedSince, and the line keeps its words and the drop", async () => {
    const repository = fakeRepository(people, [page([tick(1)])]);
    landsFirst(repository, sam, mark("dropLine", 1, commandId(2)));
    const save: Command = { type: "changeLine", id: commandId(1), ...on, lineId: lineId(1), words: "Fit chains" };

    expect(await act(repository, "sub-jo", save)).toEqual(changedSince);
    expect(linesOf(repository)).toEqual([{ ...tick(1), dropped: { by: sam.personId, at: now } }]);
  });

  test("Sam and Jo tick the same line at once: Sam's is unchanged, so the app offers him no Undo, and only Jo's is recorded", async () => {
    const repository = fakeRepository(people, [page([tick(1)])]);
    landsFirst(repository, jo, mark("tickLine", 1, commandId(2)));

    expect(await act(repository, "sub-sam", mark("tickLine", 1, commandId(1)))).toEqual({ outcome: "unchanged" });
    expect(repository.stored(home.id).activity.map((action) => action.id)).toEqual([commandId(2)]);
  });

  test("Undo after Jo has changed the same line is changedSince, and nothing is overwritten", async () => {
    const repository = fakeRepository(people, [page([tick(1)])]);
    expect(await act(repository, "sub-sam", mark("tickLine", 1, commandId(1)))).toEqual(accepted);
    expect(await act(repository, "sub-jo", mark("untickLine", 1, commandId(2)))).toEqual(accepted);

    expect(await act(repository, "sub-sam", takeBack(commandId(1)))).toEqual(changedSince);
    expect(linesOf(repository)).toEqual([tick(1)]);
  });

  test("Sam makes a Project from an Idea; once Jo has added a line his Undo is changedSince, and her line stays", async () => {
    const idea = ideaBy(sam, 1);
    const repository = fakeRepository(people, [homeWith({ ideas: [idea] })]);
    const making: Command = { type: "makeProject", id: commandId(1, nowMs - minutes), circleId: home.id, ideaId: idea.id, projectId: projectId(5) };
    const josLine = add(1, commandId(2), projectId(5));

    expect(await act(repository, "sub-sam", making)).toEqual(accepted);
    expect(await act(repository, "sub-jo", josLine)).toEqual(accepted);
    expect(await act(repository, "sub-sam", takeBack(making.id))).toEqual(changedSince);
    expect(repository.stored(home.id)).toMatchObject({ projects: [{ id: projectId(5), title: idea.text }], lines: [{ id: lineId(1) }], ideas: [{ state: "promoted" }] });
  });

  test("a resend whose first delivery lands between its reads is answered as done, and the line is added once", async () => {
    const repository = fakeRepository(people, [page([])]);
    const command = add(1, commandId(1));
    repository.afterFirstContentRead = () => repository.land(acceptedOf(decide(command, sam.personId, page([]), now)));

    expect(await act(repository, "sub-sam", command)).toEqual(accepted);
    expect(linesOf(repository)).toHaveLength(1);
  });

  test("a page that keeps changing under the write: after five tries the answer is the plain error, never changedSince", async () => {
    const repository = fakeRepository(people, [page([])]);
    repository.write = async () => {
      repository.writes += 1;
      return "conflict";
    };
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(act(repository, "sub-sam", add(1, commandId(1)))).rejects.toThrow("Something went wrong. Try again.");
    expect(repository.writes).toBe(5);
    log.mockRestore();
  });

  test("a line named on another page is notFound: it's looked for only under the Project the command names", async () => {
    const josProject = projectBy(jo, 2, "Christmas");
    const repository = fakeRepository(people, [homeWith({ projects: [samsProject, josProject], lines: [tick(1)] })]);
    expect(await act(repository, "sub-sam", mark("tickLine", 1, commandId(1), josProject.id))).toEqual(notFound);
    expect(repository.writes).toBe(0);
  });
});

describe("many writes to one page at once", () => {
  // Each lost race waits a short random time before it's decided again, so writes that all read the same
  // newest action take turns instead of colliding round after round.
  test("Sam ticks five lines in the shop, one tap after another before any is answered: all five are kept", async () => {
    const repository = fakeRepository(people, [page([1, 2, 3, 4, 5].map((n) => tick(n)))]);
    const ticks = [1, 2, 3, 4, 5].map((n) => act(repository, "sub-sam", mark("tickLine", n, commandId(n))));

    expect(await Promise.all(ticks)).toEqual(Array(5).fill(accepted));
    expect(linesOf(repository).every((line) => line.done !== undefined)).toBe(true);
  });

  test("a 10-line paste sent at once: every line is added", async () => {
    const repository = fakeRepository(people, [page([])]);
    const adds = Array.from({ length: 10 }, (_, n) => act(repository, "sub-sam", add(n + 1, commandId(n + 1))));

    expect(await Promise.all(adds)).toEqual(Array(10).fill(accepted));
    expect(linesOf(repository)).toHaveLength(10);
  });
});

describe("the Idea side of Make a Project, raced", () => {
  const idea = ideaBy(sam, 1);
  const making = (id = commandId(1)): Command => ({ type: "makeProject", id, circleId: home.id, ideaId: idea.id, projectId: projectId(5) });

  test("Sam archives the Idea on his phone while making a Project from it on the desktop: changedSince, and no Project", async () => {
    const repository = fakeRepository(people, [homeWith({ ideas: [idea] })]);
    landsFirst(repository, sam, { type: "archiveIdea", id: commandId(2), circleId: home.id, ideaId: idea.id });

    expect(await act(repository, "sub-sam", making())).toEqual(changedSince);
    expect(repository.stored(home.id)).toMatchObject({ projects: [], ideas: [{ state: "archived" }] });
  });

  test("a resend of Make a Project whose first delivery lands between its reads is answered as done: one Project", async () => {
    const repository = fakeRepository(people, [homeWith({ ideas: [idea] })]);
    repository.afterFirstContentRead = () => repository.land(acceptedOf(decide(making(), sam.personId, homeWith({ ideas: [idea] }), now)));

    expect(await act(repository, "sub-sam", making())).toEqual(accepted);
    expect(repository.stored(home.id).projects).toHaveLength(1);
  });
});

describe("the same reads for missing and not-yours", () => {
  test("Jo's Undo of Sam's Make a Project (his Idea, not hers) reads exactly what an Undo of nothing reads, the page's lines and actions included", async () => {
    const idea = ideaBy(sam, 1);
    const repository = () => fakeRepository(people, [homeWith({ ideas: [idea] })]);
    const making: Command = { type: "makeProject", id: commandId(1, nowMs - minutes), circleId: home.id, ideaId: idea.id, projectId: projectId(5) };
    const made = repository();
    expect(await act(made, "sub-sam", making)).toEqual(accepted);
    const missing = repository();
    made.reads = [];

    expect(await act(made, "sub-jo", takeBack(making.id))).toEqual(notFound);
    expect(await act(missing, "sub-jo", takeBack(commandId(9)))).toEqual(notFound);
    // Every Undo reads its page's actions too: here Sam's page's, which Jo can open anyway, so only their count differs.
    const counted = (reads: typeof made.reads) => reads.map(([read, count]) => (read === "activityOn" ? [read] : [read, count]));
    expect(counted(made.reads)).toEqual(counted(missing.reads));
    expect(made.reads.map(([read]) => read)).toEqual(expect.arrayContaining(["lines", "activityOn"]));
  });

  test("a command on a hidden Project reads what one on a missing Project reads", async () => {
    const hidden = fakeRepository(people, [homeWith({ projects: [{ ...samsProject, removedAt: now }], lines: [tick(1)] })]);
    const missing = fakeRepository(people, [homeWith()]);
    for (const command of [mark("tickLine", 1, commandId(1)), add(2, commandId(2))]) {
      expect(await act(hidden, "sub-jo", command)).toEqual(notFound);
      expect(await act(missing, "sub-jo", command)).toEqual(notFound);
    }
    expect(hidden.reads).toEqual(missing.reads);
  });
});

describe("a bare link's title, fetched once (Scott, 16 Dec)", () => {
  const url = "https://www.eastwickfarm.example.com/camping";
  const bare = (fields: Partial<Line> = {}) => lineOn(samsProject, 1, { words: "", link: { url }, ...fields });
  const titleOf = vi.fn(async (_url: string): Promise<string | undefined> => "Eastwick Farm Camping");
  const name = (repository: FakeRepository, sub: string, args: Record<string, unknown> = { ...on, lineId: lineId(1) }) =>
    answer({ typeName: "Mutation", fieldName: "linkTitle", arguments: args, identity: { sub } }, repository, now, userPool, titleOf);

  test("is fetched for a bare link and stored on its line, then never fetched again", async () => {
    const repository = fakeRepository(people, [page([bare()])]);
    expect(await name(repository, "sub-jo")).toBe("Eastwick Farm Camping");
    expect(linesOf(repository)[0]?.link).toEqual({ url, title: "Eastwick Farm Camping" });
    titleOf.mockClear();
    expect(await name(repository, "sub-sam")).toBe("Eastwick Farm Camping");
    expect(titleOf).not.toHaveBeenCalled();
  });

  test("a page with no title is stored as none found, so it isn't fetched again either", async () => {
    const repository = fakeRepository(people, [page([bare()])]);
    titleOf.mockResolvedValueOnce("");
    expect(await name(repository, "sub-sam")).toBeNull();
    expect(linesOf(repository)[0]?.link).toEqual({ url, title: "" });
  });

  test("a site that couldn't be reached stores nothing, so it's asked again later (review 5, finding 6)", async () => {
    const repository = fakeRepository(people, [page([bare()])]);
    titleOf.mockResolvedValueOnce(undefined);
    expect(await name(repository, "sub-sam")).toBeNull();
    expect(linesOf(repository)[0]?.link).toStrictEqual({ url, tries: 1 });
    expect(await name(repository, "sub-sam")).toBe("Eastwick Farm Camping");
    expect(linesOf(repository)[0]?.link).toStrictEqual({ url, title: "Eastwick Farm Camping", tries: 1 });
  });

  test("after 3 tries that couldn't reach the site, it's stored as none found and never asked again (review 6)", async () => {
    const repository = fakeRepository(people, [page([bare()])]);
    titleOf.mockClear();
    titleOf.mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined);
    for (const sub of ["sub-sam", "sub-jo", "sub-sam"]) expect(await name(repository, sub)).toBeNull();
    expect(linesOf(repository)[0]?.link).toStrictEqual({ url, title: "", tries: 3 });
    expect(await name(repository, "sub-jo")).toBeNull();
    expect(titleOf).toHaveBeenCalledTimes(3);
  });

  // Review 5 finding 9, review 6 finding 4: whatever lands during the fetch, nothing is written over it.
  test.each([
    ["archived", (repository: FakeRepository) => repository.land(acceptedOf(decide({ type: "archiveProject", id: commandId(31), ...on }, jo.personId, repository.stored(home.id), now)))],
    ["renamed", (repository: FakeRepository) => repository.land(acceptedOf(decide({ type: "changeLine", id: commandId(30), ...on, lineId: lineId(1), words: "Our campsite", url }, jo.personId, repository.stored(home.id), now)))],
    ["its address changed", (repository: FakeRepository) => repository.land(acceptedOf(decide({ type: "changeLine", id: commandId(30), ...on, lineId: lineId(1), words: "", url: "https://millbrookcamping.example.com" }, jo.personId, repository.stored(home.id), now)))],
    ["the asker left the Circle", (repository: FakeRepository) => repository.meanwhile(home.id, (stored) => void (stored.members = stored.members.map((member) => (member.personId === sam.personId ? { ...member, leftAt: now } : member))))],
    ["the line taken back", (repository: FakeRepository) => repository.meanwhile(home.id, (stored) => void (stored.lines = stored.lines.map((line) => ({ ...line, removedAt: now }))))],
  ])("%s while it was fetched: no title is written", async (_what, meanwhile) => {
    const repository = fakeRepository(people, [page([bare()])]);
    titleOf.mockImplementationOnce(async () => (meanwhile(repository), "Eastwick Farm Camping"));
    await name(repository, "sub-sam");
    expect(linesOf(repository)[0]?.link).not.toHaveProperty("title");
  });

  test("never for a link with a name someone typed or renamed, nor fetched over one given meanwhile", async () => {
    const repository = fakeRepository(people, [page([bare({ words: "Campsite" })])]);
    titleOf.mockClear();
    expect(await name(repository, "sub-sam")).toBeNull();
    expect(titleOf).not.toHaveBeenCalled();

    const renamed = fakeRepository(people, [page([bare()])]);
    titleOf.mockImplementationOnce(async () => {
      renamed.land(acceptedOf(decide({ type: "changeLine", id: commandId(30), ...on, lineId: lineId(1), words: "Our campsite", url }, jo.personId, renamed.stored(home.id), now)));
      return "Eastwick Farm Camping";
    });
    await name(renamed, "sub-sam");
    expect(linesOf(renamed)[0]).toMatchObject({ words: "Our campsite" });
    expect(linesOf(renamed)[0]?.link?.title).toBeUndefined();
  });

  test.each([
    ["Kit, who never joined", "sub-kit", { ...on, lineId: lineId(1) }],
    ["a line on another page", "sub-sam", { ...on, projectId: projectId(9), lineId: lineId(1) }],
    ["a line that isn't there", "sub-sam", { ...on, lineId: lineId(9) }],
    ["Izzy, who has left", "sub-izzy", { ...on, lineId: lineId(1) }],
  ])("%s: nothing is fetched", async (_what, sub, args) => {
    const repository = fakeRepository(people, [page([bare()])]);
    titleOf.mockClear();
    expect(await name(repository, sub, args)).toBeNull();
    expect(titleOf).not.toHaveBeenCalled();
  });

  test("Izzy, who has left, does the same reads as Kit, who never joined", async () => {
    const left = fakeRepository(people, [page([bare()])]);
    const never = fakeRepository(people, [page([bare()])]);
    await name(left, "sub-izzy");
    await name(never, "sub-kit");
    expect(left.reads).toEqual(never.reads);
  });

  // Review 5, finding 11. A page "Only for" others is hidden the same way, but can't be made until slice 4.
  const refused = [
    ["a hidden page", page([bare()], { projects: [{ ...samsProject, removedAt: now }] })],
    ["a line taken back", page([bare({ removedAt: now })])],
    ["an archived page", page([bare()], { projects: [{ ...samsProject, archived: { by: sam.personId, at: now } }] })],
  ] as const;
  test.each(refused)("on %s: nothing is fetched or stored, after the same reads as for a missing line", async (_what, snapshot) => {
    const repository = fakeRepository(people, [snapshot]);
    // A live page, where only the line is missing.
    const missing = fakeRepository(people, [page([bare()])]);
    titleOf.mockClear();
    expect(await name(repository, "sub-jo")).toBeNull();
    expect(titleOf).not.toHaveBeenCalled();
    expect(linesOf(repository)[0]?.link).toStrictEqual({ url });
    await name(missing, "sub-jo", { ...on, lineId: lineId(9) });
    expect(repository.reads).toEqual(missing.reads);
  });
});

// The fake stands in for the table's conditions (`linkNamed`), so each is pinned here.
describe("the fake's title write", () => {
  const url = "https://www.eastwickfarm.example.com/camping";
  const bare = (fields: Partial<Line> = {}) => lineOn(samsProject, 1, { words: "", link: { url }, ...fields });
  const asked = bare();

  test("writes the title on a live page's bare link, for a current Member", async () => {
    const repository = fakeRepository(people, [page([bare()])]);
    await repository.nameLink(jo.personId, asked, { title: "Eastwick Farm" });
    expect(linesOf(repository)[0]?.link).toStrictEqual({ url, title: "Eastwick Farm" });
  });

  test.each([
    ["by someone who has left the Circle", izzy.personId, page([bare()]), { url }],
    ["on a line taken back", jo.personId, page([bare({ removedAt: now })]), { url }],
    ["on a line whose address changed", jo.personId, page([bare({ link: { url: "https://pitchup.com" } })]), { url: "https://pitchup.com" }],
    ["on a hidden page", jo.personId, page([bare()], { projects: [{ ...samsProject, removedAt: now }] }), { url }],
    ["on an archived page", jo.personId, page([bare()], { projects: [{ ...samsProject, archived: { by: sam.personId, at: now } }] }), { url }],
    ["over a name", jo.personId, page([bare({ words: "Campsite" })]), { url }],
    ["over a title", jo.personId, page([bare({ link: { url, title: "Old" } })]), { url, title: "Old" }],
  ])("writes nothing %s", async (_what, by, snapshot, link) => {
    const repository = fakeRepository(people, [snapshot]);
    await repository.nameLink(by, asked, { title: "Eastwick Farm" });
    expect(linesOf(repository)[0]?.link).toStrictEqual(link);
  });
});
