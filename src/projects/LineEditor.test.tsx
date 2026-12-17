import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { fakeHome, type FakeBackend } from "../fake-backend";
import type { ActivityId, LineId, ProjectId } from "../domain";
import { freshId as id } from "../fresh-id";
import { open, pageBy, samAndJo } from "./test-support";

afterEach(cleanup);

const words = () => screen.getByLabelText<HTMLInputElement>("Words");
const label = () => screen.getByRole("button", { name: /· make it/ });
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));
const stored = (backend: FakeBackend) => backend.stored().lines[0];

/** Sam's page with one line, which Jo (or Sam) can also act on through the API. */
async function onePage(sam: FakeBackend, line: string, kind: "tick" | "plain" = "tick") {
  const { projectId, added } = await pageBy(sam, "Winter tyres", [[line, kind]]);
  const page = await open(sam, "Winter tyres");
  return { page, projectId: projectId as ProjectId, lineId: added[0]?.lineId as LineId };
}

test("a Tick opens with its '-- ', so new words keep it a Tick; Save shows them with a toast whose Undo puts the old words back; a second change names the first", async () => {
  const { sam } = samAndJo();
  const { page } = await onePage(sam, "Ring the garage");

  fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
  expect(words().value).toBe("-- Ring the garage");
  // Ready to type (ui check, 16 Dec: the focus was left on the page).
  expect(document.activeElement).toBe(words());
  fireEvent.change(words(), { target: { value: "-- Ring Smiths Garage" } });
  expect(label().textContent).toBe("Tick · make it Plain");
  save();

  expect(await page.findByRole("button", { name: "Tick Ring Smiths Garage" })).toBeDefined();
  expect(screen.getByRole("status").textContent).toBe("Saved: Tick.Undo");
  fireEvent.click(page.getByRole("button", { name: "Ring Smiths Garage" }));
  fireEvent.change(words(), { target: { value: "-- Ring Smiths Garage about tyres" } });
  save();

  await vi.waitFor(() => expect(screen.queryByLabelText("Words")).toBeNull());
  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
  await vi.waitFor(() => expect(stored(sam)?.words).toBe("Ring Smiths Garage"));
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a done Tick made Plain says 'no longer ticked (was done by Jo)' before Save, and Save unticks it", async () => {
  const { sam, jo } = samAndJo();
  const { projectId, lineId } = await pageBy(sam, "Winter tyres", [["Ring the garage", "tick"]]).then(({ projectId: p, added }) => ({ projectId: p, lineId: added[0]?.lineId as LineId }));
  await jo.api.act({ type: "tickLine", id: id(), circleId: fakeHome.id, projectId, lineId });
  const page = await open(sam, "Winter tyres");

  fireEvent.click(page.getByRole("button", { name: /^Ring the garage/ }));
  fireEvent.click(label());

  expect(label().textContent).toBe("Plain · no longer ticked (was done by Jo) · make it a Tick");
  save();
  await vi.waitFor(() => expect(stored(sam)).toMatchObject({ kind: "plain" }));
  expect(stored(sam)?.done).toBeUndefined();
});

