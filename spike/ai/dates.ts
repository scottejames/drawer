// Reads the date and time from the words a model pointed to in a note (P14: the model never writes the date).
// Anything ambiguous ("next Thursday", a weekday that disagrees with the date) gives null rather than a guess.

export type EventDate = { date: string; time: string | null };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTH =
  "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:uary|ruary|ch|il|e|y|ust|t|tember|ober|ember)?";
const WEEKDAY = "(sun|mon|tue|wed|thu|fri|sat)(?:day|s|sday|nesday|r|rs|rsday|urday)?";
const DAY = "(\\d{1,2})(?:st|nd|rd|th)?";

export function readEventDate(words: string, today: string): EventDate | null {
  const text = words.toLowerCase();
  const date = readDate(text, toUtc(today));
  return date && { date: toIso(date), time: readTime(text) };
}

function readDate(text: string, today: Date): Date | null {
  const weekdayWord = text.match(new RegExp(`\\b(next\\s+)?${WEEKDAY}\\b`));
  if (weekdayWord?.[1]) return null;
  const weekday = weekdayWord?.[2] ? WEEKDAYS.indexOf(weekdayWord[2]) : null;

  const date = readCalendarDate(text, today) ?? (weekday === null ? null : nextWeekday(today, weekday));
  if (date && weekday !== null && date.getUTCDay() !== weekday) return null;
  return date;
}

function readCalendarDate(text: string, today: Date): Date | null {
  if (/\btoday\b/.test(text)) return today;
  if (/\btomorrow\b/.test(text)) return addDays(today, 1);

  const dayMonth = text.match(new RegExp(`\\b${DAY}\\s+(?:of\\s+)?${MONTH}\\b`));
  if (dayMonth) return nextDayOfYear(today, Number(dayMonth[1]), MONTHS.indexOf(String(dayMonth[2])));
  const monthDay = text.match(new RegExp(`\\b${MONTH}\\s+${DAY}\\b`));
  if (monthDay) return nextDayOfYear(today, Number(monthDay[2]), MONTHS.indexOf(String(monthDay[1])));
  const bareDay = text.match(/\bthe\s+(\d{1,2})(?:st|nd|rd|th)\b/);
  if (bareDay) return nextDayOfMonth(today, Number(bareDay[1]));
  return null;
}

function readTime(text: string): string | null {
  if (/\bnoon\b|\bmidday\b/.test(text)) return "12:00";
  const time = text.match(/\b(\d{1,2})(?:[.:](\d{2}))?\s*(am|pm)\b/);
  if (!time) return null;
  const hour = (Number(time[1]) % 12) + (time[3] === "pm" ? 12 : 0);
  return `${pad(hour)}:${time[2] ?? "00"}`;
}

function nextDayOfYear(today: Date, day: number, month: number): Date | null {
  const thisYear = validDate(today.getUTCFullYear(), month, day);
  if (thisYear && thisYear >= today) return thisYear;
  return validDate(today.getUTCFullYear() + 1, month, day);
}

function nextDayOfMonth(today: Date, day: number): Date | null {
  for (let ahead = 0; ahead < 12; ahead++) {
    const date = validDate(today.getUTCFullYear(), today.getUTCMonth() + ahead, day);
    if (date && date >= today) return date;
  }
  return null;
}

function nextWeekday(today: Date, weekday: number): Date {
  return addDays(today, ((weekday - today.getUTCDay() + 6) % 7) + 1);
}

function validDate(year: number, month: number, day: number): Date | null {
  const date = new Date(Date.UTC(year, month, day));
  return date.getUTCDate() === day ? date : null;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function toUtc(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function weekdayName(iso: string): string {
  return toUtc(iso).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((toUtc(toIso).getTime() - toUtc(fromIso).getTime()) / 86_400_000);
}
