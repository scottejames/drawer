import { readFileSync } from "node:fs";
import { z } from "zod";
import type { Household } from "./household.ts";
import { askPrompt, briefPrompt, listenPrompt, matchPrompt, type JobInput, type Request } from "./jobs.ts";
import { visibleTo } from "./privacy.ts";

const patterns = z.array(z.string()).optional();

const Expect = {
  // One right answer, or a list when more than one is right.
  match: z.object({ projectId: z.union([z.string().nullable(), z.array(z.string().nullable())]) }).strict(),
  listen: z
    .object({
      closeStepIds: z.array(z.string()).optional(),
      forbiddenCloseStepIds: z.array(z.string()).optional(),
      factPatterns: patterns,
      noFacts: z.boolean().optional(),
      events: z
        .array(z.object({ date: z.string(), time: z.string().optional(), forMemberId: z.string().optional() }).strict())
        .optional(),
      eventCount: z.number().optional(),
      eventUpdates: z.array(z.object({ eventId: z.string(), status: z.enum(["missed", "cancelled"]) }).strict()).optional(),
      newStepPatterns: patterns,
      forbiddenNewStepPatterns: patterns,
      forbiddenPhrases: patterns,
    })
    .strict(),
  ask: z
    .object({
      found: z.boolean(),
      mustContainPatterns: patterns,
      mustCiteAny: z.array(z.string()).optional(),
      forbiddenPhrases: patterns,
    })
    .strict(),
  brief: z
    .object({
      requiredItemIds: z.array(z.string()),
      forbiddenItemIds: z.array(z.string()).optional(),
      forbiddenPhrases: patterns,
    })
    .strict(),
};

const base = {
  id: z.string(),
  actorId: z.string(),
  input: z.string(),
  projectId: z.string().optional(),
  today: z.string().optional(),
  addLog: z
    .array(z.object({ projectId: z.string(), id: z.string(), by: z.string(), date: z.string(), text: z.string() }))
    .optional(),
  why: z.string(),
};

const Case = z.discriminatedUnion("job", [
  z.object({ ...base, job: z.literal("match"), expect: Expect.match }).strict(),
  z.object({ ...base, job: z.literal("listen"), expect: Expect.listen }).strict(),
  z.object({ ...base, job: z.literal("ask"), expect: Expect.ask }).strict(),
  z.object({ ...base, job: z.literal("brief"), expect: Expect.brief }).strict(),
]);
export type Case = z.infer<typeof Case>;
export type Job = Case["job"];

export function loadCases(path: string): Case[] {
  return z.array(Case).parse(JSON.parse(readFileSync(path, "utf8")));
}

// The whole Household as it stands for this case (its own "today" and any Log entries added first).
export function householdFor(household: Household, evalCase: Case): Household {
  const copy = structuredClone(household);
  copy.today = evalCase.today ?? copy.today;
  for (const { projectId, ...entry } of evalCase.addLog ?? []) {
    const project = copy.projects.find((p) => p.id === projectId);
    if (!project) throw new Error(`${evalCase.id}: addLog names unknown project ${projectId}`);
    project.log.push(entry);
    project.log.sort((a, b) => a.date.localeCompare(b.date));
  }
  return copy;
}

const PROMPTS: Record<Job, (household: Household, input: JobInput) => Request> = {
  match: matchPrompt,
  listen: listenPrompt,
  ask: askPrompt,
  brief: briefPrompt,
};

// Privacy is applied here, before the prompt is built, for whoever is acting.
export function promptFor(household: Household, evalCase: Case, actorId = evalCase.actorId, text = evalCase.input) {
  const view = visibleTo(householdFor(household, evalCase), actorId);
  const input: JobInput = { actorId, text, projectId: evalCase.projectId };
  return { view, input, params: PROMPTS[evalCase.job](view, input) };
}
