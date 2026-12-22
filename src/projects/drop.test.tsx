// Deleted means deleted, on the phone: Drop (and Still waiting? No) is sent at once and the line leaves the page for
// everyone, with the toast's Undo for 30 seconds. The nightly clean-up erases it later (sweeping.ts).
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ActivityId, Command, ProjectId } from "../domain";
import { freshId } from "../fresh-id";
import { fakeBackend, fakeHome, type FakeBackend } from "../fake-backend";
import { open, pageBy, samAndJo } from "./test-support";

const start = new Date("2026-12-16T12:00:00Z");
beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true, advanceTimeDelta: 1, now: start }));
afterEach(() => (cleanup(), vi.useRealTimers(), vi.restoreAllMocks()));

const rows = () => [...document.querySelectorAll("li[data-line]")].map((row) => row.textContent);
const toast = () => screen.queryByRole("status")?.textContent;
const sentTypes = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map(([command]) => (command as Command).type);
/** Seconds pass with the page open, timers and all. */
const wait = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
const undo = () => fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));

/** Sam's page with the tyres line and Dan's Waiting on, open; then only time moves on by itself. */
async function samsPage(sam: FakeBackend) {
  const made = await pageBy(sam, "Winter tyres", [
    ["Check the tyres", "tick"],
    ["about the quote", "waitingOn", { waitOn: "Dan" }],
  ]);
  const page = await open(sam, "Winter tyres");
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"], now: Date.now() });
  const sent = vi.spyOn(sam.api, "act");
  return { ...made, page, sent };
}

function drop(page: Awaited<ReturnType<typeof samsPage>>["page"], name: string) {
  fireEvent.click(page.getByRole("button", { name }));
  fireEvent.click(screen.getByRole("button", { name: "Drop" }));
}

async function josLines(jo: FakeBackend, projectId: ProjectId) {
  const page = await jo.api.project(fakeHome.id, projectId);
  return page.outcome === "found" ? page.lines.map((line) => line.words) : [];
}

test("Drop is sent at once: the line is off Sam's page and Jo's, with no trace and no Bring back", async () => {
  const { sam, jo } = samAndJo();
  const { page, sent, projectId } = await samsPage(sam);
  drop(page, "Check the tyres");
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["dropLine"]);
  expect(rows()).toEqual(["Waiting on Dan about the quotesince today"]);
  expect(screen.queryByRole("button", { name: "Bring back" })).toBeNull();
  expect(await josLines(jo, projectId)).toEqual(["about the quote"]);
});

test("the Drop's Undo lasts 30 seconds, not the usual 6, and puts the line back for everyone", async () => {
  const { sam, jo } = samAndJo();
  const { page, sent, projectId } = await samsPage(sam);
  drop(page, "Check the tyres");
  await wait(25);
  expect(toast()).toBe("Dropped Check the tyres.Undo");
  undo();
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["dropLine", "takeBack"]);
  expect(rows()).toEqual(["Check the tyres", "Waiting on Dan about the quotesince today"]);
  expect(await josLines(jo, projectId)).toEqual(["Check the tyres", "about the quote"]);
});

test("after 30 seconds the Undo has gone, and the line stays off the page", async () => {
  const { sam } = samAndJo();
  const { page } = await samsPage(sam);
  drop(page, "Check the tyres");
  await wait(31);
  expect(toast()).toBeUndefined();
  expect(rows()).toEqual(["Waiting on Dan about the quotesince today"]);
});

test("Still waiting? No: the row goes at once, with the same 30 seconds of Undo", async () => {
  const { sam, jo } = samAndJo();
  const { page, sent, projectId } = await samsPage(sam);
  fireEvent.click(page.getByRole("button", { name: /^Waiting on Dan/u }));
  fireEvent.click(screen.getByRole("button", { name: "Still waiting? No" }));
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["stopWaiting"]);
  expect(rows()).toEqual(["Check the tyres"]);
  expect(await josLines(jo, projectId)).toEqual(["Check the tyres"]);
  await wait(25);
  expect(toast()).toBe("No longer waiting on Dan.Undo");
  undo();
  await wait(0.1);
  expect(rows()).toEqual(["Check the tyres", "Waiting on Dan about the quotesince today"]);
});

