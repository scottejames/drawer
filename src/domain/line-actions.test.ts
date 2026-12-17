// Slice 3a's actions on a line (rounds/slice-3-proposal.md): Change date, I chased them and Still waiting? No, each
// with Undo; and "was 12 Jan" from the activity, never the words. `now` is 10:00 UTC on Tue 15 Dec 2026.
import { describe, expect, test } from "vitest";
import { applyAccepted } from "./applying";
import { dateTextFor, type LocalDate } from "./dates";
import { decide, type Accepted, type Command, type Decision } from "./decide";
import { commandId, home, homeWith, jo, lineId, lineOn, now, nowMs, projectBy, sam } from "./fixtures";
import { serverTime, type ActivityId, type ProjectId } from "./ids";
import { menuUndo } from "./menu-undo";
import { dateWas, endedBy, ownUndo } from "./pages";
import type { CircleSnapshot, Line, PageActivity } from "./records";
import { changedSinceBy } from "./visibility";

const samsProject = projectBy(sam, 1, "Dentist");
const page = (lines: Line[], more: Partial<CircleSnapshot> = {}) => homeWith({ projects: [samsProject], lines, ...more });
const day = (date: string) => date as LocalDate;
const notFound: Decision = { outcome: "refused", reason: "notFound" };
const changedSince: Decision = { outcome: "refused", reason: "changedSince" };
const invalid: Decision = { outcome: "refused", reason: "invalid" };
const accepted = (decision: Decision): Accepted => {
  if (decision.outcome !== "accepted") throw new Error(`expected accepted, got ${JSON.stringify(decision)}`);
  return decision;
};
const landed = (snapshot: CircleSnapshot, command: Command, by = sam.personId, at = now) => applyAccepted(snapshot, accepted(decide(command, by, snapshot, at)));
const lineIn = (snapshot: CircleSnapshot, n = 1) => snapshot.lines.find((line) => line.id === lineId(n));
const takeBack = (activityId: ActivityId, id: ActivityId): Command => ({ type: "takeBack", id, circleId: home.id, activityId });
const on = { circleId: home.id, projectId: samsProject.id, lineId: lineId(1) };

const dentist = lineOn(samsProject, 1, { kind: "date", words: "Dentist Sat 2 Jan, Oakfield", date: day("2027-01-02"), dateText: "Sat 2 Jan" });
const vanTick = lineOn(samsProject, 1, { kind: "tick", words: "Book a van 9/1/2027", date: day("2027-01-09"), dateText: "9/1/2027" });
const waiting = lineOn(samsProject, 1, { kind: "waitingOn", words: "Dan about the quote", waitOn: "Dan", since: day("2026-12-10") });
/** Change date from 2 Jan (the Dentist's date when the menu opened) unless `from` says otherwise. */
const changeDate = (date: string, dateText: string, id = commandId(2), more: { from?: LocalDate; projectId?: ProjectId } = {}): Command => ({ type: "changeDate", id, ...on, from: day("2027-01-02"), date: day(date), dateText, ...more });

