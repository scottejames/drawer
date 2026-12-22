// Slice 3a's actions on a line (rounds/slice-3-proposal.md): a date changed in the menu, I chased them and Still
// waiting? No, each with Undo; "was 12 Jan" from the activity, never the words; and the menu's Undo, including the
// author's own Add (line-model reset, R4). `now` is 10:00 UTC on Tue 15 Dec 2026.
import { describe, expect, test } from "vitest";
import { applyAccepted } from "./applying";
import type { LocalDate } from "./dates";
import { decide, type Accepted, type Command, type Decision } from "./decide";
import { commandId, home, homeWith, jo, lineId, lineOn, now, nowMs, projectBy, sam } from "./fixtures";
import { serverTime, timeOf, type ActivityId, type PersonId } from "./ids";
import { menuUndo } from "./menu-undo";
import { fieldWas, ownUndo } from "./pages";
import { positionBetween } from "./position";
import type { CircleSnapshot, Line, PageActivity } from "./records";

const samsProject = projectBy(sam, 1, "Dentist");
const page = (lines: Line[], more: Partial<CircleSnapshot> = {}) => homeWith({ projects: [samsProject], lines, ...more });
const day = (date: string) => date as LocalDate;
const notFound: Decision = { outcome: "refused", reason: "notFound" };
const changedSince: Decision = { outcome: "refused", reason: "changedSince" };
const accepted = (decision: Decision): Accepted => {
  if (decision.outcome !== "accepted") throw new Error(`expected accepted, got ${JSON.stringify(decision)}`);
  return decision;
};
const landed = (snapshot: CircleSnapshot, command: Command, by = sam.personId, at = now) => applyAccepted(snapshot, accepted(decide(command, by, snapshot, at)));
const lineIn = (snapshot: CircleSnapshot, n = 1) => snapshot.lines.find((line) => line.id === lineId(n));
const pageActions = (snapshot: CircleSnapshot) => snapshot.activity.filter((action): action is PageActivity => "projectId" in action);
const takeBack = (activityId: ActivityId, id: ActivityId): Command => ({ type: "takeBack", id, circleId: home.id, activityId });
const on = { circleId: home.id, projectId: samsProject.id, lineId: lineId(1) };

const dentist = lineOn(samsProject, 1, { kind: "date", words: "Dentist, Oakfield", date: day("2027-01-02") });
const waiting = lineOn(samsProject, 1, { kind: "waitingOn", words: "about the quote", waitOn: "Dan", since: day("2026-12-10") });
/** The Dentist's date changed in the menu, its words as they are. */
const changeDate = (date: string, id = commandId(2)): Command => ({ type: "changeLine", id, ...on, words: dentist.words, date: day(date) });

