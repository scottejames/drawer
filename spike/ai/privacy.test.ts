import assert from "node:assert/strict";
import { test } from "node:test";
import { householdFor, loadCases, promptFor } from "./cases.ts";
import { loadHousehold } from "./household.ts";
import { hiddenIds, leaks, visibleTo } from "./privacy.ts";

const household = loadHousehold("evals/household.json");
const cases = loadCases("evals/cases.json");

test("the probes and hidden ids really are in the full Household, so the checks below can fail", () => {
  const everything = JSON.stringify({ ...household, privacyProbes: {} });
  for (const memberId of Object.keys(household.privacyProbes)) {
    assert.deepEqual(leaks(household, memberId, everything), [...(household.privacyProbes[memberId] ?? []), ...hiddenIds(household, memberId)]);
  }
});

test("the hidden ids are every id inside a hidden Project or Thing, and nothing else", () => {
  const izzy = hiddenIds(household, "izzy");
  for (const id of ["p-izzy21", "oldmill", "oldmill-phone", "m21-camera", "s-21-table", "e-21-birthday", "log-21-2"]) assert.ok(izzy.includes(id), id);
  assert.equal(izzy.includes("p-xmas"), false);
  assert.deepEqual(hiddenIds(household, "theo"), []);
});

test("a hidden id is a leak on its own, but not as part of a longer id", () => {
  assert.deepEqual(leaks(household, "jo", 'closeStepIds: ["s-jo-collect"]'), ["s-jo-collect"]);
  assert.deepEqual(leaks(household, "izzy", "s-21-tables"), []);
});

test("no case's prompt contains anything hidden from the Member acting", () => {
  for (const evalCase of cases) {
    const { params } = promptFor(household, evalCase);
    assert.deepEqual(leaks(householdFor(household, evalCase), evalCase.actorId, JSON.stringify(params)), [], evalCase.id);
  }
});

test("every case run as every Member who can see its Project leaks nothing to them", () => {
  for (const evalCase of cases) {
    for (const { id: memberId } of household.members) {
      const visible = evalCase.projectId === undefined || visibleTo(household, memberId).projects.some((p) => p.id === evalCase.projectId);
      if (!visible) continue;
      const { params } = promptFor(household, evalCase, memberId, "a neutral question");
      assert.deepEqual(leaks(householdFor(household, evalCase), memberId, JSON.stringify(params)), [], `${evalCase.id} as ${memberId}`);
    }
  }
});

test("a Listen or Brief on a Project hidden from the Member is refused before any prompt", () => {
  const brief = cases.find((c) => c.projectId === "p-izzy21");
  assert.ok(brief);
  assert.throws(() => promptFor(household, brief, "izzy"), /not visible/);
});

test("Izzy's view drops her 21st, its Thing and its Facts; Sam's keeps them", () => {
  const izzy = visibleTo(household, "izzy");
  assert.equal(izzy.projects.some((p) => p.id === "p-izzy21"), false);
  assert.equal(izzy.things.some((t) => t.id === "oldmill"), false);
  assert.equal(izzy.facts.some((f) => f.id === "m21-camera" || f.id === "oldmill-phone"), false);
  const sam = visibleTo(household, "sam");
  assert.equal(sam.facts.some((f) => f.id === "m21-camera"), true);
});

test("Jo's view drops her present and Lacey's, but keeps the Christmas Project", () => {
  const jo = visibleTo(household, "jo");
  assert.equal(jo.projects.some((p) => p.id === "p-jopresent"), false);
  assert.equal(jo.facts.some((f) => f.thingId === "lacey"), false);
  assert.equal(jo.projects.some((p) => p.id === "p-xmas"), true);
});
