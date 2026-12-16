import { afterEach } from "vitest";
// Run before every jsdom test file (vite.config.ts). jsdom has no layout, so it leaves out scrolling, which the add
// box and the list do for themselves (tests that check it spy on these).
Element.prototype.scrollIntoView = () => {};
window.scrollTo = () => {};
window.scrollBy = () => {};
// Nor does it watch sizes: the add box's observer just never fires (only the e2e checks it).
window.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Words kept on this phone (the add box's, Scott, 16 Dec) are one test's only.
afterEach(() => localStorage.clear());

// A step back in history (a page's Back) arrives a moment later, as in a browser: let it land in the test that
// took it, not the next one.
afterEach(() => new Promise((settle) => setTimeout(settle, 5)));
