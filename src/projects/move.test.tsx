// Moving lines (ADR 0007): on a computer, drag the line itself with the mouse; on a phone or with the keyboard, Move
// in the line's menu, then ↑ and ↓ and Done. A heading takes its section. The toast says what moved and where, with
// Undo for 30 seconds; Ctrl+Z undoes your last move on the page, or a Drop while its Undo lasts; later, the line's menu.
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { positionBetween, type ActivityId, type Command, type LineId, type LineKind, type ProjectId } from "../domain";
import { fakeHome, type FakeBackend } from "../fake-backend";
import { freshId } from "../fresh-id";
import { open, pageBy, samAndJo } from "./test-support";

const start = new Date("2026-12-19T12:00:00Z");
beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true, advanceTimeDelta: 1, now: start }));
afterEach(() => (cleanup(), vi.useRealTimers(), vi.restoreAllMocks()));

/** Where the list starts on the screen: well away from its edges, where the page would scroll. */
const listTop = 300;

/**
 * jsdom lays nothing out, so rows are laid out here as a browser would: each line 40 px tall, one under another from
 * the list's top, 400 px wide; a hidden row takes no room. Pointers below are placed from the list's top.
 */
function laidOut() {
  const rowHeight = (element: Element) => (element instanceof HTMLLIElement && !element.hidden ? 40 : 0);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return rowHeight(this);
  });
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
    const above = this.parentElement ? [...this.parentElement.children].slice(0, [...this.parentElement.children].indexOf(this)) : [];
    return above.reduce((top, row) => top + rowHeight(row), 0);
  });
  const box = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    if (!(this instanceof HTMLUListElement)) return box.call(this);
    const height = [...this.children].reduce((sum, row) => sum + rowHeight(row), 0);
    return DOMRect.fromRect({ x: 0, y: listTop, width: 400, height });
  });
}

const party: [string, LineKind][] = [
  ["Pay deposit", "tick"],
  ["Food", "heading"],
  ["Cake", "tick"],
  ["Crisps", "plain"],
];

/** Sam's page, open and laid out; then only time moves on by itself. */
async function samsPage(sam: FakeBackend, lines: Parameters<typeof pageBy>[2] = party) {
  const made = await pageBy(sam, "Kit's party", lines);
  const page = await open(sam, "Kit's party");
  laidOut();
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"], now: Date.now() });
  const sent = vi.spyOn(sam.api, "act");
  return { ...made, page, sent };
}

/** The words on each row shown, in order (a hidden row is in a moving section). */
const rows = () => [...document.querySelectorAll<HTMLElement>("li[data-line]")].filter((row) => !row.hidden).map((row) => row.querySelector(".words")?.textContent);
const toast = () => screen.queryByRole("status")?.textContent;
const sentTypes = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map(([command]) => (command as Command).type);
const wait = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
const said = () => document.querySelector("[aria-live]")?.textContent;

/** A mouse with its button down, as it is from press to release. */
const mouse = { pointerType: "mouse", button: 0, buttons: 1, isPrimary: true };
const press = (target: Element, y: number, more: object = mouse) => fireEvent.pointerDown(target, { ...more, clientX: 100, clientY: listTop + y });
const moveTo = (y: number, x = 100, more: object = mouse) => fireEvent.pointerMove(window, { ...more, clientX: x, clientY: listTop + y });
const release = (y: number, x = 100, more: object = mouse) => fireEvent.pointerUp(window, { ...more, clientX: x, clientY: listTop + y });

/** A mouse drag from the row with these words, to `y` from the list's top. */
function drag(page: ReturnType<typeof within>, words: string, from: number, to: number, x = 100) {
  press(page.getByRole("button", { name: words }), from);
  moveTo(from + 10);
  moveTo(to, x);
  release(to, x);
}

async function josLines(jo: FakeBackend, projectId: ProjectId) {
  const page = await jo.api.project(fakeHome.id, projectId);
  return page.outcome === "found" ? page.lines.map((line) => line.words) : [];
}

