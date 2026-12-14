import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { LEDGER_CAP_USD, readLedger, recordCall, wouldPassCap } from "./ledger.ts";

test("the cap is $19, about £15", () => {
  assert.equal(LEDGER_CAP_USD, 19);
});

test("a missing ledger starts at nothing, and each call adds to the running total in a new folder", () => {
  const dir = mkdtempSync(join(tmpdir(), "ledger-"));
  try {
    const path = join(dir, "spike", "ledger.json");
    assert.equal(readLedger(path).totalUsd, 0);
    recordCall(path, { caseId: "a", usd: 0.25 });
    recordCall(path, { caseId: "b", usd: 0.5 });
    const ledger = readLedger(path);
    assert.equal(ledger.totalUsd, 0.75);
    assert.deepEqual(ledger.calls.map((c) => c.caseId), ["a", "b"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a call is refused when the total plus its worst case would pass the cap", () => {
  assert.equal(wouldPassCap(18.5, 0.4), false);
  assert.equal(wouldPassCap(18.5, 0.6), true);
  assert.equal(wouldPassCap(1, 0.6, 1.5), true);
});
