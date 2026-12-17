import { describe, expect, test } from "vitest";
import { dayLabel, localDateFrom, readDate, timeZoneFrom, todayIn, wordsWithoutDate, type LocalDate } from "./dates";

const day = (text: string) => text as LocalDate;
/** Wed 16 Dec 2026, the day slice 3 was decided. */
const today = day("2026-12-16");

describe("reading a date from the words (P14: plain code, UK order)", () => {
  test.each([
    ["Dentist 12 Jan", "2027-01-12", "12 Jan"],
    ["Dentist 12th January", "2027-01-12", "12th January"],
    ["Dentist Tue 12 Jan", "2027-01-12", "Tue 12 Jan"],
    ["Dentist Tuesday, 12 Jan", "2027-01-12", "Tuesday, 12 Jan"],
    ["Van 9 Sept 2027", "2027-09-09", "9 Sept 2027"],
    ["Van 9/1/2027", "2027-01-09", "9/1/2027"],
    ["Van Sat 09/01/2027", "2027-01-09", "Sat 09/01/2027"],
    ["dentist 12 JAN", "2027-01-12", "12 JAN"],
    // Today isn't past.
    ["Pick up the tree 16 Dec", "2026-12-16", "16 Dec"],
  ])("%j is %s, the date as typed kept as %j", (words, date, dateText) => {
    expect(readDate(words, today)).toEqual({ date, dateText });
  });

  test.each([
    ["no date", "Ring the garage"],
    ["a bare number", "Ring at 10"],
    ["a day and month without a year", "Bins 24/7"],
    ["d/m with a short year", "Pay 9/1/27"],
    ["a month first (US order)", "Dentist Jan 12"],
    ["a relative word", "Dentist tomorrow"],
    ["two dates, which count as none", "Camp 9 Jan to 11 Jan"],
    ["a day that doesn't exist", "Pay 31/2/2027"],
    ["a 29 Feb typed in a year with none", "Pay 29 Feb 2027"],
    // Review 2, finding 3: years are 1000 to 9999, as Change date writes them.
    ["a year under 1000", "Dentist 15 Jan 0999"],
    ["a year under 1000, d/m", "Dentist 15/1/0999"],
    ["a month that doesn't exist", "Pay 9/13/2027"],
  ])("%s: no date (%j)", (_what, words) => {
    expect(readDate(words, today)).toBeUndefined();
  });

  test("a time stays in the words: '3pm' is no part of the date", () => {
    expect(readDate("Dentist 12 Jan 3pm", today)).toEqual({ date: "2027-01-12", dateText: "12 Jan" });
  });

  // Scott, 17 Dec 2026 (#35): with no year, always the next one coming, today counting as today. Only a date typed
  // with its year can be past. It replaces "the nearest one", which read "12 Dec" in June as last December's.
  describe("no year: always the next one coming (today counts)", () => {
    test.each([
      // A January date typed in late December is next January's.
      ["2026-12-20", "Dentist 12 Jan", "2027-01-12"],
      ["2027-01-11", "Dentist 12 Jan", "2027-01-12"],
      ["2027-06-13", "Dentist 12 Dec", "2027-12-12"],
      ["2027-08-31", "Dentist 1 Mar", "2028-03-01"],
      // Half a year back is still this year's coming one, never last year's.
      ["2027-06-12", "Dentist 12 Dec", "2027-12-12"],
      // The day after, it's next year's: no year typed is never past.
      ["2027-01-13", "Dentist 12 Jan", "2028-01-12"],
      ["2026-12-16", "Paid deposit 12 Dec", "2027-12-12"],
      ["2027-01-02", "Paid 30 Dec", "2027-12-30"],
      // The accepted consequence: a record typed in February reads as next January (the label shows it before Add).
      ["2027-02-10", "-- Paid Dan 12 Jan", "2028-01-12"],
      // Year end and new year: today is today, and the day before today is a year on.
      ["2026-12-31", "Party 31 Dec", "2026-12-31"],
      ["2026-12-31", "Party 1 Jan", "2027-01-01"],
      ["2027-01-01", "Party 31 Dec", "2027-12-31"],
      ["2027-01-01", "Party 1 Jan", "2027-01-01"],
      // 29 Feb: the next one there is, up to eight years on (2100 isn't a leap year).
      ["2026-12-16", "Pay 29 Feb", "2028-02-29"],
      ["2028-02-29", "Pay 29 Feb", "2028-02-29"],
      ["2028-03-01", "Pay 29 Feb", "2032-02-29"],
      ["2096-03-01", "Pay 29 Feb", "2104-02-29"],
      ["2027-02-28", "Pay 28 Feb", "2027-02-28"],
      ["2028-02-29", "Pay 28 Feb", "2029-02-28"],
    ])("on %s, %j is %s", (on, words, date) => {
      expect(readDate(words, day(on))).toEqual({ date, dateText: expect.any(String) });
    });

    test("in Europe/London, the next one turns at midnight there: 31 Dec is today until 00:00 on 1 Jan, then next year's", () => {
      const before = todayIn("Europe/London", Date.parse("2026-12-31T23:59:00Z"));
      const after = todayIn("Europe/London", Date.parse("2027-01-01T00:00:00Z"));
      expect(readDate("Party 31 Dec", before)).toMatchObject({ date: "2026-12-31" });
      expect(readDate("Party 31 Dec", after)).toMatchObject({ date: "2027-12-31" });
      // In summer time, London's midnight is 23:00 UTC.
      expect(readDate("Party 31 Mar", todayIn("Europe/London", Date.parse("2027-03-31T22:59:00Z")))).toMatchObject({ date: "2027-03-31" });
      expect(readDate("Party 31 Mar", todayIn("Europe/London", Date.parse("2027-03-31T23:00:00Z")))).toMatchObject({ date: "2028-03-31" });
    });
  });

  describe("a past date or a wrong weekday is never used, and says why", () => {
    test.each([
      // Past only when its year is typed.
      ["2026-12-16", "Paid 1/2/2026", "1 Feb 2026 is past"],
      ["2026-12-16", "Paid deposit 12 Dec 2026", "12 Dec is past"],
      ["2027-01-01", "Party 31 Dec 2026", "31 Dec is past"],
      // The weekday is checked against the next one coming.
      ["2026-12-16", "Dentist Wed 12 Jan", "12 Jan is a Tuesday"],
      ["2027-12-20", "Dentist Tue 12 Jan", "12 Jan is a Wednesday"],
      // 12 Dec 2026 was a Saturday, but the next 12 Dec is 2027's, a Sunday (and over six months off, so with its year).
      ["2026-12-16", "Sat 12 Dec", "12 Dec 2027 is a Sunday"],
      // 29 Feb 2028 is a Tuesday.
      ["2026-12-16", "Mon 29 Feb", "29 Feb 2028 is a Tuesday"],
      // A wrong weekday is said before a past date.
      ["2026-12-16", "Fri 12 Dec 2026", "12 Dec is a Saturday"],
    ])("on %s, %j: %s", (on, words, why) => {
      expect(readDate(words, day(on))).toEqual({ why });
    });

    test.each([
      ["2026-12-16", "Sun 12 Dec", "2027-12-12"],
      ["2026-12-16", "Tue 29 Feb", "2028-02-29"],
      ["2026-12-31", "Thu 31 Dec", "2026-12-31"],
    ])("on %s, %j has the right weekday for the next one coming: %s", (on, words, date) => {
      expect(readDate(words, day(on))).toMatchObject({ date });
    });

    test("a line's own date, typed again without its year, is kept once past; any other day is the next one coming", () => {
      expect(readDate("Dentist 12 Jan", day("2027-01-13"), day("2027-01-12"))).toEqual({ date: "2027-01-12", dateText: "12 Jan" });
      expect(readDate("Dentist 12 Jan", day("2027-01-13"), day("2027-01-11"))).toEqual({ date: "2028-01-12", dateText: "12 Jan" });
    });
  });
});

