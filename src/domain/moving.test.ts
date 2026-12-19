// Moving lines (ADR 0007) and their Undo. The page: Tent, then Food (Bread, Milk), then Kit (Stove). `now` is 10:00 UTC on Tue 15 Dec 2026.
import { describe, expect, test } from "vitest";
import { applyAccepted } from "./applying";
import { decide, type Accepted, type Command, type Decision } from "./decide";
import { commandId, home, homeWith, jo, lineId, lineOn, now, positions, projectBy, sam } from "./fixtures";
import { serverTime, type ActivityId } from "./ids";
import { moveLimit, ownUndo } from "./pages";
import { byPosition, positionBetween, type Position } from "./position";
import type { CircleSnapshot, Line } from "./records";

const changedSince: Decision = { outcome: "refused", reason: "changedSince" };
const invalid: Decision = { outcome: "refused", reason: "invalid" };

const samsProject = projectBy(sam, 1, "Camping");
const at = (n: number) => positions[n] as Position;
const tent = lineOn(samsProject, 1, { words: "Tent" });
const food = lineOn(samsProject, 2, { kind: "heading", words: "Food" });
const bread = lineOn(samsProject, 3, { kind: "tick", words: "Bread", todo: jo.personId, done: { by: jo.personId, at: serverTime(Date.parse(now) - 60_000) } });
const milk = lineOn(samsProject, 4, { words: "Milk", listItem: true });
const kit = lineOn(samsProject, 5, { kind: "heading", words: "Kit" });
const stove = lineOn(samsProject, 6, { words: "Stove" });
const camping = (lines: Line[] = [tent, food, bread, milk, kit, stove], more: Partial<CircleSnapshot> = {}) => homeWith({ projects: [samsProject], lines, ...more });

const atEnd = (n = 1) => Array.from({ length: n }).reduce<Position[]>((made) => [...made, positionBetween(made.at(-1) ?? at(6), undefined)], []);
const between = (low: Position | undefined, high: Position, n = 1) => Array.from({ length: n }).reduce<Position[]>((made) => [...made, positionBetween(made.at(-1) ?? low, high)], []);

/** Moves these lines, each from the key it has in the fixture (unless `from` says otherwise), to `to`. */
const move = (lines: Line[], to: Position[], { id = commandId(1), from = lines.map((line) => line.position) } = {}): Command => ({
  type: "moveLines",
  id,
  circleId: home.id,
  projectId: samsProject.id,
  lines: lines.map((line, n) => ({ lineId: line.id, from: from[n] as Position, to: to[n] as Position })),
});
const accepted = (decision: Decision): Accepted => {
  if (decision.outcome !== "accepted") throw new Error(`expected accepted, got ${JSON.stringify(decision)}`);
  return decision;
};
const landed = (snapshot: CircleSnapshot, command: Command, by = sam.personId) => applyAccepted(snapshot, accepted(decide(command, by, snapshot, now)));
const wordsOf = (snapshot: CircleSnapshot) => snapshot.lines.filter((line) => line.removedAt === undefined && line.dropped === undefined).toSorted(byPosition).map((line) => line.words);
const takeBack = (activityId: ActivityId, id: ActivityId): Command => ({ type: "takeBack", id, circleId: home.id, activityId });
const addLine = (n: number, words: string, position: Position, id: ActivityId): Command => ({ type: "addLine", id, circleId: home.id, projectId: samsProject.id, lineId: lineId(n), words, kind: "plain", position });