describe("Change date: the date in the words and on the line together", () => {
  test("only the date as typed is rewritten, in place; the activity holds the days, never the words", () => {
    const decision = accepted(decide(changeDate("2027-01-09", "Sat 9 Jan"), sam.personId, page([dentist]), now));
    expect(decision.changes[0]).toEqual({
      kind: "updateLine",
      projectId: samsProject.id,
      lineId: dentist.id,
      before: { date: "2027-01-02" },
      after: { date: "2027-01-09" },
      reworded: { words: "Dentist Sat 9 Jan, Oakfield", dateText: "Sat 9 Jan", replaced: { words: "Dentist Sat 2 Jan, Oakfield", dateText: "Sat 2 Jan", activityId: commandId(2) }, earlierLength: 0 },
    });
    expect(decision.activity).toMatchObject({ verb: "line.dateChanged", lineId: dentist.id, before: { date: "2027-01-02" }, after: { date: "2027-01-09" }, reworded: true });
    expect(JSON.stringify(decision.activity)).not.toMatch(/Jan|Oakfield/);
  });

  test("a Tick with a date has its date changed the same way, and the new text is used as sent, '$&' and all", () => {
    const changed = landed(page([vanTick]), changeDate("2027-01-16", "16/1/2027 $&", commandId(2), { from: day("2027-01-09") }));
    expect(lineIn(changed)).toMatchObject({ kind: "tick", words: "Book a van 16/1/2027 $&", date: "2027-01-16", dateText: "16/1/2027 $&" });
  });

  test("Undo puts the words and the date back, and Redo changes them again", () => {
    const changed = landed(page([dentist]), changeDate("2027-01-09", "Sat 9 Jan"));
    const undone = landed(changed, takeBack(commandId(2), commandId(3)));
    expect(lineIn(undone)).toMatchObject({ words: dentist.words, date: "2027-01-02", dateText: "Sat 2 Jan" });
    const redone = landed(undone, takeBack(commandId(3), commandId(4)));
    expect(lineIn(redone)).toMatchObject({ words: "Dentist Sat 9 Jan, Oakfield", date: "2027-01-09", dateText: "Sat 9 Jan" });
  });

  test("a past date is never refused: it's the person's to choose", () => {
    expect(decide(changeDate("2026-12-01", "Tue 1 Dec"), sam.personId, page([dentist]), now).outcome).toBe("accepted");
  });

  test("Jo changes the date while Sam is opening it: Sam's change is changedSince, naming Jo, and Jo's date stays", () => {
    const josChange = landed(page([dentist]), changeDate("2027-01-16", "Sat 16 Jan", commandId(5)), jo.personId);
    const seen = page([dentist]).activity;
    expect(decide(changeDate("2027-01-09", "Sat 9 Jan", commandId(6)), sam.personId, josChange, now)).toEqual(changedSince);
    expect(changedSinceBy({ projectId: samsProject.id, lines: [dentist.id] }, josChange.activity, sam.personId, seen)?.by).toBe(jo.personId);
    expect(decide(changeDate("2027-01-09", "Sat 9 Jan", commandId(6), { from: day("2027-01-16") }), sam.personId, josChange, now).outcome).toBe("accepted");
  });

  test("Jo fixes a typo in the words but leaves the date: Sam's Change date still lands, on Jo's words", () => {
    const josFix = landed(page([dentist]), { type: "changeLine", id: commandId(5), ...on, words: "Dentist Sat 2 Jan, Oakfield Rd", kind: "date", date: day("2027-01-02"), dateText: "Sat 2 Jan" }, jo.personId);
    expect(lineIn(landed(josFix, changeDate("2027-01-09", "Sat 9 Jan", commandId(6))))).toMatchObject({ words: "Dentist Sat 9 Jan, Oakfield Rd", date: "2027-01-09" });
  });

  test("the date as typed is found as a whole date, never inside another word (review of #25-#28, finding 6)", () => {
    const cake = lineOn(samsProject, 1, { kind: "date", words: "Cake for 12 Janets party 12 Jan", date: day("2027-01-12"), dateText: "12 Jan" });
    const changed = landed(page([cake]), changeDate("2027-01-15", "15 Jan", commandId(2), { from: day("2027-01-12") }));
    expect(lineIn(changed)).toMatchObject({ words: "Cake for 12 Janets party 15 Jan", date: "2027-01-15", dateText: "15 Jan" });
  });

  test("a line whose words no longer hold its date as typed is changedSince, never rewritten somewhere else", () => {
    const stale = { ...dentist, words: "Dentist, Oakfield" };
    expect(decide(changeDate("2027-01-09", "Sat 9 Jan"), sam.personId, page([stale]), now)).toEqual(changedSince);
  });

  test("Undo after Jo has changed the date since is changedSince, and Jo's date stays", () => {
    const changed = landed(page([dentist]), changeDate("2027-01-09", "Sat 9 Jan"));
    const josToo = landed(changed, changeDate("2027-01-16", "Sat 16 Jan", commandId(5), { from: day("2027-01-09") }), jo.personId);
    expect(decide(takeBack(commandId(2), commandId(6)), sam.personId, josToo, now)).toEqual(changedSince);
  });

  test.each([
    ["the same date", changeDate("2027-01-02", "Sat 2 Jan")],
    ["a day that isn't real", changeDate("2027-02-30", "30 Feb")],
    ["a date not in YYYY-MM-DD", changeDate("9/1/2027", "9 Jan")],
    ["no date as typed", changeDate("2027-01-09", " ")],
    ["a date as typed over two lines", changeDate("2027-01-09", "Sat\n9 Jan")],
    ["words that would be too long", changeDate("2027-01-09", "x".repeat(1001))],
  ])("%s is invalid", (_what, command) => {
    expect(decide(command, sam.personId, page([dentist]), now)).toEqual(invalid);
  });

  test.each([
    ["a line with no date (made Plain since)", lineOn(samsProject, 1, { words: "Dentist Sat 2 Jan" })],
    ["a dropped Date", { ...dentist, dropped: { by: jo.personId, at: now } }],
  ])("%s is changedSince", (_what, line) => {
    expect(decide(changeDate("2027-01-09", "Sat 9 Jan"), sam.personId, page([line]), now)).toEqual(changedSince);
  });

  test("on an archived page it's changedSince; on another page, or a line that isn't there, notFound", () => {
    expect(decide(changeDate("2027-01-09", "Sat 9 Jan"), sam.personId, homeWith({ projects: [{ ...samsProject, archived: { by: jo.personId, at: now } }], lines: [dentist] }), now)).toEqual(changedSince);
    expect(decide(changeDate("2027-01-09", "Sat 9 Jan", commandId(2), { projectId: projectBy(jo, 2).id }), sam.personId, homeWith({ projects: [samsProject, projectBy(jo, 2)], lines: [dentist] }), now)).toEqual(notFound);
    expect(decide(changeDate("2027-01-09", "Sat 9 Jan"), sam.personId, page([]), now)).toEqual(notFound);
  });
});

