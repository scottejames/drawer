import { describe, expect, test } from "vitest";
import { dayLabel, localDateFrom, readDate, timeZoneFrom, todayIn, type LocalDate } from "./dates";

const day = (text: string) => text as LocalDate;
/** Wed 16 Dec 2026, the day slice 3 was decided. */
const today = day("2026-12-16");

describe("reading a date from the words (P14: plain code, UK order)", () => {
  // The date comes out of the words, with one linking word just before it and what it leaves at the end (#104): the
  // two sides join with one space, or none before punctuation.
  test.each([
    ["Dentist 12 Jan", "2027-01-12", "Dentist"],
    ["Dentist 12th January", "2027-01-12", "Dentist"],
    ["Dentist Tue 12 Jan", "2027-01-12", "Dentist"],
    ["Dentist Tuesday, 12 Jan", "2027-01-12", "Dentist"],
    ["Van 9 Sept 2027", "2027-09-09", "Van"],
    ["Van 9/1/2027", "2027-01-09", "Van"],
    ["Van Sat 09/01/2027", "2027-01-09", "Van"],
    ["dentist 12 JAN", "2027-01-12", "dentist"],
    ["Pay by 12 Jan", "2027-01-12", "Pay"],
    ["Sat 9 Jan Book a van", "2027-01-09", "Book a van"],
    ["Dentist Sat 15 Jan 2028, Oakfield", "2028-01-15", "Dentist, Oakfield"],
    ["Party on Sat 9 Jan.", "2027-01-09", "Party"],
    ["Ring  GARAGE  12 Jan", "2027-01-12", "Ring  GARAGE"],
    ["Sat 9 Jan", "2027-01-09", ""],
    // Today isn't past.
    ["Pick up the tree 16 Dec", "2026-12-16", "Pick up the tree"],
  ])("%j is %s, and the words left are %j", (words, date, left) => {
    expect(readDate(words, today)).toEqual({ date, words: left });
  });

  test.each([
    ["no date", "Ring the garage"],
    ["a bare number", "Ring at 10"],
    ["a day and month without a year", "Bins 24/7"],
    ["d/m with a short year", "Pay 9/1/27"],
    ["a month first (US order)", "Dentist Jan 12"],
    ["a relative word", "Dentist tomorrow"],
  ])("%s: no date (%j)", (_what, words) => {
    expect(readDate(words, today)).toBeUndefined();
  });

  test.each([
    ["a day that doesn't exist", "Buy a hose 30 Feb", "30 Feb isn't a day"],
    ["its weekday typed too", "Pay Sat 30 Feb", "Sat 30 Feb isn't a day"],
    ["d/m/yyyy", "Pay 31/2/2027", "31/2/2027 isn't a day"],
    ["a 29 Feb typed in a year with none", "Pay 29 Feb 2027", "29 Feb 2027 isn't a day"],
    ["a month that doesn't exist", "Pay 9/13/2027", "9/13/2027 isn't a day"],
    // Years are 1000 to 9999, the years a `LocalDate` holds.
    ["a year under 1000", "Dentist 15 Jan 0999", "15 Jan 0999 isn't a day"],
    ["a year under 1000, d/m", "Dentist 15/1/0999", "15/1/0999 isn't a day"],
  ])("%s isn't used, and says why (#98): %j", (_what, words, why) => {
    expect(readDate(words, today)).toEqual({ why });
  });

  test("a time stays in the words: '3pm' is no part of the date", () => {
    expect(readDate("Dentist 12 Jan 3pm", today)).toEqual({ date: "2027-01-12", words: "Dentist 3pm" });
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
      expect(readDate(words, day(on))).toEqual({ date, words: expect.any(String) });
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
      // Two dates count as none (#95: the preview says why).
      ["2026-12-16", "Camp 9 Jan to 11 Jan", "more than one date"],
      ["2026-12-16", "Camp 9 Jan, 10 Jan or 11/1/2027", "more than one date"],
      // A day after a number and a dash is the end of a range: the range is the line's, kept as words.
      ["2026-12-16", "Camp 12-14 Jan", "12-14 Jan is a range"],
      ["2026-12-16", "Camp 12–14 Jan", "12–14 Jan is a range"],
      ["2026-12-16", "Camp 12 - 14 Jan", "12 - 14 Jan is a range"],
      ["2026-12-16", "Camp 12th-14th Jan 2027", "12th-14th Jan 2027 is a range"],
      ["2026-12-16", "Camp Mon 12-Wed 14 Jan", "Mon 12-Wed 14 Jan is a range"],
      // Said before a wrong weekday or a past day: the range is why.
      ["2026-12-16", "Camp 12-Fri 14 Jan", "12-Fri 14 Jan is a range"],
      ["2026-12-16", "Camp 10-12 Dec 2026", "10-12 Dec 2026 is a range"],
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

describe("at the boundary", () => {
  test.each([
    ["2027-01-12", "2027-01-12"],
    ["2028-02-29", "2028-02-29"],
    ["2027-02-29", undefined],
    // A year half typed in a phone's date field.
    ["0002-01-09", undefined],
    ["0999-01-09", undefined],
    ["1000-01-09", "1000-01-09"],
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