describe("moving one line", () => {
  test("rewrites only its key, in one action naming it, and makes it the page's newest action", () => {
    const [to] = between(at(4), at(5));
    const decision = decide(move([tent], [to as Position]), sam.personId, camping(), now);

    expect(decision).toEqual({
      outcome: "accepted",
      changes: [
        { kind: "updateLine", projectId: samsProject.id, lineId: tent.id, before: { position: at(1) }, after: { position: to } },
        { kind: "updateProject", projectId: samsProject.id, lastActivityWas: samsProject.lastActivity, before: {}, after: {} },
      ],
      activity: { id: commandId(1), circleId: home.id, by: sam.personId, at: now, verb: "line.moved", projectId: samsProject.id, lineIds: [tent.id], before: {}, after: {}, moved: [{ from: at(1), to }] },
    });
  });

  test("keeps everything else: its kind, words, who added it, who it's for, and its tick (P19)", () => {
    const moved = landed(camping(), move([bread], atEnd()));

    expect(moved.lines.find((line) => line.id === bread.id)).toEqual({ ...bread, position: atEnd()[0] });
    expect(wordsOf(moved)).toEqual(["Tent", "Food", "Milk", "Kit", "Stove", "Bread"]);
  });

  test("lands between whatever is there now: a neighbour moved meanwhile doesn't refuse it", () => {
    const stoveFirst = landed(camping(), move([stove], between(undefined, at(1)), { id: commandId(2) }));

    expect(wordsOf(landed(stoveFirst, move([milk], between(at(5), at(6)))))).toEqual(["Stove", "Tent", "Food", "Bread", "Kit", "Milk"]);
  });

  test("anyone who can change the page may move anyone's line (decision 33)", () => {
    expect(decide(move([tent], atEnd()), jo.personId, camping(), now)).toMatchObject({ outcome: "accepted" });
  });
});

describe("moving a heading takes its section with it (D3)", () => {
  test("Food with Bread and Milk to the end of the page", () => {
    expect(wordsOf(landed(camping(), move([food, bread, milk], atEnd(3))))).toEqual(["Tent", "Kit", "Stove", "Food", "Bread", "Milk"]);
  });

  test("Kit with Stove to above Food: between sections", () => {
    expect(wordsOf(landed(camping(), move([kit, stove], between(at(1), at(2), 2))))).toEqual(["Tent", "Kit", "Stove", "Food", "Bread", "Milk"]);
  });

  test("its section is only what's on the page: a dropped line stays where it is", () => {
    const dropped = { ...bread, dropped: { by: jo.personId, at: now } };

    expect(decide(move([food, milk], atEnd(2)), sam.personId, camping([tent, food, dropped, milk, kit, stove]), now)).toMatchObject({ outcome: "accepted" });
  });

  test.each([
    ["into the middle of Kit's section, where it would take Stove", between(at(5), at(6), 3)],
    ["above the loose line at the top, where it would take Tent", between(undefined, at(1), 3)],
  ])("can't land %s", (_where, to) => {
    expect(decide(move([food, bread, milk], to), sam.personId, camping(), now)).toEqual(invalid);
  });

  test("a heading alone, the last on the page, can move to the end", () => {
    expect(decide(move([kit], atEnd()), sam.personId, camping([tent, food, bread, kit]), now)).toMatchObject({ outcome: "accepted" });
  });
});

describe("what can't be moved is invalid", () => {
  const drinks = lineOn(samsProject, 7, { kind: "heading", words: "Drinks", position: atEnd()[0] });
  test.each([
    ["two lines that aren't a section", () => move([tent, bread], atEnd(2))],
    ["a section not led by its heading", () => move([bread, milk, food], atEnd(3))],
    ["no lines", () => move([], [])],
    ["keys not in order", () => move([food, bread, milk], atEnd(3).toReversed())],
    ["a key of the wrong shape", () => move([tent], ["1a0" as Position])],
    ["a move to where it already is", () => move([tent], [at(1)])],
    ["a section whose new keys have another line between them", () => move([food, bread, milk], [...between(at(5), at(6), 2), atEnd()[0] as Position])],
    ["a section split by other sections, even with a heading after its last line", () => move([food, bread, milk], [between(at(4), at(5))[0] as Position, ...atEnd(3).slice(1)]), [drinks]],
  ])("%s", (_what, command, more: Line[] = []) => {
    expect(decide(command(), sam.personId, camping([tent, food, bread, milk, kit, stove, ...more]), now)).toEqual(invalid);
  });

  test(`more than ${moveLimit} lines: with the Project, the action and the Member check, that's all one transaction holds`, () => {
    const section = Array.from({ length: moveLimit }).reduce<Line[]>((made, _, n) => [...made, lineOn(samsProject, 10 + n, { position: positionBetween(made.at(-1)?.position ?? at(6), undefined) })], []);
    const withKit = (lines: Line[]) => [kit, ...lines];

    expect(decide(move(withKit(section), between(at(1), at(2), moveLimit + 1)), sam.personId, camping([tent, food, bread, milk, ...withKit(section)]), now)).toEqual(invalid);
    const fits = withKit(section.slice(1));
    expect(decide(move(fits, between(at(1), at(2), moveLimit)), sam.personId, camping([tent, food, bread, milk, ...fits]), now)).toMatchObject({ outcome: "accepted" });
  });
});

