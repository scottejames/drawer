// Slice 3's cues (ADR 0005, "The cues from 16 Dec 2026 (slice 3): one table"), row by row, and the real moments in
// rounds/slice-3-proposal.md. Dates are read on Wed 16 Dec 2026 unless a test says otherwise.
import { describe, expect, test } from "vitest";
import type { LocalDate } from "../dates";
import { izzy, jo, lineOn, personId, projectBy, sam } from "../fixtures";
import type { Line, Member } from "../records";
import { infer, inferEdited, inferPasted, wordsToEdit, type Reading } from "./infer";

const on = (today: string, members: readonly Member[] = [sam, jo, izzy]): Reading => ({ today: today as LocalDate, members, reader: sam.personId });
const reading = on("2026-12-16");
const read = (typed: string, above?: Partial<Line>, escape?: Parameters<typeof infer>[2]) =>
  infer(typed, above && lineOn(projectBy(sam, 1), 1, above), escape, reading);
const tick: Partial<Line> = { kind: "tick", words: "Ring the garage" };

describe("1. '-- ' or '—' at the start: a Tick, whatever else it says", () => {
  test.each([
    ["-- Ring the garage", {}, "Tick"],
    ["-- Book a van for Sat 9 Jan", { date: "2027-01-09", dateText: "Sat 9 Jan" }, "Tick · Sat 9 Jan"],
    ["—Book a van 9/1/2027", { date: "2027-01-09", dateText: "9/1/2027" }, "Tick · Sat 9 Jan"],
    // A date today is today's, not past.
    ["-- Collect the tree 16 Dec", { date: "2026-12-16", dateText: "16 Dec" }, "Tick · Wed 16 Dec"],
    // Past only with its year typed; with none, it's the next one coming (Scott, 17 Dec, #35).
    ["-- Paid deposit 12 Dec 2026", {}, "Tick (12 Dec is past, kept as words)"],
    ["-- Paid deposit 12 Dec", { date: "2027-12-12", dateText: "12 Dec" }, "Tick · Sun 12 Dec 2027"],
    ["-- Book the van Wed 12 Jan", {}, "Tick (12 Jan is a Tuesday, kept as words)"],
    ["-- @Jo book the van Sat 9 Jan", { date: "2027-01-09", dateText: "Sat 9 Jan", todo: jo.personId }, "Tick · Sat 9 Jan · For Jo"],
    ["-- Jo to ring the garage", { todo: jo.personId }, "Tick · For Jo"],
    ["-- @Sam pay 12 Dec 2026", { todo: sam.personId }, "Tick · For you (12 Dec is past, kept as words)"],
    // Later rows never take it over, a ":" at the end included.
    ["-- waiting on Dan", {}, "Tick"],
    ["-- Sat 9 Jan:", { date: "2027-01-09", dateText: "Sat 9 Jan" }, "Tick · Sat 9 Jan"],
    ["-- Is 18 Dec OK?", { date: "2026-12-18", dateText: "18 Dec" }, "Tick · Fri 18 Dec"],
    ["-- Things to pack:", {}, "Tick"],
  ])("%j", (typed, fields, label) => {
    expect(read(typed)).toEqual({ kind: "tick", words: typed.replace(/^(--|—)\s*/u, ""), ...fields, label, offers: ["plain"] });
  });
});

describe("2. '- ' at the start: a list item, reading no date or name", () => {
  test.each(["- Sat 9 Jan van", "- Sat 9 Jan:", "- @Jo milk", "- waiting on Dan", "- Did Jo say 18 Dec?"])("%j", (typed) => {
    expect(read(typed)).toEqual({ kind: "plain", listItem: true, words: typed.slice(2), label: "List item", offers: ["tick"] });
  });

  test("a tap on its label makes it a Tick, read as if typed with '-- '", () => {
    expect(read("- Sat 9 Jan van", undefined, "tick")).toMatchObject({ kind: "tick", words: "Sat 9 Jan van", date: "2027-01-09", label: "Tick · Sat 9 Jan" });
  });
});