describe("the new date as typed, in the style the old one was typed in", () => {
  test.each([
    ["Sat 2 Jan", "2027-01-09", "Sat 9 Jan"],
    ["Saturday 2nd January", "2027-01-23", "Saturday 23rd January"],
    ["sat, 2 jan", "2027-01-11", "mon, 11 jan"],
    ["2 Jan 2027", "2027-02-03", "3 Feb 2027"],
    ["1st Dec", "2026-12-18", "18th Dec"],
    ["21st Dec", "2026-12-22", "22nd Dec"],
    ["2/1/2027", "2027-01-09", "9/1/2027"],
    ["02/01/2027", "2027-01-09", "09/01/2027"],
    ["Tue 12 January 2027", "2028-03-01", "Wed 1 March 2028"],
    // A date as typed the app sent that reads as none: the label's form.
    ["soon", "2027-01-09", "Sat 9 Jan"],
    // With no year typed, the year is added when the day alone would mean another year's: with no year, a date is
    // the next one coming (Scott, 17 Dec, #35), so a day picked in the past, or a year or more on, gets its year.
    ["12 Jan", "2027-07-01", "1 Jul"],
    ["Tue 12 Jan", "2027-12-15", "Wed 15 Dec"],
    ["12 Jan", "2027-12-16", "16 Dec 2027"],
    ["12 Jan", "2026-11-30", "30 Nov 2026"],
    ["1st Dec", "2026-12-12", "12th Dec 2026"],
    ["12 Jan", "2026-12-16", "16 Dec"],
  ])("on 16 Dec 2026, %j moved to %s is %j", (was, date, typed) => {
    expect(dateTextFor(was, day(date), day("2026-12-16"))).toBe(typed);
  });

  // Review of #25-#28, finding 1: typing a year in the Date field passes through years 2, 20 and 202.
  test.each(["0002-01-15", "0020-01-15", "0202-01-15", "10000-01-15"])("never writes a year the words can't read back: %s writes nothing", (date) => {
    expect(dateTextFor("15 Jan", day(date), day("2026-12-16"))).toBeUndefined();
    expect(dateTextFor("15 Jan 2027", day(date), day("2026-12-16"))).toBeUndefined();
  });
});