describe("the date on a label: the weekday always, the year only more than six months away", () => {
  test.each([
    ["2027-01-12", "Tue 12 Jan"],
    ["2026-12-18", "Fri 18 Dec"],
    ["2027-06-16", "Wed 16 Jun"],
    ["2027-06-17", "Thu 17 Jun 2027"],
    ["2026-06-16", "Tue 16 Jun"],
    ["2026-06-15", "Mon 15 Jun 2026"],
  ])("%s on 16 Dec 2026 is %j", (date, label) => {
    expect(dayLabel(day(date), today)).toBe(label);
  });
});

test.each([
  ["2027-02-28", "Sun 28 Feb"],
  ["2027-03-01", "Mon 1 Mar 2027"],
  ["2026-02-28", "Sat 28 Feb"],
  ["2026-02-27", "Fri 27 Feb 2026"],
])("on 31 Aug, six months on is the last day of February: %s is %j", (date, label) => {
  expect(dayLabel(day(date), day("2026-08-31"))).toBe(label);
});

describe("today: the date in the Circle's time zone, whatever the phone says", () => {
  test.each([
    // Winter: London is UTC.
    ["2026-12-31T23:30:00Z", "2026-12-31"],
    ["2027-01-01T00:00:00Z", "2027-01-01"],
    // The clocks go forward at 01:00 UTC on Sun 28 Mar 2027.
    ["2027-03-28T00:30:00Z", "2027-03-28"],
    ["2027-03-28T23:30:00Z", "2027-03-29"],
    // Summer: 23:30 UTC is 00:30 the next day in London.
    ["2027-06-01T23:30:00Z", "2027-06-02"],
    // The clocks go back at 01:00 UTC on Sun 31 Oct 2027.
    ["2027-10-30T23:30:00Z", "2027-10-31"],
    ["2027-10-31T23:30:00Z", "2027-10-31"],
  ])("%s is %s in London", (at, date) => {
    expect(todayIn("Europe/London", Date.parse(at))).toBe(date);
  });

  test("another zone has its own today", () => {
    expect(todayIn("Pacific/Auckland", Date.parse("2026-12-31T12:00:00Z"))).toBe("2027-01-01");
  });
});