/** Jo moves a line on her phone, to before the line with `before`'s words, or the end. */
async function joMoves(jo: FakeBackend, projectId: ProjectId, words: string, before?: string) {
  const page = await jo.api.project(fakeHome.id, projectId);
  if (page.outcome !== "found") throw new Error("no page");
  const line = page.lines.find((each) => each.words === words);
  const rest = page.lines.filter((each) => each !== line);
  const at = before === undefined ? rest.length : rest.findIndex((each) => each.words === before);
  const to = positionBetween(rest[at - 1]?.position, rest[at]?.position);
  const moved = await jo.api.act({ type: "moveLines", id: freshId(), circleId: fakeHome.id, projectId, lines: [{ lineId: line?.id as LineId, from: line?.position ?? to, to }] });
  expect(moved).toEqual({ outcome: "accepted" });
}

function moveInMenu(page: ReturnType<typeof within>, words: string) {
  fireEvent.click(page.getByRole("button", { name: words }));
  fireEvent.click(screen.getByRole("button", { name: "Move" }));
}

/** Move in the line's menu, then ↓ `steps` times (↑ if fewer than none), and Done. */
function moveBy(page: ReturnType<typeof within>, words: string, steps: number) {
  moveInMenu(page, words);
  for (let n = 0; n < Math.abs(steps); n++) fireEvent.click(screen.getByRole("button", { name: steps < 0 ? "Move up" : "Move down" }));
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
}

test("a mouse drag moves the line: one move sent, the toast says where, and Jo sees the new order", async () => {
  const { sam, jo } = samAndJo();
  const { page, sent, projectId } = await samsPage(sam);
  press(page.getByRole("button", { name: "Pay deposit" }), 20);
  moveTo(30);
  moveTo(50);
  expect(said()).toBe("Pay deposit, under Food, 1 of 3");
  release(50);
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["moveLines"]);
  expect(rows()).toEqual(["Food", "Pay deposit", "Cake", "Crisps"]);
  expect(toast()).toBe("Moved Pay deposit to Food.Undo");
  expect(await josLines(jo, projectId)).toEqual(["Food", "Pay deposit", "Cake", "Crisps"]);
});

test("the line just moved is marked where it landed, for a moment", async () => {
  const { sam } = samAndJo();
  const { page } = await samsPage(sam);
  moveBy(page, "Pay deposit", 1);
  await wait(0.1);
  const landed = () => document.querySelector(".landed")?.querySelector(".words")?.textContent;
  expect(landed()).toBe("Pay deposit");
  await wait(3);
  expect(landed()).toBeUndefined();
});

test("a press that moves less than 5 px is a click: the menu opens and nothing moves", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  const cake = page.getByRole("button", { name: "Cake" });
  press(cake, 100);
  moveTo(104);
  release(104);
  fireEvent.click(cake);
  expect(screen.getByRole("button", { name: "Move" })).toBeDefined();
  expect(said()).toBe("");
  expect(sent).not.toHaveBeenCalled();
});

test("after a drag, the click the mouse ends with doesn't open the menu", async () => {
  const { sam } = samAndJo();
  const { page } = await samsPage(sam);
  const cake = page.getByRole("button", { name: "Cake" });
  drag(page, "Cake", 100, 150);
  fireEvent.click(cake);
  expect(screen.queryByRole("button", { name: "Move" })).toBeNull();
});

test.each([
  ["a finger", { pointerType: "touch", button: 0, buttons: 1, isPrimary: true }],
  ["a pen", { pointerType: "pen", button: 0, buttons: 1, isPrimary: true }],
])("%s on a row never starts a move, so scrolling is never taken over", async (_what, pointer) => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  press(page.getByRole("button", { name: "Pay deposit" }), 20, pointer);
  moveTo(60, 100, pointer);
  moveTo(150, 100, pointer);
  release(150, 100, pointer);
  await wait(0.1);
  expect(said()).toBe("");
  expect(rows()).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
  expect(sent).not.toHaveBeenCalled();
});

test("the tick box keeps its own click: a drag can't start there", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  press(page.getByRole("button", { name: "Tick Cake" }), 100);
  moveTo(110);
  moveTo(10);
  release(10);
  await wait(0.1);
  expect(rows()).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
  expect(sent).not.toHaveBeenCalled();
});

test.each([
  ["where it was", 20, 100],
  ["outside the page", 140, 500],
])("dropped %s, the line goes back and nothing is sent", async (_what, y, x) => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  drag(page, "Pay deposit", 20, y, x);
  await wait(0.1);
  expect(rows()).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
  expect(sent).not.toHaveBeenCalled();
  expect(toast()).toBeUndefined();
});

