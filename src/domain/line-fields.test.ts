// A line's fields in the commands (MODEL §3; line-model reset, #95): what the app sends is what the preview showed,
// and the server checks its shape, never the words. A change edits the text and the fields its kind has, never the
// kind. `now` is 10:00 UTC on Tue 15 Dec 2026, so today in London is 15 Dec.
import { describe, expect, test } from "vitest";
import { applyAccepted } from "./applying";
import { decide, type Accepted, type Command, type Decision } from "./decide";
import type { LocalDate } from "./dates";
import { commandId, home, homeWith, izzy, jo, kit, lineId, lineOn, now, positions, projectBy, sam } from "./fixtures";
import { serverTime, type ActivityId } from "./ids";
import { lineProblem, type AddLine, type ChangeLine, type PastedLine } from "./pages";
import type { Position } from "./position";
import type { CircleSnapshot, Line } from "./records";

const samsProject = projectBy(sam, 1, "Dentist");
const page = (lines: Line[] = []) => homeWith({ projects: [samsProject], lines });
const day = (date: string) => date as LocalDate;
const invalid: Decision = { outcome: "refused", reason: "invalid" };
const changedSince: Decision = { outcome: "refused", reason: "changedSince" };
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
  words: "Dentist",
  kind: "date",
  date: day("2027-01-12"),
  position: positions[3] as Position,
  ...fields,
});
/** A change that sends the line's text and fields as they are, but for `fields`: the menu's Save. */
const change = (line: Line, fields: Partial<ChangeLine>, cid = commandId(2)): ChangeLine => ({
  type: "changeLine",
  id: cid,
  circleId: home.id,
  projectId: samsProject.id,
  lineId: line.id,
  words: line.words,
  ...(line.todo && { todo: line.todo }),
  ...(line.date && { date: line.date }),
  ...(line.waitOn !== undefined && { waitOn: line.waitOn }),
  ...(line.link && { url: line.link.url }),
  ...fields,
});
const landed = (snapshot: CircleSnapshot, command: Command, by = sam.personId) => applyAccepted(snapshot, accepted(decide(command, by, snapshot, now)));
const lineIn = (snapshot: CircleSnapshot) => snapshot.lines.find((line) => line.id === lineId(50) || line.id === lineId(1));
const takeBack = (activityId: ActivityId, id: ActivityId): Command => ({ type: "takeBack", id, circleId: home.id, activityId });

