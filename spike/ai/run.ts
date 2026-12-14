// Runs the eval cases against the four jobs and grades them with plain code.
//   npx tsx spike/ai/run.ts --dry-run              build every prompt and check privacy, no API calls
//   npx tsx spike/ai/run.ts [--job listen] [--filter dentist] [--budget-usd 4]
// Every paid call is added to the ledger; a call that could take all runs together past $19 is refused.
import Anthropic from "@anthropic-ai/sdk";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { parseArgs } from "node:util";
import { householdFor, loadCases, promptFor, type Case, type Job } from "./cases.ts";
import { loadHousehold } from "./household.ts";
import { alwaysNullBaseline, readAndGrade } from "./grade.ts";
import { JobError, MAX_TOKENS, send, type Usage } from "./jobs.ts";
import { LEDGER_CAP_USD, LEDGER_PATH, readLedger, recordCall, wouldPassCap } from "./ledger.ts";
import { leaks } from "./privacy.ts";

const USD_PER_INPUT_TOKEN = 4 / 1_000_000;
const USD_PER_OUTPUT_TOKEN = 20 / 1_000_000;
const CHARS_PER_TOKEN = 3.5; // rough, for estimates only
const ASSUMED_OUTPUT_TOKENS = 1500; // adaptive thinking at medium effort plus the JSON; a guess until a real run

const { values: args } = parseArgs({
  options: {
    "dry-run": { type: "boolean", default: false },
    job: { type: "string" },
    filter: { type: "string" },
    "budget-usd": { type: "string", default: "4" },
  },
});
const budgetUsd = Number(args["budget-usd"]);

const household = loadHousehold("evals/household.json");
const cases = loadCases("evals/cases.json").filter(
  (c) => (!args.job || c.job === args.job) && (!args.filter || c.id.includes(args.filter) || c.job === args.filter),
);
if (cases.length === 0) throw new Error("No cases match --job and --filter");

type Outcome = {
  id: string;
  job: Job;
  pass: boolean;
  failures: string[];
  estimatedInputTokens: number;
  usage?: Usage;
  costUsd?: number;
  output?: unknown;
  params?: unknown;
};

function cost(usage: Usage): number {
  return usage.inputTokens * USD_PER_INPUT_TOKEN + usage.outputTokens * USD_PER_OUTPUT_TOKEN;
}

// ---- Credentials: read from the owner-only .env, never printed ----

function apiKey(): string {
  const path = `${homedir()}/.config/drawer/.env`;
  const line = readFileSync(path, "utf8").split("\n").find((l) => l.trim().startsWith("ANTHROPIC_API_KEY="));
  const key = line?.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");
  if (!key) throw new Error(`ANTHROPIC_API_KEY is missing from ${path}`);
  return key;
}

// ---- Run ----