test("Escape in the middle of a drag puts the line back, with nothing sent", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  press(page.getByRole("button", { name: "Crisps" }), 140);
  moveTo(150);
  moveTo(10);
  fireEvent.keyDown(document.body, { key: "Escape" });
  release(10);
  await wait(0.1);
  expect(rows()).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
  expect(sent).not.toHaveBeenCalled();
});

test("Move in the menu: the line lifts, ↑ and ↓ move it, it's said where it is, and Done sends one move", async () => {
  const { sam, jo } = samAndJo();
  const { page, sent, projectId } = await samsPage(sam);
  moveInMenu(page, "Crisps");
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  expect(screen.getByRole("button", { name: "Move down" })).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByRole("button", { name: "Move up" }));
  expect(said()).toBe("Crisps, under Food, 1 of 2");
  fireEvent.click(screen.getByRole("button", { name: "Move up" }));
  expect(said()).toBe("Crisps, at the top, 2 of 2");
  fireEvent.click(screen.getByRole("button", { name: "Move up" }));
  expect(said()).toBe("Crisps, at the top, 1 of 2");
  expect(screen.getByRole("button", { name: "Move up" })).toHaveProperty("disabled", true);
  expect(sent).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["moveLines"]);
  expect(rows()).toEqual(["Crisps", "Pay deposit", "Food", "Cake"]);
  expect(toast()).toBe("Moved Crisps to the top.Undo");
  expect(await josLines(jo, projectId)).toEqual(["Crisps", "Pay deposit", "Food", "Cake"]);
  expect(document.activeElement?.textContent).toBe("Crisps");
});

test("the arrow keys move it too, and a tap elsewhere is Done", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  moveInMenu(page, "Pay deposit");
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "ArrowDown" });
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "ArrowDown" });
  fireEvent.pointerDown(screen.getByRole("heading", { name: "Kit's party" }), { pointerType: "touch" });
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["moveLines"]);
  expect(rows()).toEqual(["Food", "Cake", "Pay deposit", "Crisps"]);
});

test("Escape puts a lifted line back, with nothing sent", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  moveInMenu(page, "Crisps");
  fireEvent.click(screen.getByRole("button", { name: "Move up" }));
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  await wait(0.1);
  expect(rows()).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
  expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
  expect(sent).not.toHaveBeenCalled();
});

test("a lifted line can be dragged with a finger, and stays lifted until Done", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  moveInMenu(page, "Crisps");
  const touch = { pointerType: "touch", button: 0, buttons: 1, isPrimary: true };
  press(page.getByRole("button", { name: "Crisps" }), 140, touch);
  moveTo(130, 100, touch);
  moveTo(10, 100, touch);
  expect(said()).toBe("Crisps, at the top, 1 of 2");
  release(10, 100, touch);
  await wait(1);
  expect(sent).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  await wait(0.1);
  expect(rows()).toEqual(["Crisps", "Pay deposit", "Food", "Cake"]);
});

const sections: [string, LineKind][] = [
  ["Pay deposit", "tick"],
  ["Food", "heading"],
  ["Cake", "tick"],
  ["Gifts", "heading"],
  ["Card", "plain"],
];

test("a heading takes its section, shown folded while it moves, and lands only between sections", async () => {
  const { sam, jo } = samAndJo();
  const { page, sent, projectId } = await samsPage(sam, sections);
  moveInMenu(page, "Food");
  expect(rows()).toEqual(["Pay deposit", "Food · 1 line", "Gifts", "Card"]);
  // Above loose lines it would take them over, so ↑ has nowhere to go; ↓ skips past the middle of Gifts.
  expect(screen.getByRole("button", { name: "Move up" })).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByRole("button", { name: "Move down" }));
  expect(said()).toBe("Food and its 1 line, at the end");
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  await wait(0.1);
  expect(rows()).toEqual(["Pay deposit", "Gifts", "Card", "Food", "Cake"]);
  expect(toast()).toBe("Moved Food and its 1 line to the end.Undo");
  expect(sentTypes(sent)).toEqual(["moveLines"]);
  expect(await josLines(jo, projectId)).toEqual(["Pay deposit", "Gifts", "Card", "Food", "Cake"]);
});