// Scott, 17 Dec 2026 (#33): the row shows the day in bold before the words, so the date as typed isn't said twice.
// The words stay stored as typed; this is only what the row shows.
describe("a dated line's row: its words without the date as typed", () => {
  test.each([
    ["Book a van Sat 9 Jan", "Sat 9 Jan", "Book a van"],
    ["Sat 9 Jan Book a van", "Sat 9 Jan", "Book a van"],
    ["Dentist 12 Jan 3pm", "12 Jan", "Dentist 3pm"],
    ["Dentist Sat 15 Jan 2028, Oakfield", "Sat 15 Jan 2028", "Dentist, Oakfield"],
    ["Van 9/1/2027", "9/1/2027", "Van"],
    // A stray comma or dash left at either end goes.
    ["Book a van, Sat 9 Jan", "Sat 9 Jan", "Book a van"],
    ["Sat 9 Jan - book a van", "Sat 9 Jan", "book a van"],
    ["Sat 9 Jan, book a van", "Sat 9 Jan", "book a van"],
    // "on" before the date goes, wherever it is.
    ["Party on Sat 9 Jan", "Sat 9 Jan", "Party"],
    ["Dentist on 12 Jan at 3pm", "12 Jan", "Dentist at 3pm"],
    ["Party ON Sat 9 Jan", "Sat 9 Jan", "Party"],
    ["Is 18 Dec OK?", "18 Dec", "Is OK?"],
    // Only the date: nothing, so the row shows just the day.
    ["Sat 9 Jan", "Sat 9 Jan", ""],
    ["on Sat 9 Jan.", "Sat 9 Jan", ""],
    // Everything else as typed, double spaces and case included.
    ["Ring  GARAGE  12 Jan", "12 Jan", "Ring  GARAGE"],
    // "Monday" isn't "on": only a whole word goes.
    ["Upon 12 Jan", "12 Jan", "Upon"],
  ])("%j shows %j as %j", (words, dateText, shown) => {
    expect(wordsWithoutDate(words, dateText)).toBe(shown);
  });

  test.each([
    // The date as typed isn't a whole date in the words (words changed some other way): shown as they are.
    ["Cake for 12 Janets party", "12 Jan"],
    ["Ring the garage", "12 Jan"],
    ["", "12 Jan"],
  ])("%j, with %j not in it as a date, is shown as typed", (words, dateText) => {
    expect(wordsWithoutDate(words, dateText)).toBe(words);
  });

  // The lead, for Scott, 17 Dec: "by", "for", "until" and "before" carry meaning the bold day can't, so with one of
  // them just before the date, the row keeps the date as typed.
  test.each([
    ["Book a van for Sat 9 Jan", "Sat 9 Jan"],
    ["Pay the deposit by 12 Jan.", "12 Jan"],
    ["Cake for 12 Jan party", "12 Jan"],
    ["Scouts away until Sun 10 Jan", "Sun 10 Jan"],
    ["Return the forms BEFORE 12 Jan", "12 Jan"],
    // Review 2, finding 2: nothing left dangling.
    ["Leave after Sat 9 Jan", "Sat 9 Jan"],
    ["Away from 9 Jan", "9 Jan"],
    ["Pay till 9 Jan", "9 Jan"],
    ["Rent due 9 Jan", "9 Jan"],
    ["Rent due by 9 Jan", "9 Jan"],
    ["Due by: 9 Jan", "9 Jan"],
    ["Pay for, 9 Jan", "9 Jan"],
  ])("%j, with a word of meaning before %j, is shown whole", (words, dateText) => {
    expect(wordsWithoutDate(words, dateText)).toBe(words);
  });
});

describe("at the boundary", () => {
  test.each([
    ["2027-01-12", "2027-01-12"],
    ["2028-02-29", "2028-02-29"],
    ["2027-02-29", undefined],
    ["2027-1-12", undefined],
    ["12 Jan", undefined],
    [20270112, undefined],
  ])("%j as a local date is %j", (raw, date) => {
    expect(localDateFrom(raw)).toBe(date);
  });

  test.each([
    ["Europe/London", "Europe/London"],
    ["Mars/Olympus", undefined],
    ["", undefined],
    [0, undefined],
  ])("%j as a time zone is %j", (raw, zone) => {
    expect(timeZoneFrom(raw)).toBe(zone);
  });
});