describe("5. a date, ending in '?': in 3a a plain Date, and asking to agree comes later", () => {
  test.each([
    ["Did Jo say 18 Dec?", "2026-12-18", "18 Dec", "Fri 18 Dec"],
    ["Jo, is 12 Jan OK for the dentist?", "2027-01-12", "12 Jan", "Tue 12 Jan"],
    // It comes before Waiting on.
    ["waiting on Dan till 14 Jan?", "2027-01-14", "14 Jan", "Thu 14 Jan"],
  ])("%j", (typed, date, dateText, day) => {
    expect(read(`${typed}  `)).toEqual({ kind: "date", words: typed, date, dateText, label: `Date · ${day}. Asking to agree comes later`, offers: ["date", "tick", "plain"] });
  });

  test("a plain Date tapped, then the date typed away: the line reads as it would untapped", () => {
    expect(read("Did @Jo say?", undefined, "date")).toMatchObject({ kind: "tick", todo: jo.personId });
  });

  test("with a past date it's no ask: it goes on down the table (the lead's reading 5)", () => {
    expect(read("Did Jo say 12 Dec 2026?")).toEqual({ kind: "plain", words: "Did Jo say 12 Dec 2026?", label: "Plain (12 Dec is past, kept as words)", offers: ["tick"] });
  });
});

describe("6. 'waiting on' or 'waiting for' at the start, then a name: Waiting on", () => {
  test.each([
    ["waiting on Dan about the quote", "Dan", "Dan about the quote"],
    ["Waiting for Dan", "Dan", "Dan"],
    ["waiting on the plumber about the quote", "the plumber", "the plumber about the quote"],
    ["waiting on the man from the market stall", "the man from the market stall", "the man from the market stall"],
    // A date stays in the words.
    ["waiting on Dan for Thu 14 Jan", "Dan", "Dan for Thu 14 Jan"],
    ["waiting on Dan, Jo's brother", "Dan", "Dan, Jo's brother"],
    ["waiting on Dan to ring back", "Dan", "Dan to ring back"],
    ["waiting on Dan re the boiler", "Dan", "Dan re the boiler"],
    ["waiting on Mr and Mrs Smith next door", "Mr and Mrs Smith", "Mr and Mrs Smith next door"],
    // A Member's name counts without a capital, as typed.
    ["waiting on jo since Monday", "jo", "jo since Monday"],
  ])("%j is waiting on %j", (typed, waitOn, words) => {
    expect(read(typed)).toEqual({ kind: "waitingOn", words, waitOn, label: `Waiting on ${waitOn}`, offers: ["plain", "tick"] });
  });

  test.each(["waiting on a reply", "waiting on", "waiting on, Dan", "waiting room 4", "I'm waiting on Dan"])("%j isn't one", (typed) => {
    expect(read(typed).kind).toBe("plain");
  });

  test("two lines waiting on the same person are both Waiting on (LATER.md's inference gaps)", () => {
    expect(read("waiting on Dan about the deposit", { kind: "waitingOn", waitOn: "Dan", words: "Dan about the quote" })).toMatchObject({ kind: "waitingOn", waitOn: "Dan" });
  });

});

describe("7. a date, unmarked, today or later with a matching weekday: a Date", () => {
  test.each([
    ["Dentist 12 Jan", "12 Jan", "2027-01-12", "Tue 12 Jan"],
    ["Dentist Tue 12 Jan", "Tue 12 Jan", "2027-01-12", "Tue 12 Jan"],
    // A time stays in the words, and the label never claims one.
    ["Dentist 12 Jan 3pm", "12 Jan", "2027-01-12", "Tue 12 Jan"],
    // "@Jo" stays words (the lead's reading 2).
    ["Dentist 12 Jan @Jo", "12 Jan", "2027-01-12", "Tue 12 Jan"],
    ["Campsite 1 Aug 2027", "1 Aug 2027", "2027-08-01", "Sun 1 Aug 2027"],
  ])("%j", (typed, dateText, date, day) => {
    expect(read(typed)).toEqual({ kind: "date", words: typed, date, dateText, label: `Date · ${day}`, offers: ["tick", "plain"] });
  });

  test("under a Tick it's still a Date: type '-- ' for a Tick with a date (the lead's reading 4)", () => {
    expect(read("Dentist 12 Jan", tick)).toMatchObject({ kind: "date", label: "Date · Tue 12 Jan" });
  });


  describe("a date that isn't used goes on down the table, and the label says why", () => {
    test.each([
      ["2027-01-13", "Dentist 12 Jan 2027", undefined, "Plain (12 Jan is past, kept as words)"],
      // With no year typed, the day after is next year's (Scott, 17 Dec, #35).
      ["2027-01-13", "Dentist 12 Jan", undefined, "Date · Wed 12 Jan 2028"],
      ["2027-01-11", "Dentist 12 Jan", undefined, "Date · Tue 12 Jan"],
      // A January date typed in late December.
      ["2026-12-20", "Dentist 12 Jan", undefined, "Date · Tue 12 Jan"],
      ["2027-12-20", "Dentist Tue 12 Jan", undefined, "Plain (12 Jan is a Wednesday, kept as words)"],
      ["2026-12-16", "Paid £30 on 12 Dec 2026", tick, "Tick (like the line above; 12 Dec is past, kept as words)"],
      ["2026-12-16", "Ring @Jo about 12 Dec 2026", undefined, "Tick · For Jo (12 Dec is past, kept as words)"],
    ])("on %s, %j", (today, typed, above, label) => {
      expect(infer(typed, above && lineOn(projectBy(sam, 1), 1, above), undefined, on(today)).label).toBe(label);
    });

    test("two dates count as none, and say nothing", () => {
      expect(read("Camp 9 Jan to 11 Jan")).toEqual({ kind: "plain", words: "Camp 9 Jan to 11 Jan", label: "Plain", offers: ["tick"] });
    });
  });
});

