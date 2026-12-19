// The nightly clean-up's plan (MODEL §7): a line dropped or ended over an hour ago is erased with its history and
// any Idea copy. The lines and actions here are made by the real commands, as the app stores them.
import { describe, expect, test } from "vitest";
import { applyAccepted } from "./applying";
import { decide, type Command } from "./decide";
import { commandId, home, homeWith, ideaBy, jo, lineId, minutes, nowMs, positions, projectBy, sam } from "./fixtures";
import { serverTime, type ActivityId } from "./ids";
import { positionBetween } from "./position";
import type { CircleSnapshot, Idea, Line, PageActivity } from "./records";
import { erasuresFor } from "./sweeping";

const tyres = projectBy(sam, 1, "Winter tyres");
const start = nowMs - 3 * 60 * minutes;
let made = 0;

/** Sends `command` as Sam `at` ms, and stores what it does, as the server would. */
function did(snapshot: CircleSnapshot, command: (id: ActivityId) => Command, at = start): CircleSnapshot {
  const decision = decide(command(commandId((made += 1), at)), sam.personId, snapshot, serverTime(at));
  if (decision.outcome !== "accepted") throw new Error(`expected accepted, got ${JSON.stringify(decision)}`);
  return applyAccepted(snapshot, decision);
}
const place = (n: number) => positionBetween(positions[n], undefined);
/** The newest action stored. */
const newest = (snapshot: CircleSnapshot): ActivityId => {
  const action = snapshot.activity.at(-1);
  if (action === undefined) throw new Error("no action stored");
  return action.id;
};
const onTyres = { circleId: home.id, projectId: tyres.id };
const add = (n: number, words: string, kind: Line["kind"] = "tick", more = {}) => (id: ActivityId): Command =>
  ({ type: "addLine", id, ...onTyres, lineId: lineId(n), words, kind, position: place(n), ...more });
const paste = (...ns: number[]) => (id: ActivityId): Command =>
  ({ type: "addLines", id, ...onTyres, lines: ns.map((n) => ({ lineId: lineId(n), words: `Pasted ${n}`, kind: "plain" as const, position: place(n) })) });
const on = (type: "tickLine" | "dropLine" | "stopWaiting", n: number) => (id: ActivityId): Command => ({ type, id, ...onTyres, lineId: lineId(n) });
const takeBack = (activityId: ActivityId) => (id: ActivityId): Command => ({ type: "takeBack", id, circleId: home.id, activityId });

const page = () => homeWith({ projects: [tyres] });
const naming = (snapshot: CircleSnapshot, n: number) =>
  snapshot.activity.filter((action) => "projectId" in action && (action.lineId === lineId(n) || action.lineIds?.includes(lineId(n)))).map((action) => action.id);
const runAt = (ms: number) => serverTime(ms);
const now = runAt(nowMs);

describe("which lines the clean-up erases", () => {
  test("a line dropped over an hour ago, with every action naming it; the other line and the Project's own action stay", () => {
    let stored = did(page(), add(1, "Check the tyres"));
    stored = did(stored, add(2, "Spare wheel"));
    stored = did(stored, on("tickLine", 1));
    stored = did(stored, on("dropLine", 1));

    expect(erasuresFor(stored, now)).toEqual([
      { line: { projectId: tyres.id, lineId: lineId(1), dropped: stored.lines[0]?.dropped }, unname: [], ideas: [], actions: naming(stored, 1) },
    ]);
    expect(naming(stored, 1)).toHaveLength(3);
  });

  test("a Waiting on ended by Still waiting? No over an hour ago, likewise", () => {
    let stored = did(page(), add(1, "about the quote", "waitingOn", { waitOn: "Dan" }));
    stored = did(stored, on("stopWaiting", 1));

    expect(erasuresFor(stored, now)).toEqual([
      { line: { projectId: tyres.id, lineId: lineId(1), ended: stored.lines[0]?.ended }, unname: [], ideas: [], actions: naming(stored, 1) },
    ]);
  });

  test("not yet within the hour, so an Undo of the Drop can't race the clean-up; from an hour on, it's erased", () => {
    const hour = 60 * minutes;
    const dropAt = nowMs - hour;
    let stored = did(page(), add(1, "Check the tyres"));
    stored = did(stored, on("dropLine", 1), dropAt);

    expect(erasuresFor(stored, runAt(dropAt + hour - 1))).toEqual([]);
    expect(erasuresFor(stored, runAt(dropAt + hour))).toHaveLength(1);
  });

  test("an open line, a done one, one taken back and one brought back after a Drop are all left alone", () => {
    let stored = did(page(), add(1, "Open"));
    stored = did(stored, add(2, "Done"));
    stored = did(stored, on("tickLine", 2));
    stored = did(stored, add(3, "Taken back"));
    stored = did(stored, takeBack(newest(stored)));
    stored = did(stored, add(4, "Brought back"));
    stored = did(stored, on("dropLine", 4));
    stored = did(stored, takeBack(newest(stored)));

    expect(erasuresFor(stored, now)).toEqual([]);
  });
});

describe("a paste keeps its other lines", () => {
  test("one dropped line of a paste is taken out of the paste's action, at its place, and the paste's Undo keeps the rest", () => {
    let stored = did(page(), paste(1, 2, 3));
    const pasted = stored.activity[0]?.id;
    stored = did(stored, on("dropLine", 2));
    const drop = newest(stored);

    expect(erasuresFor(stored, now)).toEqual([
      { line: { projectId: tyres.id, lineId: lineId(2), dropped: stored.lines[1]?.dropped }, unname: [{ activityId: pasted, lineId: lineId(2), index: 1 }], ideas: [], actions: [drop] },
    ]);
  });

  test("several: each is planned as if those before it were written, and the paste's action goes with its last line", () => {
    let stored = did(page(), paste(1, 2, 3));
    const pasted = stored.activity[0]?.id;
    for (const n of [3, 1, 2]) stored = did(stored, on("dropLine", n));

    expect(erasuresFor(stored, now).map(({ line, unname, actions }) => [line?.lineId, unname, pasted !== undefined && actions.includes(pasted)])).toEqual([
      [lineId(1), [{ activityId: pasted, lineId: lineId(1), index: 0 }], false],
      [lineId(2), [{ activityId: pasted, lineId: lineId(2), index: 0 }], false],
      [lineId(3), [], true],
    ]);
  });
});

