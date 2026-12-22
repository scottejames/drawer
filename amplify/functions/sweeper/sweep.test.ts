// The nightly clean-up against the in-memory store, with lines and actions made the way the app makes them: Sam
// and Jo act through the API, then the sweep runs hours later. Real moments: an Undo landing as the sweep writes,
// a paste's Undo after one of its lines was erased, records an older app stored, a run out of time, a bad Circle.
import { afterEach, describe, expect, test, vi } from "vitest";
import { positionBetween, serverTime, type Activity, type ActivityId, type CircleId, type Command, type Idea, type Line, type LocalDate, type PageActivity } from "../../../src/domain";
import { commandId, home, homeWith, ideaBy, jo, lineId, minutes, nowMs, positions, projectBy, runners, sam } from "../../../src/domain/fixtures";
import { answer, type UserPool } from "../drawer-api/api";
import { fakeRepository, type FakeRepository } from "../drawer-api/fake-repository";
import { fakeSweepStore, type FakeSweepStore } from "./fake-store";
import { sweep } from "./sweep";

afterEach(() => vi.restoreAllMocks());

const people = { "sub-sam": sam.personId, "sub-jo": jo.personId };
const userPool: UserPool = {
  verifiedEmail: () => Promise.reject(new Error("Cognito was asked for an email")),
  letSignIn: () => Promise.reject(new Error("Cognito was asked to let someone in")),
};
const tyres = projectBy(sam, 1, "Winter tyres");
const onTyres = { circleId: home.id, projectId: tyres.id };
/** The evening before: Sam and Jo act at 20:00; the sweep runs at 02:00. */
const evening = nowMs - 6 * 60 * minutes;
const night = nowMs;
/** How long a dropped line waits before the clean-up erases it. */
const hour = 60 * minutes;
let sent = 0;

function family() {
  const repository = fakeRepository(people, [homeWith({ projects: [tyres] })]);
  return { repository, store: fakeSweepStore(repository, [home.id]) };
}
async function act(repository: FakeRepository, sub: string, command: (id: ActivityId) => Command, at = evening): Promise<ActivityId> {
  const id = commandId((sent += 1), at);
  const answered = await answer({ typeName: "Query", fieldName: "act", arguments: { command: command(id) }, identity: { sub } }, repository, serverTime(at), userPool);
  expect(answered).toMatchObject({ outcome: "accepted" });
  return id;
}
const place = (n: number) => positionBetween(positions[n], undefined);
const add = (n: number, words: string, more: Partial<Line> = {}) => (id: ActivityId): Command =>
  ({ type: "addLine", id, ...onTyres, lineId: lineId(n), words, kind: "tick", position: place(n), ...more }) as Command;
const paste = (...ns: number[]) => (id: ActivityId): Command =>
  ({ type: "addLines", id, ...onTyres, lines: ns.map((n) => ({ lineId: lineId(n), words: `Pasted ${n}`, kind: "plain" as const, position: place(n) })) });
const on = (type: "tickLine" | "dropLine" | "stopWaiting", n: number) => (id: ActivityId): Command => ({ type, id, ...onTyres, lineId: lineId(n) });
const takeBack = (activityId: ActivityId) => (id: ActivityId): Command => ({ type: "takeBack", id, circleId: home.id, activityId });

const words = (repository: FakeRepository) => repository.stored(home.id).lines.map((line) => line.words);
const naming = (repository: FakeRepository, n: number) =>
  repository.stored(home.id).activity.filter((action) => "projectId" in action && (action.lineId === lineId(n) || action.lineIds?.includes(lineId(n))));
/** A clock that stands still at `at`, with all night to finish. */
const still = (at = night) => ({ clock: () => at, deadline: at + 60_000 });
const run = (store: FakeSweepStore, { clock, deadline } = still()) => sweep(store, clock, deadline);
const nothing = { circles: 1, lines: 0, actions: 0, unnamed: 0, ideas: 0, conflicts: 0, failed: 0, stopped: false };

