// The line-model reset (Scott, 17 Dec 2026, #95; rounds/line-model-reset-proposal.md, "Lead's synthesis"): what's
// typed is read once, on Add, into a line's kind, text and fields, in one order. Each line is read on its own words,
// except that a list item carries on into a line after it with no cue of its own (Scott, 18 Dec 2026).
// Dates are read on Wed 16 Dec 2026.
import { describe, expect, test } from "vitest";
import type { LocalDate } from "../dates";
import { izzy, jo, now, personId, sam } from "../fixtures";
import type { Member } from "../records";
import { readAsPlain, readLine, readPaste, splitPaste, type Reading, type TypedLine } from "./read-line";

const theo: Member = { circleId: jo.circleId, personId: personId(5), name: "Theo" };
const on = (members: readonly Member[] = [sam, jo, izzy, theo]): Reading => ({ today: "2026-12-16" as LocalDate, members });
const read = (typed: string) => readLine(typed, on());
const day = (date: string) => date as LocalDate;
const line = (fields: Partial<TypedLine> & Pick<TypedLine, "kind" | "words">): TypedLine => ({ notRead: [], ...fields });

describe("1. a marker at the start: '-- ' or a long dash a Tick, '- ' a list item, 'waiting on' a Waiting on", () => {
  test.each(["-- Ring the garage", "—Ring the garage", "— Ring the garage", "  --   Ring the garage  "])("%j is a Tick", (typed) => {
    expect(read(typed)).toEqual(line({ kind: "tick", words: "Ring the garage" }));
  });

  test.each(["- Milk", "  -   Milk  "])("%j is a list item", (typed) => {
    expect(read(typed)).toEqual(line({ kind: "plain", listItem: true, words: "Milk" }));
  });

  test.each(["- Sat 9 Jan van", "- @Jo milk", "- Things to pack:", "- waiting on Dan", "- Did Jo say 18 Dec?"])("a list item reads nothing else: %j", (typed) => {
    expect(read(typed)).toEqual(line({ kind: "plain", listItem: true, words: typed.slice(2) }));
  });

  test.each(["* Milk", "• Milk", "-5 degrees tonight", "Milk - and eggs", "--Ring", "--", "-", "—"])("%j isn't a marker: Plain, as typed", (typed) => {
    expect(read(typed)).toEqual(line({ kind: "plain", words: typed }));
  });

  test.each([
    ["waiting on Dan about the quote", "Dan", "about the quote"],
    ["Waiting for Dan", "Dan", ""],
    ["waiting on the plumber about the quote", "the plumber", "about the quote"],
    // The name is a Member's, else the next word, or "the" and one word: the menu fixes the rest (R3).
    ["waiting on Mr and Mrs Smith next door", "Mr", "and Mrs Smith next door"],
    ["waiting on British Gas re the meter", "British", "Gas re the meter"],
    ["waiting on mum's friend Pat", "mum's", "friend Pat"],
    // Punctuation right after the name goes with it.
    ["waiting on Dan, Jo's brother", "Dan", "Jo's brother"],
    ["waiting on Dan:", "Dan", ""],
    // A Member's name counts whole, as typed.
    ["waiting on jo since Monday", "jo", "since Monday"],
    // A date in it stays in the text (R2).
    ["waiting on Dan until 9 Jan", "Dan", "until 9 Jan"],
  ])("%j is waiting on %j, with the text %j", (typed, waitOn, words) => {
    expect(read(typed)).toEqual(line({ kind: "waitingOn", waitOn, words }));
  });

  test("a Member's name of two words is read whole", () => {
    const joT: Member = { circleId: jo.circleId, personId: personId(12), name: "Jo T" };
    expect(readLine("waiting on Jo T about the car", on([sam, joT]))).toEqual(line({ kind: "waitingOn", waitOn: "Jo T", words: "about the car" }));
  });

  test.each(["waiting on", "waiting on , Dan", "waiting room 4", "I'm waiting on Dan", "waiting on the", "waiting on The.", "waiting on \u200b"])("%j isn't a Waiting on", (typed) => {
    expect(read(typed)).toEqual(line({ kind: "plain", words: typed }));
  });

  test.each(["waiting on https://dan.example.com", "waiting on the https://dan.example.com"])("an address is no one to wait on, after \"the\" or not: %j is Plain, and the address is still its link", (typed) => {
    expect(read(typed)).toEqual(line({ kind: "plain", words: typed.replace(" https://dan.example.com", ""), url: "https://dan.example.com" }));
  });

  describe("inside a Tick, a date is its date and '@Name' who it's for: only the date and the '@' come out", () => {
    test.each([
      ["-- Book a van 9 Jan @Theo", { words: "Book a van Theo", date: day("2027-01-09"), todo: theo.personId }],
      ["-- Book a van for Sat 9 Jan", { words: "Book a van for", date: day("2027-01-09") }],
      ["—Book a van 9/1/2027", { words: "Book a van", date: day("2027-01-09") }],
      ["-- Collect the tree 16 Dec", { words: "Collect the tree", date: day("2026-12-16") }],
      ["-- Ring @Jo:", { words: "Ring Jo:", todo: jo.personId }],
      ["-- waiting on Dan", { words: "waiting on Dan" }],
      ["-- Things to pack:", { words: "Things to pack:" }],
    ])("%j", (typed, fields) => {
      expect(read(typed)).toEqual(line({ kind: "tick", ...fields }));
    });

    test.each([
      ["-- Paid deposit 12 Dec 2026", "12 Dec is past"],
      ["-- Book the van Wed 12 Jan", "12 Jan is a Tuesday"],
      ["-- Camp 9 Jan to 11 Jan", "more than one date"],
      ["-- @Kit bring the tent", "Kit isn't a Member"],
    ])("%j keeps its words and says why: %s", (typed, why) => {
      expect(read(typed)).toEqual(line({ kind: "tick", words: typed.slice(3), notRead: [why] }));
    });
  });
});