describe("someone else got there first: changedSince", () => {
  test("the line has moved since: its key isn't the one sent", () => {
    const jos = landed(camping(), move([tent], atEnd()), jo.personId);

    expect(decide(move([tent], between(at(4), at(5)), { id: commandId(2) }), sam.personId, jos, now)).toEqual(changedSince);
  });

  test.each([
    ["dropped", { dropped: { by: jo.personId, at: now } }],
    ["ended", { kind: "waitingOn", waitOn: "Dan", ended: { by: jo.personId, at: now } }],
    ["taken back", { removedAt: now }],
  ] as const)("the line was %s", (_what, fields) => {
    expect(decide(move([tent], atEnd()), sam.personId, camping([{ ...tent, ...fields }, food, bread, milk, kit, stove]), now)).toEqual(changedSince);
  });

  test("the line isn't on this page (erased overnight, or never there)", () => {
    expect(decide(move([tent], atEnd()), sam.personId, camping([food, bread, milk, kit, stove]), now)).toEqual(changedSince);
  });

  test.each([
    ["a line was added to it", [tent, food, bread, milk, lineOn(samsProject, 7, { words: "Eggs", position: between(at(4), at(5))[0] }), kit, stove]],
    ["a line was moved into it", [{ ...tent, position: between(at(3), at(4))[0] as Position }, food, bread, milk, kit, stove]],
  ])("the heading's section isn't what was sent: %s", (_what, lines) => {
    expect(decide(move([food, bread, milk], atEnd(3)), sam.personId, camping(lines), now)).toEqual(changedSince);
  });

  test.each([
    ["a page that isn't there", homeWith({ lines: [tent] })],
    ["a page whose making was taken back", homeWith({ projects: [{ ...samsProject, removedAt: now }], lines: [tent] })],
  ])("%s is notFound, like one never there", (_what, snapshot) => {
    expect(decide(move([tent], atEnd()), sam.personId, snapshot, now)).toEqual({ outcome: "refused", reason: "notFound" });
  });

  test("the page is archived", () => {
    expect(decide(move([tent], atEnd()), sam.personId, homeWith({ projects: [{ ...samsProject, archived: { by: jo.personId, at: now } }], lines: [tent, food] }), now)).toEqual(changedSince);
  });
});