describe("a night's clean-up", () => {
  test("erases Sam's dropped line and Jo's ended Waiting on, with every action naming them; the rest of the page is as it was", async () => {
    const { repository, store } = family();
    await act(repository, "sub-sam", add(1, "Check the tyres"));
    await act(repository, "sub-sam", add(2, "about the quote", { kind: "waitingOn", waitOn: "Dan" }));
    await act(repository, "sub-sam", add(3, "Spare wheel"));
    await act(repository, "sub-jo", on("tickLine", 1));
    await act(repository, "sub-sam", on("dropLine", 1));
    await act(repository, "sub-jo", on("stopWaiting", 2));
    const before = repository.stored(home.id);

    expect(await run(store)).toEqual({ ...nothing, lines: 2, actions: 5 });

    expect(words(repository)).toEqual(["Spare wheel"]);
    expect([...naming(repository, 1), ...naming(repository, 2)]).toEqual([]);
    expect(repository.stored(home.id).projects).toEqual(before.projects);
    const page = await answer({ typeName: "Query", fieldName: "project", arguments: { circleId: home.id, projectId: tyres.id }, identity: { sub: "sub-jo" } }, repository, serverTime(night), userPool);
    expect(page).toMatchObject({ outcome: "found", lines: [{ words: "Spare wheel" }] });
  });

  test("leaves a line dropped within the hour, and erases it the next night", async () => {
    const { repository, store } = family();
    await act(repository, "sub-sam", add(1, "Check the tyres"));
    await act(repository, "sub-sam", on("dropLine", 1), night - hour + 1);

    expect(await run(store)).toEqual(nothing);
    expect(words(repository)).toEqual(["Check the tyres"]);
    expect(await run(store, still(night + 24 * 60 * minutes))).toMatchObject({ lines: 1 });
    expect(words(repository)).toEqual([]);
  });

  test("Sam's Undo of the Drop landing as the sweep writes wins: the line is back, and its history stays", async () => {
    const { repository, store } = family();
    await act(repository, "sub-sam", add(1, "Check the tyres"));
    const drop = await act(repository, "sub-sam", on("dropLine", 1), night - hour);
    store.beforeNextErase = async () => void (await act(repository, "sub-sam", takeBack(drop), night));

    expect(await run(store)).toEqual({ ...nothing, conflicts: 1 });
    expect(repository.stored(home.id).lines[0]?.dropped).toBeUndefined();
    expect(words(repository)).toEqual(["Check the tyres"]);
    expect(naming(repository, 1)).toHaveLength(3);
  });

  test("Jo drops one line of Sam's paste: once it's erased, Sam's Undo of the paste still takes back the rest", async () => {
    const { repository, store } = family();
    const pasted = await act(repository, "sub-sam", paste(1, 2, 3));
    await act(repository, "sub-jo", on("dropLine", 2));

    expect(await run(store)).toEqual({ ...nothing, lines: 1, actions: 1, unnamed: 1 });
    expect(repository.stored(home.id).activity.find((action) => action.id === pasted)).toMatchObject({ lineIds: [lineId(1), lineId(3)] });

    await act(repository, "sub-sam", takeBack(pasted), night);
    expect(repository.stored(home.id).lines.map((line) => [line.words, line.removedAt !== undefined])).toEqual([["Pasted 1", true], ["Pasted 3", true]]);
  });

  test("Jo drops a line of the section Sam moved: once it's erased, Sam's Undo of the move puts the rest back", async () => {
    const { repository, store } = family();
    await act(repository, "sub-sam", add(1, "Packing:", { kind: "heading" }));
    await act(repository, "sub-sam", paste(2, 3));
    const move = (id: ActivityId): Command => ({ type: "moveLines", id, ...onTyres, lines: [1, 2, 3].map((n) => ({ lineId: lineId(n), from: place(n), to: place(n + 10) })) });
    const moved = await act(repository, "sub-sam", move);
    await act(repository, "sub-jo", on("dropLine", 2));

    expect(await run(store)).toEqual({ ...nothing, lines: 1, actions: 1, unnamed: 2 });
    await act(repository, "sub-sam", takeBack(moved), night);
    expect(repository.stored(home.id).lines.map((line) => [line.words, line.position])).toEqual([["Packing:", place(1)], ["Pasted 3", place(3)]]);
  });

  test("running again finds nothing to do, and a second run at once is harmless", async () => {
    const { repository, store } = family();
    await act(repository, "sub-sam", paste(1, 2));
    await act(repository, "sub-jo", on("dropLine", 1));
    await act(repository, "sub-jo", on("dropLine", 2));
    await run(store);
    const after = repository.stored(home.id);

    expect(await run(store)).toEqual(nothing);
    expect(repository.stored(home.id)).toEqual(after);
  });
});

