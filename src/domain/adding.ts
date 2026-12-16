// Where "+ Add a line" puts a line (round 10's Where), as position keys: plain code, so the order is exact.
import type { LineId } from "./ids";
import { positionBetween, type Position } from "./position";
import type { Line } from "./records";

/** The add box's Where: the top of the page, under a heading (by its id), or the end. */
export type Where = "top" | "end" | LineId;

/**
 * Keys for `count` new lines, in order, at `where`: the top, the end, or the end of a heading's section. With
 * `after` (the line just added in this go), right after it instead, so lines typed one after another keep their
 * order. `page` is the page's lines in order.
 */
export function placesFor(page: readonly Line[], where: Where, after?: LineId, count = 1): Position[] {
  const last = goesAfter(page, where, after);
  const before = page.find((line) => line.id === last)?.position;
  // The next greater key, so a line added after one of two tied lines lands after both (decision 28).
  const next = before === undefined ? page[0]?.position : page.find((line) => line.position > before)?.position;
  const keys: Position[] = [];
  for (let n = 0; n < count; n++) keys.push(positionBetween(keys.at(-1) ?? before, next));
  return keys;
}

/**
 * The line the next one goes after (`after` if it's on the page, otherwise the end of `where`), and so where the add
 * box sits: the new line appears next to it, where it can be seen (Scott, 16 Dec). None at the top.
 */
export function goesAfter(page: readonly Line[], where: Where, after?: LineId): LineId | undefined {
  return page.some((line) => line.id === after) ? after : lastOf(page, where);
}

/**
 * The section a line added at `where` (after `after`) goes into, as `sectionOf` takes it, so its label reads the
 * section it lands in: after a line on a page with no headings, that's the whole page, as at the end.
 */
export function sectionInto(page: readonly Line[], where: Where, after?: LineId): Where {
  const placed = page.some((line) => line.id === after);
  return where === "top" && placed && !page.some(startsSection) ? "end" : where;
}

/** The line a new one at `where` goes after; none at the top. A heading that isn't there any more means the end. */
function lastOf(page: readonly Line[], where: Where): LineId | undefined {
  if (where === "top") return undefined;
  const heading = page.findIndex((line) => line.id === where && startsSection(line));
  if (where === "end" || heading === -1) return page.at(-1)?.id;
  const next = page.findIndex((line, n) => n > heading && startsSection(line));
  return page[next === -1 ? page.length - 1 : next - 1]?.id;
}

function startsSection(line: Line): boolean {
  return line.kind === "heading" && line.dropped === undefined;
}

/**
 * Where the add box opens: the section of the line last added or changed on this page in this visit, right after
 * it; otherwise right under the first heading, or the top of a page with no headings (round 10). Never the end by default
 * (Scott, 16 Dec): a line added at the end of a long page is either out of sight, or seen only by a jump the person
 * didn't ask for (P20). Picking "At the end" in Where is asking.
 */
export function whereAfter(page: readonly Line[], touched: LineId | undefined): { where: Where; after?: LineId } {
  const at = page.findIndex((line) => line.id === touched);
  // Right under the first heading, not at the end of its section, which on a long page is out of sight (review 4, Q2).
  const first = page.find(startsSection);
  if (touched === undefined || at === -1) return first ? { where: first.id, after: first.id } : { where: "top" };
  const heading = page.slice(0, at + 1).findLast(startsSection);
  return { where: heading?.id ?? "top", after: touched };
}

/**
 * Where a line with this key sits, for the toast to say truly: under the heading whose section it's in, at the top
 * (nothing above it) or the end (nothing below it); otherwise nothing, as between lines above every heading.
 */
export function placedAt(page: readonly Line[], position: Line["position"]): { under: Line } | { at: "top" | "end" } | undefined {
  const above = page.filter((line) => line.position < position);
  const heading = above.findLast(startsSection);
  if (heading) return { under: heading };
  if (above.length === 0) return { at: "top" };
  return above.length === page.length ? { at: "end" } : undefined;
}