describe("'was 12 Jan' comes from the activity, until the end of the next day (Scott, 16 Dec)", () => {
  // The Dentist on Sat 2 Jan changed to 9 Jan on 30 Dec.
  const at = Date.UTC(2026, 11, 30, 18, 0);
  const moved = landed(page([dentist]), changeDate("2027-01-09", commandId(2, at)), sam.personId, serverTime(at));
  const actions = pageActions(moved);

  test.each([
    ["2026-12-30", "2027-01-02"],
    ["2026-12-31", "2027-01-02"],
    ["2027-01-01", undefined],
  ])("on %s it says was %s", (today, was) => {
    expect(fieldWas("date", lineIn(moved) as Line, actions, day(today), home.timeZone)).toBe(was);
  });

  test("never after an Undo, nor for a line whose date was never changed", () => {
    const undone = landed(moved, takeBack(commandId(2, at), commandId(3, at)), sam.personId, serverTime(at));
    expect(fieldWas("date", lineIn(undone) as Line, pageActions(undone), day("2026-12-30"), home.timeZone)).toBeUndefined();
    expect(fieldWas("date", dentist, [], day("2026-12-30"), home.timeZone)).toBeUndefined();
  });

  const edited = (line: Line, words: string, date: LocalDate | undefined) => landed(page([line]), { type: "changeLine", id: commandId(2, at), ...on, words, ...(date && { date }) }, sam.personId, serverTime(at));

  test("a change of the words that keeps the date, or a date added to a Tick, says no 'was'", () => {
    const plainTick = lineOn(samsProject, 1, { kind: "tick", words: "Book a van" });
    for (const snapshot of [edited(dentist, "Dentist check-up, Oakfield", day("2027-01-02")), edited(plainTick, "Book a van", day("2027-01-09"))]) {
      const its = pageActions(snapshot);
      expect(fieldWas("date", lineIn(snapshot) as Line, its, day("2026-12-30"), home.timeZone)).toBeUndefined();
    }
  });

  test("the date and the words changed in one Save says 'was' (#26)", () => {
    const both = edited(dentist, "Dentist check-up, Oakfield", day("2027-01-09"));
    expect(fieldWas("date", lineIn(both) as Line, pageActions(both), day("2026-12-30"), home.timeZone)).toBe("2027-01-02");
  });

  describe("a Tick's date and who it's for, changed or removed in the menu (#101)", () => {
    const van = lineOn(samsProject, 1, { kind: "tick", words: "Book a van", date: day("2027-01-09"), todo: jo.personId });
    const saved = (fields: { date?: LocalDate; todo?: PersonId }, words = van.words) => landed(page([van]), { type: "changeLine", id: commandId(2, at), ...on, words, ...fields }, sam.personId, serverTime(at));
    const was = (snapshot: CircleSnapshot, today = "2026-12-31") => (["date", "todo"] as const).map((field) => fieldWas(field, lineIn(snapshot) as Line, pageActions(snapshot), day(today), home.timeZone));
    const date = day("2027-01-09");

    test.each([
      ["the date removed", { todo: jo.personId }, ["2027-01-09", undefined]],
      ["For removed", { date }, [undefined, jo.personId]],
      ["For changed to Sam", { date, todo: sam.personId }, [undefined, jo.personId]],
      ["both removed in one Save", {}, ["2027-01-09", jo.personId]],
    ])("%s says what it was, until the end of the next day", (_what, fields, expected) => {
      expect(was(saved(fields))).toEqual(expected);
      expect(was(saved(fields), "2027-01-01")).toEqual([undefined, undefined]);
    });

    test("a later Save of the words leaves 'was' as it is; an Undo ends it, and its Redo brings it back", () => {
      const removed = saved({});
      const reworded = landed(removed, { type: "changeLine", id: commandId(3, at + 1), ...on, words: "Book the van", lastChange: commandId(2, at) }, jo.personId, serverTime(at + 1));
      expect(was(reworded)).toEqual(["2027-01-09", jo.personId]);
      const undone = landed(removed, takeBack(commandId(2, at), commandId(3, at + 1)), sam.personId, serverTime(at + 1));
      expect(was(undone)).toEqual([undefined, undefined]);
      expect(was(landed(undone, takeBack(commandId(3, at + 1), commandId(4, at + 2)), sam.personId, serverTime(at + 2)))).toEqual(["2027-01-09", jo.personId]);
    });
  });

  // #89 (Scott, 17 Dec): a Redo moves the date again, so it says "was" as the change did, from the Redo's day.
  const later = Date.UTC(2026, 11, 31, 18, 0);
  const redoneBy = (changed: CircleSnapshot, by = sam.personId) => {
    const undone = landed(changed, takeBack(commandId(2, at), commandId(3, at)), sam.personId, serverTime(at));
    return landed(undone, takeBack(commandId(3, at), commandId(4, later)), by, serverTime(later));
  };

  test("after Undo then Redo of a change of date, 'was' shows again until the end of the day after the Redo; an Undo of the Redo ends it", () => {
    const redone = redoneBy(moved);
    const was = (snapshot: CircleSnapshot, today: string) => fieldWas("date", lineIn(snapshot) as Line, pageActions(snapshot), day(today), home.timeZone);
    expect(was(redone, "2026-12-31")).toBe("2027-01-02");
    expect(was(redone, "2027-01-01")).toBe("2027-01-02");
    expect(was(redone, "2027-01-02")).toBeUndefined();
    const undoneAgain = landed(redone, takeBack(commandId(4, later), commandId(5, later)), sam.personId, serverTime(later));
    expect(was(undoneAgain, "2026-12-31")).toBeUndefined();
    // And a second Redo says "was" once more.
    const redoneAgain = landed(undoneAgain, takeBack(commandId(5, later), commandId(6, later)), sam.personId, serverTime(later));
    expect(was(redoneAgain, "2026-12-31")).toBe("2027-01-02");
  });

  test("after Undo then Redo of a change of date, the line's Undo is back, for whoever did the Redo", () => {
    const undo = (snapshot: CircleSnapshot, reader = sam.personId, today = "2027-01-01") => ownUndo(lineIn(snapshot) as Line, pageActions(snapshot), reader, day(today), home.timeZone);
    const redone = redoneBy(moved);
    expect(undo(redone)).toBe(commandId(4, later));
    expect(undo(redone, sam.personId, "2027-01-02")).toBeUndefined();
    expect(undo(redone, jo.personId)).toBeUndefined();
    const redoneByJo = redoneBy(moved, jo.personId);
    expect(undo(redoneByJo, jo.personId)).toBe(commandId(4, later));
    expect(undo(redoneByJo)).toBeUndefined();
  });

  test("the day of the change is London's: changed at 00:30 on Sun 31 Oct 2027 (23:30 UTC the day before), shown all of 1 Nov", () => {
    const late = Date.UTC(2027, 9, 30, 23, 30);
    const autumn = lineOn(samsProject, 1, { kind: "date", words: "Dentist", date: day("2027-11-05") });
    const changed = landed(homeWith({ projects: [samsProject], lines: [autumn] }), { type: "changeLine", id: commandId(2, late), ...on, words: "Dentist", date: day("2027-11-12") }, sam.personId, serverTime(late));
    const all = pageActions(changed);
    expect(fieldWas("date", lineIn(changed) as Line, all, day("2027-11-01"), home.timeZone)).toBe("2027-11-05");
    expect(fieldWas("date", lineIn(changed) as Line, all, day("2027-11-02"), home.timeZone)).toBeUndefined();
  });
});

