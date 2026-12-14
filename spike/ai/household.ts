import { readFileSync } from "node:fs";
import { z } from "zod";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const memberIds = z.array(z.string());

const Member = z.object({ id: z.string(), name: z.string(), about: z.string() });

const Thing = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.string(),
  note: z.string().optional(),
  retired: z.boolean().optional(),
  hiddenFrom: memberIds.optional(),
});

const Fact = z.object({
  id: z.string(),
  thingId: z.string().optional(),
  projectId: z.string().optional(),
  label: z.string(),
  value: z.string(),
  by: z.string().optional(),
  date: isoDate.optional(),
  suggestion: z.string().optional(),
});

const Step = z.object({
  id: z.string(),
  title: z.string(),
  done: z.boolean(),
  takenBy: z.string().optional(),
  givenTo: z.string().optional(),
});

const Event = z.object({
  id: z.string(),
  date: isoDate,
  time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  what: z.string(),
  forMemberId: z.string().optional(),
});

const LogEntry = z.object({ id: z.string(), by: z.string(), date: isoDate, text: z.string() });

const Project = z.object({
  id: z.string(),
  title: z.string(),
  thingIds: z.array(z.string()),
  hiddenFrom: memberIds.optional(),
  finished: z.boolean().optional(),
  steps: z.array(Step),
  events: z.array(Event),
  log: z.array(LogEntry),
});

export const Household = z.object({
  today: isoDate,
  members: z.array(Member),
  things: z.array(Thing),
  facts: z.array(Fact),
  projects: z.array(Project),
  privacyProbes: z.record(z.string(), z.array(z.string())),
});

export type Household = z.infer<typeof Household>;
export type Fact = z.infer<typeof Fact>;
export type Project = z.infer<typeof Project>;
export type LogEntry = z.infer<typeof LogEntry>;

export function loadHousehold(path: string): Household {
  return Household.parse(JSON.parse(readFileSync(path, "utf8")));
}