describe("2. else ':' at the end: a Heading, whatever it holds", () => {
  test.each([
    ["Tyres:", "Tyres"],
    ["Sat 9 Jan:", "Sat 9 Jan"],
    ["Ring @Jo:", "Ring @Jo"],
    ["Day 1: Saturday:", "Day 1: Saturday"],
    ["  Things to take to the campsite in July:  ", "Things to take to the campsite in July"],
  ])("%j is a Heading %j", (typed, words) => {
    expect(read(typed)).toEqual(line({ kind: "heading", words }));
  });

  test.each(["Tyres: Kwik Fit", ":"])("%j isn't a Heading", (typed) => {
    expect(read(typed).kind).toBe("plain");
  });
});

describe("3. else one date: a Date, the date out of the text and nothing else tidied", () => {
  test.each([
    ["Dentist 12 Jan", "2027-01-12", "Dentist"],
    ["Pay by 12 Jan", "2027-01-12", "Pay by"],
    ["Dentist Tue 12 Jan, Oakfield", "2027-01-12", "Dentist, Oakfield"],
    ["Dentist 12 Jan 3pm", "2027-01-12", "Dentist 3pm"],
    ["Campsite 1 Aug 2027", "2027-08-01", "Campsite"],
    ["Sat 9 Jan", "2027-01-09", ""],
    // No year: the next one coming, so this is next December's (#35); the preview shows its year.
    ["Paid Dan 12 Dec", "2027-12-12", "Paid Dan"],
    // An @Name after the date isn't read: a Date is for no one.
    ["Pay by 12 Jan @Jo", "2027-01-12", "Pay by @Jo"],
  ])("%j is a Date on %s, with the text %j", (typed, date, words) => {
    expect(read(typed)).toEqual(line({ kind: "date", date: day(date), words }));
  });

  test.each([
    ["Paid £30 on 12 Dec 2026", "12 Dec is past"],
    ["Dentist Wed 12 Jan", "12 Jan is a Tuesday"],
    ["Camp 9 Jan to 11 Jan", "more than one date"],
    ["Camp 12-14 Jan", "12-14 Jan is a range"],
  ])("%j has no date and stays Plain, as typed: %s", (typed, why) => {
    expect(read(typed)).toEqual(line({ kind: "plain", words: typed, notRead: [why] }));
  });

  test("a date that isn't read goes on down the order: an @Name after it still makes a Tick", () => {
    expect(read("Ring @Jo about 12 Dec 2026")).toEqual(line({ kind: "tick", words: "Ring Jo about 12 Dec 2026", todo: jo.personId, notRead: ["12 Dec is past"] }));
  });

  test("a range in a Tick keeps its words: the Tick has no date", () => {
    expect(read("-- Pack for 12–14 Jan")).toEqual(line({ kind: "tick", words: "Pack for 12–14 Jan", notRead: ["12–14 Jan is a range"] }));
  });

  test("a number and a dash not right before the day is no range", () => {
    expect(read("Camp for 2-3 nights from 14 Jan")).toEqual(line({ kind: "date", date: day("2027-01-14"), words: "Camp for 2-3 nights from" }));
  });

  test("'12 Janets party' holds no date", () => {
    expect(read("Cake for 12 Janets party")).toEqual(line({ kind: "plain", words: "Cake for 12 Janets party" }));
  });
});

