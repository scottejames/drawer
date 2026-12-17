// Dates as people type them (ADR 0005's table, P14): plain code, never AI. A date is wall-clock, in the Circle's
// time zone (MODEL §1.7), never an instant: "Tue 12 Jan" is the same day for everyone in the Circle.

declare const kind: unique symbol;
/** A day as `YYYY-MM-DD`, in the Circle's time zone. Never JavaScript's `Date` (glossary: Date). */
export type LocalDate = string & { readonly [kind]: "LocalDate" };

/** For the boundary: the raw value as a local date if it's a real day in that shape, otherwise undefined. */
export function localDateFrom(raw: unknown): LocalDate | undefined {
  const parts = typeof raw === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw) : null;
  return parts && realDay(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3])) ? (raw as LocalDate) : undefined;
}

/** Home's time zone (Scott, 16 Dec): the seed writes it, and a Circle stored before slice 3 without one has it. */
export const homeTimeZone = "Europe/London";

/** For the boundary: the time zone the raw value names ("Europe/London"), if this runtime knows it. */
export function timeZoneFrom(raw: unknown): string | undefined {
  if (typeof raw !== "string" || raw === "") return undefined;
  try {
    return new Intl.DateTimeFormat("en-GB", { timeZone: raw }).resolvedOptions().timeZone;
  } catch {
    // A RangeError: not a time zone, which is the answer.
    return undefined;
  }
}

/** Today in the Circle's time zone at `ms`: midnight there, not on the phone or the server (Scott, 16 Dec). */
export function todayIn(timeZone: string, ms: number): LocalDate {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(ms);
  const part = (type: string) => parts.find((each) => each.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}` as LocalDate;
}

/** A date read from the words: the day, with the words left once it's taken out, or why it stays as words. */
export type DateRead = { date: LocalDate; words: string } | { why: string };

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const weekday = String.raw`(?:(monday|mon|tuesday|tues|tue|wednesday|weds|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat|sunday|sun)\.?,?\s+)?`;
/** A day with a month name, after an optional weekday and before an optional year in full: "Tue 12th Jan 2027". */
const named = new RegExp(String.raw`(?<![\p{L}\p{N}])${weekday}(\d{1,2})(?:st|nd|rd|th)?\s+(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)(?:,?\s+(\d{4}))?(?![\p{L}\p{N}])`, "giu");
/** d/m/yyyy, always UK order, the year in full. */
const slashed = new RegExp(String.raw`(?<![\p{L}\p{N}/])${weekday}(\d{1,2})/(\d{1,2})/(\d{4})(?![\p{N}/])`, "giu");

/**
 * The one date in the words, if they hold exactly one. With no year it's the next such day coming, today counting, so
 * only a date typed with its year can be past (Scott, 17 Dec, #35). More than one date, a wrong weekday or a day
 * before `today` isn't used, and `why` says so, the weekday before the past. Read once, as a line is added (#95).
 */
export function readDate(words: string, today: LocalDate): DateRead | undefined {
  const found = [...words.matchAll(named), ...words.matchAll(slashed)];
  const [match] = found;
  if (match === undefined) return undefined;
  if (found.length > 1) return { why: "more than one date" };
  const [typed, typedWeekday, dayText, month, year] = match;
  const monthIndex = Number.isNaN(Number(month)) ? months.findIndex((each) => each.toLowerCase() === month?.slice(0, 3).toLowerCase()) : Number(month) - 1;
  const date = dayOf(Number(dayText), monthIndex, year === undefined ? undefined : Number(year), today);
  if (date === undefined) return undefined;
  const actual = weekdays[new Date(Date.parse(date)).getUTCDay()] ?? "";
  if (typedWeekday !== undefined && !actual.toLowerCase().startsWith(typedWeekday.slice(0, 3).toLowerCase())) return { why: `${dayMonth(date, today)} is a ${actual}` };
  if (date < today) return { why: `${dayMonth(date, today)} is past` };
  return { date, words: joined(words.slice(0, match.index), words.slice(match.index + typed.length)) };
}

/** The words either side of a date taken out: one space between them, none before punctuation. Nothing else changes. */
function joined(before: string, after: string): string {
  const [left, right] = [before.trimEnd(), after.trimStart()];
  if (left === "" || right === "") return left + right;
  return /^[,.;:!?)]/u.test(right) ? left + right : `${left} ${right}`;
}

/**
 * The real day, or with no year the next one coming, today counting (Scott, 17 Dec, #35): never last year's. A
 * 29 Feb is the next leap year's, at most eight years on (1900 and 2100 aren't leap years).
 */
function dayOf(day: number, month: number, year: number | undefined, today: LocalDate): LocalDate | undefined {
  // Years 1000 to 9999 only: "0999" is no year a `LocalDate` can hold (review 2, finding 3).
  if (year !== undefined) return year >= 1000 && realDay(year, month, day) ? localDate(year, month, day) : undefined;
  const thisYear = Number(today.slice(0, 4));
  for (let each = thisYear; each <= thisYear + 8; each += 1) {
    if (realDay(each, month, day) && localDate(each, month, day) >= today) return localDate(each, month, day);
  }
  return undefined;
}

function realDay(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month && date.getUTCDate() === day;
}

function localDate(year: number, month: number, day: number): LocalDate {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}` as LocalDate;
}

/** The day after: for how long "was 12 Jan" shows. */
function dayAfter(date: LocalDate): LocalDate {
  const next = new Date(Date.parse(date) + 24 * 60 * 60_000);
  return localDate(next.getUTCFullYear(), next.getUTCMonth(), next.getUTCDate());
}

/**
 * Whether `today` is still the day of `at` or the day after, in the Circle's time zone: how long "was 12 Jan" and the
 * doer's own Undo on the line show (Scott, 16 Dec). The one place that window is worked out.
 */
export function withinNextDay(at: string, today: LocalDate, timeZone: string): boolean {
  return today <= dayAfter(todayIn(timeZone, Date.parse(at)));
}

/** A date as a label shows it: "Tue 12 Jan", with the year if it's more than six months from today. */
export function dayLabel(date: LocalDate, today: LocalDate): string {
  return `${weekdays[new Date(Date.parse(date)).getUTCDay()]?.slice(0, 3)} ${dayMonth(date, today)}`;
}

function dayMonth(date: LocalDate, today: LocalDate): string {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const shown = `${day} ${months[month - 1]}`;
  return farOff(date, today) ? `${shown} ${year}` : shown;
}

/** More than six months before or after today: the same day six months on is still within, or that month's last day. */
function farOff(date: LocalDate, today: LocalDate): boolean {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const [thisYear, thisMonth, thisDay] = today.split("-").map(Number) as [number, number, number];
  const apart = (year - thisYear) * 12 + (month - thisMonth);
  const edge = Math.min(thisDay, new Date(Date.UTC(year, month, 0)).getUTCDate());
  return Math.abs(apart) > 6 || (apart === 6 && day > edge) || (apart === -6 && day < edge);
}
