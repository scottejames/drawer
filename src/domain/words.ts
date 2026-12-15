// How the core reads what people type, wherever a rule limits it (an Idea's words, a Member's name).

/** As a person counts them: 👍🏽 and 🇬🇧 are one character each. */
export function characters(text: string): number {
  return [...graphemes.segment(text)].length;
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

// Invisible format characters (zero-width spaces, joiners) count as blank: words nobody can see help nobody.
export function isBlank(text: string): boolean {
  return /^[\s\p{Cf}]*$/u.test(text);
}

/** Scott, 15 Dec: an Idea is one sentence, so 1,000 characters is plenty. */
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
