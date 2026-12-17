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

/** A date read from the words: one to use, with the text that said it, or why it stays as words. */
export type DateRead = { date: LocalDate; dateText: string } | { why: string };

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const weekday = String.raw`(?:(monday|mon|tuesday|tues|tue|wednesday|weds|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat|sunday|sun)\.?,?\s+)?`;
/** A day with a month name, after an optional weekday and before an optional year in full: "Tue 12th Jan 2027". */
const named = new RegExp(String.raw`(?<![\p{L}\p{N}])${weekday}(\d{1,2})(?:st|nd|rd|th)?\s+(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)(?:,?\s+(\d{4}))?(?![\p{L}\p{N}])`, "giu");
/** d/m/yyyy, always UK order, the year in full. */
const slashed = new RegExp(String.raw`(?<![\p{L}\p{N}/])${weekday}(\d{1,2})/(\d{1,2})/(\d{4})(?![\p{N}/])`, "giu");

/**
 * The one date in the words, if they hold exactly one (two count as none). With no year it's the next such day coming,
 * today counting, so only a date typed with its year can be past (Scott, 17 Dec, #35). A wrong weekday or a day before
 * `today` isn't used: `why` says so, the weekday first. `kept` is a line's saved date, which the line editor keeps even once it's past.
 */
export function readDate(words: string, today: LocalDate, kept?: LocalDate): DateRead | undefined {
  const found = [...words.matchAll(named), ...words.matchAll(slashed)];
  const [match] = found;
  if (match === undefined || found.length > 1) return undefined;
  const [dateText, typedWeekday, dayText, month, year] = match;
  const monthIndex = Number.isNaN(Number(month)) ? months.findIndex((each) => each.toLowerCase() === month?.slice(0, 3).toLowerCase()) : Number(month) - 1;
  // A saved line's own day, typed again without its year, is that day, not the next one (review of 3a, finding 3).
  const keptDay = kept !== undefined && year === undefined && kept.slice(5) === localDate(2000, monthIndex, Number(dayText)).slice(5);
  const date = keptDay ? kept : dayOf(Number(dayText), monthIndex, year === undefined ? undefined : Number(year), today);
  if (date === undefined) return undefined;
  const actual = weekdays[new Date(Date.parse(date)).getUTCDay()] ?? "";
  if (typedWeekday !== undefined && !actual.toLowerCase().startsWith(typedWeekday.slice(0, 3).toLowerCase())) return { why: `${dayMonth(date, today)} is a ${actual}` };
  return date < today && date !== kept ? { why: `${dayMonth(date, today)} is past` } : { date, dateText };
}

/**
 * Each date written in the words, where it stands, as typed: whole dates only ("12 Janets" has none), and whether or
 * not it can be used (a wrong weekday, a past day). What a date picked replaces, and where a date as typed is.
 */
export function datesIn(words: string): { at: number; text: string }[] {
  return [...words.matchAll(named), ...words.matchAll(slashed)].map((match) => ({ at: match.index, text: match[0] }));
}

/** Words just before a date that say what the bold day alone can't ("Pay by", "Leave after", "Rent due"). */
const keepsDate = /(?:^|\s)(?:by|for|until|till|before|after|from|due)\s*[,:]?\s*$/iu;

/**
 * A dated line's words as its row shows them, after the day in bold (Scott, 17 Dec, #33): without the date as typed,
 * which the day already says. The words stay stored as typed; the menu shows them whole. Tidied only where the date
 * was: "on" just before it goes, and a comma or dash left at either end; the two sides are joined with one space, or
 * none before punctuation. With "by", "for", "until", "till", "before", "after", "from" or "due" just before the date
 * (a comma or colon after it allowed), which say what the bold day can't, or with the date as typed not in the
 * words as a whole date, they're shown as they are.
 */
