// What a line will be saved as, from what's typed (ADR 0005, as amended by Scott on 16 Dec). Plain code, run once
// as the person types, shown in the label, then stored. Nothing calls it on a saved line (P19).
import { linkName } from "../links";
import type { Line, LineKind } from "../records";

/**
 * The label's escapes (ADR 0005): the person's tap, for the line being typed only. `keepPlain` is a tap on the
 * Heading label (Scott, Q14); a tap on another label never blocks a heading typed after it.
 */
export type Escape = "plain" | "tick" | "keepPlain";

/** What the label shows, and what the app sends as the line's kind and words. */
export interface Inferred {
  kind: LineKind;
  listItem?: true;
  words: string;
  label: string;
  /** A heading the label's tap keeps Plain: the label offers the Heading back. */
  keptPlain?: true;
}

/** "-- " or a long dash at the start: phones turn "--" into "—". Alone, it's a blank line. */
const tickMarker = /^(?:--(?:\s+|$)|—\s*)/u;
/** "- " at the start, and only that. */
const listMarker = /^-(?:\s+|$)/u;
/**
 * Any line ending in ":", colons before it and all ("Day 1: Saturday:", an address). Not with "@Name" anywhere,
 * which is someone's to do (slice 3), as in the prototype.
 */
const heading = /^([^\s:@].*?)\s*:$/u;
const atName = /(?:^|\s)@\p{L}/u;

/**
 * The rules, in order: a Tick or list marker, a heading, then, with no marker, the line directly above where this one
 * lands (`above`, none at the top): a Tick after a Tick, a list item after a list item, otherwise Plain. An empty box,
 * or a marker alone, is a blank line.
 */
export function infer(typed: string, above: Pick<Line, "kind" | "listItem" | "words"> | undefined, escape?: Escape): Inferred {
  const words = typed.trim();
  const ticked = tickMarker.exec(words);
  const listed = ticked ? null : listMarker.exec(words);
  const rest = words.slice((ticked ?? listed)?.[0].length ?? 0);
  if (rest === "") return { kind: "plain", words: "", label: "Blank line" };
  // A marker at the start wins over the ':'.
  const headed = ticked || listed ? null : heading.exec(words);
  if (headed?.[1] !== undefined && !atName.test(words)) return escape === "keepPlain" ? { ...shown("plain", words), keptPlain: true } : shown("heading", headed[1]);
  if (escape !== undefined) return shown(escape === "tick" ? "tick" : "plain", rest);
  if (ticked) return shown("tick", rest);
  if (listed) return shown("plain", rest, { listItem: true });
  if (above?.kind === "tick") return shown("tick", words, { likeAbove: true });
  if (above?.listItem) return shown("plain", words, { listItem: true, likeAbove: true });
  return shown("plain", words);
}

/**
 * A paste of several lines, each read exactly as typing would (ui test 4; Scott's Q1, "any line"): the first like the
 * line where it lands, each next like the one before it, and an empty line a blank line. Empty lines at either end go.
 */
export function inferPasted(text: string, above: Pick<Line, "kind" | "listItem" | "words"> | undefined): Inferred[] {
  const lines = text.split(/\r?\n|\r/u);
  const first = lines.findIndex((line) => line.trim() !== "");
  const last = lines.findLastIndex((line) => line.trim() !== "");
  const read: Inferred[] = [];
  for (const line of first === -1 ? [] : lines.slice(first, last + 1)) read.push(infer(line, read.at(-1) ?? above));
  return read;
}

const labels: Record<LineKind, string> = { plain: "Plain", heading: "Heading", tick: "Tick" };

function shown(kind: LineKind, words: string, { listItem, likeAbove }: { listItem?: true; likeAbove?: true } = {}): Inferred {
  const label = `${listItem ? "List item" : labels[kind]}${likeAbove ? " (like the line above)" : ""}`;
  return listItem ? { kind, listItem, words, label } : { kind, words, label };
}

/** The words a line opens with in the editor: with its marker back, so Save reads it as the same kind. */
export function wordsToEdit(line: Pick<Line, "kind" | "listItem" | "words">): string {
  if (line.listItem) return `- ${line.words}`;
  if (line.kind === "tick") return `-- ${line.words}`;
  return line.kind === "heading" ? `${line.words}:` : line.words;
}

type Editing = Pick<Line, "kind" | "listItem" | "words" | "link">;

/** What a line's edit box opens with: its name as the page shows it (a bare link's title or site), with its markers. */
export function linkToEdit(line: Editing): string {
  return wordsToEdit({ ...line, words: linkName(line) });
}

/**
 * An edited line read as it will be saved. A link's kind is judged with its address back in, as typing it did, so
 * "Read this: https://…" stays Plain (ui test 4); the address then comes out at exactly the spot it went in, so an
 * address typed in the box stays as words (review 7). A bare link's box as it opened keeps its words "", so its title
 * still names it whatever the kind becomes.
 */
export function inferEdited(text: string, line: Editing, escape: Escape | undefined): Inferred {
  if (line.link === undefined) return infer(text, undefined, escape);
  const { url } = line.link;
  const read = infer(line.kind === "heading" && /:\s*$/u.test(text) ? text.replace(/\s*:\s*$/u, ` ${url}:`) : `${text} ${url}`, undefined, escape);
  if (line.words === "" && text === linkToEdit(line)) return { ...read, words: "" };
  const at = read.words.lastIndexOf(url);
  return { ...read, words: read.words.slice(0, at).replace(/ $/u, "") + read.words.slice(at + url.length) };
}