describe("adding a line with its fields", () => {
  test("a Date keeps its day, and its text without the date; the activity has the day, never the text", () => {
    const decision = accepted(decide(add({}), sam.personId, page(), now));
    expect(decision.changes[0]).toMatchObject({ kind: "createLine", line: { kind: "date", words: "Dentist", date: "2027-01-12" } });
    expect(decision.activity).toMatchObject({ verb: "line.added", after: { kind: "date", date: "2027-01-12" } });
    expect(JSON.stringify(decision.activity)).not.toContain("Dentist");
  });

  test("a Tick with a date, For Jo", () => {
    const decision = accepted(decide(add({ kind: "tick", words: "Jo book the van", date: day("2027-01-09"), todo: jo.personId }), sam.personId, page(), now));
    expect(decision.changes[0]).toMatchObject({ line: { kind: "tick", words: "Jo book the van", date: "2027-01-09", todo: jo.personId } });
    expect(decision.activity).toMatchObject({ after: { kind: "tick", date: "2027-01-09", todo: jo.personId } });
  });

  test("a Waiting on is since today, in the Circle's time zone by the server's clock: the app doesn't send it", () => {
    const waiting = add({ kind: "waitingOn", words: "about the quote", waitOn: "Dan", date: undefined });
    expect(accepted(decide(waiting, sam.personId, page(), now))).toMatchObject({ changes: [{ line: { kind: "waitingOn", waitOn: "Dan", words: "about the quote", since: "2026-12-15" } }, {}], activity: { after: { kind: "waitingOn", since: "2026-12-15" } } });
    // 23:30 UTC in June is 00:30 the next day in London.
    const late = Date.parse("2027-06-01T23:30:00Z");
    expect(accepted(decide({ ...waiting, id: commandId(1, late) }, sam.personId, page(), serverTime(late))).changes[0]).toMatchObject({ line: { since: "2027-06-02" } });
  });

  test("a past Date is never refused: today's 'past' is the app's to say", () => {
    expect(decide(add({ words: "Paid", date: day("2026-12-12") }), sam.personId, page(), now).outcome).toBe("accepted");
  });

  // "Sat 9 Jan" is a Date with nothing else; "waiting on Dan" is a Waiting on with nothing else (#95).
  test.each([
    ["a Date", add({ words: "" })],
    ["a Tick with a date", add({ kind: "tick", words: "" })],
    ["a Waiting on", add({ kind: "waitingOn", words: "", waitOn: "Dan", date: undefined })],
    ["a bare link", add({ kind: "plain", words: "", date: undefined, url: "https://pitchup.com" })],
  ])("%s may have no text: its other parts show", (_what, command) => {
    expect(decide(command, sam.personId, page(), now).outcome).toBe("accepted");
  });

  test.each([
    ["a Date with no date", add({ date: undefined })],
    ["a Date whose day isn't real", add({ date: day("2027-02-30") })],
    ["a date not in YYYY-MM-DD", add({ date: day("12/1/2027") })],
    ["a Date that's a list item", add({ listItem: true })],
    ["a Date with a To do", add({ todo: jo.personId })],
    ["a Plain line with a date", add({ kind: "plain" })],
    ["a Heading with a date", add({ kind: "heading" })],
    ["a Tick for someone who isn't a Member", add({ kind: "tick", todo: kit })],
    ["a Tick for a Member who left", add({ kind: "tick", todo: izzy.personId })],
    ["a Plain line for Jo", add({ kind: "plain", date: undefined, todo: jo.personId })],
    ["a Tick waiting on someone", add({ kind: "tick", date: undefined, waitOn: "Dan" })],
    ["a Waiting on with no name", add({ kind: "waitingOn", date: undefined })],
    ["a Waiting on with a blank name", add({ kind: "waitingOn", date: undefined, waitOn: " " })],
    ["a Waiting on with a name over two lines", add({ kind: "waitingOn", date: undefined, waitOn: "Dan\nBob" })],
    ["a Waiting on with a date", add({ kind: "waitingOn", waitOn: "Dan" })],
    ["a Waiting on for Jo", add({ kind: "waitingOn", date: undefined, waitOn: "Dan", todo: jo.personId })],
    ["a Tick with no text and nothing else", add({ kind: "tick", words: "", date: undefined })],
    ["a Heading with no text", add({ kind: "heading", words: "", date: undefined })],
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
          lines: [pasted(1, { kind: "date", words: "Dentist", date: day("2027-01-12") }), pasted(2, { kind: "waitingOn", waitOn: "Dan" }), pasted(3, { kind: "tick", words: "Jo ring", todo: jo.personId })],
        },
        sam.personId,
        page(),
        now,
      ),
    );
    expect(decision.changes.slice(0, 3)).toMatchObject([{ line: { kind: "date", date: "2027-01-12" } }, { line: { kind: "waitingOn", waitOn: "Dan", since: "2026-12-15" } }, { line: { kind: "tick", todo: jo.personId } }]);
    expect(decide({ type: "addLines", id: commandId(1), circleId: home.id, projectId: samsProject.id, lines: [pasted(1, { kind: "date", words: "Dentist" })] }, sam.personId, page(), now)).toEqual(invalid);
  });
});