describe("'was 12 Jan' comes from the activity, until the end of the next day (Scott, 16 Dec)", () => {
  // "Dentist Sat 2 Jan" changed to 9 Jan on 30 Dec.
  const at = Date.UTC(2026, 11, 30, 18, 0);
  const moved = landed(page([dentist]), changeDate("2027-01-09", "Sat 9 Jan", commandId(2, at)), sam.personId, serverTime(at));
  const actions = moved.activity.filter((action): action is PageActivity => "projectId" in action);

  test.each([
    ["2026-12-30", "2027-01-02"],
    ["2026-12-31", "2027-01-02"],
    ["2027-01-01", undefined],
  ])("on %s it says was %s", (today, was) => {
    expect(dateWas(lineIn(moved) as Line, actions, day(today), home.timeZone)).toBe(was);
  });

  test("never after an Undo, nor for a line whose date was never changed", () => {
    const undone = landed(moved, takeBack(commandId(2, at), commandId(3, at)), sam.personId, serverTime(at));
    expect(dateWas(lineIn(undone) as Line, undone.activity.filter((action): action is PageActivity => "projectId" in action), day("2026-12-30"), home.timeZone)).toBeUndefined();
    expect(dateWas(dentist, [], day("2026-12-30"), home.timeZone)).toBeUndefined();
  });

  // #27 (household check, 17 Dec): a date changed by editing the words showed no "was".
  const edited = (words: string, more: Partial<Line>, n = 2) => landed(page([dentist]), { type: "changeLine", id: commandId(n, at), ...on, words, kind: "date", ...more } as Command, sam.personId, serverTime(at));
  const reworded = edited("Dentist check-up Sat 9 Jan, Oakfield", { date: day("2027-01-09"), dateText: "Sat 9 Jan" });

  test("a date changed by editing the words says 'was' the same way", () => {
    const its = reworded.activity.filter((action): action is PageActivity => "projectId" in action);
    expect(dateWas(lineIn(reworded) as Line, its, day("2026-12-31"), home.timeZone)).toBe("2027-01-02");
    expect(dateWas(lineIn(reworded) as Line, its, day("2027-01-01"), home.timeZone)).toBeUndefined();
  });

  test("an edit that keeps the date, or takes it away, says no 'was'", () => {
    for (const snapshot of [edited("Dentist check-up Sat 2 Jan, Oakfield", { date: day("2027-01-02"), dateText: "Sat 2 Jan" }), landed(page([dentist]), { type: "changeLine", id: commandId(2, at), ...on, words: "Dentist, Oakfield", kind: "plain" }, sam.personId, serverTime(at))]) {
      const its = snapshot.activity.filter((action): action is PageActivity => "projectId" in action);
      expect(dateWas(lineIn(snapshot) as Line, its, day("2026-12-30"), home.timeZone)).toBeUndefined();
    }
  });

  // #89 (Scott, 17 Dec): a Redo moves the date again, so it says "was" as the change did, from the Redo's day.
  const later = Date.UTC(2026, 11, 31, 18, 0);
  const redoneBy = (changed: CircleSnapshot, by = sam.personId) => {
    const undone = landed(changed, takeBack(commandId(2, at), commandId(3, at)), sam.personId, serverTime(at));
    return landed(undone, takeBack(commandId(3, at), commandId(4, later)), by, serverTime(later));
  };
  const pageActions = (snapshot: CircleSnapshot) => snapshot.activity.filter((action): action is PageActivity => "projectId" in action);

  test.each([
    ["a Change date", moved],
    ["a date changed by editing the words", reworded],
  ])("after Undo then Redo of %s, 'was' shows again until the end of the day after the Redo; an Undo of the Redo ends it", (_what, changed) => {
    const redone = redoneBy(changed);
    const was = (snapshot: CircleSnapshot, today: string) => dateWas(lineIn(snapshot) as Line, pageActions(snapshot), day(today), home.timeZone);
    expect(was(redone, "2026-12-31")).toBe("2027-01-02");
    expect(was(redone, "2027-01-01")).toBe("2027-01-02");
    expect(was(redone, "2027-01-02")).toBeUndefined();
    const undoneAgain = landed(redone, takeBack(commandId(4, later), commandId(5, later)), sam.personId, serverTime(later));
    expect(was(undoneAgain, "2026-12-31")).toBeUndefined();
    // And a second Redo says "was" once more.
    const redoneAgain = landed(undoneAgain, takeBack(commandId(5, later), commandId(6, later)), sam.personId, serverTime(later));
    expect(was(redoneAgain, "2026-12-31")).toBe("2027-01-02");
  });

  test.each([
    ["a Change date", moved],
    ["a date changed by editing the words", reworded],
  ])("after Undo then Redo of %s, the line's Undo is back, for whoever did the Redo", (_what, changed) => {
    const undo = (snapshot: CircleSnapshot, reader = sam.personId, today = "2027-01-01") => ownUndo(lineIn(snapshot) as Line, pageActions(snapshot), reader, day(today), home.timeZone);
    const redone = redoneBy(changed);
    expect(undo(redone)).toBe(commandId(4, later));
    expect(undo(redone, sam.personId, "2027-01-02")).toBeUndefined();
    expect(undo(redone, jo.personId)).toBeUndefined();
    const redoneByJo = redoneBy(changed, jo.personId);
    expect(undo(redoneByJo, jo.personId)).toBe(commandId(4, later));
    expect(undo(redoneByJo)).toBeUndefined();
  });

  test("the day of the change is London's: changed at 00:30 on Sun 31 Oct 2027 (23:30 UTC the day before), shown all of 1 Nov", () => {
    const late = Date.UTC(2027, 9, 30, 23, 30);
    const autumn = lineOn(samsProject, 1, { kind: "date", words: "Dentist 5 Nov", date: day("2027-11-05"), dateText: "5 Nov" });
    const changed = landed(homeWith({ projects: [samsProject], lines: [autumn] }), changeDate("2027-11-12", "12 Nov", commandId(2, late), { from: day("2027-11-05") }), sam.personId, serverTime(late));
    const all = changed.activity.filter((action): action is PageActivity => "projectId" in action);
    expect(dateWas(lineIn(changed) as Line, all, day("2027-11-01"), home.timeZone)).toBe("2027-11-05");
    expect(dateWas(lineIn(changed) as Line, all, day("2027-11-02"), home.timeZone)).toBeUndefined();
  });
});

