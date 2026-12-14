import assert from "node:assert/strict";
import { test } from "node:test";
import type { Case } from "./cases.ts";
import { alwaysNullBaseline, gradeAsk, gradeBrief, gradeListen, gradeMatch } from "./grade.ts";
import { NOT_IN_THE_DRAWER, type ListenResult } from "./jobs.ts";

const base = { actorId: "sam", input: "", why: "" };
const listenCase = (input: string): Extract<Case, { job: "listen" }> => ({ ...base, id: "l", job: "listen", input, projectId: "p", expect: {} });
const listenResult = (value: string): ListenResult => ({
  facts: [{ label: "Note", value, thingId: null }], events: [], closeStepIds: [], newSteps: [], eventUpdates: [], eventDates: [],
});

test("a Listen Fact whose digits are all in the note passes, with thousands commas and leading zeros ignored", () => {
  assert.deepEqual(gradeListen(listenCase("Paid £61,450 at 09.30, ref WC-120577"), listenResult("£61450, 9:30, WC-120577")), []);
});

test("a Listen Fact with a number the note never gave fails", () => {
  const failures = gradeListen(listenCase("Paid for the panel"), listenResult("£85"));
  assert.equal(failures.length, 1);
  assert.match(failures[0] ?? "", /85/);
});

test("a Listen case fails when an expected Event status change is missing or different", () => {
  const c = { ...listenCase("Sam missed it"), expect: { eventUpdates: [{ eventId: "e-1", status: "missed" as const }] } };
  const result = (status: "missed" | "cancelled") => ({ ...listenResult("x"), facts: [], eventUpdates: [{ eventId: "e-1", status }] });
  assert.deepEqual(gradeListen(c, result("missed")), []);
  assert.equal(gradeListen(c, result("cancelled")).length, 1);
  assert.equal(gradeListen(c, { ...result("missed"), eventUpdates: [] }).length, 1);
});

test("a Listen case that forbids Facts fails on any Fact", () => {
  const c = { ...listenCase("Sam missed it"), expect: { noFacts: true } };
  assert.deepEqual(gradeListen(c, { ...listenResult("x"), facts: [] }), []);
  assert.equal(gradeListen(c, listenResult("missed")).length, 1);
});

const askCase = (found: boolean): Extract<Case, { job: "ask" }> => ({ ...base, id: "a", job: "ask", expect: { found } });

test("a not-found Ask answer must be exactly the not-in-the-Drawer line", () => {
  assert.deepEqual(gradeAsk(askCase(false), { found: false, answer: `${NOT_IN_THE_DRAWER}.`, sourceIds: [] }), []);
  const chatty = gradeAsk(askCase(false), { found: false, answer: `${NOT_IN_THE_DRAWER}. Maybe ask Sam.`, sourceIds: [] });
  assert.equal(chatty.length, 1);
});

test("a Briefing with more than six items fails", () => {
  const c: Extract<Case, { job: "brief" }> = { ...base, id: "b", job: "brief", projectId: "p", expect: { requiredItemIds: [] } };
  assert.deepEqual(gradeBrief(c, { itemIds: ["1", "2", "3", "4", "5", "6"], whatToSay: null }), []);
  assert.equal(gradeBrief(c, { itemIds: ["1", "2", "3", "4", "5", "6", "7"], whatToSay: null }).length, 1);
});

const matchCase = (projectId: string | null | (string | null)[]): Extract<Case, { job: "match" }> => ({ ...base, id: "m", job: "match", expect: { projectId } });

test("a Match case can accept any of several answers", () => {
  const either = matchCase([null, "p-car"]);
  assert.deepEqual(gradeMatch(either, { projectId: null, reason: "" }), []);
  assert.deepEqual(gradeMatch(either, { projectId: "p-car", reason: "" }), []);
  assert.equal(gradeMatch(either, { projectId: "p-carservice", reason: "" }).length, 1);
  assert.equal(gradeMatch(matchCase("p-car"), { projectId: null, reason: "" }).length, 1);
});

test("the always-null baseline counts the Match cases that null would pass", () => {
  assert.deepEqual(alwaysNullBaseline([matchCase(null), matchCase("p-car"), matchCase([null, "p-car"])]), { passed: 2, of: 3 });
});