test("a heading dragged into the middle of a section goes to the nearest place between sections", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam, sections);
  press(page.getByRole("button", { name: "Food" }), 50);
  moveTo(60);
  // Folded, Food is one row: Pay deposit 0, Food 40, Gifts 80, Card 120. 95 is under Gifts, inside its section.
  moveTo(95);
  expect(said()).toBe("Food and its 1 line, above Gifts");
  moveTo(150);
  expect(said()).toBe("Food and its 1 line, at the end");
  release(150);
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["moveLines"]);
  expect(rows()).toEqual(["Pay deposit", "Gifts", "Card", "Food", "Cake"]);
});

test.each([
  [96, true],
  [97, false],
])("a heading with %i lines under it is offered Move: %s (a move carries at most 97 lines)", async (under, offered) => {
  const { sam } = samAndJo();
  const many = Array.from({ length: under }, (_, n): [string, LineKind] => [`Guest ${n + 1}`, "plain"]);
  const { page } = await samsPage(sam, [["Guests", "heading"], ...many]);
  fireEvent.click(page.getByRole("button", { name: "Guests" }));
  expect(screen.queryByRole("button", { name: "Move" }) !== null).toBe(offered);
});

test("the move's toast has Undo for 30 seconds, which puts it back for everyone", async () => {
  const { sam, jo } = samAndJo();
  const { page, sent, projectId } = await samsPage(sam);
  moveBy(page, "Pay deposit", 1);
  await wait(25);
  expect(toast()).toBe("Moved Pay deposit to Food.Undo");
  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["moveLines", "takeBack"]);
  expect(rows()).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
  expect(await josLines(jo, projectId)).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
  await wait(31);
  expect(toast()).toBeUndefined();
});

test.each([
  ["Ctrl+Z", { ctrlKey: true }],
  ["⌘Z", { metaKey: true }],
])("%s undoes your last move on the page, after the toast has gone, then the one before", async (_what, keys) => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  moveBy(page, "Pay deposit", 1);
  await wait(0.1);
  moveBy(page, "Crisps", -3);
  await wait(31);
  expect(rows()).toEqual(["Crisps", "Food", "Pay deposit", "Cake"]);
  fireEvent.keyDown(document.body, { key: "z", ...keys });
  await wait(0.1);
  expect(rows()).toEqual(["Food", "Pay deposit", "Cake", "Crisps"]);
  expect(toast()).toBe("Undone.Redo");
  fireEvent.keyDown(document.body, { key: "z", ...keys });
  await wait(0.1);
  expect(rows()).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
  expect(sentTypes(sent)).toEqual(["moveLines", "moveLines", "takeBack", "takeBack"]);
});

test("Ctrl+Z in a text box is the box's own: no move is undone", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  moveBy(page, "Pay deposit", 1);
  await wait(0.1);
  fireEvent.click(page.getByRole("button", { name: "+ Add a line" }));
  fireEvent.keyDown(page.getByLabelText("Add a line"), { key: "z", ctrlKey: true });
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["moveLines"]);
});

test("Jo's move shows in the line's menu as 'Moved by Jo', with its Undo", async () => {
  const { sam, jo } = samAndJo();
  const made = await pageBy(sam, "Kit's party", party);
  // A minute later: the move is the line's newest action, after Sam's Add.
  vi.setSystemTime(Date.now() + 60_000);
  await joMoves(jo, made.projectId, "Crisps", "Pay deposit");
  const page = await open(sam, "Kit's party");
  expect(rows()).toEqual(["Crisps", "Pay deposit", "Food", "Cake"]);
  fireEvent.click(page.getByRole("button", { name: "Crisps" }));
  expect(document.querySelector(".line-editor .meta")?.textContent).toBe("Moved by Jo, todayUndo that move");
  fireEvent.click(screen.getByRole("button", { name: "Undo that move" }));
  await vi.waitFor(() => expect(rows()).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]));
  expect(await josLines(jo, made.projectId)).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
});

test("a move refused because Jo moved the line since puts it back where Jo put it, and says so", async () => {
  const { sam, jo } = samAndJo();
  const { page, projectId } = await samsPage(sam);
  await joMoves(jo, projectId, "Cake", "Pay deposit");
  moveBy(page, "Cake", 1);
  await wait(0.1);
  expect(rows()).toEqual(["Cake", "Pay deposit", "Food", "Crisps"]);
  expect(toast()).toBe("Jo has moved this since, so nothing was changed.");
});