describe("records an older app stored (ENGINEERING §8a: this runs over every Circle's old data)", () => {
  const old = serverTime(nowMs - 30 * 24 * 60 * minutes);
  const line = (n: number, more: Partial<Line>): Line => ({ id: lineId(n), projectId: tyres.id, circleId: home.id, createdBy: sam.personId, createdAt: old, kind: "tick", words: `Old ${n}`, position: place(n), earlier: [], ...more });
  const action = (n: number, more: Partial<PageActivity> & Pick<PageActivity, "verb">): PageActivity => ({ id: commandId(900 + n, Date.parse(old)), circleId: home.id, by: jo.personId, at: old, projectId: tyres.id, after: {}, ...more });
  const mark = { by: jo.personId, at: old };

  test("a dropped done Tick with earlier words, and an ended Waiting on, as an older app stored them, are erased with their actions", async () => {
    const lines = [
      line(1, { done: mark, dropped: mark, earlier: [{ words: "Old crackers", activityId: commandId(905, Date.parse(old)) }] }),
      line(2, { kind: "waitingOn", waitOn: "Dan", since: "2026-11-01" as LocalDate, ended: mark }),
      line(3, {}),
    ];
    const activity: Activity[] = [
      action(1, { verb: "line.added", lineId: lineId(1) }),
      action(2, { verb: "line.dropped", lineId: lineId(1), before: {}, after: { dropped: mark } }),
      action(3, { verb: "line.waitEnded", lineId: lineId(2), before: {}, after: { ended: mark } }),
      action(4, { verb: "line.added", lineId: lineId(3) }),
    ];
    const repository = fakeRepository(people, [homeWith({ projects: [tyres], lines, activity })]);

    expect(await sweep(fakeSweepStore(repository, [home.id]), () => night, night + 60_000)).toEqual({ ...nothing, lines: 2, actions: 3 });
    expect(words(repository)).toEqual(["Old 3"]);
    expect(repository.stored(home.id).activity.map((each) => each.id)).toEqual([commandId(904, Date.parse(old))]);
  });

  test("the hidden copy of an Idea's words, made by Add to a Project (removed 16 Dec), is erased with its line", async () => {
    const copy: Idea = { ...ideaBy(sam, 7), state: "added" };
    const kept: Idea = ideaBy(sam, 8);
    const lines = [line(1, { kind: "plain", words: copy.text, dropped: mark })];
    const activity = [action(1, { verb: "line.added", lineId: lineId(1), by: sam.personId, idea: { id: copy.id, before: { state: "unsorted" }, after: { state: "added" } } })];
    const repository = fakeRepository(people, [homeWith({ projects: [tyres], lines, activity, ideas: [copy, kept] })]);

    expect(await sweep(fakeSweepStore(repository, [home.id]), () => night, night + 60_000)).toMatchObject({ lines: 1, ideas: 1 });
    expect(repository.stored(home.id).ideas).toEqual([kept]);
  });
});

describe("the sweep's own limits", () => {
  test("out of time, it stops cleanly between erasures, and the next night finishes the job", async () => {
    const { repository, store } = family();
    for (const n of [1, 2, 3]) await act(repository, "sub-sam", add(n, `Line ${n}`));
    for (const n of [1, 2, 3]) await act(repository, "sub-sam", on("dropLine", n));
    let now = night;
    const erase = store.erase;
    store.erase = async (...args) => ((now += 30_000), erase(...args));

    expect(await sweep(store, () => now, night + 45_000)).toEqual({ ...nothing, circles: 0, lines: 2, actions: 4, stopped: true });
    expect(words(repository)).toEqual(["Line 3"]);
    expect(await run(store)).toMatchObject({ lines: 1, stopped: false });
    expect(words(repository)).toEqual([]);
  });

  test("a conflict every time gives up on that Circle after three tries, logged as failed, and goes on to the next", async () => {
    const repository = fakeRepository(people, [homeWith({ projects: [tyres] }), { ...homeWith(), circle: runners }]);
    const store = fakeSweepStore(repository, [home.id, runners.id]);
    await act(repository, "sub-sam", add(1, "Check the tyres"));
    await act(repository, "sub-sam", on("dropLine", 1));
    const erase = store.erase;
    store.erase = async (circleId, erasure) => (circleId === home.id ? "conflict" : erase(circleId, erasure));
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(await run(store)).toEqual({ ...nothing, circles: 2, conflicts: 3 });
    expect(logged.mock.calls).toEqual([[`clean-up failed for a Circle: ${home.id} (still changing after 3 tries)`]]);
  });

  test("a Circle that can't be read is logged as failed, by id and the error's name only, and skipped; the others are swept", async () => {
    const repository = fakeRepository(people, [{ ...homeWith(), circle: runners }, homeWith({ projects: [tyres] })]);
    const store = fakeSweepStore(repository, [runners.id, home.id]);
    await act(repository, "sub-sam", add(1, "Ring Smiths Garage"));
    await act(repository, "sub-sam", on("dropLine", 1));
    const read = store.read;
    store.read = async (circleId: CircleId) => (circleId === runners.id ? Promise.reject(new Error("Stored PROJECT#x has no readable words")) : read(circleId));
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(await run(store)).toEqual({ ...nothing, lines: 1, actions: 2, failed: 1 });
    // One line with a phrase to alarm on, the Circle's id and the error's name: never a key or the words stored.
    expect(logged.mock.calls).toEqual([[`clean-up failed for a Circle: ${runners.id} (Error)`]]);
  });

  test("when the Circles can't be listed, it logs one failed line by the error's name only and ends without erasing anything", async () => {
    // Seen on the sandbox: the first run's Scan was refused (AccessDeniedException) and the raw error, which names the
    // table and the role, went to the log as an unhandled crash.
    const { repository, store } = family();
    await act(repository, "sub-sam", add(1, "Ring Smiths Garage"));
    await act(repository, "sub-sam", on("dropLine", 1));
    const refused = Object.assign(new Error("User: arn:aws:sts::1:assumed-role/sweeper is not authorized to perform: dynamodb:Scan"), { name: "AccessDeniedException" });
    store.circles = () => Promise.reject(refused);
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(await run(store)).toEqual({ ...nothing, circles: 0 });
    expect(logged.mock.calls).toEqual([["clean-up failed: could not list Circles (AccessDeniedException)"]]);
    expect(words(repository)).toEqual(["Ring Smiths Garage"]);
  });
});