describe("taking back a move (Undo, D5 and D7)", () => {
  const moving = move([food, bread, milk], atEnd(3), { id: commandId(2) });
  const moved = landed(camping(), moving);

  test("puts every key of the section back, in one step", () => {
    const undone = landed(moved, takeBack(commandId(2), commandId(3)), jo.personId);

    expect(undone.lines).toEqual(camping().lines);
    expect(undone.activity.at(-1)).toMatchObject({ verb: "takenBack", undoes: commandId(2), lineIds: [food.id, bread.id, milk.id], moved: [0, 1, 2].map((n) => ({ from: atEnd(3)[n], to: [food, bread, milk][n]?.position })) });
  });

  test("is changedSince once any of its lines has moved again", () => {
    const again = landed(moved, move([milk], between(undefined, at(1)), { id: commandId(3), from: [atEnd(3)[2] as Position] }), jo.personId);

    expect(decide(takeBack(commandId(2), commandId(4)), sam.personId, again, now)).toEqual(changedSince);
  });

  test("can be redone, which moves it all again", () => {
    const undone = landed(moved, takeBack(commandId(2), commandId(3)));

    expect(wordsOf(landed(undone, takeBack(commandId(3), commandId(4))))).toEqual(wordsOf(moved));
  });

  test("ignores a line dropped since: the rest of the section goes back", () => {
    const dropped = landed(moved, { type: "dropLine", id: commandId(3), circleId: home.id, projectId: samsProject.id, lineId: bread.id }, jo.personId);

    expect(wordsOf(landed(dropped, takeBack(commandId(2), commandId(4))))).toEqual(["Tent", "Food", "Milk", "Kit", "Stove"]);
  });

  describe("of a heading keeps D3: its section must be the same, and it must land between sections", () => {
    const kitUp = landed(camping(), move([kit, stove], between(at(1), at(2), 2), { id: commandId(2) }));

    test("Jo adds Eggs at the end of Food, after the move: Sam's Undo would put Eggs under Kit, so it's changedSince", () => {
      const eggs = landed(kitUp, addLine(7, "Eggs", atEnd()[0] as Position, commandId(3)), jo.personId);

      expect(decide(takeBack(commandId(2), commandId(4)), sam.personId, eggs, now)).toEqual(changedSince);
    });

    test("a line added under Kit after the move would be left behind, so it's changedSince", () => {
      const [, stoveNow] = between(at(1), at(2), 2);
      const gas = landed(kitUp, addLine(7, "Gas", between(stoveNow as Position, at(2))[0] as Position, commandId(3)), jo.personId);

      expect(decide(takeBack(commandId(2), commandId(4)), sam.personId, gas, now)).toEqual(changedSince);
    });

    test("Redo too: a line added under Kit after the Undo is changedSince", () => {
      const undone = landed(kitUp, takeBack(commandId(2), commandId(3)));
      const gas = landed(undone, addLine(7, "Gas", atEnd()[0] as Position, commandId(4)), jo.personId);

      expect(decide(takeBack(commandId(3), commandId(5)), sam.personId, gas, now)).toEqual(changedSince);
    });
  });

  test("is changedSince on an archived page", () => {
    const archived = { ...moved, projects: moved.projects.map((project) => ({ ...project, archived: { by: jo.personId, at: now } })) };

    expect(decide(takeBack(commandId(2), commandId(3)), sam.personId, archived, now)).toEqual(changedSince);
  });

});

describe("a move doesn't make a line changed (D6)", () => {
  test("the chaser's own Undo on the line stays after someone moves it", () => {
    const waiting = lineOn(samsProject, 1, { kind: "waitingOn", words: "about the tent", waitOn: "Dan", since: "2026-12-10" as never });
    const chased = landed(camping([waiting, food, bread]), { type: "chase", id: commandId(2), circleId: home.id, projectId: samsProject.id, lineId: waiting.id });
    const moved = landed(chased, move([waiting], [positionBetween(bread.position, undefined)], { id: commandId(3) }), jo.personId);
    const pageActions = moved.activity.filter((action) => "projectId" in action);

    expect(ownUndo(moved.lines[0] as Line, pageActions as never, sam.personId, "2026-12-15" as never, home.timeZone)).toBe(commandId(2));
  });

  test("the author can still undo adding a line someone has moved", () => {
    const added = landed(camping(), addLine(7, "Eggs", atEnd()[0] as Position, commandId(2)));
    const moved = landed(added, move([lineOn(samsProject, 7, { position: atEnd()[0] as Position })], between(undefined, at(1)), { id: commandId(3) }), jo.personId);

    expect(decide(takeBack(commandId(2), commandId(4)), sam.personId, moved, now)).toMatchObject({ outcome: "accepted" });
  });
});

test("sending a move again is answered as done, writing nothing", () => {
  const moving = move([tent], atEnd());
  const moved = landed(camping(), moving);

  expect(decide(moving, sam.personId, moved, now)).toEqual({ outcome: "accepted", changes: [], activity: moved.activity.at(-1) });
});