export function wordsWithoutDate(words: string, dateText: string): string {
  const at = datesIn(words).find((each) => each.text === dateText)?.at;
  if (at === undefined || keepsDate.test(words.slice(0, at))) return words;
  const after = words.slice(at + dateText.length).trimStart();
  const before = words
    .slice(0, at)
    .replace(/(?:^|\s)on\s*$/iu, "")
    .trimEnd();
  if (before === "") return after.replace(/^[\s,.;:!?–—-]+/u, "");
  if (after === "") return before.replace(/[\s,;:–—-]+$/u, "");
  return /^[,.;:!?)]/u.test(after) ? before + after : `${before} ${after}`;
}

/**
 * The real day, or with no year the next one coming, today counting (Scott, 17 Dec, #35): never last year's. A
 * 29 Feb is the next leap year's, at most eight years on (1900 and 2100 aren't leap years).
 */
function dayOf(day: number, month: number, year: number | undefined, today: LocalDate): LocalDate | undefined {
  // Years 1000 to 9999 only, as Change date writes them: "0999" is no year a `LocalDate` can hold (review 2, finding 3).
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

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * Change date's new date as typed, in the style the old one was (glossary: Change date): its weekday, an ordinal, the
 * month as a name or a number, the year, leading zeros and case all as they were. `was` is a line's `dateText`. With no
 * year typed, the year is added when the day and month alone would mean another year's (the next one from `today`), so
 * the words never say a different day from the line's. None for a year the words can't say (`readDate` reads 1000 to
 * 9999), such as the 2, 20 and 202 a date field passes through as a year is typed.
 */
export function dateTextFor(was: string, date: LocalDate, today: LocalDate): string | undefined {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  if (!(year >= 1000 && year <= 9999)) return undefined;
  const match = new RegExp(named.source, "iud").exec(was) ?? new RegExp(slashed.source, "iud").exec(was);
  if (match?.indices === undefined) return dayLabel(date, date);
  const full = (names: string[], typed: string, index: number) => {
    const name = names[index] ?? "";
    return cased(names.some((each) => each.toLowerCase() === typed.toLowerCase()) ? name : name.slice(0, 3), typed);
  };
  const number = (value: number, typed: string) => String(value).padStart(typed.startsWith("0") ? 2 : 1, "0");
  const ordinal = /^(?:st|nd|rd|th)/iu.test(was.slice(match.indices[2]?.[1])) ? ordinalOf(day) : "";
  const parts: [number, string][] = [
    [1, full(weekdays, match[1] ?? "", new Date(Date.parse(date)).getUTCDay())],
    [2, number(day, match[2] ?? "") + cased(ordinal, was.slice(match.indices[2]?.[1], (match.indices[2]?.[1] ?? 0) + 2))],
    [3, Number.isNaN(Number(match[3])) ? full(monthNames, match[3] ?? "", month - 1) : number(month, match[3] ?? "")],
    [4, String(year)],
  ];
  let typed = match[0];
  // Last to first, so each part's place in the text is still where the match found it.
  for (const [group, text] of parts.toReversed()) {
    const [start, end] = match.indices[group] ?? [];
    if (start === undefined || end === undefined) continue;
    const to = group === 2 && ordinal !== "" ? end + 2 : end;
    typed = typed.slice(0, start - match.index) + text + typed.slice(to - match.index);
  }
  const yearTyped = match[4] !== undefined;
  return yearTyped || dayOf(day, month - 1, undefined, today) === date ? typed : `${typed} ${year}`;
}

function ordinalOf(day: number): string {
  if (day % 100 >= 11 && day % 100 <= 13) return "th";
  return ["th", "st", "nd", "rd"][day % 10] ?? "th";
}

/** In the case it was typed in: all small, all capitals, or as given. */
function cased(word: string, typed: string): string {
  if (typed !== "" && typed === typed.toLowerCase()) return word.toLowerCase();
  return typed.length > 1 && typed === typed.toUpperCase() ? word.toUpperCase() : word;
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
