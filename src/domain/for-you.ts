// "For you" (MODEL §5.4): a Member's open Ticks, counted on the Projects list as "2 for you".
import type { PersonId, ProjectId } from "./ids";
import type { Line } from "./records";

/** Each Project's count of `person`'s open Ticks: "2 for you". Only a Tick has a `todo` (`fieldsFit`), so Dates never count. */
export function forYouCounts(person: PersonId, lines: readonly Line[]): Map<ProjectId, number> {
  const counts = new Map<ProjectId, number>();
  for (const line of lines) {
    const open = line.todo === person && line.done === undefined && line.dropped === undefined && line.removedAt === undefined;
    if (open) counts.set(line.projectId, (counts.get(line.projectId) ?? 0) + 1);
  }
  return counts;
}
