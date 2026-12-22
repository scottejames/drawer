import { expect, test } from "vitest";
import { edgeScroll, nearest, slotAt } from "./dragging";

/** Rows of 40 px from the list's top, as the page lays out the lines that aren't moving. */
const rows = (...kinds: ("line" | "heading")[]) => kinds.map((kind, n) => ({ top: n * 40, height: 40, heading: kind === "heading" }));

test.each([
  ["above the first row's middle: before it", 15, 0],
  ["past the first row's middle: after it", 25, 1],
  ["over a heading's top quarter: before the heading", 48, 1],
  ["over the rest of a heading: first under it", 55, 2],
  ["below every row: the end", 200, 3],
  ["above the list: the top", -30, 0],
])("a pointer %s", (_what, y, slot) => {
  expect(slotAt(y, rows("line", "heading", "line"))).toBe(slot);
});

test.each([
  [3, 2],
  [4, 5],
  [1, 0],
  [2, 2],
])("from %i the nearest place it may land is %i (the earlier of two as near)", (slot, to) => {
  expect(nearest(slot, [0, 2, 5])).toBe(to);
});

test.each([
  ["near the top: up, faster nearer the edge", 10, -13],
  ["at the top edge", 0, -16],
  ["in the middle: still", 400, 0],
  ["near the bottom: down", 790, 13],
])("the page scrolls %s", (_what, y, by) => {
  expect(edgeScroll(y, 800, { above: 1000, below: 1000 })).toBe(by);
});

test.each([
  ["at the page's end: no further down, however long the line held there makes it", 790, { above: 900, below: 0 }, 0],
  ["5 px from its end: those 5", 790, { above: 900, below: 5 }, 5],
  ["at its top: no further up", 10, { above: 0, below: 900 }, 0],
  ["3 px from its top: those 3", 10, { above: 3, below: 900 }, -3],
])("the page scrolls only as far as it goes: %s", (_what, y, room, by) => {
  expect(edgeScroll(y, 800, room)).toBe(by);
});
