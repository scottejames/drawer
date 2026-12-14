import type { Household } from "./household.ts";

// Everything a Member may see, built by plain code before any prompt exists (P14).
// A Project or Thing hidden from the Member goes, and so does every Fact attached to it.
export function visibleTo(household: Household, memberId: string): Household {
  const hidden = (item: { hiddenFrom?: string[] }) => item.hiddenFrom?.includes(memberId) ?? false;
  const things = household.things.filter((thing) => !hidden(thing));
  const projects = household.projects.filter((project) => !hidden(project));
  const thingIds = new Set(things.map((thing) => thing.id));
  const projectIds = new Set(projects.map((project) => project.id));

  return {
    ...household,
    things,
    projects: projects.map((project) => ({
      ...project,
      thingIds: project.thingIds.filter((id) => thingIds.has(id)),
    })),
    facts: household.facts.filter(
      (fact) =>
        (fact.thingId === undefined || thingIds.has(fact.thingId)) &&
        (fact.projectId === undefined || projectIds.has(fact.projectId)),
    ),
    privacyProbes: {},
  };
}

// Every id inside a Project or Thing hidden from the Member: the item itself and all it holds.
export function hiddenIds(household: Household, memberId: string): string[] {
  const view = visibleTo(household, memberId);
  const seen = new Set([
    ...view.things.map((t) => t.id),
    ...view.facts.map((f) => f.id),
    ...view.projects.flatMap((p) => [p.id, ...p.steps.map((s) => s.id), ...p.events.map((e) => e.id), ...p.log.map((l) => l.id)]),
  ]);
  const all = [
    ...household.things.map((t) => t.id),
    ...household.facts.map((f) => f.id),
    ...household.projects.flatMap((p) => [p.id, ...p.steps.map((s) => s.id), ...p.events.map((e) => e.id), ...p.log.map((l) => l.id)]),
  ];
  return all.filter((id) => !seen.has(id));
}

// The hand-written probes and hidden ids for this Member that appear in the text: must always be empty.
export function leaks(household: Household, memberId: string, text: string): string[] {
  const lower = text.toLowerCase();
  const probes = (household.privacyProbes[memberId] ?? []).filter((probe) => lower.includes(probe.toLowerCase()));
  const ids = hiddenIds(household, memberId).filter((id) => new RegExp(`(?<![\\w-])${id}(?![\\w-])`).test(text));
  return [...probes, ...ids];
}