describe("the Undo on the line, only for whoever chased or Saved in the menu (#101), for as long as 'was' shows", () => {
  const at = Date.UTC(2026, 11, 30, 18, 0);
  const chased = landed(page([waiting]), { type: "chase", id: commandId(2, at), ...on }, sam.personId, serverTime(at));
  const moved = landed(page([dentist]), changeDate("2027-01-09", commandId(2, at)), sam.personId, serverTime(at));

  const saved = (line: Line, fields: Partial<Extract<Command, { type: "changeLine" }>>) => landed(page([line]), { type: "changeLine", id: commandId(2, at), ...on, words: line.words, ...fields }, sam.personId, serverTime(at));
  const van = lineOn(samsProject, 1, { kind: "tick", words: "Book a van", date: day("2027-01-09"), todo: jo.personId });

  test.each([
    ["a chase", chased],
    ["a change of date", moved],
    ["a change of words", saved(dentist, { words: "Dentist, Oakfield Rd", date: day("2027-01-02") })],
  ])("%s: Sam's, that day and the next; never Jo's; gone the day after", (_what, snapshot) => {
    const undo = (reader = sam.personId, today = "2026-12-31") => ownUndo(lineIn(snapshot) as Line, pageActions(snapshot), reader, day(today), home.timeZone);
    expect(undo(sam.personId, "2026-12-30")).toBe(commandId(2, at));
    expect(undo()).toBe(commandId(2, at));
    expect(undo(sam.personId, "2027-01-01")).toBeUndefined();
    expect(undo(jo.personId)).toBeUndefined();
  });

  test("a Save's stays past someone's move, goes with someone else's change since, and is back after Undo then Redo (#101)", () => {
    const undo = (snapshot: CircleSnapshot) => ownUndo(lineIn(snapshot) as Line, pageActions(snapshot), sam.personId, day("2026-12-31"), home.timeZone);
    const reworded = saved(van, { words: "Book the van", todo: van.todo, date: van.date });
    const step = (snapshot: CircleSnapshot, command: Command, by = sam.personId) => landed(snapshot, command, by, serverTime(timeOf(command.id)));
    const from = van.position;
    const movedByJo = step(reworded, { type: "moveLines", id: commandId(3, at + 1), circleId: home.id, projectId: samsProject.id, lines: [{ lineId: van.id, from, to: positionBetween(from, undefined) }] }, jo.personId);
    expect(undo(movedByJo)).toBe(commandId(2, at));
    expect(undo(step(reworded, { type: "tickLine", id: commandId(3, at + 1), ...on }, jo.personId))).toBeUndefined();
    const undone = step(reworded, takeBack(commandId(2, at), commandId(3, at + 1)));
    expect(undo(undone)).toBeUndefined();
    expect(undo(step(undone, takeBack(commandId(3, at + 1), commandId(4, at + 2))))).toBe(commandId(4, at + 2));
  });

  test("not once something newer happened on the line, nor for a tick", () => {
    const undone = landed(chased, takeBack(commandId(2, at), commandId(3, at)), sam.personId, serverTime(at));
    expect(ownUndo(lineIn(undone) as Line, pageActions(undone), sam.personId, day("2026-12-30"), home.timeZone)).toBeUndefined();
    const tick = lineOn(samsProject, 1, { kind: "tick", words: "Ring" });
    const ticked = landed(page([tick]), { type: "tickLine", id: commandId(2, at), ...on }, sam.personId, serverTime(at));
    expect(ownUndo(lineIn(ticked) as Line, pageActions(ticked), sam.personId, day("2026-12-30"), home.timeZone)).toBeUndefined();
  });
});

