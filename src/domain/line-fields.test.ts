// Slice 3a's line fields in the commands (MODEL §3): what the app sends is what the label showed, the server checks
// its shape and never reads the words again. `now` is 10:00 UTC on Tue 15 Dec 2026, so today in London is 15 Dec.
import { describe, expect, test } from "vitest";
import { applyAccepted } from "./applying";
import { decide, type Accepted, type Command, type Decision } from "./decide";
import type { LocalDate } from "./dates";
import { commandId, home, homeWith, izzy, jo, kit, lineId, lineOn, now, positions, projectBy, sam } from "./fixtures";
import { serverTime } from "./ids";
import type { AddLine, ChangeLine, PastedLine } from "./pages";
import type { Position } from "./position";
import type { CircleSnapshot, Line } from "./records";

const samsProject = projectBy(sam, 1, "Dentist");
const page = (lines: Line[] = []) => homeWith({ projects: [samsProject], lines });
const day = (date: string) => date as LocalDate;
const invalid: Decision = { outcome: "refused", reason: "invalid" };
const accepted = (decision: Decision): Accepted => {
  if (decision.outcome !== "accepted") throw new Error(`expected accepted, got ${JSON.stringify(decision)}`);
  return decision;
};
const add = (fields: Partial<AddLine>, cid = commandId(1)): AddLine => ({
  type: "addLine",
  id: cid,
  circleId: home.id,
  projectId: samsProject.id,
  lineId: lineId(50),
  words: "Dentist 12 Jan",
  kind: "date",
  date: day("2027-01-12"),
  dateText: "12 Jan",
  position: positions[3] as Position,
  ...fields,
});
const change = (line: Line, fields: Partial<ChangeLine>, cid = commandId(2)): ChangeLine => ({
  type: "changeLine",
  id: cid,
  circleId: home.id,
  projectId: samsProject.id,
  lineId: line.id,
  words: line.words,
  kind: line.kind,
  ...fields,
});
const landed = (snapshot: CircleSnapshot, command: Command, by = sam.personId, at = now) => applyAccepted(snapshot, accepted(decide(command, by, snapshot, at)));
const lineIn = (snapshot: CircleSnapshot) => snapshot.lines.find((line) => line.id === lineId(50) || line.id === lineId(1));

