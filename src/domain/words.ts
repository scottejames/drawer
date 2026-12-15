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
