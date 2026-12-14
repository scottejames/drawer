import assert from "node:assert/strict";
import { test } from "node:test";
import { readEventDate } from "./dates.ts";

const monday = "2026-12-14";

test("day and month with a pm time", () => {
  assert.deepEqual(readEventDate("21 Dec 2.30pm", monday), { date: "2026-12-21", time: "14:30" });
});

test("day and month with an am time", () => {
  assert.deepEqual(readEventDate("Theo 29 Dec 11am", monday), { date: "2026-12-29", time: "11:00" });
});

test("a month already past this year rolls into next year", () => {
  assert.deepEqual(readEventDate("3 June", monday), { date: "2027-06-03", time: null });
});

test("month before day", () => {
  assert.deepEqual(readEventDate("December 22nd at 9.20am", monday), { date: "2026-12-22", time: "09:20" });
});

test("a bare weekday is the next one after today", () => {
  assert.deepEqual(readEventDate("Friday at 10am", monday), { date: "2026-12-18", time: "10:00" });
  assert.deepEqual(readEventDate("Monday", monday), { date: "2026-12-21", time: null });
  assert.deepEqual(readEventDate("thurs 9am", monday), { date: "2026-12-17", time: "09:00" });
});

test("tomorrow and today", () => {
  assert.deepEqual(readEventDate("tomorrow", monday), { date: "2026-12-15", time: null });
  assert.deepEqual(readEventDate("today at 4pm", monday), { date: "2026-12-14", time: "16:00" });
});

test("a bare day of the month is the next one", () => {
  assert.deepEqual(readEventDate("on the 9th", monday), { date: "2027-01-09", time: null });
  assert.deepEqual(readEventDate("the 29th", monday), { date: "2026-12-29", time: null });
});

test("a weekday that disagrees with the date is not trusted", () => {
  assert.equal(readEventDate("Wed 22 Dec", monday), null);
  assert.deepEqual(readEventDate("Tue 22 Dec", monday), { date: "2026-12-22", time: null });
});

test("'next Thursday' is ambiguous, so it is not guessed", () => {
  assert.equal(readEventDate("next Thursday", monday), null);
});

test("words with no date are not a date", () => {
  assert.equal(readEventDate("soon", monday), null);
  assert.equal(readEventDate("31 Feb", monday), null);
});

test("words that start like a weekday or month are not one", () => {
  assert.deepEqual(readEventDate("the market on Saturday", monday), { date: "2026-12-19", time: null });
  assert.deepEqual(readEventDate("wedding this month, 2 Jan", monday), { date: "2027-01-02", time: null });
});
