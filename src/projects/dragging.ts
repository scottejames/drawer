// Where a dragged line is over, and when the page scrolls under it (ADR 0007 D1): plain code, so the place is exact
// (P14). A place is a slot among the lines that aren't moving, as in `moving.ts`.

/** A row that isn't moving, as laid out: its top and height from the list's top. */
export interface RowAt {
  top: number;
  height: number;
  heading: boolean;
}

/**
 * The slot a pointer at `y` (from the list's top) is over: before the first row whose middle is below it. A heading
 * counts from its top quarter, so most of a heading's row puts the line first under it.
 */
export function slotAt(y: number, rows: readonly RowAt[]): number {
  const below = rows.findIndex((row) => y < row.top + row.height * (row.heading ? 0.25 : 0.5));
  return below < 0 ? rows.length : below;
}

/** The place it may land nearest `slot`; the earlier of two as near. */
export function nearest(slot: number, allowed: readonly number[]): number {
  return allowed.reduce((best, each) => (Math.abs(each - slot) < Math.abs(best - slot) ? each : best), allowed[0] ?? slot);
}

/** How near the screen's top or bottom edge a moving line scrolls the page, and the most it scrolls a frame. */
const edge = 48;
const fastest = 16;

/**
 * Pixels to scroll this frame for a pointer at `y` on a screen `height` tall: up near the top, down near the bottom,
 * and no further than the page goes, `room` above and below what's on screen.
 */
export function edgeScroll(y: number, height: number, room: { above: number; below: number }): number {
  const speed = (into: number) => Math.round((fastest * Math.min(into, edge)) / edge);
  if (y < edge) return 0 - Math.min(speed(edge - y), Math.max(room.above, 0));
  if (y > height - edge) return Math.min(speed(y - (height - edge)), Math.max(room.below, 0));
  return 0;
}