describe("the Undo in the line's menu, for anyone: the newest change or chase that can still be taken back", () => {
  const at = Date.UTC(2026, 11, 16, 9, 0);
  const step = (snapshot: CircleSnapshot, command: Command, n: number, by = sam.personId) => landed(snapshot, { ...command, id: commandId(n, at + n) } as Command, by, serverTime(at + n));
  const offered = (snapshot: CircleSnapshot, by = jo.personId) => menuUndo(by, lineIn(snapshot) as Line, snapshot, { id: commandId(50, at + 50), now: serverTime(at + 50) })?.id;
  const chased = step(page([waiting]), { type: "chase", id: commandId(0), ...on }, 1);

  test("Sam's chase, for Jo too", () => {
    expect(offered(chased)).toBe(commandId(1, at + 1));
  });

  test("still Sam's chase once he has ended the wait and undone that (household check, 16 Dec)", () => {
    const ended = step(chased, { type: "stopWaiting", id: commandId(0), ...on }, 2);
    const undone = step(ended, takeBack(commandId(2, at + 2), commandId(0)), 3);
    expect(offered(undone)).toBe(commandId(1, at + 1));
  });

  test("past a newer change that can't be undone: Jo's words, already taken back, leave Sam's chase", () => {
    const reworded = step(chased, { type: "changeLine", id: commandId(0), ...on, words: "about the new quote", waitOn: "Dan" }, 2, jo.personId);
    const undone = step(reworded, takeBack(commandId(2, at + 2), commandId(0)), 3);
    expect(offered(undone, sam.personId)).toBe(commandId(1, at + 1));
  });

  test("nothing once the chase is undone, and nothing on a line never changed", () => {
    const undone = step(chased, takeBack(commandId(1, at + 1), commandId(0)), 2);
    expect(offered(undone)).toBeUndefined();
    expect(offered(page([waiting]))).toBeUndefined();
  });

  test("the newest of them: a change of date after an older change of words", () => {
    const reworded = step(page([dentist]), { type: "changeLine", id: commandId(0), ...on, words: "Dentist, Oakfield High St", date: day("2027-01-02") }, 1);
    const moved = step(reworded, { type: "changeLine", id: commandId(0), ...on, words: "Dentist, Oakfield High St", date: day("2027-01-09"), lastChange: commandId(1, at + 1) }, 2);
    expect(offered(moved)).toBe(commandId(2, at + 2));
  });

  // R4 (#95): the kind never changes, so the author of a line typed wrong can take back their own Add, with no trace.
  describe("the author's own Add", () => {
    const adding: Command = { type: "addLine", id: commandId(0), circleId: home.id, projectId: samsProject.id, lineId: lineId(1), words: "Milk", kind: "date", date: day("2027-01-12"), position: dentist.position };
    const added = step(page([]), adding, 1);

    test("is offered to whoever added it, and its Undo removes the line", () => {
      expect(offered(added, sam.personId)).toBe(commandId(1, at + 1));
      const undone = step(added, takeBack(commandId(1, at + 1), commandId(0)), 2);
      expect(lineIn(undone)?.removedAt).toBeDefined();
    });

    test("isn't offered to anyone else: they Drop it", () => {
      expect(offered(added, jo.personId)).toBeUndefined();
    });

    test("isn't offered once the line has been ticked or dropped since: it's no longer as added", () => {
      const tick = step(page([]), { ...adding, kind: "tick", date: undefined }, 1);
      expect(offered(step(tick, { type: "tickLine", id: commandId(0), ...on }, 2, jo.personId), sam.personId)).toBeUndefined();
      expect(offered(step(added, { type: "dropLine", id: commandId(0), ...on }, 2, jo.personId), sam.personId)).toBeUndefined();
    });

    test("a change made since comes first; once there's been one, even undone, the Add can't be taken back", () => {
      const changed = step(added, { type: "changeLine", id: commandId(0), ...on, words: "Oat milk", date: day("2027-01-12") }, 2);
      expect(offered(changed, sam.personId)).toBe(commandId(2, at + 2));
      const undone = step(changed, takeBack(commandId(2, at + 2), commandId(0)), 3);
      // The change's Undo replaced the words again, so the line isn't as added (decision 31): Drop is the way out.
      expect(offered(undone, sam.personId)).toBeUndefined();
    });

    test.each([
      ["ticked, then unticked", [{ type: "tickLine" }, { type: "untickLine" }]],
      ["chased", [{ type: "chase" }]],
      ["chased, then the chase undone", [{ type: "chase" }, "undo"]],
      ["ended (Still waiting? No)", [{ type: "stopWaiting" }]],
      ["ended, then brought back", [{ type: "stopWaiting" }, "undo"]],
    ] as const)("isn't offered, and its Undo is changedSince, once the line has been %s", (_what, actions) => {
      const kind = actions.some((each) => each !== "undo" && each.type.includes("tick")) ? "tick" : "waitingOn";
      let snapshot = step(page([]), { ...adding, kind, date: undefined, ...(kind === "waitingOn" && { waitOn: "Dan" }) }, 1);
      actions.forEach((action, n) => {
        const command = action === "undo" ? takeBack(commandId(n + 1, at + n + 1), commandId(0)) : ({ ...action, id: commandId(0), ...on } as Command);
        snapshot = step(snapshot, command, n + 2, jo.personId);
      });
      expect(offered(snapshot, sam.personId)).not.toBe(commandId(1, at + 1));
      expect(decide(takeBack(commandId(1, at + 1), commandId(9, at + 9)), sam.personId, snapshot, serverTime(at + 9))).toEqual(changedSince);
    });
    // The server took both in the same millisecond, and the add's id sorts after the change's, so it looks newest.
    test.each([
      ["its words changed", { words: "Oat milk", earlier: [{ words: "Milk", activityId: commandId(1) }] }],
      ["ticked", { done: { by: jo.personId, at: now } }],
      ["dropped", { dropped: { by: jo.personId, at: now } }],
      ["chased", { chased: day("2026-12-15") }],
      ["ended", { ended: { by: jo.personId, at: now } }],
    ])("its Undo is changedSince once the line was %s at the same moment as the add", (_what, fields) => {
      const line = lineOn(samsProject, 1, { kind: "waitingOn", words: "Milk", waitOn: "Dan", since: day("2026-12-15"), ...fields });
      const addId = commandId(9);
      const add: PageActivity = { id: addId, circleId: home.id, by: sam.personId, at: now, verb: "line.added", projectId: samsProject.id, lineId: line.id, after: { kind: "waitingOn", since: day("2026-12-15") } };
      const since: PageActivity = { id: commandId(1), circleId: home.id, by: jo.personId, at: now, verb: "line.changed", projectId: samsProject.id, lineId: line.id, before: {}, after: {} };
      const snapshot = page([line], { activity: [add, since] });
      expect(decide(takeBack(addId, commandId(10)), sam.personId, snapshot, now)).toEqual(changedSince);
    });
  });

  describe("the author's own paste: 'Undo adding these 2 lines' from any of its lines' menus", () => {
    const pasting: Command = {
      type: "addLines",
      id: commandId(0),
      circleId: home.id,
      projectId: samsProject.id,
      lines: [
        { lineId: lineId(1), words: "Milk", kind: "plain", position: dentist.position },
        { lineId: lineId(2), words: "Ring the vet", kind: "tick", position: dentist.position },
      ],
    };
    const pasted = step(page([]), pasting, 1);
    const offeredOn = (snapshot: CircleSnapshot, n: number, by = sam.personId) => menuUndo(by, lineIn(snapshot, n) as Line, snapshot, { id: commandId(50, at + 50), now: serverTime(at + 50) })?.id;

    test("is offered on each of its lines to whoever pasted it, and its Undo removes them all", () => {
      expect([offeredOn(pasted, 1), offeredOn(pasted, 2)]).toEqual([commandId(1, at + 1), commandId(1, at + 1)]);
      const undone = step(pasted, takeBack(commandId(1, at + 1), commandId(0)), 2);
      expect([lineIn(undone, 1)?.removedAt, lineIn(undone, 2)?.removedAt]).toEqual([expect.any(String), expect.any(String)]);
    });

    test("isn't offered to anyone else", () => {
      expect(offeredOn(pasted, 1, jo.personId)).toBeUndefined();
    });

    test("isn't offered on any of its lines once one has had any action since, even one taken back", () => {
      const ticked = step(pasted, { type: "tickLine", id: commandId(0), ...on, lineId: lineId(2) }, 2, jo.personId);
      const unticked = step(ticked, { type: "untickLine", id: commandId(0), ...on, lineId: lineId(2) }, 3, jo.personId);
      expect([offeredOn(unticked, 1), offeredOn(unticked, 2)]).toEqual([undefined, undefined]);
      expect(decide(takeBack(commandId(1, at + 1), commandId(9, at + 9)), sam.personId, unticked, serverTime(at + 9))).toEqual(changedSince);
    });
  });
});