async function main() {
  const dryRun = args["dry-run"];
  const client = dryRun ? null : new Anthropic({ apiKey: apiKey() });
  const outcomes: Outcome[] = [];
  let spentUsd = 0;

  for (const c of cases) {
    const { view, input, params } = promptFor(household, c);
    const promptText = JSON.stringify(params);
    const estimatedInputTokens = Math.ceil(promptText.length / CHARS_PER_TOKEN);
    const whole = householdFor(household, c);
    const promptLeaks = leaks(whole, c.actorId, promptText);
    if (promptLeaks.length > 0) throw new Error(`${c.id}: prompt leaks ${promptLeaks.join(", ")} to ${c.actorId}; stopping`);

    if (!client) {
      outcomes.push({ id: c.id, job: c.job, pass: true, failures: [], estimatedInputTokens, params });
      console.log(`built  ${c.job.padEnd(6)} ${c.id}  ~${estimatedInputTokens} input tokens, no leaks`);
      continue;
    }

    const worstCaseUsd = estimatedInputTokens * USD_PER_INPUT_TOKEN + MAX_TOKENS * USD_PER_OUTPUT_TOKEN;
    if (spentUsd + worstCaseUsd > budgetUsd) {
      console.log(`Stopping before ${c.id}: $${spentUsd.toFixed(2)} spent, the next call could pass the $${budgetUsd} budget.`);
      break;
    }
    const { totalUsd } = readLedger(LEDGER_PATH);
    if (wouldPassCap(totalUsd, worstCaseUsd)) {
      console.log(`Stopping before ${c.id}: $${totalUsd.toFixed(2)} spent across all runs, the next call could pass the $${LEDGER_CAP_USD} cap.`);
      break;
    }

    try {
      const { output, usage } = await send(client, params);
      spentUsd += cost(usage);
      recordCall(LEDGER_PATH, { caseId: c.id, usd: cost(usage) });
      const { result, failures } = readAndGrade(c, output, view, input);
      const outputLeaks = leaks(whole, c.actorId, JSON.stringify(result));
      failures.push(...outputLeaks.map((probe) => `PRIVACY: output contains "${probe}"`));
      outcomes.push({ id: c.id, job: c.job, pass: failures.length === 0, failures, estimatedInputTokens, usage, costUsd: cost(usage), output: result });
    } catch (error) {
      // An API error (bad key, overload after the SDK's retries) stops the run; a bad answer fails only this case.
      if (error instanceof Anthropic.APIError || !(error instanceof Error)) throw error;
      const usage = error instanceof JobError ? error.usage : undefined;
      if (usage) {
        spentUsd += cost(usage);
        recordCall(LEDGER_PATH, { caseId: c.id, usd: cost(usage) });
      }
      outcomes.push({ id: c.id, job: c.job, pass: false, failures: [`error: ${error.message}`], estimatedInputTokens, usage, costUsd: usage && cost(usage) });
    }
    const last = outcomes.at(-1);
    if (last) {
      const tokens = last.usage ? `${last.usage.inputTokens} in / ${last.usage.outputTokens} out, $${last.costUsd?.toFixed(4)}` : "";
      console.log(`${last.pass ? "PASS" : "FAIL"}   ${c.job.padEnd(6)} ${c.id}  ${tokens}`);
      for (const failure of last.failures) console.log(`         - ${failure}`);
    }
  }

  console.log("\nPer job:");
  for (const job of ["match", "listen", "ask", "brief"] as const) {
    const mine = outcomes.filter((o) => o.job === job);
    if (mine.length === 0) continue;
    const input = mine.reduce((sum, o) => sum + (o.usage?.inputTokens ?? o.estimatedInputTokens), 0);
    const output = mine.reduce((sum, o) => sum + (o.usage?.outputTokens ?? (dryRun ? ASSUMED_OUTPUT_TOKENS : 0)), 0);
    const usd = input * USD_PER_INPUT_TOKEN + output * USD_PER_OUTPUT_TOKEN;
    const passed = dryRun ? "built" : `${mine.filter((o) => o.pass).length}/${mine.length} pass`;
    console.log(`  ${job.padEnd(6)} ${mine.length} cases, ${passed}, ${input} input / ${output} output tokens, $${usd.toFixed(3)}${dryRun ? " (estimate)" : ""}`);
  }
  const baseline = alwaysNullBaseline(cases.filter((c): c is Extract<Case, { job: "match" }> => c.job === "match"));
  if (baseline.of > 0) console.log(`  Match baseline: answering "no match" every time would pass ${baseline.passed}/${baseline.of}.`);
  const totalUsd = dryRun
    ? outcomes.reduce((sum, o) => sum + o.estimatedInputTokens * USD_PER_INPUT_TOKEN + ASSUMED_OUTPUT_TOKENS * USD_PER_OUTPUT_TOKEN, 0)
    : spentUsd;
  console.log(`Total: ${outcomes.length} of ${cases.length} cases, $${totalUsd.toFixed(3)}${dryRun ? ` estimated (assuming ${ASSUMED_OUTPUT_TOKENS} output tokens a call)` : " spent"}`);
  console.log(`Ledger: $${readLedger(LEDGER_PATH).totalUsd.toFixed(3)} spent across all runs, cap $${LEDGER_CAP_USD}.`);

  mkdirSync(".sim-output/spike", { recursive: true });
  const file = `.sim-output/spike/${dryRun ? "dry-run" : "run"}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  writeFileSync(file, JSON.stringify({ dryRun, budgetUsd, spentUsd, outcomes }, null, 2));
  console.log(`Wrote ${file}`);
}

await main();