test("Jo's move read while Sam is moving a line doesn't reorder the page under him; it shows once he's done", async () => {
  const { sam, jo } = samAndJo();
  const { page, projectId } = await samsPage(sam);
  moveInMenu(page, "Crisps");
  await joMoves(jo, projectId, "Pay deposit");
  document.dispatchEvent(new Event("visibilitychange"));
  await wait(0.1);
  expect(rows()).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  expect(rows()).toEqual(["Food", "Cake", "Crisps", "Pay deposit"]);
});

test("nor while a line's menu is open", async () => {
  const { sam, jo } = samAndJo();
  const { page, projectId } = await samsPage(sam);
  fireEvent.click(page.getByRole("button", { name: "Cake" }));
  await joMoves(jo, projectId, "Pay deposit");
  document.dispatchEvent(new Event("visibilitychange"));
  await wait(0.1);
  const order = () => [...document.querySelectorAll("li[data-line]")].map((row) => row.querySelector(".words")?.textContent ?? row.querySelector("input")?.value);
  expect(order()).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(rows()).toEqual(["Food", "Cake", "Crisps", "Pay deposit"]);
});

test("a moved line lands where the page showed it, even if Jo moved its neighbour meanwhile", async () => {
  const { sam, jo } = samAndJo();
  const { page, projectId } = await samsPage(sam);
  await joMoves(jo, projectId, "Cake", "Pay deposit");
  moveBy(page, "Crisps", -2);
  await wait(0.1);
  expect(await josLines(jo, projectId)).toEqual(["Cake", "Pay deposit", "Crisps", "Food"]);
});

test("Ctrl+Z straight after a move: once its Undone. toast goes, the move's own toast doesn't come back with a stale Undo", async () => {
  const { sam } = samAndJo();
  const { page } = await samsPage(sam);
  moveBy(page, "Pay deposit", 1);
  await wait(1);
  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  await wait(7);
  expect(toast()).toBeUndefined();
});

test("a lifted line Jo drops meanwhile is put down: nothing is lifted, and a tap sends nothing", async () => {
  const { sam, jo } = samAndJo();
  const { page, sent, projectId, added } = await samsPage(sam);
  moveInMenu(page, "Crisps");
  const crisps = added[3];
  expect(await jo.api.act({ type: "dropLine", id: freshId(), circleId: fakeHome.id, projectId, lineId: crisps?.lineId as LineId })).toEqual({ outcome: "accepted" });
  document.dispatchEvent(new Event("visibilitychange"));
  await wait(0.1);
  expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
  expect(said()).toBe("");
  fireEvent.pointerDown(screen.getByRole("heading", { name: "Kit's party" }), { pointerType: "touch" });
  await wait(0.1);
  expect(sent).not.toHaveBeenCalled();
});

test("Ctrl+Z when your newest move can't be taken back (Jo moved the line since) sends nothing and says why, and doesn't undo an older move", async () => {
  const { sam, jo } = samAndJo();
  const { page, sent, projectId } = await samsPage(sam);
  moveBy(page, "Pay deposit", 1);
  await wait(0.1);
  moveBy(page, "Crisps", -3);
  await wait(0.1);
  await joMoves(jo, projectId, "Crisps");
  document.dispatchEvent(new Event("visibilitychange"));
  await wait(0.1);
  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["moveLines", "moveLines"]);
  expect(toast()).toBe("Jo has moved this since, so nothing was changed.");
  expect(rows()).toEqual(["Food", "Pay deposit", "Cake", "Crisps"]);
});

test("Ctrl+Z after a move the server refused undoes the move before it, not nothing", async () => {
  const { sam, jo } = samAndJo();
  const { page, sent, projectId } = await samsPage(sam);
  moveBy(page, "Pay deposit", 1);
  await wait(0.1);
  await joMoves(jo, projectId, "Crisps", "Food");
  moveBy(page, "Crisps", -3);
  await wait(0.1);
  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["moveLines", "moveLines", "takeBack"]);
  expect(rows()).toEqual(["Crisps", "Pay deposit", "Food", "Cake"]);
});

/** Drop in the line's menu. */
function drop(page: ReturnType<typeof within>, words: string) {
  fireEvent.click(page.getByRole("button", { name: words }));
  fireEvent.click(screen.getByRole("button", { name: "Drop" }));
}