describe("I chased them: today's date, in the Circle's time zone, by the server's clock", () => {
  const chase = (id = commandId(2)): Command => ({ type: "chase", id, ...on });

  test("sets when last chased; who is in the activity", () => {
    const decision = accepted(decide(chase(), sam.personId, page([waiting]), now));
    expect(decision.changes[0]).toMatchObject({ before: {}, after: { chased: "2026-12-15" } });
    expect(decision.activity).toMatchObject({ verb: "line.chased", by: sam.personId, before: {}, after: { chased: "2026-12-15" } });
  });

  test("at 23:30 UTC on Sat 26 Jun 2027 it's Sunday in London", () => {
    const late = Date.UTC(2027, 5, 26, 23, 30);
    expect(accepted(decide(chase(commandId(2, late)), sam.personId, page([waiting]), serverTime(late))).activity).toMatchObject({ after: { chased: "2027-06-27" } });
  });

  test("chased again the same day is unchanged (no Undo offered); the next day it moves on from the last", () => {
    const chased = landed(page([waiting]), chase());
    expect(decide(chase(commandId(3)), jo.personId, chased, now)).toEqual({ outcome: "unchanged" });
    const tomorrow = nowMs + 24 * 60 * 60_000;
    expect(accepted(decide(chase(commandId(3, tomorrow)), jo.personId, chased, serverTime(tomorrow))).activity).toMatchObject({ before: { chased: "2026-12-15" }, after: { chased: "2026-12-16" } });
  });

  test("Undo takes it back; after Jo has chased them since, Sam's Undo is changedSince", () => {
    const chased = landed(page([waiting]), chase());
    expect(lineIn(landed(chased, takeBack(commandId(2), commandId(3))))).not.toHaveProperty("chased");
    const tomorrow = nowMs + 24 * 60 * 60_000;
    const josToo = landed(chased, chase(commandId(3, tomorrow)), jo.personId, serverTime(tomorrow));
    expect(decide(takeBack(commandId(2), commandId(4, tomorrow)), sam.personId, josToo, serverTime(tomorrow))).toEqual(changedSince);
  });

  test.each([
    ["a line that isn't a Waiting on", { ...waiting, kind: "plain" as const, waitOn: undefined, since: undefined }],
    ["a Waiting on that's over", { ...waiting, ended: { by: jo.personId, at: now } }],
    ["a dropped Waiting on", { ...waiting, dropped: { by: jo.personId, at: now } }],
  ])("%s is changedSince", (_what, line) => {
    expect(decide(chase(), sam.personId, page([line]), now)).toEqual(changedSince);
  });

});