describe("8. '@Jo' anywhere, or 'Jo to' at the start, for a Member: a Tick For Jo", () => {
  const joe: Member = { circleId: jo.circleId, personId: personId(9), name: "Joe" };
  const withJoe = on("2026-12-16", [sam, jo, joe, izzy]);

  test.each([
    ["@Jo book the van", jo.personId, "Tick · For Jo"],
    ["Book the van @jo", jo.personId, "Tick · For Jo"],
    ["Jo to ring the garage", jo.personId, "Tick · For Jo"],
    ["jo to ring the garage", jo.personId, "Tick · For Jo"],
    ["@Sam ring the garage", sam.personId, "Tick · For you"],
    // The first name in the line.
    ["Tell @Jo and @Sam", jo.personId, "Tick · For Jo"],
    ["Jo to tell @Sam", jo.personId, "Tick · For Jo"],
  ])("%j", (typed, todo, label) => {
    expect(read(typed)).toEqual({ kind: "tick", words: typed, todo, label, offers: ["plain"] });
  });

  test("two names starting at one place: the longer, whole", () => {
    const ellie: Member = { circleId: jo.circleId, personId: personId(10), name: "Ellie" };
    const ellieMae: Member = { circleId: jo.circleId, personId: personId(11), name: "Ellie Mae" };
    expect(infer("@Ellie Mae to bring the tent", undefined, undefined, on("2026-12-16", [ellie, ellieMae]))).toMatchObject({ todo: ellieMae.personId });
    expect(infer("@Ellie to bring the tent", undefined, undefined, on("2026-12-16", [ellie, ellieMae]))).toMatchObject({ todo: ellie.personId });
  });

  test("a two-word name ('Jo T', as on the test site) is matched whole: '@Jo' isn't her, '@Jo T' and 'Jo T to' are (household check, 16 Dec)", () => {
    const joT: Member = { circleId: jo.circleId, personId: personId(12), name: "Jo T" };
    const withJoT = (members: Member[]) => on("2026-12-16", members);
    expect(infer("@Jo ring the garage", undefined, undefined, withJoT([sam, joT]))).toMatchObject({ kind: "plain" });
    expect(infer("@Jo T ring the garage", undefined, undefined, withJoT([sam, joT]))).toMatchObject({ todo: joT.personId, label: "Tick · For Jo T" });
    expect(infer("Jo T to ring the landlord", undefined, undefined, withJoT([sam, joT]))).toMatchObject({ todo: joT.personId });
    // With a Member called Jo too, "@Jo" is that Jo's: what the test site's Sam saw.
    expect(infer("@Jo ring the garage", undefined, undefined, withJoT([sam, jo, joT]))).toMatchObject({ todo: jo.personId, label: "Tick · For Jo" });
  });

  test("Jo and Joe are both Members: only a whole name counts", () => {
    expect(infer("@Jo ring the garage", undefined, undefined, withJoe)).toMatchObject({ todo: jo.personId, label: "Tick · For Jo" });
    expect(infer("@Joe ring the garage", undefined, undefined, withJoe)).toMatchObject({ todo: joe.personId, label: "Tick · For Joe" });
    expect(infer("Joe to ring the garage", undefined, undefined, withJoe)).toMatchObject({ todo: joe.personId });
    // Without Joe in the Circle, "@Joe" isn't Jo.
    expect(read("@Joe ring the garage")).toMatchObject({ kind: "plain" });
  });

  test.each([
    ["someone who isn't a Member", "@Kit ring the garage"],
    ["a Member who left", "@Izzy ring the garage"],
    ["an email address", "Write to sam@example.com"],
    ["'Jo to' not at the start", "Ask if Jo to drive"],
    ["'@' not starting a word", "Ring Jo@home"],
  ])("%s is just words", (_what, typed) => {
    expect(read(typed)).toMatchObject({ kind: "plain", words: typed });
  });
});