test("Ctrl+Z brings back a line you've just dropped, as the toast's Undo does, and only once", async () => {
  const { sam, jo } = samAndJo();
  const { page, sent, projectId } = await samsPage(sam);
  drop(page, "Cake");
  await wait(5);
  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  await wait(0.1);
  expect(rows()).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
  expect(toast()).toBe("Undone.Redo");
  expect(await josLines(jo, projectId)).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["dropLine", "takeBack"]);
});

test("a move, then a Drop: the first Ctrl+Z brings the dropped line back, the second undoes the move", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  moveBy(page, "Pay deposit", 1);
  await wait(0.1);
  drop(page, "Cake");
  await wait(0.1);
  expect(rows()).toEqual(["Food", "Pay deposit", "Crisps"]);
  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  await wait(0.1);
  expect(rows()).toEqual(["Food", "Pay deposit", "Cake", "Crisps"]);
  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  await wait(0.1);
  expect(rows()).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
  expect(sentTypes(sent)).toEqual(["moveLines", "dropLine", "takeBack", "takeBack"]);
});

test("once a Drop's 30 seconds are up, Ctrl+Z passes it by: the line stays dropped, and the move before it is undone", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  moveBy(page, "Pay deposit", 1);
  await wait(0.1);
  drop(page, "Cake");
  await wait(31);
  expect(toast()).toBeUndefined();
  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  await wait(0.1);
  expect(rows()).toEqual(["Pay deposit", "Food", "Crisps"]);
  expect(sentTypes(sent)).toEqual(["moveLines", "dropLine", "takeBack"]);
});

test("a Drop undone and then Redone is still your newest: Ctrl+Z brings the line back, and leaves the move before it", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  moveBy(page, "Pay deposit", 1);
  await wait(0.1);
  drop(page, "Cake");
  await wait(0.1);
  // The move's row shows too; the Drop's is under it.
  fireEvent.click(within(screen.getByRole("status")).getAllByRole("button", { name: "Undo" }).at(-1) as HTMLElement);
  // A row that has just changed ignores a click for a moment, so a double-click on Undo isn't also a Redo.
  await wait(1);
  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Redo" }));
  await wait(0.1);
  expect(rows()).toEqual(["Food", "Pay deposit", "Crisps"]);
  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  await wait(0.1);
  expect(rows()).toEqual(["Food", "Pay deposit", "Cake", "Crisps"]);
  expect(sentTypes(sent)).toEqual(["moveLines", "dropLine", "takeBack", "takeBack", "takeBack"]);
});

test("two Drops: Ctrl+Z brings back the newest, then the other", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  drop(page, "Cake");
  await wait(0.1);
  drop(page, "Crisps");
  await wait(0.1);
  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  await wait(0.1);
  expect(rows()).toEqual(["Pay deposit", "Food", "Crisps"]);
  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  await wait(0.1);
  expect(rows()).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
  expect(sentTypes(sent)).toEqual(["dropLine", "dropLine", "takeBack", "takeBack"]);
});

test("a Drop of a line already gone (Jo took back adding it) has no Undo, so Ctrl+Z undoes the move before it", async () => {
  const { sam, jo } = samAndJo();
  const { page, sent, added } = await samsPage(sam);
  moveBy(page, "Pay deposit", 1);
  await wait(0.1);
  expect(await jo.api.act({ type: "takeBack", id: freshId(), circleId: fakeHome.id, activityId: added[2]?.addId as ActivityId })).toEqual({ outcome: "accepted" });
  drop(page, "Cake");
  await wait(0.1);
  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  await wait(0.1);
  expect(rows()).toEqual(["Pay deposit", "Food", "Crisps"]);
  expect(sentTypes(sent)).toEqual(["moveLines", "dropLine", "takeBack"]);
});

test("Ctrl+Z in a text box doesn't bring a dropped line back", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  drop(page, "Cake");
  await wait(0.1);
  fireEvent.click(page.getByRole("button", { name: "+ Add a line" }));
  fireEvent.keyDown(page.getByLabelText("Add a line"), { key: "z", ctrlKey: true });
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["dropLine"]);
  expect(toast()).toBe("Dropped Cake.Undo");
});