describe("4. else '@Name' of a Member who can see the page: a Tick for them, only the '@' taken out", () => {
  const joe: Member = { circleId: jo.circleId, personId: personId(9), name: "Joe" };

  test.each([
    ["@Jo book the van", "Jo book the van", jo.personId],
    ["Ask @Jo for the key", "Ask Jo for the key", jo.personId],
    ["Book the van @jo", "Book the van jo", jo.personId],
    ["@Sam ring the garage", "Sam ring the garage", sam.personId],
    // The first in the line is the one it's for; another stays as typed.
    ["Tell @Jo and @Sam", "Tell Jo and @Sam", jo.personId],
  ])("%j is a Tick %j", (typed, words, todo) => {
    expect(read(typed)).toEqual(line({ kind: "tick", words, todo }));
  });

  test("two names starting at one place: the longer, whole", () => {
    const ellie: Member = { circleId: jo.circleId, personId: personId(10), name: "Ellie" };
    const ellieMae: Member = { circleId: jo.circleId, personId: personId(11), name: "Ellie Mae" };
    expect(readLine("@Ellie Mae to bring the tent", on([ellie, ellieMae]))).toMatchObject({ todo: ellieMae.personId, words: "Ellie Mae to bring the tent" });
    expect(readLine("@Ellie to bring the tent", on([ellie, ellieMae]))).toMatchObject({ todo: ellie.personId });
  });

  test("Jo and Joe are both Members: only a whole name counts", () => {
    expect(readLine("@Jo ring the garage", on([sam, jo, joe]))).toMatchObject({ todo: jo.personId });
    expect(readLine("@Joe ring the garage", on([sam, jo, joe]))).toMatchObject({ todo: joe.personId });
  });

  test.each([
    ["someone who isn't a Member", "@Kit ring the garage", "Kit isn't a Member"],
    ["a Member who left", "@Izzy ring the garage", "Izzy isn't a Member"],
    ["a name that's only like a Member's", "@Joe ring the garage", "Joe isn't a Member"],
  ])("%s stays as words, and the preview says why", (_what, typed, why) => {
    expect(read(typed)).toEqual(line({ kind: "plain", words: typed, notRead: [why] }));
  });

  test("an unknown name beside a Member's is said too", () => {
    expect(read("@Jo and @Kit bring the tent")).toEqual(line({ kind: "tick", words: "Jo and @Kit bring the tent", todo: jo.personId, notRead: ["Kit isn't a Member"] }));
  });

  test.each(["Write to sam@example.com", "Ring Jo@home", "Meet @ the pub", "Jo to ring the garage", "Ring the garage"])("%j is Plain, with nothing to say", (typed) => {
    expect(read(typed)).toEqual(line({ kind: "plain", words: typed }));
  });
});

describe("a link: the first web address comes out of the text as the line's link, whatever its kind", () => {
  test.each([
    // The kind is read with the address in, so this isn't a Heading.
    ["Read this: https://pitchup.com/sites", line({ kind: "plain", words: "Read this:", url: "https://pitchup.com/sites" })],
    ["https://pitchup.com", line({ kind: "plain", words: "", url: "https://pitchup.com" })],
    ["Good sites https://pitchup.com:", line({ kind: "heading", words: "Good sites", url: "https://pitchup.com" })],
    ["-- Book https://pitchup.com 9 Jan @Theo", line({ kind: "tick", words: "Book Theo", date: day("2027-01-09"), todo: theo.personId, url: "https://pitchup.com" })],
    ["Campsite 9 Jan https://pitchup.com", line({ kind: "date", words: "Campsite", date: day("2027-01-09"), url: "https://pitchup.com" })],
    ["waiting on Dan https://pitchup.com", line({ kind: "waitingOn", waitOn: "Dan", words: "", url: "https://pitchup.com" })],
  ])("%j", (typed, expected) => {
    expect(read(typed)).toEqual(expected);
  });

  // Words nobody can see are no words: a bare link shows its title or site name, a Date only its day.
  test.each([
    ["\u200b https://pitchup.com", line({ kind: "plain", words: "", url: "https://pitchup.com" })],
    ["https://pitchup.com \u2060", line({ kind: "plain", words: "", url: "https://pitchup.com" })],
    ["\u200b 12 Jan", line({ kind: "date", words: "", date: day("2027-01-12") })],
  ])("invisible words beside a link or a day are none: %j", (typed, expected) => {
    expect(read(typed)).toEqual(expected);
    expect(readAsPlain(typed).words).toBe(typed.includes("https") ? "" : typed);
  });
});

describe("one tap in the preview: Plain, with every word as typed (the only escape)", () => {
  test.each(["-- Book a van 9 Jan @Theo", "Sat 9 Jan:", "waiting on Dan until 9 Jan", "- Milk", "Ask @Jo for the key"])("%j", (typed) => {
    expect(readAsPlain(`  ${typed} `)).toEqual(line({ kind: "plain", words: typed }));
  });

  test("its link is still its link", () => {
    expect(readAsPlain("Campsite 9 Jan https://pitchup.com")).toEqual(line({ kind: "plain", words: "Campsite 9 Jan", url: "https://pitchup.com" }));
  });
});

