// A running total of what every paid run has spent, so separate runs can't add up past the cap.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export const LEDGER_CAP_USD = 19; // about £15
export const LEDGER_PATH = ".sim-output/spike/ledger.json";

type Call = { at: string; caseId: string; usd: number };
export type Ledger = { totalUsd: number; calls: Call[] };

export function readLedger(path: string): Ledger {
  if (!existsSync(path)) return { totalUsd: 0, calls: [] };
  const calls = (JSON.parse(readFileSync(path, "utf8")) as Ledger).calls;
  return { totalUsd: calls.reduce((sum, c) => sum + c.usd, 0), calls };
}

export function recordCall(path: string, call: { caseId: string; usd: number }): Ledger {
  const { calls } = readLedger(path);
  calls.push({ at: new Date().toISOString(), ...call });
  const ledger = { totalUsd: calls.reduce((sum, c) => sum + c.usd, 0), calls };
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(ledger, null, 2));
  return ledger;
}

export function wouldPassCap(totalUsd: number, worstCaseUsd: number, capUsd = LEDGER_CAP_USD): boolean {
  return totalUsd + worstCaseUsd > capUsd;
}
