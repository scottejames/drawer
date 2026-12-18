// What a typed line is saved as (ADR 0005, as amended). Plain code, run once on Add: the preview shows the result,
// it's stored, and the words typed are disregarded. Nothing ever reads a saved line's text again (P19).
import { readDate, type LocalDate } from "../dates";
import { linkIn } from "../links";
import type { Shown } from "../pages";
import type { Line } from "../records";
import { isBlank } from "../words";
import { forWhom, waitingOnIn, type Named } from "./names";

/** What a line is read against: today in the Circle's time zone, and the Members who can see the page. */
export interface Reading {
  today: LocalDate;
  members: readonly Named[];
}

/** A line as it will be saved, and a short reason for each part typed that wasn't read ("12 Dec is past"). */
export interface TypedLine extends Shown {
  notRead: readonly string[];
  /** A list item only because of the line it goes after, for the preview to say so. */
  afterListItem?: true;
}

/** The line a new one goes after, as saved or, in a paste, as it will be. */
type Before = Pick<Line, "kind" | "listItem" | "dropped">;

/** "-- " or a long dash (phones turn "--" into "—"), with words after it. */
const tickMarker = /^(?:--\s+|—\s*)(?=\S)/u;
/** "- " and only that, with words after it. */
const listMarker = /^-\s+(?=\S)/u;
/** Any line ending in ":", colons before it and all ("Day 1: Saturday:"). */
const heading = /^([^\s:].*?)\s*:$/u;

/**
 * The one order: a marker at the start ("-- " a Tick, "- " a list item, "waiting on" a Waiting on); else ":" at the
 * end a Heading; else one date a Date; else "@Name" of a Member a Tick for them; else Plain. Inside a Tick, a date is
 * its date and "@Name" who it's for. Only the date and an "@" come out of the words; nothing else is tidied. Then the
 * first web address comes out as the line's link: the kind was read with it in. Last, a line that would be Plain
 * straight after a list item is a list item too: only a list item carries on, and any cue of the line's own wins.
 */
export function readLine(typed: string, reading: Reading, before?: Before): TypedLine {
  const line = linked(read(typed.normalize("NFC").trim(), reading));
  const carriesOn = before?.listItem === true && before.dropped === undefined && line.kind === "plain" && line.listItem === undefined;
  return carriesOn ? { ...line, listItem: true, afterListItem: true } : line;
}

/** A paste, each line read against the one before it as it will be saved, the first against `before`; Plain where pressed. */
export function readPaste(pasted: readonly { typed: string; plain?: true }[], reading: Reading, before?: Before): TypedLine[] {
  const lines: TypedLine[] = [];
  for (const { typed, plain } of pasted) lines.push(plain ? readAsPlain(typed) : readLine(typed, reading, lines.at(-1) ?? before));
  return lines;
}

function read(words: string, reading: Reading): Omit<TypedLine, "notRead"> & { notRead?: string[] } {
  const ticked = tickMarker.exec(words)?.[0];
  if (ticked === undefined) {
    const listed = listMarker.exec(words)?.[0];
    if (listed !== undefined) return { kind: "plain", listItem: true, words: words.slice(listed.length) };
    const waiting = waitingOnIn(words, reading.members);
    if (waiting) return { kind: "waitingOn", ...waiting };
    const headed = heading.exec(words)?.[1];
    if (headed !== undefined) return { kind: "heading", words: headed };
  }
  const rest = words.slice(ticked?.length ?? 0);
  const found = readDate(rest, reading.today);
  const dated = found && "date" in found ? found : undefined;
  if (dated && ticked === undefined) return { kind: "date", date: dated.date, words: dated.words };
  const named = forWhom(dated?.words ?? rest, reading.members);
  const notRead = [...(found && "why" in found ? [found.why] : []), ...named.notRead];
  if (ticked === undefined && named.todo === undefined) return { kind: "plain", words, notRead };
  return { kind: "tick", words: named.words, ...(dated && { date: dated.date }), ...(named.todo && { todo: named.todo }), notRead };
}

/** The preview's one tap: Plain, every word as typed. A web address is still the line's link. */
export function readAsPlain(typed: string): TypedLine {
  return linked({ kind: "plain", words: typed.normalize("NFC").trim() });
}

/** The first web address comes out of the words, as the line's link. Words nobody can see are none. */
function linked({ notRead = [], ...line }: Omit<TypedLine, "notRead"> & { notRead?: readonly string[] }): TypedLine {
  const { words, url } = linkIn(line.words);
  const shown = url === undefined ? line.words : words;
  return { ...line, notRead, words: isBlank(shown) ? "" : shown, ...(url !== undefined && { url }) };
}
