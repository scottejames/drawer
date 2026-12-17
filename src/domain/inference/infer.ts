// What a line will be saved as, from what's typed (ADR 0005's one table, as amended by Scott on 16 Dec). Plain code,
// run once as the person types, shown in the label, then stored. Nothing calls it on a saved line (P19).
import { dayLabel, readDate, type DateRead, type LocalDate } from "../dates";
import { linkName } from "../links";
import type { PersonId } from "../ids";
import type { Line, LineKind } from "../records";
import { todoIn, waitingOnIn, type Named } from "./names";

/**
 * The label's taps (ADR 0005), for the line being typed only: Plain; a Tick, read as if typed with "-- "; a plain
 * Date, on a date ending "?"; or, on a Heading, keep it Plain (Scott, Q14). A tap on another label never blocks a
 * heading typed after it.
 */
export type Escape = "plain" | "tick" | "date" | "keepPlain";

/** What a line is read against: today in the Circle's time zone, its Members (for names), and who is typing. */
export interface Reading {
  today: LocalDate;
  members: readonly Named[];
  reader: PersonId;
}

/** What the label shows, and what the app sends as the line's kind, words and fields. */
export interface Inferred extends Pick<Line, "kind" | "listItem" | "words" | "todo" | "date" | "dateText" | "waitOn"> {
  label: string;
  /** The label's taps, in the order offered. */
  offers: readonly Escape[];
  /** A heading the label's tap keeps Plain: the label offers the Heading back. */
  keptPlain?: true;
}

type Read = Omit<Inferred, "label" | "offers" | "keptPlain">;

/** "-- " or a long dash at the start: phones turn "--" into "—". Alone, it's a blank line. */
const tickMarker = /^(?:--(?:\s+|$)|—\s*)/u;
/** "- " at the start, and only that. */
const listMarker = /^-(?:\s+|$)/u;
/**
 * Any line ending in ":", colons before it and all ("Day 1: Saturday:", an address), "@Name" in it and all: always a
 * Heading (Scott, 17 Dec, #34).
 */
const heading = /^([^\s:].*?)\s*:$/u;

/**
 * ADR 0005's table, top to bottom: "-- " a Tick (with a date and For Jo read from it), "- " a list item, a marker
 * alone a blank line, ":" at the end a Heading, a date ending "?" a Date (asking to agree comes in 3b), "waiting on"
 * a Waiting on, a date a Date, "@Jo" or "Jo to" a Tick For Jo, else like the line directly above where it lands
 * (`above`): a Tick after a Tick, a list item after a list item, otherwise Plain. A date that's past or has the wrong
 * weekday is never used, and the label says why. Without `reading` (the phone, until it has the Circle's time zone
 * and Members) only "-- ", "- ", ":" and the line above are read. `kept` is a saved line's own date, which the
 * editor keeps even once it's past.
 */
export function infer(typed: string, above: Pick<Line, "kind" | "listItem" | "words"> | undefined, escape?: Escape, reading?: Reading, kept?: LocalDate): Inferred {
  const words = typed.trim();
  const ticked = tickMarker.exec(words);
  const listed = ticked ? null : listMarker.exec(words);
  const rest = words.slice((ticked ?? listed)?.[0].length ?? 0);
  if (rest === "") return { kind: "plain", words: "", label: "Blank line", offers: [] };
  const found = reading && readDate(rest, reading.today, kept);
  const natural = ticked ? asTick(rest, found, reading) : listed ? shown({ kind: "plain", listItem: true, words: rest }, reading) : unmarked(words, above, found, reading);
  if (escape === undefined) return natural;
  if (natural.kind === "heading") return escape === "keepPlain" ? { kind: "plain", words, label: "Plain", offers: [], keptPlain: true } : natural;
  if (escape === "tick") return asTick(rest, found, reading);
  if (escape === "date" && natural.kind === "date") {
    const { label: _label, offers: _offers, ...line } = natural;
    return shown(line, reading);
  }
  return escape === "date" ? natural : shown({ kind: "plain", words: rest }, reading);
}

/** Row 1, or a tap on Tick: the date read is its date, and a name its For Jo. */
function asTick(words: string, found: DateRead | undefined, reading: Reading | undefined): Inferred {
  const todo = reading && todoIn(words, reading.members);
  return shown({ kind: "tick", words, ...dated(found), ...(todo && { todo }) }, reading, { why: whyOf(found) });
}

/** Rows 4 to 9: a line with no marker. A ":" at the end comes first, whatever else it holds (Scott, 17 Dec, #34). */
function unmarked(words: string, above: Pick<Line, "kind" | "listItem"> | undefined, found: DateRead | undefined, reading: Reading | undefined): Inferred {
  const headed = heading.exec(words);
  if (headed?.[1] !== undefined) return shown({ kind: "heading", words: headed[1] }, reading);
  const why = whyOf(found);
  if (reading) {
    const date = dated(found);
    // A date "today or later", as for row 7: a past one never asks, even a line's own kept date.
    if (date.date && date.date >= reading.today && words.endsWith("?")) return shown({ kind: "date", words, ...date }, reading, { asks: true });
    const waiting = waitingOnIn(words, reading.members);
    if (waiting) return shown({ kind: "waitingOn", ...waiting }, reading);
    if (date.date) return shown({ kind: "date", words, ...date }, reading);
    const todo = todoIn(words, reading.members);
    if (todo) return shown({ kind: "tick", words, todo }, reading, { why });
  }
  if (above?.kind === "tick") return shown({ kind: "tick", words }, reading, { likeAbove: true, why });
  if (above?.listItem) return shown({ kind: "plain", listItem: true, words }, reading, { likeAbove: true, why });
  return shown({ kind: "plain", words }, reading, { why });
}