describe("the Undo on the line, only for whoever chased or changed the date, for as long as 'was' shows", () => {
  const at = Date.UTC(2026, 11, 30, 18, 0);
  const pageActions = (snapshot: CircleSnapshot) => snapshot.activity.filter((action): action is PageActivity => "projectId" in action);
  const chased = landed(page([waiting]), { type: "chase", id: commandId(2, at), ...on }, sam.personId, serverTime(at));
  const moved = landed(page([dentist]), changeDate("2027-01-09", "Sat 9 Jan", commandId(2, at)), sam.personId, serverTime(at));

  // #27: whichever way the date changed, the same Undo rules.
  const reworded = landed(page([dentist]), { type: "changeLine", id: commandId(2, at), ...on, words: "Dentist check-up Sat 9 Jan, Oakfield", kind: "date", date: day("2027-01-09"), dateText: "Sat 9 Jan" }, sam.personId, serverTime(at));

  test.each([
    ["a chase", chased],
    ["a Change date", moved],
    ["a date changed by editing the words", reworded],
  ])("%s: Sam's, that day and the next; never Jo's; gone the day after", (_what, snapshot) => {
    const undo = (reader = sam.personId, today = "2026-12-31") => ownUndo(lineIn(snapshot) as Line, pageActions(snapshot), reader, day(today), home.timeZone);
    expect(undo(sam.personId, "2026-12-30")).toBe(commandId(2, at));
    expect(undo()).toBe(commandId(2, at));
    expect(undo(sam.personId, "2027-01-01")).toBeUndefined();
    expect(undo(jo.personId)).toBeUndefined();
  });

  test("not once something newer happened on the line, nor for a tick", () => {
    const undone = landed(chased, takeBack(commandId(2, at), commandId(3, at)), sam.personId, serverTime(at));
    expect(ownUndo(lineIn(undone) as Line, pageActions(undone), sam.personId, day("2026-12-30"), home.timeZone)).toBeUndefined();
    const tick = lineOn(samsProject, 1, { kind: "tick", words: "Ring" });
    const ticked = landed(page([tick]), { type: "tickLine", id: commandId(2, at), ...on }, sam.personId, serverTime(at));
    expect(ownUndo(lineIn(ticked) as Line, pageActions(ticked), sam.personId, day("2026-12-30"), home.timeZone)).toBeUndefined();
    // An edit of the words that keeps the date has its Undo in the menu, as before.
    const wordsOnly = landed(page([dentist]), { type: "changeLine", id: commandId(2, at), ...on, words: "Dentist Sat 2 Jan, Oakfield Rd", kind: "date", date: day("2027-01-02"), dateText: "Sat 2 Jan" }, sam.personId, serverTime(at));
    expect(ownUndo(lineIn(wordsOnly) as Line, pageActions(wordsOnly), sam.personId, day("2026-12-30"), home.timeZone)).toBeUndefined();
  });

  test("Bring back on 'No longer waiting on Dan' takes back what ended it, the newest such action", () => {
    const ended = landed(page([waiting]), { type: "stopWaiting", id: commandId(2, at), ...on }, sam.personId, serverTime(at));
    expect(endedBy(lineIn(ended) as Line, pageActions(ended))?.id).toBe(commandId(2, at));
    // Not whatever came after it on the line.
    const later: PageActivity = { id: commandId(3, at + 1), by: jo.personId, at: serverTime(at + 1), verb: "line.dropped", ...on, before: {}, after: { dropped: { by: jo.personId, at: serverTime(at + 1) } } };
    expect(endedBy(lineIn(ended) as Line, [later, ...pageActions(ended)])?.id).toBe(commandId(2, at));
    expect(endedBy(waiting, [])).toBeUndefined();
  });
});

