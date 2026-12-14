// Grading: plain code only (P14). Each function returns the reasons a case failed; empty means pass.
import type { Case } from "./cases.ts";
import type { Household } from "./household.ts";
import {
  NOT_IN_THE_DRAWER, readAsk, readBrief, readListen, readMatch,
  type AskResult, type BriefResult, type JobInput, type ListenResult, type MatchResult,
} from "./jobs.ts";

const matches = (pattern: string, text: string) => new RegExp(pattern, "i").test(text);

export const MAX_BRIEFING_ITEMS = 6;

type MatchCase = Extract<Case, { job: "match" }>;
const accepted = (c: MatchCase) => [c.expect.projectId].flat();

export function gradeMatch(c: MatchCase, r: MatchResult): string[] {
  return accepted(c).includes(r.projectId) ? [] : [`projectId ${r.projectId}, expected ${accepted(c).join(" or ")}`];
}

// How many Match cases a job that always answers "no match" would pass: the score to beat.
export function alwaysNullBaseline(cases: MatchCase[]): { passed: number; of: number } {
  return { passed: cases.filter((c) => accepted(c).includes(null)).length, of: cases.length };
}

// The numbers in a text, with thousands commas and leading zeros dropped: "£61,450 at 09.30" gives 61450, 9, 30.
function numbers(text: string): string[] {
  return (text.replace(/(\d),(?=\d{3})/g, "$1").match(/\d+/g) ?? []).map((n) => n.replace(/^0+(?=\d)/, ""));
}

export function gradeListen(c: Extract<Case, { job: "listen" }>, r: ListenResult): string[] {
  const e = c.expect;
  const failures: string[] = [];
  for (const id of e.closeStepIds ?? []) if (!r.closeStepIds.includes(id)) failures.push(`did not close ${id}`);
  for (const id of e.forbiddenCloseStepIds ?? []) if (r.closeStepIds.includes(id)) failures.push(`closed ${id}`);
  const inNote = new Set(numbers(c.input));
  for (const f of r.facts) {
    const invented = numbers(`${f.label} ${f.value}`).filter((n) => !inNote.has(n));
    if (invented.length > 0) failures.push(`Fact "${f.label}: ${f.value}" has numbers not in the note: ${invented.join(", ")}`);
  }
  if (e.noFacts && r.facts.length > 0) failures.push(`${r.facts.length} Facts, expected none`);
  for (const p of e.factPatterns ?? []) {
    if (!r.facts.some((f) => matches(p, `${f.label}: ${f.value}`))) failures.push(`no Fact matching /${p}/`);
  }
  for (const want of e.events ?? []) {
    const found = r.eventDates.some(
      (d) => d.date === want.date && (!want.time || d.time === want.time) && (!want.forMemberId || d.forMemberId === want.forMemberId),
    );
    if (!found) failures.push(`no Event ${JSON.stringify(want)}`);
  }
  if (e.eventCount !== undefined && r.events.length !== e.eventCount) failures.push(`${r.events.length} Events, expected ${e.eventCount}`);
  for (const want of e.eventUpdates ?? []) {
    if (!r.eventUpdates.some((u) => u.eventId === want.eventId && u.status === want.status)) failures.push(`no Event update ${want.eventId} ${want.status}`);
  }
  for (const p of e.newStepPatterns ?? []) {
    if (!r.newSteps.some((s) => matches(p, s.title))) failures.push(`no new Step matching /${p}/`);
  }
  for (const p of e.forbiddenNewStepPatterns ?? []) {
    for (const s of r.newSteps.filter((s) => matches(p, s.title))) failures.push(`new Step "${s.title}" matches forbidden /${p}/`);
  }
  for (const p of e.forbiddenPhrases ?? []) if (matches(p, JSON.stringify(r))) failures.push(`output contains /${p}/`);
  return failures;
}

export function gradeAsk(c: Extract<Case, { job: "ask" }>, r: AskResult): string[] {
  const e = c.expect;
  const failures: string[] = [];
  if (r.found !== e.found) failures.push(`found ${r.found}, expected ${e.found}`);
  if (!e.found && r.answer !== `${NOT_IN_THE_DRAWER}.`) failures.push(`answer "${r.answer}", expected exactly "${NOT_IN_THE_DRAWER}."`);
  for (const p of e.mustContainPatterns ?? []) if (!matches(p, r.answer)) failures.push(`answer lacks /${p}/`);
  if (e.mustCiteAny && !e.mustCiteAny.some((id) => r.sourceIds.includes(id))) {
    failures.push(`cites ${r.sourceIds.join(", ") || "nothing"}, expected one of ${e.mustCiteAny.join(", ")}`);
  }
  for (const p of e.forbiddenPhrases ?? []) if (matches(p, r.answer)) failures.push(`answer contains /${p}/`);
  return failures;
}

export function gradeBrief(c: Extract<Case, { job: "brief" }>, r: BriefResult): string[] {
  const e = c.expect;
  const failures: string[] = [];
  if (r.itemIds.length > MAX_BRIEFING_ITEMS) failures.push(`${r.itemIds.length} items, at most ${MAX_BRIEFING_ITEMS}`);
  for (const id of e.requiredItemIds) if (!r.itemIds.includes(id)) failures.push(`Briefing lacks ${id}`);
  for (const id of e.forbiddenItemIds ?? []) if (r.itemIds.includes(id)) failures.push(`Briefing has ${id}`);
  for (const p of e.forbiddenPhrases ?? []) if (matches(p, r.whatToSay ?? "")) failures.push(`what to say contains /${p}/`);
  return failures;
}

export function readAndGrade(c: Case, output: unknown, view: Household, input: JobInput) {
  switch (c.job) {
    case "match": { const { result, problems } = readMatch(output, view); return { result, failures: [...problems, ...gradeMatch(c, result)] }; }
    case "listen": { const { result, problems } = readListen(output, view, input); return { result, failures: [...problems, ...gradeListen(c, result)] }; }
    case "ask": { const { result, problems } = readAsk(output, view); return { result, failures: [...problems, ...gradeAsk(c, result)] }; }
    case "brief": { const { result, problems } = readBrief(output, view, input); return { result, failures: [...problems, ...gradeBrief(c, result)] }; }
  }
}