describe("a moved section keeps its other lines (ADR 0007)", () => {
  test("one dropped line of a moved section is taken out of the move's action with its keys, so the move's Undo keeps the rest", () => {
    let stored = did(page(), paste(1, 2, 3));
    const move = (id: ActivityId): Command => ({ type: "moveLines", id, ...onTyres, lines: [1, 2, 3].map((n) => ({ lineId: lineId(n), from: place(n), to: place(n + 10) })) });
    stored = did({ ...stored, lines: stored.lines.map((line) => (line.id === lineId(1) ? { ...line, kind: "heading" as const } : line)) }, move);
    const moved = newest(stored);
    stored = did(stored, on("dropLine", 2));

    expect(erasuresFor(stored, now)[0]?.unname).toEqual([
      { activityId: stored.activity[0]?.id, lineId: lineId(2), index: 1 },
      { activityId: moved, lineId: lineId(2), index: 1, moved: true },
    ]);
  });
});

describe("what a stopped run left behind (the orphan pass)", () => {
  test("actions naming a line that's no longer stored are erased, or the line taken out of a paste's", () => {
    let stored = did(page(), paste(1, 2));
    stored = did(stored, add(3, "Spare wheel"));
    stored = did(stored, on("tickLine", 3));
    const pasted = stored.activity[0]?.id;
    const gone = { ...stored, lines: stored.lines.filter((line) => line.id === lineId(2)) };

    expect(erasuresFor(gone, now)).toEqual([
      { unname: [{ activityId: pasted, lineId: lineId(1), index: 0 }], ideas: [], actions: [] },
      { unname: [], ideas: [], actions: naming(stored, 3) },
    ]);
  });

  test("a line and its add written after the actions were read can't be taken for an orphan: lines are read after", () => {
    const stored = did(page(), add(1, "Spare wheel"));
    expect(erasuresFor({ ...stored, activity: [] }, now)).toEqual([]);
  });
});

describe("the hidden copy of an Idea's words (Scott, 18 Dec: erase it too)", () => {
  // Add to a Project (removed 16 Dec) made a line from an Idea and set the Idea to "added", keeping its words hidden
  // for the add's Undo. An older app's action, as stored.
  const added = (state: Idea["state"]) => {
    const idea = { ...ideaBy(sam, 7), state };
    const line: Line = { id: lineId(1), projectId: tyres.id, circleId: home.id, createdBy: sam.personId, createdAt: serverTime(start), kind: "plain", words: idea.text, position: place(1), earlier: [], dropped: { by: jo.personId, at: serverTime(start) } };
    const action: PageActivity = { id: commandId(1, start), circleId: home.id, by: sam.personId, at: serverTime(start), verb: "line.added", projectId: tyres.id, lineId: line.id, after: {}, idea: { id: idea.id, before: { state: "unsorted" }, after: { state: "added" } } };
    return homeWith({ projects: [tyres], lines: [line], activity: [action], ideas: [idea] });
  };

  test("an Idea still 'added' whose line is erased is erased with it", () => {
    expect(erasuresFor(added("added"), now)[0]?.ideas).toEqual([ideaBy(sam, 7).id]);
  });

  test("one its author has back in their Ideas (the add was undone) is theirs again, and stays", () => {
    expect(erasuresFor(added("unsorted"), now)[0]?.ideas).toEqual([]);
  });
});

test("an older app's records read the same: the old Drop, as stored before this change, is erased (ENGINEERING §8a)", () => {
  const old: Line = { id: lineId(1), projectId: tyres.id, circleId: home.id, createdBy: sam.personId, createdAt: serverTime(start), kind: "tick", words: "Old crackers", position: place(1), earlier: [], done: { by: sam.personId, at: serverTime(start) }, dropped: { by: jo.personId, at: serverTime(start) } };
  const dropped: PageActivity = { id: commandId(1, start), circleId: home.id, by: jo.personId, at: serverTime(start), verb: "line.dropped", projectId: tyres.id, lineId: old.id, before: {}, after: { dropped: { by: jo.personId, at: serverTime(start) } } };
  expect(erasuresFor(homeWith({ projects: [tyres], lines: [old], activity: [dropped] }), now)).toEqual([
    { line: { projectId: tyres.id, lineId: old.id, dropped: old.dropped }, unname: [], ideas: [], actions: [dropped.id] },
  ]);
});

test("lines and actions on other pages are planned alike, and nothing else is touched", () => {
  const gate = projectBy(jo, 2, "Gate");
  let stored = did(homeWith({ projects: [tyres, gate] }), add(1, "Check the tyres"));
  stored = did(stored, (id) => ({ type: "addLine", id, circleId: home.id, projectId: gate.id, lineId: lineId(2), words: "Hinges", kind: "plain", position: place(1) }));
  stored = did(stored, (id) => ({ type: "dropLine", id, circleId: home.id, projectId: gate.id, lineId: lineId(2) }));
  expect(erasuresFor(stored, now).map((erasure) => erasure.line?.projectId)).toEqual([gate.id]);
  expect(naming(stored, 1)).toHaveLength(1);
});