test("a refused Undo of a tick, where Jo's newest change is a move, says Jo changed it, not moved it", async () => {
  const { sam, jo } = samAndJo();
  const { page, projectId, added } = await samsPage(sam);
  fireEvent.click(page.getByRole("button", { name: "Tick Cake" }));
  await wait(0.1);
  const cake = added[2]?.lineId as LineId;
  expect(await jo.api.act({ type: "untickLine", id: freshId(), circleId: fakeHome.id, projectId, lineId: cake })).toEqual({ outcome: "accepted" });
  // A second later: the move is Jo's newest change.
  vi.setSystemTime(Date.now() + 1000);
  await joMoves(jo, projectId, "Cake", "Pay deposit");
  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
  await wait(0.1);
  expect(page.getByText("Jo has changed this since, so nothing was changed.")).toBeDefined();
});

test.each([
  ["the mouse button comes up off the window", () => moveTo(60, 100, { ...mouse, buttons: 0 })],
  ["the window loses focus", () => fireEvent.blur(window)],
])("a drag stops when %s: the line goes back, nothing is sent", async (_what, stop) => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  press(page.getByRole("button", { name: "Pay deposit" }), 20);
  moveTo(30);
  moveTo(50);
  stop();
  moveTo(120);
  await wait(0.1);
  expect(said()).toBe("");
  expect(rows()).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
  expect(sent).not.toHaveBeenCalled();
});

test("Escape mid-drag, then letting go, opens no menu", async () => {
  const { sam } = samAndJo();
  const { page } = await samsPage(sam);
  const cake = page.getByRole("button", { name: "Cake" });
  press(cake, 100);
  moveTo(110);
  moveTo(150);
  fireEvent.keyDown(document.body, { key: "Escape" });
  release(150);
  fireEvent.click(cake);
  expect(screen.queryByRole("button", { name: "Move" })).toBeNull();
});

test("Ctrl+Z does nothing while a line's menu is open", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  moveBy(page, "Pay deposit", 1);
  await wait(0.1);
  fireEvent.click(page.getByRole("button", { name: "Cake" }));
  fireEvent.keyDown(screen.getByRole("button", { name: "Move" }), { key: "z", ctrlKey: true });
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["moveLines"]);
});

test("after Done on a link line, the focus is back on its Change", async () => {
  const { sam } = samAndJo();
  const { page } = await samsPage(sam, [...party, ["Venue", "plain", { url: "https://example.com/venue" }]]);
  fireEvent.click(page.getByRole("button", { name: "Change Venue" }));
  fireEvent.click(screen.getByRole("button", { name: "Move" }));
  fireEvent.click(screen.getByRole("button", { name: "Move up" }));
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  await wait(0.1);
  expect(document.activeElement).toBe(page.getByRole("button", { name: "Change Venue" }));
});

test("a section Jo added to since: the move is refused, and it says Jo changed it", async () => {
  const { sam, jo } = samAndJo();
  const { page, projectId } = await samsPage(sam, sections);
  const read = await jo.api.project(fakeHome.id, projectId);
  const key = (words: string) => (read.outcome === "found" ? read.lines.find((line) => line.words === words)?.position : undefined);
  const juice = { type: "addLine", id: freshId<ActivityId>(), circleId: fakeHome.id, projectId, lineId: freshId<LineId>(), words: "Juice", kind: "plain", position: positionBetween(key("Cake"), key("Gifts")) } as const;
  expect(await jo.api.act(juice)).toEqual({ outcome: "accepted" });
  moveInMenu(page, "Food");
  fireEvent.click(screen.getByRole("button", { name: "Move down" }));
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  await wait(0.1);
  expect(toast()).toBe("Jo has changed this since, so nothing was changed.");
  expect(rows()).toEqual(["Pay deposit", "Food", "Cake", "Juiceadded by Jo, today", "Gifts", "Card"]);
});

test("a move within a Drop's 30 seconds shows beside the Drop's toast, never over it: the dropped line can still come back", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  fireEvent.click(page.getByRole("button", { name: "Cake" }));
  fireEvent.click(screen.getByRole("button", { name: "Drop" }));
  await wait(5);
  moveBy(page, "Crisps", -2);
  await wait(0.1);
  expect(toast()).toBe("Dropped Cake.UndoMoved Crisps to the top.Undo");
  const [dropped] = within(screen.getByRole("status")).getAllByRole("button", { name: "Undo" });
  fireEvent.click(dropped as HTMLElement);
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["dropLine", "moveLines", "takeBack"]);
  expect(rows()).toEqual(["Crisps", "Pay deposit", "Food", "Cake"]);
  // In the Drop's place; the move's row stays where it was.
  expect(toast()).toBe("Undone.RedoMoved Crisps to the top.Undo");
});

