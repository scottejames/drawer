import { afterEach, expect, test, vi } from "vitest";
import { scrollToShow, visibleArea } from "./in-view";

// A 500 px tall view from 0: the phone's keyboard covers the rest.
const visible = { top: 0, bottom: 500 };

test.each([
  ["all in sight: no scroll", 80, 330, 0],
  ["the preview runs 129 px under the keyboard: up by 129", 300, 629, 129],
  ["more than fits: up only until the box is at the top, still in sight", 452, 1000, 452],
  ["the box already above the view: no scroll", -10, 600, 0],
])("%s", (_what, boxTop, bottom, by) => {
  expect(scrollToShow(boxTop, bottom, visible)).toBe(by);
});

afterEach(() => vi.unstubAllGlobals());

test("what's in sight is the visual viewport where there is one: a keyboard shrinks it, not the window", () => {
  vi.stubGlobal("visualViewport", { offsetTop: 40, height: 460 });
  expect(visibleArea()).toEqual({ top: 40, bottom: 500 });
});

test("with no visual viewport, it's the window", () => {
  vi.stubGlobal("visualViewport", null);
  vi.stubGlobal("innerHeight", 700);
  expect(visibleArea()).toEqual({ top: 0, bottom: 700 });
});