// Scott, 17 Dec 2026 (#34): a line ending ":" is always a Heading, whatever it holds, "@Name" included; only "-- " and
// "- " come first.
describe("4. a line ending ':' is always a Heading, even with a date in it", () => {
  test.each([
    ["Sat 9 Jan:", "Sat 9 Jan"],
    ["Camp, Sat 9 Jan to Sun 10 Jan:", "Camp, Sat 9 Jan to Sun 10 Jan"],
    ["Dentist 12 Jan:", "Dentist 12 Jan"],
    ["Paid 12 Dec 2026:", "Paid 12 Dec 2026"],
    ["Fri 12 Jan:", "Fri 12 Jan"],
    ["waiting on Dan:", "waiting on Dan"],
    ["Waiting for Dan till 14 Jan:", "Waiting for Dan till 14 Jan"],
    ["Jo to bring:", "Jo to bring"],
    ["Ring @Jo:", "Ring @Jo"],
    ["@Jo and @Sam, bring:", "@Jo and @Sam, bring"],
  ])("%j", (typed, words) => {
    expect(read(typed)).toEqual({ kind: "heading", words, label: "Heading", offers: ["keepPlain"] });
  });

  test("its tap keeps it Plain, the date kept as words", () => {
    expect(read("Sat 9 Jan:", undefined, "keepPlain")).toEqual({ kind: "plain", words: "Sat 9 Jan:", label: "Plain", offers: [], keptPlain: true });
  });

  test("in the editor, a Date given a ':' at the end becomes a Heading", () => {
    const dated = lineOn(projectBy(sam, 1), 1, { kind: "date", words: "Sat 9 Jan", date: "2027-01-09" as LocalDate, dateText: "Sat 9 Jan" });
    expect(inferEdited("Sat 9 Jan:", dated, undefined, reading)).toMatchObject({ kind: "heading", words: "Sat 9 Jan" });
  });

  test("in a paste too", () => {
    expect(inferPasted("Sat 9 Jan:\nBook a van", undefined, reading).map(({ kind }) => kind)).toEqual(["heading", "plain"]);
  });
});

describe("4 and 9: a heading, and otherwise like the line above, as in slice 2", () => {
  test("a ':' at the end with no cue before it is a Heading", () => {
    expect(read("Tyres:")).toEqual({ kind: "heading", words: "Tyres", label: "Heading", offers: ["keepPlain"] });
  });

  test("after a Tick, a Tick; its label offers Plain", () => {
    expect(read("Check the spare", tick)).toEqual({ kind: "tick", words: "Check the spare", label: "Tick (like the line above)", offers: ["plain"] });
  });

  test("after a Date or a Waiting on, Plain", () => {
    expect(read("Bring the forms", { kind: "date", words: "Dentist 12 Jan", date: "2027-01-12" as LocalDate, dateText: "12 Jan" })).toMatchObject({ kind: "plain", label: "Plain" });
    expect(read("Chased by text", { kind: "waitingOn", words: "Dan", waitOn: "Dan" })).toMatchObject({ kind: "plain" });
  });
});

describe("LATER.md's inference gaps (round 10), now decided", () => {
  test("information typed under a Tick is a Tick: accepted, as the label says so and one tap makes it Plain", () => {
    expect(read("Theo says no to the shirt", tick)).toMatchObject({ kind: "tick", label: "Tick (like the line above)", offers: ["plain"] });
  });

  test.each(["Excess:", "Ref:"])("%j alone is a Heading: accepted (Scott, 16 Dec: any line ending ':')", (typed) => {
    expect(read(typed).kind).toBe("heading");
  });
});

describe("a paste is read exactly as typing would, line by line", () => {
  test("dates, waiting ons, names and markers", () => {
    const pasted = inferPasted("Dentist 12 Jan\nwaiting on Dan\n@Jo ring the garage\nDid Jo say 18 Dec?\n-- Pay 12 Dec 2026\nand the deposit\n- Sat 9 Jan van", undefined, reading);
    expect(pasted.map(({ kind, label }) => [kind, label])).toEqual([
      ["date", "Date · Tue 12 Jan"],
      ["waitingOn", "Waiting on Dan"],
      ["tick", "Tick · For Jo"],
      ["date", "Date · Fri 18 Dec. Asking to agree comes later"],
      ["tick", "Tick (12 Dec is past, kept as words)"],
      ["tick", "Tick (like the line above)"],
      ["plain", "List item"],
    ]);
  });
});

