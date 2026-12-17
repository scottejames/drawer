// What a typed line is saved as (line-model reset, Scott, 17 Dec 2026, #95; ADR 0005 as amended). Plain code, run
// once on Add: the preview shows the result, it's stored, and the words typed are disregarded. Nothing ever reads a
// saved line's text again (P19).
import { readDate, type LocalDate } from "../dates";
import { linkIn } from "../links";
import type { Line } from "../records";
import { forWhom, waitingOnIn, type Named } from "./names";

/** What a line is read against: today in the Circle's time zone, and the Members who can see the page. */
export interface Reading {
  today: LocalDate;
  members: readonly Named[];
}

/** A line as it will be saved, and a short reason for each part typed that wasn't read ("12 Dec is past"). */
export interface TypedLine extends Pick<Line, "kind" | "listItem" | "words" | "todo" | "date" | "waitOn"> {
  /** The first web address typed, out of the words, which are its name (Scott, 16 Dec). */
  url?: string;
  notRead: readonly string[];
}

/** "-- " or a long dash (phones turn "--" into "—"), with words after it. */
const tickMarker = /^(?:--\s+|—\s*)(?=\S)/u;
/** "- " and only that, with words after it. */
const listMarker = /^-\s+(?=\S)/u;
/** Any line ending in ":", colons before it and all ("Day 1: Saturday:"). */
const heading = /^([^\s:].*?)\s*:$/u;

/**
 * The one order (R2): a marker at the start ("-- " a Tick, "- " a list item, "waiting on" a Waiting on); else ":" at
 * the end a Heading; else one date a Date; else "@Name" of a Member a Tick for them; else Plain. Inside a Tick, a date
 * is its date and "@Name" who it's for. Only the date and an "@" come out of the words; nothing else is tidied.
 */
export function readLine(typed: string, reading: Reading): TypedLine {
  const words = typed.normalize("NFC").trim();
  const ticked = tickMarker.exec(words);
  if (ticked) return asTick(words.slice(ticked[0].length), reading);
  const listed = listMarker.exec(words);
  if (listed) return linked({ kind: "plain", listItem: true, words: words.slice(listed[0].length), notRead: [] });
  const waiting = waitingOnIn(words, reading.members);
  if (waiting) return linked({ kind: "waitingOn", ...waiting, notRead: [] });
  const headed = heading.exec(words)?.[1];
  if (headed !== undefined) return linked({ kind: "heading", words: headed, notRead: [] });
  const found = readDate(words, reading.today);
  if (found && "date" in found) return linked({ kind: "date", date: found.date, words: found.words, notRead: [] });
  const named = forWhom(words, reading.members);
  const notRead = [...(found ? [found.why] : []), ...named.notRead];
  return named.todo ? linked({ kind: "tick", words: named.words, todo: named.todo, notRead }) : linked({ kind: "plain", words, notRead });
}

function asTick(words: string, reading: Reading): TypedLine {
  const found = readDate(words, reading.today);
  const dated = found && "date" in found ? found : undefined;
  const named = forWhom(dated?.words ?? words, reading.members);
  const notRead = [...(found && "why" in found ? [found.why] : []), ...named.notRead];
  return linked({ kind: "tick", words: named.words, ...(dated && { date: dated.date }), ...(named.todo && { todo: named.todo }), notRead });
}

/** The preview's one tap: Plain, every word as typed. A web address is still the line's link. */
export function readAsPlain(typed: string): TypedLine {
  return linked({ kind: "plain", words: typed.normalize("NFC").trim(), notRead: [] });
}

/** The lines of a paste, as typed, each to be read alone (R1). Empty lines go: there's no blank line any more. */
export function pastedLines(text: string): string[] {
  return text.split(/\r?\n|\r/u).filter((typed) => typed.trim() !== "");
}

/** The first web address comes out of the words, as the line's link; the kind was read with it in. */
function linked(line: TypedLine): TypedLine {
  const { words, url } = linkIn(line.words);
  return url === undefined ? line : { ...line, words, url };
}
