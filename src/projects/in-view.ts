/** The part of the page in sight, in the page's own coordinates: above the phone's keyboard when it's up. */
export function visibleArea(): { top: number; bottom: number } {
  const view = globalThis.visualViewport;
  return view ? { top: view.offsetTop, bottom: view.offsetTop + view.height } : { top: 0, bottom: innerHeight };
}

/**
 * How far to scroll up so `bottom` comes into sight, but never so far that the box at `boxTop` goes out of it: the
 * box being typed in stays on screen. None if it's all in sight already.
 */
export function scrollToShow(boxTop: number, bottom: number, visible: { top: number; bottom: number }): number {
  return Math.max(0, Math.min(bottom - visible.bottom, boxTop - visible.top));
}