describe("adding a line with its fields", () => {
  test("a Date keeps its day and the date as typed; the activity has the day, never the text", () => {
    const decision = accepted(decide(add({}), sam.personId, page(), now));
    expect(decision.changes[0]).toMatchObject({ kind: "createLine", line: { kind: "date", words: "Dentist 12 Jan", date: "2027-01-12", dateText: "12 Jan" } });
    expect(decision.activity).toMatchObject({ verb: "line.added", after: { kind: "date", date: "2027-01-12" } });
    expect(JSON.stringify(decision.activity)).not.toContain("12 Jan");
  });

  test("a Tick with a date, For Jo", () => {
    const decision = accepted(decide(add({ kind: "tick", words: "@Jo book the van Sat 9 Jan", date: day("2027-01-09"), dateText: "Sat 9 Jan", todo: jo.personId }), sam.personId, page(), now));
    expect(decision.changes[0]).toMatchObject({ line: { kind: "tick", date: "2027-01-09", dateText: "Sat 9 Jan", todo: jo.personId } });
    expect(decision.activity).toMatchObject({ after: { kind: "tick", date: "2027-01-09", todo: jo.personId } });
  });

  test("a Waiting on is since today, in the Circle's time zone by the server's clock: the app doesn't send it", () => {
    const waiting = add({ kind: "waitingOn", words: "Dan about the quote", waitOn: "Dan", date: undefined, dateText: undefined });
    expect(accepted(decide(waiting, sam.personId, page(), now))).toMatchObject({ changes: [{ line: { kind: "waitingOn", waitOn: "Dan", since: "2026-12-15" } }, {}], activity: { after: { kind: "waitingOn", since: "2026-12-15" } } });
    // 23:30 UTC in June is 00:30 the next day in London.
    const late = Date.parse("2027-06-01T23:30:00Z");
    expect(accepted(decide({ ...waiting, id: commandId(1, late) }, sam.personId, page(), serverTime(late))).changes[0]).toMatchObject({ line: { since: "2027-06-02" } });
  });

  test("a past Date is never refused: Change date can make one, and today's 'past' is the app's to say", () => {
    expect(decide(add({ words: "Paid 12 Dec", date: day("2026-12-12"), dateText: "12 Dec" }), sam.personId, page(), now).outcome).toBe("accepted");
  });

  test.each([
    ["a Date with no date", add({ date: undefined, dateText: undefined })],
    ["a Date whose day isn't real", add({ date: day("2027-02-30") })],
    ["a date not in YYYY-MM-DD", add({ date: day("12/1/2027") })],
    ["a date as typed that isn't in the words", add({ dateText: "13 Jan" })],
    ["a date as typed that's empty", add({ dateText: "" })],
    ["a date without the text it was typed as", add({ dateText: undefined })],
    ["date text without a date", add({ kind: "plain", date: undefined })],
    ["a Date that's a list item", add({ listItem: true })],
    ["a Date with a To do", add({ todo: jo.personId })],
    ["a Plain line with a date", add({ kind: "plain" })],
    ["a Heading with a date", add({ kind: "heading" })],
    ["a Tick for someone who isn't a Member", add({ kind: "tick", todo: kit })],
    ["a Tick for a Member who left", add({ kind: "tick", todo: izzy.personId })],
    ["a Plain line for Jo", add({ kind: "plain", date: undefined, dateText: undefined, todo: jo.personId })],
    ["a Tick waiting on someone", add({ kind: "tick", date: undefined, dateText: undefined, waitOn: "Dentist" })],
    ["a Waiting on with no name", add({ kind: "waitingOn", date: undefined, dateText: undefined })],
    ["a Waiting on whose words don't start with the name", add({ kind: "waitingOn", date: undefined, dateText: undefined, waitOn: "Dan" })],
    ["a Waiting on with a blank name", add({ kind: "waitingOn", date: undefined, dateText: undefined, words: " Dan", waitOn: " " })],
    ["a Waiting on with a date", add({ kind: "waitingOn", waitOn: "Dentist" })],
    ["a Waiting on for Jo", add({ kind: "waitingOn", date: undefined, dateText: undefined, waitOn: "Dentist", todo: jo.personId })],
    ["a bare link that's a Date", add({ words: "", url: "https://example.com", dateText: "" })],
  ])("%s is invalid", (_what, command) => {
    expect(decide(command, sam.personId, page(), now)).toEqual(invalid);
  });

  test("a paste carries each line's fields too", () => {
    const pasted = (n: number, fields: Partial<PastedLine>): PastedLine => ({ lineId: lineId(60 + n), words: "", kind: "plain", position: positions[n] as Position, ...fields });
    const decision = accepted(
      decide(
        {
          type: "addLines",
          id: commandId(1),
          circleId: home.id,
          projectId: samsProject.id,
          lines: [pasted(1, { kind: "date", words: "Dentist 12 Jan", date: day("2027-01-12"), dateText: "12 Jan" }), pasted(2, { kind: "waitingOn", words: "Dan", waitOn: "Dan" }), pasted(3, { kind: "tick", words: "@Jo ring", todo: jo.personId })],
        },
        sam.personId,
        page(),
        now,
      ),
    );
    expect(decision.changes.slice(0, 3)).toMatchObject([
      { line: { kind: "date", date: "2027-01-12", dateText: "12 Jan" } },
      { line: { kind: "waitingOn", waitOn: "Dan", since: "2026-12-15" } },
      { line: { kind: "tick", todo: jo.personId } },
    ]);
    expect(decide({ type: "addLines", id: commandId(1), circleId: home.id, projectId: samsProject.id, lines: [pasted(1, { kind: "date", words: "Dentist" })] }, sam.personId, page(), now)).toEqual(invalid);
  });
});

