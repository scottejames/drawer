// The line's menu has one Save (#25, #26, 17 Dec): a date picked there is written into the words, and Save sends
// whatever changed, words and date together or either alone. Today is Wed 16 Dec 2026.
import { describe, expect, test } from "vitest";
import type { LocalDate } from "./dates";
import { jo, lineOn, projectBy, sam } from "./fixtures";
import { inferEdited, inferInMenu, linkToEdit, wordsToEdit, type Reading } from "./inference/infer";
import { menuSave, withDatePicked } from "./line-menu";
import type { Line } from "./records";

const day = (date: string) => date as LocalDate;
const today = day("2026-12-16");
const reading: Reading = { today, members: [sam, jo], reader: sam.personId };
const project = projectBy(sam, 1, "Teeth");
const dentist = lineOn(project, 1, { kind: "date", words: "Dentist Tue 12 Jan, Oakfield", date: day("2027-01-12"), dateText: "Tue 12 Jan" });
const van = lineOn(project, 1, { kind: "tick", words: "Book a van 9/1/2027", date: day("2027-01-09"), dateText: "9/1/2027" });
/** The box as the menu opens it, then typed in or picked, read as the label shows it. */
const shown = (line: Line, text: string, picked?: LocalDate) => inferEdited(text, picked ? { ...line, date: picked } : line, undefined, reading);
const pick = (line: Line, text: string, date: string) => withDatePicked(text, line.dateText ?? "", day(date), today) ?? "(nothing written)";

describe("a date picked in the menu is written into the words in the box, in the style it was typed", () => {
  test("in place of the date the box has now", () => {
    expect(pick(dentist, wordsToEdit(dentist), "2027-01-15")).toBe("Dentist Fri 15 Jan, Oakfield");
    expect(pick(van, wordsToEdit(van), "2027-01-16")).toBe("-- Book a van 16/1/2027");
  });

  test("words typed first stay, and a date typed over is the one replaced", () => {
    expect(pick(dentist, "Dentist check-up Tue 12 Jan, Oakfield", "2027-01-15")).toBe("Dentist check-up Fri 15 Jan, Oakfield");
    expect(pick(dentist, "Dentist Thu 14 Jan, Oakfield", "2027-01-15")).toBe("Dentist Fri 15 Jan, Oakfield");
  });

  test("with no date left in the box, after the words, in the line's style", () => {
    expect(pick(dentist, "Dentist, Oakfield ", "2027-01-15")).toBe("Dentist, Oakfield Fri 15 Jan");
  });

  // Review of #25-#28, finding 1, as Chrome fires them when "15012028" is typed into the field.
  test("a year typed digit by digit: the days it passes through with a year the words can't say change nothing", () => {
    const changes = ["2027-01-01", "2027-01-15", "2027-01-15", "0002-01-15", "0020-01-15", "0202-01-15", "2028-01-15"];
    const text = changes.reduce((box, date) => withDatePicked(box, dentist.dateText ?? "", day(date), today) ?? box, wordsToEdit(dentist));
    expect(text).toBe("Dentist Sat 15 Jan 2028, Oakfield");
    expect(withDatePicked(wordsToEdit(dentist), "", day("0202-01-15"), today)).toBeUndefined();
  });

  // Finding 2: a date the label can't use (a wrong weekday, a past day) is still the one a pick replaces.
  test("a date with the wrong weekday, or a past one, is replaced, not added to", () => {
    expect(pick(dentist, "Dentist Wed 12 Jan, Oakfield", "2027-01-13")).toBe("Dentist Wed 13 Jan, Oakfield");
    expect(pick(dentist, "Dentist 1 Dec, Oakfield", "2027-01-13")).toBe("Dentist 13 Jan, Oakfield");
    expect(shown(dentist, "Dentist Wed 13 Jan, Oakfield")).toMatchObject({ kind: "date", date: "2027-01-13" });
  });

  // Finding 6.
  test("a date is found as a whole date, never inside another word", () => {
    const cake = lineOn(project, 2, { kind: "date", words: "Cake for 12 Janets party 12 Jan", date: day("2027-01-12"), dateText: "12 Jan" });
    expect(pick(cake, wordsToEdit(cake), "2027-01-15")).toBe("Cake for 12 Janets party 15 Jan");
    expect(menuSave(cake, shown(cake, "Cake for 12 Janets party 15 Jan"))).toEqual({ send: "changeDate", from: "2027-01-12", date: "2027-01-15", dateText: "15 Jan" });
  });

  // With no year, a date is the next one coming (Scott, 17 Dec, #35), so a past day picked is written with its year.
  test("a past day picked is still read as the date, not kept as words: it's written with its year", () => {
    const text = pick(dentist, wordsToEdit(dentist), "2026-12-01");
    expect(text).toBe("Dentist Tue 1 Dec 2026, Oakfield");
    expect(shown(dentist, text, day("2026-12-01"))).toMatchObject({ kind: "date", date: "2026-12-01" });
  });
});