test("I chased them straight after a Drop shows beside it, never over it, and the Drop's Undo lasts its 30 seconds", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  drop(page, "Check the tyres");
  await wait(5);
  fireEvent.click(page.getByRole("button", { name: /^Waiting on Dan/u }));
  fireEvent.click(screen.getByRole("button", { name: "I chased them" }));
  expect(toast()).toBe("Dropped Check the tyres.UndoChased.Undo");
  await wait(7);
  expect(toast()).toBe("Dropped Check the tyres.Undo");
  undo();
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["dropLine", "chase", "takeBack"]);
  expect(rows()[0]).toBe("Check the tyres");
});

test("once the Drop's 30 seconds are over, a later toast going leaves nothing behind", async () => {
  const { sam } = samAndJo();
  const { page } = await samsPage(sam);
  drop(page, "Check the tyres");
  await wait(26);
  fireEvent.click(page.getByRole("button", { name: /^Waiting on Dan/u }));
  fireEvent.click(screen.getByRole("button", { name: "I chased them" }));
  await wait(7);
  expect(toast()).toBeUndefined();
});

test("a Drop of a line already gone from the server (Jo took back adding it) is done: 'Dropped …' with no Undo, and no error", async () => {
  const { sam, jo } = samAndJo();
  const { page, added } = await samsPage(sam);
  expect(await jo.api.act({ type: "takeBack", id: freshId(), circleId: fakeHome.id, activityId: added[0]?.addId as ActivityId })).toEqual({ outcome: "accepted" });
  drop(page, "Check the tyres");
  await wait(0.1);
  expect(toast()).toBe("Dropped Check the tyres.");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(rows()).toEqual(["Waiting on Dan about the quotesince today"]);
});

test("a Drop made offline and sent over 10 minutes later is sent again, so it's done: no Undo, no error", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  drop(page, "Check the tyres");
  await wait(11 * 60);
  online.mockReturnValue(true);
  act(() => void dispatchEvent(new Event("online")));
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["dropLine", "dropLine"]);
  expect(sam.stored().lines[0]?.dropped).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(rows()).toEqual(["Waiting on Dan about the quotesince today"]);
});

test("any other action's toast still goes after 6 seconds", async () => {
  const { sam } = samAndJo();
  const { page } = await samsPage(sam);
  fireEvent.click(page.getByRole("button", { name: "Tick Check the tyres" }));
  await wait(5);
  expect(toast()).toMatch(/Undo$/u);
  await wait(2);
  expect(toast()).toBeUndefined();
});

test("offline: the line is off the page at once, and the Drop is saved once back online", async () => {
  const { sam } = samAndJo();
  const { page } = await samsPage(sam);
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  drop(page, "Check the tyres");
  await wait(0.1);
  expect(rows()).toEqual(["Waiting on Dan about the quotesince today"]);
  expect(toast()).toBe("Dropped Check the tyres. It'll save when you're back online.Undo");
  expect(sam.stored().lines[0]?.dropped).toBeUndefined();

  online.mockReturnValue(true);
  act(() => void dispatchEvent(new Event("online")));
  await wait(0.1);
  expect(sam.stored().lines[0]?.dropped).toBeDefined();
  expect(rows()).toEqual(["Waiting on Dan about the quotesince today"]);
});

test("the add box sitting under a line that's dropped stays in sight, and the next line goes after one still shown", async () => {
  const sam = fakeBackend({ signedInAs: "sam@example.com" });
  await pageBy(sam, "Winter tyres", [["Tyres", "heading"]]);
  const page = await open(sam, "Winter tyres");
  fireEvent.click(page.getByRole("button", { name: "+ Add a line" }));
  fireEvent.change(screen.getByLabelText("Add a line"), { target: { value: "Spare wheel" } });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  await vi.waitFor(() => expect(sam.stored().lines).toHaveLength(2));
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"], now: Date.now() });

  await wait(0.1);
  drop(page, "Spare wheel");
  await wait(0.1);
  expect(screen.getByLabelText("Add a line")).toBeDefined();
  fireEvent.change(screen.getByLabelText("Add a line"), { target: { value: "Pump" } });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  await wait(0.1);
  expect(rows()).toEqual(["Tyres", "Pump"]);
  expect(sam.stored().lines.filter((line) => line.dropped === undefined).map((line) => line.words)).toEqual(["Tyres", "Pump"]);
});