test("Cancel, beside Done, puts a lifted line back as Escape does, with nothing sent", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  moveInMenu(page, "Crisps");
  fireEvent.click(screen.getByRole("button", { name: "Move up" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await wait(0.1);
  expect(rows()).toEqual(["Pay deposit", "Food", "Cake", "Crisps"]);
  expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
  expect(sent).not.toHaveBeenCalled();
  expect(document.activeElement?.textContent).toBe("Crisps");
});

test("a refused Undo of a section's move, where Jo has added a line to it since, names Jo, in the toast", async () => {
  const { sam, jo } = samAndJo();
  const { page, projectId } = await samsPage(sam, sections);
  moveBy(page, "Food", 1);
  await wait(0.1);
  const read = await jo.api.project(fakeHome.id, projectId);
  const key = (words: string) => (read.outcome === "found" ? read.lines.find((line) => line.words === words)?.position : undefined);
  const juice = { type: "addLine", id: freshId<ActivityId>(), circleId: fakeHome.id, projectId, lineId: freshId<LineId>(), words: "Juice", kind: "plain", position: positionBetween(key("Cake"), undefined) } as const;
  expect(await jo.api.act(juice)).toEqual({ outcome: "accepted" });
  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
  await wait(0.1);
  expect(toast()).toBe("Jo has changed this since, so nothing was changed.");
  expect(page.queryByText(/since, so nothing was changed/u)).toBeNull();
});

test("a section too big to move, dragged, goes back as it was: the toast says why, and nothing is sent", async () => {
  const { sam } = samAndJo();
  const many = Array.from({ length: 97 }, (_, n): [string, LineKind] => [`Guest ${n + 1}`, "plain"]);
  const { page, sent } = await samsPage(sam, [["Pay deposit", "tick"], ["Guests", "heading"], ...many]);
  drag(page, "Guests", 50, 5);
  await wait(0.1);
  expect(toast()).toBe("Too many lines to move at once");
  expect(rows().slice(0, 2)).toEqual(["Pay deposit", "Guests"]);
  expect(said()).toBe("");
  expect(sent).not.toHaveBeenCalled();
});

test("a section too big to move, dragged and let go over its own row, opens no menu", async () => {
  const { sam } = samAndJo();
  const many = Array.from({ length: 97 }, (_, n): [string, LineKind] => [`Guest ${n + 1}`, "plain"]);
  const { page } = await samsPage(sam, [["Guests", "heading"], ...many]);
  const guests = page.getByRole("button", { name: "Guests" });
  press(guests, 10);
  moveTo(20);
  release(20);
  fireEvent.click(guests);
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
});

test("a line Jo drops mid-drag: letting go opens no menu, and sends nothing", async () => {
  const { sam, jo } = samAndJo();
  const { page, sent, projectId, added } = await samsPage(sam);
  press(page.getByRole("button", { name: "Cake" }), 100);
  moveTo(110);
  moveTo(90);
  expect(await jo.api.act({ type: "dropLine", id: freshId(), circleId: fakeHome.id, projectId, lineId: added[2]?.lineId as LineId })).toEqual({ outcome: "accepted" });
  document.dispatchEvent(new Event("visibilitychange"));
  await wait(0.1);
  // The button comes up over Crisps, now where Cake was: the click it ends with is the drag's.
  release(90);
  fireEvent.click(page.getByRole("button", { name: "Crisps" }));
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  expect(sent).not.toHaveBeenCalled();
});

test("a line held at the screen's foot scrolls the page to its end, and no further", async () => {
  const { sam } = samAndJo();
  const { page } = await samsPage(sam);
  // A screen 800 px tall on a page 900 px long: 100 px to scroll, from the top.
  let scrolled = 0;
  vi.spyOn(window, "innerHeight", "get").mockReturnValue(800);
  vi.spyOn(window, "scrollY", "get").mockImplementation(() => scrolled);
  vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(900);
  vi.spyOn(window, "scrollBy").mockImplementation(((_x: number, y: number) => {
    scrolled += y;
  }) as typeof window.scrollBy);
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((step) => setTimeout(() => step(Date.now()), 16) as unknown as number);
  press(page.getByRole("button", { name: "Pay deposit" }), 20);
  moveTo(30);
  moveTo(790 - listTop);
  await wait(2);
  expect(scrolled).toBe(100);
  release(790 - listTop);
});
