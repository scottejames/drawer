// What a line will be saved as, from its own words and the section it goes into (ADR 0005). Plain code,
// run once as the person types, shown in the label, then stored. Nothing calls it on a saved line (P19).
import type { LineId } from "../ids";
import type { Line, LineKind } from "../records";
import { verbList } from "./verbs";

/** The lines between a heading and the next one, which cue 5 reads. */
export interface Section {
  /** The heading's words, or "the page" when the page has no headings. */
  name: string;
  lines: readonly Pick<Line, "kind" | "done" | "dropped" | "listItem">[];
}

/** The label's two escapes (ADR 0005): the person's tap, held for the following lines. */
export type Escape = "plain" | "tick";

/** What the label shows, and what the app sends as the line's kind and words. */
export interface Inferred {
  kind: LineKind;
  listItem?: true;
  words: string;
  label: string;
}

/** "- ", "* " or "• " at the start. A bare marker is an empty list item, which ends the list. */
const listMarker = /^[-*•](?:\s+|$)/u;
/** One to four words ending in ":". Not with "@Name" anywhere, which is someone's to do (cue 3, slice 3), as in the prototype. */
const heading = /^([^\s:@][^:]*?)\s*:$/u;
const atName = /(?:^|\s)@\p{L}/u;
const startsWithVerb = new RegExp(`^(?:${verbList.map((verb) => verb.replace(" ", "\\s+")).join("|")})\\s+[\\p{L}£@]`, "iu");
/**
 * Words that look like a date. No date is read in slice 2, so the label never names the section for these:
 * from slice 3 some will make a Date, and the label mustn't blame the section for a guess about a date.
 */
const dateLike =
  /\b(?:\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|mon(?:day)?|tues?(?:day)?|wed(?:nesday)?|thur?s?(?:day)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|today|tonight|tomorrow|next (?:week|month)|\d{1,2}(?:st|nd|rd|th)? (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{1,2}(?:st|nd|rd|th)?)\b/i;

/**
 * The cues in ADR 0005's order. `typed` is the box's words; `section` is where the line goes (undefined at the
 * top of the page); `escape` is the person's tap on the label, if any.
 */
export function infer(typed: string, section: Section | undefined, escape?: Escape): Inferred {
  const words = typed.trim();

  // 0. A list item, whatever else the words say. The marker becomes the flag.
  const marker = listMarker.exec(words);
  if (marker !== null) {
    const rest = words.slice(marker[0].length);
    return escape === "tick" ? shown("tick", rest) : shown("plain", rest, { listItem: true });
  }
  if (escape !== undefined) return shown(escape, words);

  // Cues 1 to 3 (Waiting on, a date, someone's to do) arrive in slice 3, here: each comes before the heading.

  // 4. A heading.
  const headed = heading.exec(words);
  if (headed?.[1] !== undefined && headed[1].split(/\s+/u).length <= 4 && !atName.test(words)) return shown("heading", headed[1]);

  // 5. The section, then 6. the verb list, only when the section has no opinion.
  const verb = startsWithVerb.test(words);
  const opinion = section && sectionOpinion(section);
  const named = section !== undefined && !dateLike.test(words) ? { because: section.name } : {};
  if (opinion === "tick") return shown("tick", words, named);
  // The section is named only when it overruled the verb.
  if (opinion === "plain") return shown("plain", words, verb ? named : {});
  return shown(verb ? "tick" : "plain", words);
}

/** At least 3 open Tick or Plain lines, with a strict majority one way. Done and dropped lines don't count. */
function sectionOpinion({ lines }: Section): "tick" | "plain" | undefined {
  const counted = lines.filter((line) => line.dropped === undefined && line.done === undefined);
  const ticks = counted.filter((line) => line.kind === "tick").length;
  const plains = counted.filter((line) => line.kind === "plain").length;
  if (ticks + plains < 3 || ticks === plains) return undefined;
  return ticks > plains ? "tick" : "plain";
}

const labels: Record<LineKind, string> = { plain: "Plain", heading: "Heading", tick: "Tick" };

function shown(kind: LineKind, words: string, { listItem, because }: { listItem?: true; because?: string } = {}): Inferred {
  const label = `${listItem ? "List item" : labels[kind]}${because === undefined ? "" : ` (like the rest of ${because})`}`;
  return listItem ? { kind, listItem, words, label } : { kind, words, label };
}

/**
 * The section a line added at `where` goes into: under a heading, or at the end (the last heading's section,
 * or the whole page if it has none). The top of the page, or a line that isn't a heading, is no section.
 * A dropped heading starts no section, as in the prototype: its lines, and a line added under it, belong to the
 * heading above.
 * `page` is the page's lines in order.
 */
export function sectionOf(page: readonly Line[], where: "top" | "end" | LineId): Section | undefined {
  if (where === "top") return undefined;
  const at = page.findIndex((line) => line.id === where);
  const underDropped = page[at]?.kind === "heading" && !startsSection(page[at]);
  // The end, or a dropped heading, is in the section of the nearest heading above it.
  const start = where === "end" || underDropped ? page.slice(0, where === "end" ? undefined : at).findLastIndex(startsSection) : at;
  const top = page[start];
  if (where === "end" && top === undefined) return { name: "the page", lines: page };
  if (top === undefined || !startsSection(top)) return undefined;
  const next = page.findIndex((line, i) => i > start && startsSection(line));
  return { name: top.words, lines: page.slice(start + 1, next === -1 ? undefined : next) };
}

function startsSection(line: Line): boolean {
  return line.kind === "heading" && line.dropped === undefined;
}

/**
 * Whether `words` are `typed` as `infer` could save them: trimmed, and perhaps without the list marker or
 * a heading's ":". The server checks an Idea's words added to a Project with this, without inferring again
 * (ADR 0006 D10).
 */
export function keepsWords(typed: string, words: string): boolean {
  const trimmed = typed.trim();
  return [trimmed, trimmed.replace(listMarker, ""), trimmed.replace(/\s*:$/u, "")].includes(words);
}

/**
 * The line editor's label (ADR 0005): the same cues and taps as adding, but a saved kind changes only for a new cue
 * in the words (a list marker, a heading's ":") or the person's tap, never for the section or the verb list. So
 * fixing a typo leaves a Tick a Tick. A kind made by a cue the new words no longer have becomes Plain. A ":" the
 * saved words already had without being a heading (a pasted "Book a van:" saved Plain) was declined, and stays so
 * (P19).
 */
export function inferChange(saved: Pick<Line, "kind" | "listItem" | "words">, typed: string, escape?: Escape): Inferred {
  const shownNow = infer(typed, undefined, escape);
  if (escape !== undefined || shownNow.listItem) return shownNow;
  const kept = saved.kind === "tick" ? "tick" : "plain";
  // Only a heading's ":" can have been declined: a list marker always makes a list item, and leaves the words.
  const declined = saved.kind !== "heading" && infer(wordsToEdit(saved), undefined).kind === "heading";
  if (shownNow.kind === "heading") return declined ? infer(typed, undefined, kept) : shownNow;
  return shown(kept, shownNow.words);
}

/** The words a line opens with in the editor: with its list marker or heading's ":" back, so they can be taken away. */
export function wordsToEdit(line: Pick<Line, "kind" | "listItem" | "words">): string {
  if (line.listItem) return `- ${line.words}`;
  return line.kind === "heading" ? `${line.words}:` : line.words;
}
