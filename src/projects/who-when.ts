// Who did something on a page, and when, said quietly ("added by Jo, Tue"). Days are the phone's own.
import type { Line, LineId, LocalDate, PersonId, ServerTime } from "../domain";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "today", the weekday within the last six days, otherwise the date, with its year if it isn't this year's. */
export function dayWord(at: ServerTime, now: Date): string {
  const day = new Date(at);
  const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const daysAgo = Math.round((midnight(now) - midnight(day)) / 86_400_000);
  if (daysAgo === 0) return "today";
  if (daysAgo > 0 && daysAgo < 7) return weekdays[day.getDay()] ?? "";
  const year = day.getFullYear() === now.getFullYear() ? "" : ` ${day.getFullYear()}`;
  return `${day.getDate()} ${months[day.getMonth()]}${year}`;
}

/** A day in the Circle's time zone (a Waiting on's since, a chase), said as `dayWord` says a time, from that zone's today. */
export function dayWordOf(date: LocalDate, today: LocalDate): string {
  const noon = (day: LocalDate) => {
    const [year, month, dayOfMonth] = day.split("-").map(Number) as [number, number, number];
    return new Date(year, month - 1, dayOfMonth, 12);
  };
  return dayWord(noon(date).toISOString() as ServerTime, noon(today));
}

type RunLine = Pick<Line, "id" | "createdBy" | "createdAt" | "kind" | "dropped">;

/**
 * The first line of each run someone else added, with how many lines the run has. A run is lines one person
 * added on one day, one after another, with no heading or dropped line between.
 */
export function addedRuns(lines: readonly RunLine[], reader: PersonId): Map<LineId, number> {
  const runs = new Map<LineId, number>();
  let run: { first: LineId; by: PersonId; day: string } | undefined;
  for (const line of lines) {
    const day = new Date(line.createdAt).toDateString();
    if (line.kind === "heading" || line.dropped !== undefined) run = undefined;
    else if (run && run.by === line.createdBy && run.day === day) runs.set(run.first, (runs.get(run.first) ?? 0) + 1);
    else {
      run = { first: line.id, by: line.createdBy, day };
      runs.set(line.id, 1);
    }
  }
  for (const [first] of runs) if (lines.find((line) => line.id === first)?.createdBy === reader) runs.delete(first);
  return runs;
}