describe("what's wrong with a line, said the same in the app as the server answers it (lineProblem)", () => {
  test.each([
    ["no text and nothing else", { kind: "tick", words: "" }, "noWords"],
    // A Tick typed "-- " and a zero-width space: as blank as the server finds it.
    ["only invisible characters", { kind: "tick", words: "\u200b" }, "noWords"],
    // Blank words beside a day, a name or a link are made "" where they're read; sent unmade, they're refused.
    ["invisible words beside a link", { kind: "plain", words: "\u200b", url: "https://pitchup.com" }, "noWords"],
    ["invisible words beside a day", { kind: "date", words: " ", date: "2027-01-12" }, "noWords"],
    ["invisible words beside a name", { kind: "waitingOn", words: "\u2060", waitOn: "Dan" }, "noWords"],
    ["over 1,000 characters", { kind: "plain", words: "a".repeat(1001) }, "tooLong"],
    ["a Date with no day", { kind: "date", words: "Dentist" }, "noDay"],
    ["a day that isn't one: a year half typed", { kind: "tick", words: "Book", date: "0002-01-09" }, "notADay"],
    ["a Waiting on with no one to wait on", { kind: "waitingOn", words: "about the quote", waitOn: " " }, "noName"],
    ["an address that isn't one", { kind: "plain", words: "Farm", url: "https://" }, "badAddress"],
    ["a To do on a Date", { kind: "date", words: "Dentist", date: "2027-01-12", todo: jo.personId }, "invalid"],
  ] as const)("%s: %s", (_what, line, problem) => {
    expect(lineProblem(line)).toBe(problem);
  });

  test.each([
    ["a Date with only its day", { kind: "date", words: "", date: "2027-01-12" }],
    ["a Tick with a text", { kind: "tick", words: "Book a van", todo: kit }],
  ] as const)("none for %s: who a Tick is for is the server's to check against its Members", (_what, line) => {
    expect(lineProblem(line)).toBeUndefined();
  });

  test("none for a bare link that's a list item, as one with no marker after a list item is read: the server takes the kind it's sent", () => {
    expect(lineProblem({ kind: "plain", listItem: true, words: "", url: "https://pitchup.com" })).toBeUndefined();
  });
});