test("Jo changes the words while Sam has the line open: Sam's Save says so and keeps his words; Save again uses them", async () => {
  const { sam, jo } = samAndJo();
  const { page, projectId, lineId } = await onePage(sam, "Ring the garage");
  fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
  await jo.api.act({ type: "changeLine", id: id(), circleId: fakeHome.id, projectId, lineId, words: "Ring the garage before 5", kind: "tick" });

  fireEvent.change(words(), { target: { value: "-- Ring Smiths Garage" } });
  save();

  // Save closes the menu at once; refused, it opens again with his words (review of #25-#28, 4).
  expect(screen.queryByLabelText("Words")).toBeNull();
  await screen.findByLabelText("Words");
  const refused = screen.getByRole("alert");
  expect(refused.textContent).toBe("Jo has changed this since, so nothing was changed.");
  // Said by the editor, not at the foot of a long page (ui and household checks, 16 Dec).
  expect(words().closest("li")?.contains(refused)).toBe(true);
  // Above Save, Drop and Cancel, by the words, so it's on screen on a phone (household live check 4).
  const saveButton = screen.getByRole("button", { name: "Save" });
  expect(refused.compareDocumentPosition(saveButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(words().closest("form")?.contains(refused)).toBe(true);
  expect(words().value).toBe("-- Ring Smiths Garage");
  expect(stored(sam)?.words).toBe("Ring the garage before 5");
  save();
  await vi.waitFor(() => expect(stored(sam)?.words).toBe("Ring Smiths Garage"));
});

test("Sam's own change on another phone, after Jo's he'd seen: Sam is told it was him, and the editor shows the line as it is now (sim Jo #1)", async () => {
  const { sam, jo } = samAndJo();
  const { projectId, lineId } = await pageBy(sam, "Winter tyres", [["Ring the garage", "tick"]]).then(({ projectId: p, added }) => ({ projectId: p, lineId: added[0]?.lineId as LineId }));
  const josChange = id<ActivityId>();
  await jo.api.act({ type: "changeLine", id: josChange, circleId: fakeHome.id, projectId, lineId, words: "Ring the garage at 9", kind: "tick" });
  const page = await open(sam, "Winter tyres");
  fireEvent.click(page.getByRole("button", { name: /^Ring the garage at 9/ }));
  // Sam again, on his other phone.
  await sam.api.act({ type: "changeLine", id: id(), circleId: fakeHome.id, projectId, lineId, words: "Ring the garage at 10", kind: "tick", lastChange: josChange });

  fireEvent.change(words(), { target: { value: "-- Ring Smiths Garage" } });
  save();

  expect((await screen.findByRole("alert")).textContent).toBe("You've changed this since, on another device, so nothing was changed.");
  // His words stay in the box; the line as it is now is shown with them.
  expect(words().value).toBe("-- Ring Smiths Garage");
  expect(screen.getByText("It's now: -- Ring the garage at 10")).toBeDefined();
});

test("a line Jo added and nobody changed: Sam's own change elsewhere is his, not Jo's (re-check 8, F1: the editor knew no change, so every older action counted)", async () => {
  const { sam, jo } = samAndJo();
  const { projectId, added } = await pageBy(jo, "Race", [["lantern", "tick"]]);
  const lineId = added[0]?.lineId as LineId;
  await jo.api.act({ type: "tickLine", id: id(), circleId: fakeHome.id, projectId, lineId });
  const page = await open(sam, "Race");
  fireEvent.click(page.getByRole("button", { name: /^lantern/ }));
  fireEvent.change(words(), { target: { value: "-- lantern A" } });
  // Sam again, on his other phone, before this Save.
  await sam.api.act({ type: "changeLine", id: id(), circleId: fakeHome.id, projectId, lineId, words: "lantern B", kind: "tick" });

  save();

  expect((await screen.findByRole("alert")).textContent).toBe("You've changed this since, on another device, so nothing was changed.");
});

test("with nothing typed, a line changed since is shown in the box as it is now (sim Jo #1)", async () => {
  const { sam, jo } = samAndJo();
  const { page, projectId, lineId } = await onePage(sam, "Ring the garage");
  fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
  await jo.api.act({ type: "changeLine", id: id(), circleId: fakeHome.id, projectId, lineId, words: "Ring the garage before 5", kind: "tick" });
  // Back to the app: the page is read again.
  act(() => void document.dispatchEvent(new Event("visibilitychange")));

  await vi.waitFor(() => expect(words().value).toBe("-- Ring the garage before 5"));
  expect(screen.queryByText(/^It's now/u)).toBeNull();
});

test("Jo drops the line Sam has open: Sam's Save says it was dropped, and his words aren't lost", async () => {
  const { sam, jo } = samAndJo();
  const { page, projectId, lineId } = await onePage(sam, "Ring the garage");
  fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
  await jo.api.act({ type: "dropLine", id: id(), circleId: fakeHome.id, projectId, lineId });

  fireEvent.change(words(), { target: { value: "-- Ring Smiths Garage" } });
  save();

  expect((await screen.findByRole("alert")).textContent).toBe("Jo has dropped this line since, so nothing was changed.");
  expect(words().value).toBe("-- Ring Smiths Garage");
});

test("Drop leaves a struck-through trace; the toast's Undo brings it back", async () => {
  const { sam } = samAndJo();
  const { page } = await onePage(sam, "Ring the garage");
  fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));

  fireEvent.click(screen.getByRole("button", { name: "Drop" }));

  expect(page.getByRole("button", { name: "Bring back" })).toBeDefined();
  await vi.waitFor(() => expect(stored(sam)?.dropped).toBeDefined());
  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
  await vi.waitFor(() => expect(stored(sam)?.dropped).toBeUndefined());
});

test("a lasting way back: the editor offers Undo of the line's last change, long after the toast, even Jo's", async () => {
  const { sam, jo } = samAndJo();
  const { projectId, added } = await pageBy(sam, "Winter tyres", [["Ring the garage", "tick"]]);
  // Later than the add by the server's clock, which counts milliseconds.
  await new Promise((settle) => setTimeout(settle, 5));
  await jo.api.act({ type: "changeLine", id: id(), circleId: fakeHome.id, projectId, lineId: added[0]?.lineId as LineId, words: "Ring the gargae", kind: "tick" });
  const page = await open(sam, "Winter tyres");
  fireEvent.click(page.getByRole("button", { name: "Ring the gargae" }));

  expect(screen.getByText(/^Changed by Jo, today/)).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Undo that change" }));

  expect(await page.findByRole("button", { name: "Ring the garage" })).toBeDefined();
  await vi.waitFor(() => expect(stored(sam)?.words).toBe("Ring the garage"));
  // Taking back is itself an action: Redo puts Jo's words back, and that can be undone again.
  expect(screen.getByRole("status").textContent).toBe("Undone.Redo");
  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Redo" }));
  await vi.waitFor(() => expect(stored(sam)?.words).toBe("Ring the gargae"));
  expect(screen.getByRole("status").textContent).toBe("Redone.Undo");
  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
  await vi.waitFor(() => expect(stored(sam)?.words).toBe("Ring the garage"));
  expect(screen.getByRole("status").textContent).toBe("Undone.Redo");
});

test("Jo ticks the line while Sam changes its words: Sam's words land and Jo's tick stays", async () => {
  const { sam, jo } = samAndJo();
  const { page, projectId, lineId } = await onePage(sam, "Ring the garage");
  fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
  fireEvent.change(words(), { target: { value: "-- Ring Smiths Garage" } });
  await jo.api.act({ type: "tickLine", id: id(), circleId: fakeHome.id, projectId, lineId });

  save();

  await vi.waitFor(() => expect(stored(sam)).toMatchObject({ words: "Ring Smiths Garage", kind: "tick", done: { by: jo.stored().members[1]?.personId } }));
  expect(screen.queryByRole("alert")).toBeNull();
});

test("Jo ticks it while Sam makes it Plain: refused, the editor now says it was done by Jo, and Save again unticks it", async () => {
  const { sam, jo } = samAndJo();
  const { page, projectId, lineId } = await onePage(sam, "Ring the garage");
  fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
  fireEvent.click(label());
  expect(label().textContent).toBe("Plain · make it a Tick");
  await jo.api.act({ type: "tickLine", id: id(), circleId: fakeHome.id, projectId, lineId });

  save();

  await vi.waitFor(() => expect(label().textContent).toBe("Plain · no longer ticked (was done by Jo) · make it a Tick"));
  expect(stored(sam)).toMatchObject({ kind: "tick", done: {} });
  save();
  await vi.waitFor(() => expect(stored(sam)?.kind).toBe("plain"));
  expect(stored(sam)?.done).toBeUndefined();
});

// Q14 (16 Dec) read a saved line's words again as the menu opened; since the consistency re-check (17 Dec, P19) it
// opens as saved, and the words are read again only once they're edited. Save still does what the label shows.
test("an old Plain line ending ':' opens as Plain; edited, it reads as a Heading and is saved as one", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Moving", [["These are key features:", "plain"], ["Boxes", "plain"]]);
  await open(sam, "Moving");

  fireEvent.click(screen.getByRole("button", { name: "These are key features:" }));
  expect(label().textContent).toBe("Plain · make it a Tick");
  fireEvent.change(screen.getByLabelText("Words"), { target: { value: "These are key features :" } });
  expect(screen.getByRole("button", { name: /^Heading/u })).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await vi.waitFor(() => expect(sam.stored().lines.map((line) => [line.words, line.kind])).toEqual([["These are key features", "heading"], ["Boxes", "plain"]]));
});

test("to keep edited words ending ':' Plain, tap the label: Save then keeps it Plain (Scott, 16 Dec, Q14)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Moving", [["Book a van:", "plain"]]);
  await open(sam, "Moving");

  fireEvent.click(screen.getByRole("button", { name: "Book a van:" }));
  expect(label().textContent).toBe("Plain · make it a Tick");
  fireEvent.change(screen.getByLabelText("Words"), { target: { value: "Book the van:" } });
  expect(label().textContent).toBe("Heading · make it Plain");
  fireEvent.click(label());
  expect(label().textContent).toBe("Plain · make it a Heading");
  // Tapped twice, it's a Heading again; three times, Plain (review 6, finding 1).
  fireEvent.click(label());
  expect(label().textContent).toBe("Heading · make it Plain");
  fireEvent.click(label());
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  expect(screen.queryByLabelText("Words")).toBeNull();
  expect(await screen.findByRole("button", { name: "Book the van:" })).toBeDefined();
  await vi.waitFor(() => expect(sam.stored().lines.map((line) => [line.words, line.kind])).toEqual([["Book the van:", "plain"]]));
});

test("the label's tap leaves the typing in Words, and Save or Cancel gives the focus back to the line (ui test 2, N3)", async () => {
  const { sam } = samAndJo();
  const { page } = await onePage(sam, "Ring the garage");
  fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));

  fireEvent.click(label());
  expect(document.activeElement).toBe(words());
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(document.activeElement).toBe(page.getByRole("button", { name: "Ring the garage" }));

  fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
  fireEvent.change(words(), { target: { value: "-- Ring Smiths Garage" } });
  save();
  await vi.waitFor(() => expect(document.activeElement).toBe(page.getByRole("button", { name: "Ring Smiths Garage" })));
});