/** Each row of the toast, as it stands on screen, oldest first. */
const toastRows = () => [...document.querySelectorAll(".toast-row")];
/** The Undo (or Redo) on the toast's row `n`, oldest first. */
const rowButton = (n: number) => toastRows()[n]?.querySelector("button") as HTMLElement;

async function samsThreeLines(sam: FakeBackend) {
  const made = await pageBy(sam, "Clear the loft", [
    ["Alpha", "plain"],
    ["Bravo", "plain"],
    ["Charlie", "plain"],
    ["Delta", "plain"],
  ]);
  const page = await open(sam, "Clear the loft");
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"], now: Date.now() });
  const sent = vi.spyOn(sam.api, "act");
  return { ...made, page, sent };
}

test("three Drops each keep their own row with Undo for their 30 seconds: every one can come back", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsThreeLines(sam);
  for (const name of ["Alpha", "Bravo", "Charlie"]) {
    drop(page, name);
    await wait(1);
  }
  expect(toastRows().map((row) => row.textContent)).toEqual(["Dropped Alpha.Undo", "Dropped Bravo.Undo", "Dropped Charlie.Undo"]);
  for (const name of ["Alpha", "Bravo", "Charlie"]) {
    const row = toastRows().find((each) => each.textContent?.startsWith(`Dropped ${name}.`)) as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Undo" }));
    await wait(1);
  }
  expect(sentTypes(sent)).toEqual(["dropLine", "dropLine", "dropLine", "takeBack", "takeBack", "takeBack"]);
  expect(rows()).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
});

test("Drop, Drop, then another action: both Drops keep their rows, and the newer action shows as one more", async () => {
  const { sam } = samAndJo();
  const { page } = await samsThreeLines(sam);
  drop(page, "Alpha");
  await wait(1);
  drop(page, "Bravo");
  await wait(1);
  fireEvent.click(page.getByRole("button", { name: "Charlie" }));
  fireEvent.change(screen.getByLabelText("Words only"), { target: { value: "Charlie box" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await wait(1);
  expect(toastRows().map((row) => row.textContent)).toEqual(["Dropped Alpha.Undo", "Dropped Bravo.Undo", "Saved.Undo"]);
  fireEvent.click(within(toastRows()[0] as HTMLElement).getByRole("button", { name: "Undo" }));
  await wait(1);
  expect(rows()).toEqual(["Alpha", "Charlie boxUndo", "Delta"]);
});

test("a double-click on the older Drop's Undo brings back that line only: the second click, on what's then under it, does nothing", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsThreeLines(sam);
  drop(page, "Alpha");
  await wait(1);
  drop(page, "Bravo");
  await wait(1);
  fireEvent.click(rowButton(0));
  await wait(0.1);
  fireEvent.click(rowButton(0));
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["dropLine", "dropLine", "takeBack"]);
  expect(rows()).toEqual(["Alpha", "Charlie", "Delta"]);
});

test("a double-click on Undo doesn't land on the Redo that takes its place (#115)", async () => {
  const { sam } = samAndJo();
  const { page, sent } = await samsPage(sam);
  fireEvent.click(page.getByRole("button", { name: "Tick Check the tyres" }));
  await wait(1);
  fireEvent.click(rowButton(0));
  await wait(0.1);
  expect(toast()).toBe("Undone.Redo");
  fireEvent.click(rowButton(0));
  await wait(0.1);
  expect(sentTypes(sent)).toEqual(["tickLine", "takeBack"]);
  expect(toast()).toBe("Undone.Redo");
  // Later, a click on Redo is a click.
  await wait(1);
  fireEvent.click(rowButton(0));
  await wait(0.1);
  expect(toast()).toBe("Redone.Undo");
});