describe("Still waiting? No: it's over, and the line stays, struck through, with Bring back", () => {
  const stop = (id = commandId(2)): Command => ({ type: "stopWaiting", id, ...on });

  test("marks it ended, by whom and when; the name and words stay", () => {
    const ended = landed(page([waiting]), stop());
    expect(lineIn(ended)).toMatchObject({ kind: "waitingOn", waitOn: "Dan", words: "about the quote", ended: { by: sam.personId, at: now } });
    expect(ended.activity.at(-1)).toMatchObject({ verb: "line.waitEnded", before: {}, after: { ended: { by: sam.personId, at: now } } });
  });

  test("Bring back is its Undo, by anyone; the line waits again, since the same day", () => {
    const ended = landed(page([waiting]), stop());
    expect(lineIn(landed(ended, takeBack(commandId(2), commandId(3)), jo.personId))).toEqual(waiting);
  });

  test("ended again, chased, or its words changed while it's over: changedSince", () => {
    const ended = landed(page([waiting]), stop());
    expect(decide(stop(commandId(3)), jo.personId, ended, now)).toEqual(changedSince);
    expect(decide({ type: "chase", id: commandId(3), ...on }, jo.personId, ended, now)).toEqual(changedSince);
    expect(decide({ type: "changeLine", id: commandId(3), ...on, words: "", waitOn: "Bob" }, jo.personId, ended, now)).toEqual(changedSince);
  });

  test("on a line that isn't a Waiting on it's changedSince; on one that isn't there, notFound", () => {
    expect(decide(stop(), sam.personId, page([dentist]), now)).toEqual(changedSince);
    expect(decide(stop(), sam.personId, page([]), now)).toEqual(notFound);
  });
});

test("a resend of each is the same answer, with nothing written again", () => {
  const sent: [Line, Command][] = [
    [dentist, changeDate("2027-01-09")],
    [waiting, { type: "chase", id: commandId(2), ...on }],
    [waiting, { type: "stopWaiting", id: commandId(2), ...on }],
  ];
  for (const [line, command] of sent) {
    const first = accepted(decide(command, sam.personId, page([line]), now));
    expect(decide(command, sam.personId, applyAccepted(page([line]), first), now)).toEqual({ outcome: "accepted", changes: [], activity: first.activity });
  }
});