describe("Save sends what changed, and only that", () => {
  test("nothing changed: nothing is sent", () => {
    expect(menuSave(dentist, shown(dentist, wordsToEdit(dentist)))).toEqual({ send: "nothing" });
  });

  test("only the date, picked or typed over: Change date, from the date the menu opened with", () => {
    const changeDate = { send: "changeDate", from: "2027-01-12", date: "2027-01-15", dateText: "Fri 15 Jan" };
    expect(menuSave(dentist, shown(dentist, pick(dentist, wordsToEdit(dentist), "2027-01-15")))).toEqual(changeDate);
    expect(menuSave(dentist, shown(dentist, "Dentist Fri 15 Jan, Oakfield"))).toEqual(changeDate);
    expect(menuSave(van, shown(van, pick(van, wordsToEdit(van), "2027-01-16")))).toEqual({ send: "changeDate", from: "2027-01-09", date: "2027-01-16", dateText: "16/1/2027" });
  });

  test("words and date both (#26), or the words alone: one change of the line, words, kind and date together", () => {
    expect(menuSave(dentist, shown(dentist, pick(dentist, "Dentist check-up Tue 12 Jan, Oakfield", "2027-01-15")))).toEqual({ send: "changeLine" });
    expect(menuSave(dentist, shown(dentist, "Dentist check-up Tue 12 Jan, Oakfield"))).toEqual({ send: "changeLine" });
  });

  // Finding 3: a yearly line saved last year, moved to this year's day: the words read the same, the date doesn't.
  test("the same day in another year is still a Change date, with the year written in (#35)", () => {
    const party = lineOn(project, 2, { kind: "date", words: "Party 1 Dec", date: day("2025-12-01"), dateText: "1 Dec" });
    const text = pick(party, wordsToEdit(party), "2026-12-01");
    expect(text).toBe("Party 1 Dec 2026");
    expect(menuSave(party, shown(party, text, day("2026-12-01")))).toEqual({ send: "changeDate", from: "2025-12-01", date: "2026-12-01", dateText: "1 Dec 2026" });
  });

  test("a new date and a new kind is a change of the line, as the label says", () => {
    expect(menuSave(van, shown(van, "Book a van 16/1/2027"))).toEqual({ send: "changeLine" });
  });
});

// Consistency re-check, 17 Dec (P19): a saved line's kind and fields never change unless the person changes them. The
// menu opens on the line as saved, and reads the words again only once they're edited (or the label is tapped).
describe("the menu opens on the line as saved, not as its words would read now", () => {
  const madePlain = lineOn(project, 3, { kind: "plain", words: "Zed check on Sun 10 Jan" });
  // Saved before #34 and #35: a Date ending ":", and a Plain whose date was then read as past.
  const oldDate = lineOn(project, 4, { kind: "date", words: "Sat 9 Jan:", date: day("2027-01-09"), dateText: "Sat 9 Jan" });
  const oldPlain = lineOn(project, 5, { kind: "plain", words: "Paid deposit 12 Dec" });
  const forJo = lineOn(project, 6, { kind: "tick", words: "Ring @Jo:", todo: jo.personId });

  test.each([
    [madePlain, { kind: "plain", words: "Zed check on Sun 10 Jan", label: "Plain", offers: ["tick"] }],
    [oldDate, { kind: "date", words: "Sat 9 Jan:", date: "2027-01-09", dateText: "Sat 9 Jan", label: "Date · Sat 9 Jan", offers: ["tick", "plain"] }],
    [oldPlain, { kind: "plain", words: "Paid deposit 12 Dec", label: "Plain", offers: ["tick"] }],
    [forJo, { kind: "tick", words: "Ring @Jo:", todo: jo.personId, label: "Tick · For Jo", offers: ["plain"] }],
  ] as const)("%#: as opened, it's the saved line, and Save sends nothing", (line, saved) => {
    const read = inferInMenu(linkToEdit(line), line, undefined, reading);
    expect(read).toEqual(saved);
    expect(menuSave(line, read)).toEqual({ send: "nothing" });
  });

  test("once the words are edited, they're read again under the table", () => {
    expect(inferInMenu("Zed check on Mon 11 Jan", madePlain, undefined, reading)).toMatchObject({ kind: "date", date: "2027-01-11" });
  });

  test("a tap on the label is the person's: it's read with the tap", () => {
    expect(inferInMenu(linkToEdit(madePlain), madePlain, "tick", reading)).toMatchObject({ kind: "tick", date: "2027-01-10" });
  });
});
