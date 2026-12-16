// Run before every jsdom test file (vite.config.ts). jsdom has no layout, so it leaves out scrolling; the add box
// scrolls itself into view.
Element.prototype.scrollIntoView = () => {};