describe("changing a line: its fields change with its words, and Undo puts both back", () => {
  const plain = lineOn(samsProject, 1, { words: "Dentist 12 Jan" });
  const dated = lineOn(samsProject, 1, { kind: "date", words: "Dentist 12 Jan", date: day("2027-01-12"), dateText: "12 Jan" });
  const waiting = lineOn(samsProject, 1, { kind: "waitingOn", words: "Dan about the quote", waitOn: "Dan", since: day("2026-12-10") });
  const bare = lineOn(samsProject, 1, { words: "", link: { url: "https://example.com" } });

  test("Plain made a Date: the day in the activity, the date as typed with the words", () => {
    const decision = accepted(decide(change(plain, { kind: "date", date: day("2027-01-12"), dateText: "12 Jan" }), sam.personId, page([plain]), now));
    expect(decision.changes[0]).toEqual({
      kind: "updateLine",
      projectId: samsProject.id,
      lineId: plain.id,
      before: { kind: "plain" },
      after: { kind: "date", date: "2027-01-12" },
      reworded: { words: "Dentist 12 Jan", dateText: "12 Jan", replaced: { words: "Dentist 12 Jan", activityId: commandId(2) }, earlierLength: 0 },
    });
  });

  test("a Date made Plain (its label tapped in the editor), then Undo, then Redo", () => {
    const made = landed(page([dated]), change(dated, { kind: "plain" }));
    expect(lineIn(made)).toMatchObject({ kind: "plain", words: "Dentist 12 Jan", earlier: [{ words: "Dentist 12 Jan", dateText: "12 Jan" }] });
    expect(lineIn(made)).not.toHaveProperty("date");
    expect(lineIn(made)).not.toHaveProperty("dateText");

    const undone = landed(made, { type: "takeBack", id: commandId(3), circleId: home.id, activityId: commandId(2) });
    expect(lineIn(undone)).toMatchObject({ kind: "date", date: "2027-01-12", dateText: "12 Jan" });

    const redone = landed(undone, { type: "takeBack", id: commandId(4), circleId: home.id, activityId: commandId(3) });
    expect(lineIn(redone)).toMatchObject({ kind: "plain" });
    expect(lineIn(redone)).not.toHaveProperty("dateText");
  });

  test("waiting on Dan made waiting on Bob: still since the day it became one, and Undo puts Dan back", () => {
    const changed = landed(page([waiting]), change(waiting, { words: "Bob about the quote", waitOn: "Bob" }));
    expect(lineIn(changed)).toMatchObject({ waitOn: "Bob", since: "2026-12-10" });
    const undone = landed(changed, { type: "takeBack", id: commandId(3), circleId: home.id, activityId: commandId(2) });
    expect(lineIn(undone)).toMatchObject({ words: "Dan about the quote", waitOn: "Dan", since: "2026-12-10" });
  });

  test("Plain made a Waiting on is since today; a Waiting on made Plain loses it", () => {
    const named = lineOn(samsProject, 1, { words: "Dan about the quote" });
    expect(accepted(decide(change(named, { kind: "waitingOn", waitOn: "Dan" }), sam.personId, page([named]), now)).changes[0]).toMatchObject({ before: { kind: "plain" }, after: { kind: "waitingOn", since: "2026-12-15" } });
    expect(accepted(decide(change(waiting, { kind: "plain" }), sam.personId, page([waiting]), now)).changes[0]).toMatchObject({ before: { kind: "waitingOn", since: "2026-12-10" }, after: { kind: "plain" } });
  });

  test("For Jo made For Sam: the person is in the activity, as an id", () => {
    const forJo = lineOn(samsProject, 1, { kind: "tick", words: "@Jo ring the garage", todo: jo.personId });
    expect(accepted(decide(change(forJo, { words: "@Sam ring the garage", todo: sam.personId }), sam.personId, page([forJo]), now)).changes[0]).toMatchObject({ before: { todo: jo.personId }, after: { todo: sam.personId } });
  });

  test("the same words, kind and fields is a change that changes nothing: invalid", () => {
    expect(decide(change(dated, { date: day("2027-01-12"), dateText: "12 Jan" }), sam.personId, page([dated]), now)).toEqual(invalid);
    expect(decide(change(waiting, { waitOn: "Dan" }), sam.personId, page([waiting]), now)).toEqual(invalid);
  });

  test.each([
    ["a Date with no date", plain, change(plain, { kind: "date" })],
    ["a Tick for someone who isn't a Member", plain, change(plain, { kind: "tick", todo: kit })],
    ["a bare link made a Date", bare, change(bare, { kind: "date", date: day("2027-01-12"), dateText: "" })],
  ])("%s is invalid", (_what, line, command) => {
    expect(decide(command, sam.personId, page([line]), now)).toEqual(invalid);
  });

  describe("Undo and Redo never put back a To do for someone who has left (review of 3a, finding 2)", () => {
    const wasIzzys = lineOn(samsProject, 1, { kind: "tick", words: "Ring the vet", earlier: [{ words: "@Izzy ring the vet", activityId: commandId(30) }] });
    const unassigned = { id: commandId(30), circleId: home.id, by: sam.personId, at: now, verb: "line.changed" as const, projectId: samsProject.id, lineId: wasIzzys.id, before: { todo: izzy.personId }, after: {}, reworded: true as const };
    const added = lineOn(samsProject, 2, { kind: "tick", words: "@Izzy feed the cat", todo: izzy.personId, removedAt: now });
    const adding = { id: commandId(31), circleId: home.id, by: sam.personId, at: now, verb: "line.added" as const, projectId: samsProject.id, lineId: added.id, after: { kind: "tick" as const, todo: izzy.personId } };
    const undoingAdd = { ...adding, id: commandId(32), verb: "takenBack" as const, before: {}, after: { removedAt: now }, undoes: adding.id };

    test.each([
      ["the Undo of a change that took Izzy's name out", [wasIzzys], [unassigned], commandId(30)],
      ["the Redo of an add For Izzy", [added], [adding, undoingAdd], commandId(32)],
    ])("%s is changedSince", (_what, lines, activity, activityId) => {
      const snapshot = homeWith({ projects: [samsProject], lines, activity });
      expect(decide({ type: "takeBack", id: commandId(40), circleId: home.id, activityId }, sam.personId, snapshot, now)).toEqual({ outcome: "refused", reason: "changedSince" });
    });
  });

  test("the names a Waiting on keeps count towards what fits in storage", () => {
    const big = { ...waiting, earlier: [{ words: "a".repeat(150_000), waitOn: "a".repeat(150_000), activityId: commandId(40) }] };
    expect(decide(change(big, { words: "Bob about the quote", waitOn: "Bob", lastChange: commandId(40) }), sam.personId, page([big]), now)).toEqual({ outcome: "refused", reason: "tooManyChanges" });
  });
});