describe("changing a line: its text and its kind's own fields, never its kind; Undo puts them back", () => {
  const plain = lineOn(samsProject, 1, { words: "Kwik Fit is cheapest" });
  const item = lineOn(samsProject, 1, { listItem: true, words: "Milk" });
  const tick = lineOn(samsProject, 1, { kind: "tick", words: "Book a van" });
  const dated = lineOn(samsProject, 1, { kind: "date", words: "Dentist", date: day("2027-01-12") });
  const waiting = lineOn(samsProject, 1, { kind: "waitingOn", words: "about the quote", waitOn: "Dan", since: day("2026-12-10"), chased: day("2026-12-12") });
  const named = lineOn(samsProject, 1, { kind: "tick", words: "Campsite", link: { url: "https://pitchup.com/sites/1", title: "Pitchup", tries: 1 } });

  test("a Tick's date added: the day in the activity, the text with the words", () => {
    const decision = accepted(decide(change(tick, { date: day("2027-01-09") }), sam.personId, page([tick]), now));
    expect(decision.changes[0]).toEqual({
      kind: "updateLine",
      projectId: samsProject.id,
      lineId: tick.id,
      before: {},
      after: { date: "2027-01-09" },
      reworded: { words: "Book a van", replaced: { words: "Book a van", activityId: commandId(2) }, earlierLength: 0 },
    });
    expect(decision.activity).toMatchObject({ verb: "line.changed", before: {}, after: { date: "2027-01-09" }, reworded: true });
  });

  test.each([
    ["a Tick's date changed", lineOn(samsProject, 1, { kind: "tick", words: "Book a van", date: day("2027-01-09") }), { date: day("2027-01-16") }],
    ["a Tick's date taken away", lineOn(samsProject, 1, { kind: "tick", words: "Book a van", date: day("2027-01-09") }), { date: undefined }],
    ["a Date's date changed", dated, { date: day("2027-01-19") }],
    ["a Tick given to Jo", tick, { todo: jo.personId }],
    ["a Tick's person changed", lineOn(samsProject, 1, { kind: "tick", words: "Ring", todo: jo.personId }), { todo: sam.personId }],
    ["a Tick for no one now", lineOn(samsProject, 1, { kind: "tick", words: "Ring", todo: jo.personId }), { todo: undefined }],
    ["a Waiting on's name", waiting, { waitOn: "Bob" }],
    ["a Waiting on's text", waiting, { words: "about the new quote" }],
    ["a link's name", named, { words: "Eastwick Farm" }],
    ["a link's address", named, { url: "https://eastwickfarm.example.com" }],
    ["a list item's text", item, { words: "Oat milk" }],
    ["a Plain line's text", plain, { words: "Kwik Fit is cheapest, ask for Dan" }],
  ] as const)("%s, then Undo, then Redo", (_what, line, fields) => {
    const changed = landed(page([line]), change(line, fields));
    const undone = landed(changed, takeBack(commandId(2), commandId(3)));
    expect(lineIn(undone)).toEqual({ ...line, earlier: [expect.anything(), expect.anything()] });
    const redone = landed(undone, takeBack(commandId(3), commandId(4)));
    expect({ ...lineIn(redone), earlier: [] }).toEqual({ ...lineIn(changed), earlier: [] });
  });

  test("the kind and the list mark stay as they are, and so does a tick", () => {
    const done = { by: jo.personId, at: now };
    expect(lineIn(landed(page([item]), change(item, { words: "Oat milk" })))).toMatchObject({ kind: "plain", listItem: true, words: "Oat milk" });
    expect(lineIn(landed(page([{ ...tick, done }]), change({ ...tick, done }, { words: "Book a big van", date: day("2027-01-09") })))).toMatchObject({ kind: "tick", done, date: "2027-01-09" });
  });

  test("Izzy has left: Sam's Save of a Tick still For Izzy keeps it, and changes its text; giving one to Izzy is invalid", () => {
    const izzys = lineOn(samsProject, 1, { kind: "tick", words: "Feed the cat", todo: izzy.personId });
    expect(lineIn(landed(page([izzys]), change(izzys, { words: "Feed the cat at six" })))).toMatchObject({ words: "Feed the cat at six", todo: izzy.personId });
    expect(decide(change(tick, { todo: izzy.personId }), sam.personId, page([tick]), now)).toEqual(invalid);
  });

  test("a Waiting on given a new name is still since the day it became one, and keeps its last chase", () => {
    expect(lineIn(landed(page([waiting]), change(waiting, { waitOn: "Bob" })))).toMatchObject({ waitOn: "Bob", words: "about the quote", since: "2026-12-10", chased: "2026-12-12" });
  });

  test("a new address is fetched for its title again; the same address keeps it", () => {
    expect(lineIn(landed(page([named]), change(named, { url: "https://eastwickfarm.example.com" })))?.link).toEqual({ url: "https://eastwickfarm.example.com" });
    expect(lineIn(landed(page([named]), change(named, { words: "Eastwick Farm" })))?.link).toEqual(named.link);
  });

  test("Sat 9 Jan: a Date's text can be emptied, as its day still shows; a Plain line's can't", () => {
    expect(decide(change(dated, { words: "" }), sam.personId, page([dated]), now).outcome).toBe("accepted");
    expect(decide(change(plain, { words: "" }), sam.personId, page([plain]), now)).toEqual(invalid);
  });

  test.each([
    ["nothing changed", tick, {}],
    ["a Date's date taken away", dated, { date: undefined }],
    ["a date on a Plain line", plain, { date: day("2027-01-12") }],
    ["a date on a Waiting on", waiting, { date: day("2027-01-12") }],
    ["a person on a Date", dated, { todo: jo.personId }],
    ["a person on a list item", item, { todo: jo.personId }],
    ["a Tick for someone who isn't a Member", tick, { todo: kit }],
    ["a Tick for a Member who left", tick, { todo: izzy.personId }],
    ["a Waiting on's name taken away", waiting, { waitOn: undefined }],
    ["a blank Waiting on name", waiting, { waitOn: "  " }],
    ["a name on a Tick", tick, { waitOn: "Dan" }],
    ["an address on a line with no link", tick, { url: "https://pitchup.com" }],
    ["a link's address taken away", named, { url: undefined }],
    ["an address that isn't one", named, { url: "javascript:alert(1)" }],
    ["text over two lines", tick, { words: "Book\na van" }],
  ] as const)("%s is invalid", (_what, line, fields) => {
    expect(decide(change(line, fields), sam.personId, page([line]), now)).toEqual(invalid);
  });

  test.each([
    ["dropped", { dropped: { by: jo.personId, at: now } }],
    ["over (Still waiting? No)", { ended: { by: jo.personId, at: now } }],
  ])("a line that's %s is changedSince", (_what, fields) => {
    const line = { ...waiting, ...fields };
    expect(decide(change(line, { words: "about the new quote" }), sam.personId, page([line]), now)).toEqual(changedSince);
  });

  test("Jo changed the date while Sam had the menu open: Sam's Save is changedSince, and Jo's date stays", () => {
    const josChange = landed(page([dated]), change(dated, { date: day("2027-01-19") }, commandId(5)), jo.personId);
    expect(decide(change(dated, { date: day("2027-01-26") }, commandId(6)), sam.personId, josChange, now)).toEqual(changedSince);
    expect(decide(change(dated, { date: day("2027-01-26"), lastChange: commandId(5) }, commandId(6)), sam.personId, josChange, now).outcome).toBe("accepted");
  });

  describe("Undo and Redo never put back a To do for someone who has left (review of 3a, finding 2)", () => {
    const wasIzzys = lineOn(samsProject, 1, { kind: "tick", words: "Ring the vet", earlier: [{ words: "Ring the vet", activityId: commandId(30) }] });
    const unassigned = { id: commandId(30), circleId: home.id, by: sam.personId, at: now, verb: "line.changed" as const, projectId: samsProject.id, lineId: wasIzzys.id, before: { todo: izzy.personId }, after: {}, reworded: true as const };
    const added = lineOn(samsProject, 2, { kind: "tick", words: "Izzy feed the cat", todo: izzy.personId, removedAt: now });
    const adding = { id: commandId(31), circleId: home.id, by: sam.personId, at: now, verb: "line.added" as const, projectId: samsProject.id, lineId: added.id, after: { kind: "tick" as const, todo: izzy.personId } };
    const undoingAdd = { ...adding, id: commandId(32), verb: "takenBack" as const, before: {}, after: { removedAt: now }, undoes: adding.id };

    test.each([
      ["the Undo of a change that took Izzy off it", [wasIzzys], [unassigned], commandId(30)],
      ["the Redo of an add For Izzy", [added], [adding, undoingAdd], commandId(32)],
    ])("%s is changedSince", (_what, lines, activity, activityId) => {
      const snapshot = homeWith({ projects: [samsProject], lines, activity });
      expect(decide({ type: "takeBack", id: commandId(40), circleId: home.id, activityId }, sam.personId, snapshot, now)).toEqual(changedSince);
    });
  });

  test.each([
    ["the names a Waiting on keeps", { ...waiting, earlier: [{ words: "a", waitOn: "a".repeat(300_000), activityId: commandId(40) }] }, { waitOn: "Bob" }],
    ["the addresses a link keeps", { ...named, earlier: [{ words: "a", link: { url: "a".repeat(150_000), title: "a".repeat(150_000) }, activityId: commandId(40) }] }, { words: "Eastwick Farm" }],
  ] as const)("%s count towards what fits in storage", (_what, big, fields) => {
    expect(decide(change(big, { ...fields, lastChange: commandId(40) }), sam.personId, page([big]), now)).toEqual({ outcome: "refused", reason: "tooManyChanges" });
  });
});