describe("the Undo in the line's menu, for anyone: the newest change, chase or Change date that can still be taken back", () => {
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
    const reworded = step(chased, { type: "changeLine", id: commandId(0), ...on, words: "Dan about the new quote", kind: "waitingOn", waitOn: "Dan" } as Command, 2, jo.personId);
    const undone = step(reworded, takeBack(commandId(2, at + 2), commandId(0)), 3);
    expect(offered(undone, sam.personId)).toBe(commandId(1, at + 1));
  });

  test("nothing once the chase is undone, and nothing on a line never changed", () => {
    const undone = step(chased, takeBack(commandId(1, at + 1), commandId(0)), 2);
    expect(offered(undone)).toBeUndefined();
    expect(offered(page([waiting]))).toBeUndefined();
  });

  test("the newest of them: a Change date after an older change of words", () => {
    const reworded = step(page([dentist]), { type: "changeLine", id: commandId(0), ...on, words: "Dentist Sat 2 Jan, Oakfield High St", kind: "date", date: day("2027-01-02"), dateText: "Sat 2 Jan" } as Command, 1);
    const moved = step(reworded, changeDate("2027-01-09", "Sat 9 Jan"), 2);
    expect(offered(moved)).toBe(commandId(2, at + 2));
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

  test("a Waiting on made Plain loses when it was chased, and Undo brings it back", () => {
    const chased = { ...waiting, chased: day("2026-12-12") };
    const plain = landed(page([chased]), { type: "changeLine", id: commandId(2), ...on, words: "Dan about the quote", kind: "plain" });
    expect(lineIn(plain)).not.toHaveProperty("chased");
    expect(lineIn(landed(plain, takeBack(commandId(2), commandId(3))))).toMatchObject({ kind: "waitingOn", chased: "2026-12-12" });
  });
});

describe("Still waiting? No: it's over, and the line stays, struck through, with Bring back", () => {
  const stop = (id = commandId(2)): Command => ({ type: "stopWaiting", id, ...on });

  test("marks it ended, by whom and when; the name and words stay", () => {
    const ended = landed(page([waiting]), stop());
    expect(lineIn(ended)).toMatchObject({ kind: "waitingOn", waitOn: "Dan", words: "Dan about the quote", ended: { by: sam.personId, at: now } });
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
    expect(decide({ type: "changeLine", id: commandId(3), ...on, words: "Bob", kind: "waitingOn", waitOn: "Bob" }, jo.personId, ended, now)).toEqual(changedSince);
  });

  test("on a line that isn't a Waiting on it's changedSince; on one that isn't there, notFound", () => {
    expect(decide(stop(), sam.personId, page([dentist]), now)).toEqual(changedSince);
    expect(decide(stop(), sam.personId, page([]), now)).toEqual(notFound);
  });
});

test("a resend of each is the same answer, with nothing written again", () => {
  const sent: [Line, Command][] = [
    [dentist, changeDate("2027-01-09", "Sat 9 Jan")],
    [waiting, { type: "chase", id: commandId(2), ...on }],
    [waiting, { type: "stopWaiting", id: commandId(2), ...on }],
  ];
  for (const [line, command] of sent) {
    const first = accepted(decide(command, sam.personId, page([line]), now));
    expect(decide(command, sam.personId, applyAccepted(page([line]), first), now)).toEqual({ outcome: "accepted", changes: [], activity: first.activity });
  }
});
