// Where a line sits on its page (ADR 0006 "Open for slice 2"). Adding or moving a line writes only
// that line, so a key can always be made between two others without touching their keys.
import type { LineId } from "./ids";

/**
 * The digits of a fraction in base 36 ("0" to "9", then "a" to "z"), read as 0.digits, so keys compare as
 * plain strings. It never ends in "0", which keeps one key for each fraction.
 */
export type Position = string & { readonly position: unique symbol };

const digits = "0123456789abcdefghijklmnopqrstuvwxyz";
const base = digits.length;

/**
 * A key after `before` and before `after`; leave either out for the start or the end of the page.
 * Two lines can share a key (added at the same place at once). To add after one of them, pass the next
 * *greater* key on the page as `after`: the new line then lands after both, whichever was tapped.
 * Equal keys, keys the wrong way round, and keys of the wrong shape throw: no key fits between them.
 */
export function positionBetween(before: Position | undefined, after: Position | undefined): Position {
  const shaped = (given: Position | undefined) => given === undefined || positionFrom(given) !== undefined;
  if (!shaped(before) || !shaped(after) || (before !== undefined && after !== undefined && before >= after)) {
    throw new Error(`No position between ${before} and ${after}`);
  }
  const low = before ?? "";
  let high: string | undefined = after;
  let made = "";
  for (let i = 0; ; i += 1) {
    // Past the end of `low` its digits are 0; with no `high` left, the limit is 1, one more than the largest digit.
    const from = i < low.length ? digits.indexOf(low.charAt(i)) : 0;
    const to = high === undefined ? base : digits.indexOf(high.charAt(i));
    const middle = Math.floor((from + to) / 2);
    if (middle > from) return (made + digits.charAt(middle)) as Position;
    made += digits.charAt(from);
    // Once this digit is below `high`'s, anything after it is below `high`.
    if (from < to) high = undefined;
  }
}

/** A page's order: by position, then by id, so two lines added at the same place at once stay in a fixed order. */
export function byPosition(a: { position: Position; id: LineId }, b: { position: Position; id: LineId }): number {
  if (a.position !== b.position) return a.position < b.position ? -1 : 1;
  return a.id === b.id ? 0 : a.id < b.id ? -1 : 1;
}

/** Far longer than any key `positionBetween` makes on a family's page, and small enough to store. */
const longestPosition = 1000;

/** The key, if it has a key's shape: base-36 digits, not ending in "0", at most 1,000 of them. */
export function positionFrom(sent: unknown): Position | undefined {
  return typeof sent === "string" && sent.length <= longestPosition && /^[0-9a-z]*[1-9a-z]$/.test(sent) ? (sent as Position) : undefined;
}
