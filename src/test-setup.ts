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

// Nor can it type into a box by command, as the add box does for a one-line paste. Like Chrome (the e2e tests paste for
// real), this puts the text over the selection, the cursor after it, and says so with an input event.
document.execCommand = (_command, _ui, text = "") => {
  const box = document.activeElement;
  if (!(box instanceof HTMLInputElement)) return false;
  box.setRangeText(text, box.selectionStart ?? 0, box.selectionEnd ?? 0, "end");
  return box.dispatchEvent(new InputEvent("input", { bubbles: true }));
};

// Words kept on this phone (the add box's) are one test's only.
afterEach(() => localStorage.clear());

// A step back in history (a page's Back) arrives a moment later, as in a browser: let it land in the test that
// took it, not the next one.
afterEach(() => new Promise((settle) => setTimeout(settle, 5)));
