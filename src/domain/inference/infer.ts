// What a line will be saved as, from what's typed (ADR 0005, as amended by Scott on 16 Dec). Plain code, run once
// as the person types, shown in the label, then stored. Nothing calls it on a saved line (P19).
import type { Line, LineKind } from "../records";

/** The label's two escapes (ADR 0005): the person's tap, for the line being typed only. */
export type Escape = "plain" | "tick";

/** What the label shows, and what the app sends as the line's kind and words. */
export interface Inferred {
  kind: LineKind;
  listItem?: true;
  words: string;
  label: string;
}

/** "-- " or a long dash at the start: phones turn "--" into "—". */
const tickMarker = /^(?:--\s+|—\s*)/u;
/** "- " at the start, and only that. */
const listMarker = /^-\s+/u;
/** Any line ending in ":". Not with "@Name" anywhere, which is someone's to do (slice 3), as in the prototype. */
const heading = /^([^\s:@][^:]*?)\s*:$/u;
const atName = /(?:^|\s)@\p{L}/u;

/**
 * The rules, in order: a Tick or list marker (a tap on the label overrides those), a heading, then, with no marker,
 * the line directly above where this one lands (`above`, none at the top): a Tick after a Tick, a list item after a
 * list item, otherwise Plain. An empty box is a blank line.
 */
export function infer(typed: string, above: Pick<Line, "kind" | "listItem" | "words"> | undefined, escape?: Escape): Inferred {
  const words = typed.trim();
  if (words === "") return { kind: "plain", words: "", label: "Blank line" };
  const ticked = tickMarker.exec(words);
  const listed = ticked ? null : listMarker.exec(words);
  const rest = words.slice((ticked ?? listed)?.[0].length ?? 0);
  // A tap on the label never blocks a heading (Scott, 16 Dec); a marker at the start wins over the ':'.
  const headed = ticked || listed ? null : heading.exec(words);
  if (headed?.[1] !== undefined && !atName.test(words)) return shown("heading", headed[1]);
  if (escape !== undefined) return shown(escape, rest);
  if (ticked) return shown("tick", rest);
  if (listed) return shown("plain", rest, { listItem: true });
  if (above?.kind === "tick") return shown("tick", words, { likeAbove: true });
  if (above?.listItem && above.words !== "") return shown("plain", words, { listItem: true, likeAbove: true });
  return shown("plain", words);
}

/** A pasted line: its marker counts, but it's never a heading by itself, nor follows the line above. */
export function inferPasted(typed: string): Inferred {
  const made = infer(typed, undefined);
  return made.kind === "heading" ? shown("plain", typed.trim()) : made;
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
