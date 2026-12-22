// How the core reads what people type, wherever a rule limits it (an Idea's words, a Member's name).
import { linkIn } from "./links";

/** As a person counts them: 👍🏽 and 🇬🇧 are one character each. */
export function characters(text: string): number {
  return [...graphemes.segment(text)].length;
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

// Invisible format characters (zero-width spaces, joiners) count as blank: words nobody can see help nobody.
export function isBlank(text: string): boolean {
  return /^[\s\p{Cf}]*$/u.test(text);
}

/** What goes with a part coming out at the end of the words, typed before it: a full stop or "!" there is the words' own. */
const leftBefore = /[\s,:–—-]+$/u;
/** And typed after it, at the start or end. A dash right before a word may be a minus sign, so it stays. */
const leftAfter = /^(?:[\s.,!:]|[–—-]+(?=\s|$))+/u;

/** What's either side of a part, trimmed, without a pair of brackets round it alone. */
function sidesOf(before: string, after: string): [string, string] {
  const [left, right] = [before.trim(), after.trim()];
  const bracketed = /[([]$/u.test(left) && /^[)\]]/u.test(right);
  return bracketed ? [left.slice(0, -1).trimEnd(), right.slice(1).trimStart()] : [left, right];
}

/** Whether a part is at the end of the words. A web address after it doesn't count: it comes out too. */
export function atEnd(before: string, after: string): boolean {
  return linkIn(sidesOf(before, after)[1]).words.replace(leftAfter, "") === "";
}

/**
 * The words left when a part between `before` and `after` comes out, without what it leaves behind: brackets round it
 * alone, and punctuation at the start or end. One space between the two sides, none before punctuation.
 */
export function without(before: string, after: string): string {
  const [left, right] = sidesOf(before, after);
  if (atEnd(before, after)) return [left.replace(leftBefore, ""), linkIn(right).url].filter(Boolean).join(" ");
  if (left === "") return right.replace(leftAfter, "");
  return /^[,.;:!?)]/u.test(right) ? left + right : `${left} ${right}`;
}

/** An Idea is one sentence, so 1,000 characters is plenty. */
const longestIdea = 1000;

/**
 * Whether these words can be an Idea, or a title or line (which can be an Idea's words). The app checks
 * before sending, so a refusal never costs the typed words.
 */
export function checkIdeaWords(text: string): "ok" | "blank" | "tooLong" {
  if (isBlank(text)) return "blank";
  return characters(text) > longestIdea ? "tooLong" : "ok";
}

/** The bytes the text takes in UTF-8, as storage counts it. A lone surrogate is stored as U+FFFD, 3 bytes. */
export function utf8Bytes(text: string): number {
  let bytes = 0;
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}