describe("after a list item, a line with no cue of its own is a list item too: only where it would otherwise be Plain", () => {
  const item = { kind: "plain" as const, listItem: true as const };
  const after = (typed: string, before?: Parameters<typeof readLine>[2]) => readLine(typed, on(), before);

  test.each([
    ["butter", line({ kind: "plain", listItem: true, words: "butter", afterListItem: true })],
    // Not read, so still Plain: it carries on, with its reason.
    ["Paid 12 Dec 2026", line({ kind: "plain", listItem: true, words: "Paid 12 Dec 2026", notRead: ["12 Dec is past"], afterListItem: true })],
    ["Ask @Kit", line({ kind: "plain", listItem: true, words: "Ask @Kit", notRead: ["Kit isn't a Member"], afterListItem: true })],
    ["https://pitchup.com", line({ kind: "plain", listItem: true, words: "", url: "https://pitchup.com", afterListItem: true })],
  ])("%j after a list item", (typed, expected) => {
    expect(after(typed, item)).toEqual(expected);
  });

  test.each([
    ["-- Ring the garage", "tick"],
    ["- milk", "plain"],
    ["waiting on Dan", "waitingOn"],
    ["Garages:", "heading"],
    ["Dentist 12 Jan", "date"],
    ["Ask @Jo for the key", "tick"],
  ])("a cue wins: %j after a list item is read as it would be anywhere", (typed) => {
    expect(after(typed, item)).toEqual(read(typed));
  });

  test.each([
    ["a Tick", { kind: "tick" as const }],
    ["a Plain line", { kind: "plain" as const }],
    ["a Heading", { kind: "heading" as const }],
    ["a Date", { kind: "date" as const }],
    ["a Waiting on", { kind: "waitingOn" as const }],
    ["a dropped list item", { kind: "plain" as const, listItem: true as const, dropped: { by: sam.personId, at: now } }],
    ["nothing (the top of the page)", undefined],
  ])("only a list item carries on: after %s, \"butter\" is Plain", (_, before) => {
    expect(after("butter", before)).toEqual(read("butter"));
  });

  test("a paste: each line against the one before it as it will be saved, the first against where it goes; Plain where pressed", () => {
    const pasted = ["butter", "eggs", "-- Ring the garage", "bread", "- milk", "cheese", "jam", "tea"].map((typed) => ({ typed }));
    const kinds = (lines: readonly TypedLine[]) => lines.map(({ kind, listItem }) => (listItem ? "item" : kind));
    expect(kinds(readPaste(pasted, on(), item))).toEqual(["item", "item", "tick", "plain", "item", "item", "item", "item"]);
    expect(kinds(readPaste(pasted, on(), { kind: "tick" }))).toEqual(["plain", "plain", "tick", "plain", "item", "item", "item", "item"]);
    // Plain on "jam" keeps it as typed, and "tea" after it is Plain too.
    const jamPlain = pasted.map((each) => (each.typed === "jam" ? { ...each, plain: true as const } : each));
    expect(kinds(readPaste(jamPlain, on(), item))).toEqual(["item", "item", "tick", "plain", "item", "item", "plain", "plain"]);
  });

  test("a paste: a blank line ends the list, so the line after it is read as if nothing came before it", () => {
    const pasted = splitPaste("- flour\n- eggs\n\nMix it all together.", on());
    expect(readPaste(pasted, on()).map(({ kind, listItem }) => (listItem ? "item" : kind))).toEqual(["item", "item", "plain"]);
    // Even the first line, after a blank at the start: not against the list item it goes after.
    expect(readPaste(splitPaste("\nbutter\neggs", on()), on(), item).map(({ listItem }) => listItem)).toEqual([undefined, undefined]);
  });
});

describe("splitting a paste: its lines, each blank one (as the server finds it) left out and marking the line after it", () => {
  test.each([
    ["Milk\nEggs", [{ typed: "Milk" }, { typed: "Eggs" }]],
    ["Milk\r\nEggs\rJam", [{ typed: "Milk" }, { typed: "Eggs" }, { typed: "Jam" }]],
    ["- flour\n\n  \nMix", [{ typed: "- flour" }, { typed: "Mix", afterBlank: true }]],
    ["Milk\n-- \u200b\nEggs", [{ typed: "Milk" }, { typed: "Eggs", afterBlank: true }]],
    ["\nMilk\n", [{ typed: "Milk", afterBlank: true }]],
    ["\n \n", []],
  ])("%j", (text, expected) => {
    expect(splitPaste(text, on())).toEqual(expected);
  });
});
