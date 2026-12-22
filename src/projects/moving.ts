// Where a moving line can land, and the keys it lands with (ADR 0007): plain code, so the order is exact (P14).
// A place is a slot among the lines that aren't moving: before `rest[slot]`, or the end at `rest.length`.
import { linkName, positionBetween, type Line, type LocalDate, type MovedLine, type Position } from "../domain";
import { count } from "./AddBox";
import { lineSays } from "./LineShown";

/** What moves: one line, or a heading with its section (`sectionOf`), in page order. */
export type Carried = readonly [Line, ...Line[]];

/**
 * Each line's key from where it is to the place before `rest[slot]`, one after another between the neighbours there;
 * none where two neighbours share a key and nothing fits between them.
 */
export function movedTo(rest: readonly Line[], moving: readonly Line[], slot: number): MovedLine[] | undefined {
  const before = rest[slot - 1]?.position;
  const after = rest[slot]?.position;
  if (before !== undefined && after !== undefined && before >= after) return undefined;
  let key: Position | undefined = before;
  return moving.map((line) => {
    key = positionBetween(key, after);
    return { lineId: line.id, from: line.position, to: key };
  });
}

/** "Food and its 4 lines" for a section; one line's own words. */
function nameOf([first, ...under]: Carried, today: LocalDate): string {
  if (first.kind !== "heading") return lineSays(first, today);
  return under.length === 0 ? linkName(first) : `${linkName(first)} and its ${count(under)}`;
}

/** The heading a line at `slot` would be under, if any. */
const headingAt = (rest: readonly Line[], slot: number) => rest.slice(0, slot).findLastIndex((line) => line.kind === "heading");

/**
 * The toast after a move, a sentence: what moved and where it went, said truly or not at all. A line: "to Food" (the
 * heading it's under), "to the top", "to the end", or nowhere between loose lines; a section, above which heading, or
 * to the end.
 */
export function movedSaid(rest: readonly Line[], moving: Carried, slot: number, today: LocalDate): string {
  return `Moved ${nameOf(moving, today)}${whereTo(rest, moving, slot)}.`;
}

function whereTo(rest: readonly Line[], moving: Carried, slot: number): string {
  const next = rest[slot];
  if (moving[0].kind === "heading") return next ? ` above ${linkName(next)}` : " to the end";
  const under = rest[headingAt(rest, slot)];
  if (under) return ` to ${linkName(under)}`;
  if (slot === 0) return " to the top";
  return next ? "" : " to the end";
}

/**
 * Where a moving line would land, said aloud as it moves: under which heading (or at the top) and its place there,
 * "Pay deposit, under Food, 2 of 4"; a section, above which heading, or at the end.
 */
export function whereSaid(rest: readonly Line[], moving: Carried, slot: number, today: LocalDate): string {
  const name = nameOf(moving, today);
  if (moving[0].kind === "heading") {
    const next = rest[slot];
    return `${name}, ${next ? `above ${linkName(next)}` : "at the end"}`;
  }
  const start = headingAt(rest, slot);
  const after = rest.slice(start + 1).findIndex((line) => line.kind === "heading");
  const end = after < 0 ? rest.length : start + 1 + after;
  const heading = rest[start];
  return `${name}, ${heading ? `under ${linkName(heading)}` : "at the top"}, ${slot - start} of ${end - start}`;
}
