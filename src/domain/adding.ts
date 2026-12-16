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
  const last = page.findIndex((line) => line.id === after) >= 0 ? after : lastOf(page, where);
  const before = page.find((line) => line.id === last)?.position;
  // The next greater key, so a line added after one of two tied lines lands after both (decision 28).
  const next = before === undefined ? page[0]?.position : page.find((line) => line.position > before)?.position;
  const keys: Position[] = [];
  for (let n = 0; n < count; n++) keys.push(positionBetween(keys.at(-1) ?? before, next));
  return keys;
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
 * it; otherwise the first section, or the top of a page with no headings. Never the end by default (round 10).
 */
export function whereAfter(page: readonly Line[], touched: LineId | undefined): { where: Where; after?: LineId } {
  const at = page.findIndex((line) => line.id === touched);
  if (touched === undefined || at === -1) return { where: page.find(startsSection)?.id ?? "top" };
  const heading = page.slice(0, at + 1).findLast(startsSection);
  return { where: heading?.id ?? "top", after: touched };
}