describe("the line editor: only a cue in the words changes a saved kind", () => {
  const dated = lineOn(projectBy(sam, 1), 1, { kind: "date", words: "Dentist 12 Jan", date: "2027-01-12" as LocalDate, dateText: "12 Jan" });
  const waiting = lineOn(projectBy(sam, 1), 2, { kind: "waitingOn", words: "Dan about the quote", waitOn: "Dan" });

  test.each([
    [dated, "Dentist 12 Jan"],
    [waiting, "waiting on Dan about the quote"],
  ])("%#: it opens as words that read back as the same line", (line, opened) => {
    expect(wordsToEdit(line)).toBe(opened);
    expect(inferEdited(opened, line, undefined, reading)).toMatchObject({ kind: line.kind, words: line.words });
  });

  test("a Date whose day has passed stays a Date when its words are fixed, if its date text is the same", () => {
    const after = on("2027-01-13");
    expect(inferEdited("Dentist at Smiths 12 Jan", dated, undefined, after)).toMatchObject({ kind: "date", date: "2027-01-12", label: "Date · Tue 12 Jan" });
    expect(inferEdited("Dentist 11 Jan 2027", dated, undefined, after)).toMatchObject({ kind: "plain", label: "Plain (11 Jan is past, kept as words)" });
    // Another day with no year is the next one coming, as when typing.
    expect(inferEdited("Dentist 11 Jan", dated, undefined, after)).toMatchObject({ kind: "date", date: "2028-01-11" });
  });

  test("a Date more than half a year past keeps its own year when its words are fixed, not next year's (review of 3a, finding 3)", () => {
    const party = lineOn(projectBy(sam, 1), 3, { kind: "date", words: "Party 12 May", date: "2026-05-12" as LocalDate, dateText: "12 May" });
    expect(inferEdited("Party at the hall 12 May", party, undefined, reading)).toMatchObject({ kind: "date", date: "2026-05-12", label: "Date · Tue 12 May 2026" });
  });

  test("a past Date ending '?' keeps its date but asks nothing: a past date never asks (review of 3a, finding 4)", () => {
    const asked = lineOn(projectBy(sam, 1), 4, { kind: "date", words: "Did Jo say 1 Dec?", date: "2026-12-01" as LocalDate, dateText: "1 Dec" });
    expect(inferEdited("Did Jo really say 1 Dec?", asked, undefined, reading)).toMatchObject({ kind: "date", date: "2026-12-01", label: "Date · Tue 1 Dec", offers: ["tick", "plain"] });
  });
});

describe("a tap on the label: the rows' offers, each read with the words as typed", () => {
  test.each([
    // Row 5: a plain Date, a Tick with that date, or Plain.
    ["Did Jo say 18 Dec?", "date", { kind: "date", words: "Did Jo say 18 Dec?", date: "2026-12-18", dateText: "18 Dec", label: "Date · Fri 18 Dec", offers: ["tick", "plain"] }],
    ["Did Jo say 18 Dec?", "tick", { kind: "tick", words: "Did Jo say 18 Dec?", date: "2026-12-18", dateText: "18 Dec", label: "Tick · Fri 18 Dec", offers: ["plain"] }],
    ["Did Jo say 18 Dec?", "plain", { kind: "plain", words: "Did Jo say 18 Dec?", label: "Plain", offers: ["tick"] }],
    // Row 6: Plain or Tick.
    ["waiting on Dan about the quote", "plain", { kind: "plain", words: "waiting on Dan about the quote", label: "Plain", offers: ["tick"] }],
    ["waiting on Dan about the quote", "tick", { kind: "tick", words: "waiting on Dan about the quote", label: "Tick", offers: ["plain"] }],
    // Row 7: a Tick with that date (For Jo too), or Plain with the date kept as words.
    ["Dentist 12 Jan @Jo", "tick", { kind: "tick", words: "Dentist 12 Jan @Jo", date: "2027-01-12", dateText: "12 Jan", todo: jo.personId, label: "Tick · Tue 12 Jan · For Jo", offers: ["plain"] }],
    ["Dentist 12 Jan @Jo", "plain", { kind: "plain", words: "Dentist 12 Jan @Jo", label: "Plain", offers: ["tick"] }],
  ] as const)("%j tapped %s", (typed, escape, expected) => {
    expect(read(typed, undefined, escape)).toEqual(expected);
  });
});