const dated = (found: DateRead | undefined): Pick<Read, "date" | "dateText"> => (found && "date" in found ? { date: found.date, dateText: found.dateText } : {});
const whyOf = (found: DateRead | undefined) => (found && "why" in found ? found.why : undefined);

/**
 * A paste of several lines, each read exactly as typed (ui test 4; Scott's Q1, "any line"): the first like the
 * line where it lands, each next like the one before it, and an empty line a blank line. Empty lines at either end go.
 */
export function inferPasted(text: string, above: Pick<Line, "kind" | "listItem" | "words"> | undefined, reading?: Reading): Inferred[] {
  const lines = text.split(/\r?\n|\r/u);
  const first = lines.findIndex((line) => line.trim() !== "");
  const last = lines.findLastIndex((line) => line.trim() !== "");
  const read: Inferred[] = [];
  for (const line of first === -1 ? [] : lines.slice(first, last + 1)) read.push(infer(line, read.at(-1) ?? above, undefined, reading));
  return read;
}

const kindNames: Record<LineKind, string> = { plain: "Plain", heading: "Heading", tick: "Tick", date: "Date", waitingOn: "Waiting on" };
const offered: Record<LineKind, readonly Escape[]> = { plain: ["tick"], heading: ["keepPlain"], tick: ["plain"], date: ["tick", "plain"], waitingOn: ["plain", "tick"] };

interface Notes {
  likeAbove?: true;
  why?: string;
  /** A date ending "?": a Date in 3a, an ask to agree in 3b. */
  asks?: true;
}

/** The label, exactly as ADR 0005's table words it: "Tick · Sat 9 Jan · For Jo", "Plain (12 Dec is past, kept as words)". */
function shown(line: Read, reading: Reading | undefined, { likeAbove, why, asks }: Notes = {}): Inferred {
  const named = line.listItem ? "List item" : line.waitOn === undefined ? kindNames[line.kind] : `Waiting on ${line.waitOn}`;
  const day = line.date && reading && dayLabel(line.date, reading.today);
  const forWhom = line.todo && (line.todo === reading?.reader ? "For you" : `For ${reading?.members.find((member) => member.personId === line.todo)?.name}`);
  const notes = [likeAbove && "like the line above", why && `${why}, kept as words`].filter(Boolean);
  const label = [named, day, forWhom].filter(Boolean).join(" · ") + (asks ? ". Asking to agree comes later" : "") + (notes.length > 0 ? ` (${notes.join("; ")})` : "");
  return { ...line, label, offers: asks ? ["date", "tick", "plain"] : offered[line.kind] };
}

/** The words a line opens with in the editor: with its marker back, so Save reads it as the same kind. */
export function wordsToEdit(line: Pick<Line, "kind" | "listItem" | "words">): string {
  if (line.listItem) return `- ${line.words}`;
  if (line.kind === "tick") return `-- ${line.words}`;
  if (line.kind === "waitingOn") return `waiting on ${line.words}`;
  return line.kind === "heading" ? `${line.words}:` : line.words;
}

type Editing = Pick<Line, "kind" | "listItem" | "words" | "link" | "date">;

/** What a line's edit box opens with: its name as the page shows it (a bare link's title or site), with its markers. */
export function linkToEdit(line: Editing): string {
  return wordsToEdit({ ...line, words: linkName(line) });
}

/**
 * An edited line read as it will be saved. A link's kind is judged with its address back in, as typing it did, so
 * "Read this: https://…" stays Plain (ui test 4); the address then comes out at exactly the spot it went in, so an
 * address typed in the box stays as words (review 7). A bare link's box as it opened keeps its words "", so its title
 * still names it whatever the kind becomes. Only a cue in the words changes a saved kind, never the line above; a
 * line's own date is kept once it's past, so fixing a typo in a Date that has gone by leaves it a Date.
 */
export function inferEdited(text: string, line: Editing, escape: Escape | undefined, reading?: Reading): Inferred {
  if (line.link === undefined) return infer(text, undefined, escape, reading, line.date);
  const { url } = line.link;
  const read = infer(line.kind === "heading" && /:\s*$/u.test(text) ? text.replace(/\s*:\s*$/u, ` ${url}:`) : `${text} ${url}`, undefined, escape, reading, line.date);
  if (line.words === "" && text === linkToEdit(line)) return { ...read, words: "" };
  const at = read.words.lastIndexOf(url);
  return { ...read, words: read.words.slice(0, at).replace(/ $/u, "") + read.words.slice(at + url.length) };
}

/**
 * What a line's menu shows and Save sends (P19; consistency re-check, 17 Dec): with its box as it opened and no tap on
 * the label, the line as saved, its kind and fields as they are, never read again from the words, so a Date made
 * Plain stays Plain and a line saved under older rules stays as saved. Once the words are edited, or the label
 * tapped, they're read under the table, as `inferEdited` does.
 */
export function inferInMenu(text: string, line: Editing & Pick<Line, "todo" | "dateText" | "waitOn">, escape: Escape | undefined, reading?: Reading): Inferred {
  if (escape !== undefined || text !== linkToEdit(line)) return inferEdited(text, line, escape, reading);
  const { kind, words, listItem, todo, date, dateText, waitOn } = line;
  return shown({ kind, words, ...(listItem && { listItem }), ...(todo && { todo }), ...(date && { date, dateText }), ...(waitOn !== undefined && { waitOn }) }, reading);
}
