import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { ProjectId } from "../domain";
import { fakeBackend, fakeHome, type FakeBackend } from "../fake-backend";
import { freshId as id } from "../fresh-id";
import { pageBy, samAndJo, showTab } from "./test-support";

afterEach(cleanup);

const rows = () => within(screen.getByRole("list", { name: "Projects" })).getAllByRole("listitem").map((row) => row.textContent);
const empty = /Projects start as Ideas/;

/** Captures an Idea on the Ideas tab and, once it's saved, makes it a project: with no signal, if asked. */
async function makeHere(backend: FakeBackend, words: string, { offline = false } = {}) {
  fireEvent.click(screen.getByRole("tab", { name: "Ideas" }));
  fireEvent.change(await screen.findByLabelText("New idea"), { target: { value: words } });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  await vi.waitFor(() => expect(backend.stored().ideas.map((idea) => idea.text)).toContain(words));
  if (offline) backend.failNext(1);
  fireEvent.click(screen.getByRole("button", { name: words }));
  fireEvent.click(screen.getByRole("button", { name: "Make it a project" }));
}

const back = () => fireEvent.click(screen.getByRole("button", { name: "‹ Projects" }));
const toastUndo = () => within(screen.getByRole("status")).getByRole("button", { name: "Undo" });

test("the list is the Circle's Projects, newest activity first; a new one opens its page, and Back shows it at the top", async () => {
  const { sam, jo } = samAndJo();
  await pageBy(jo, "Christmas", []);
  await pageBy(sam, "Gate", []);
  showTab(sam);
  await screen.findByText("Gate");
  expect(rows()).toEqual(["Gate", "Christmas"]);

  await makeHere(sam, "Winter tyres");
  expect(await screen.findByRole("heading", { name: "Winter tyres" })).toBeDefined();
  expect(screen.queryByText("Loading…")).toBeNull();

  back();
  await vi.waitFor(() => expect(rows()).toEqual(["Winter tyres", "Gate", "Christmas"]));
  expect(sam.stored().projects.map((project) => project.title)).toEqual(["Christmas", "Gate", "Winter tyres"]);
});

test("Jo's new Project arrives when Sam comes back to the app, not while he's looking", async () => {
  const { sam, jo } = samAndJo();
  await pageBy(sam, "Gate", []);
  showTab(sam);
  await screen.findByText("Gate");

  await pageBy(jo, "Christmas", []);
  await new Promise((settle) => setTimeout(settle, 20));
  expect(rows()).toEqual(["Gate"]);

  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  await vi.waitFor(() => expect(rows()).toEqual(["Christmas", "Gate"]));
});

test("a pull down from the top reads the list again; a short one doesn't", async () => {
  const { sam, jo } = samAndJo();
  showTab(sam);
  await screen.findByText(empty);
  await pageBy(jo, "Christmas", []);
  const pull = (distance: number) => {
    fireEvent.touchStart(window, { touches: [{ clientY: 100 }] });
    fireEvent.touchEnd(window, { changedTouches: [{ clientY: 100 + distance }] });
  };

  pull(40);
  await new Promise((settle) => setTimeout(settle, 20));
  expect(screen.getByText(empty)).toBeDefined();
  pull(120);
  expect(await screen.findByText("Christmas")).toBeDefined();
});

test("a list that can't be read says so, and Try again reads it", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  backend.failNext(1);
  showTab(backend);

  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

  expect(await screen.findByText(empty)).toBeDefined();
});

test("a list, or a page, that couldn't load reads again by itself on coming back online (live check, 16 Dec)", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  await pageBy(backend, "Gate", []);
  backend.failNext(1);
  showTab(backend);
  await screen.findByRole("button", { name: "Try again" });
  dispatchEvent(new Event("online"));

  const gate = await screen.findByRole("button", { name: "Gate" });
  backend.failNext(1);
  fireEvent.click(gate);
  expect(await screen.findByText(/Couldn't load this project/)).toBeDefined();
  dispatchEvent(new Event("online"));
  await vi.waitFor(() => expect(screen.queryByText(/Couldn't load this project/)).toBeNull());
  expect(await screen.findByRole("button", { name: "+ Add a line" })).toBeDefined();
});

test("a Project made with no signal says so on Ideas, and opens, empty and not loading, once Try again saves it (review A3)", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  showTab(backend);
  await screen.findByText(empty);

  await makeHere(backend, "Winter tyres", { offline: true });

  expect(await screen.findByText(/Not saved yet/)).toBeDefined();
  expect(screen.getByText("Making Winter tyres a project…")).toBeDefined();
  expect(screen.queryByRole("heading", { name: "Winter tyres" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("heading", { name: "Winter tyres" })).toBeDefined();
  expect(screen.queryByText("Loading…")).toBeNull();
  expect(backend.stored().projects).toHaveLength(1);
});

test("Undo of Make after Jo has added a line: Jo has changed this since, on whichever tab Sam is, and her line stays", async () => {
  const { sam, jo } = samAndJo();
  showTab(sam);
  await screen.findByText(empty);
  await makeHere(sam, "Winter tyres");
  await vi.waitFor(() => expect(sam.stored().projects).toHaveLength(1));
  const projectId = sam.stored().projects[0]?.id as ProjectId;
  await jo.api.act({ type: "addLine", id: id(), circleId: fakeHome.id, projectId, lineId: id(), words: "Ring Smiths Garage", kind: "tick", position: "i" as never });

  fireEvent.click(toastUndo());

  // Sam stays on the page, which the server still has, with Jo's line (review A3: he was taken to Ideas on a guess).
  expect((await screen.findByRole("alert")).textContent).toBe("Jo has changed this since, so nothing was changed.");
  expect(screen.getByRole("heading", { name: "Winter tyres" })).toBeDefined();
  expect(await screen.findByText("Ring Smiths Garage")).toBeDefined();
  expect(screen.getByRole("tab", { name: "Projects" }).getAttribute("aria-selected")).toBe("true");
});

test("a refusal whose re-read fails: the screen goes back to how it was, and names no one", async () => {
  const { sam, jo } = samAndJo();
  showTab(sam);
  await screen.findByText(empty);
  await makeHere(sam, "Winter tyres");
  await vi.waitFor(() => expect(sam.stored().projects).toHaveLength(1));
  const projectId = sam.stored().projects[0]?.id as ProjectId;
  await jo.api.act({ type: "addLine", id: id(), circleId: fakeHome.id, projectId, lineId: id(), words: "Ring Smiths Garage", kind: "tick", position: "i" as never });
  // The signal goes once the Undo is sent, so the read that would correct the screen fails.
  const { act: send, project: readPage, projects: readList } = sam.api;
  let undoSent = false;
  vi.spyOn(sam.api, "act").mockImplementation((command) => ((undoSent = command.type === "takeBack"), send(command)));
  vi.spyOn(sam.api, "project").mockImplementation((...asked) => (undoSent ? Promise.resolve({ outcome: "failed" }) : readPage(...asked)));
  vi.spyOn(sam.api, "projects").mockImplementation((...asked) => (undoSent ? Promise.resolve({ outcome: "failed" }) : readList(...asked)));

  fireEvent.click(toastUndo());

  expect(await screen.findByText("This has changed since, so nothing was changed.")).toBeDefined();
  back();
  await vi.waitFor(() => expect(rows()).toEqual(["Winter tyres"]));
});

test("a page opened while a change waits for Try again says why it isn't loading, then loads", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  await pageBy(backend, "Gate", []);
  showTab(backend);
  await screen.findByText("Gate");
  await makeHere(backend, "Winter tyres", { offline: true });
  await screen.findByText(/Not saved yet/);
  fireEvent.click(screen.getByRole("tab", { name: "Projects" }));

  fireEvent.click(await screen.findByRole("button", { name: "Gate" }));

  expect(await screen.findByText("Waiting for your last change to save first.")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("button", { name: "+ Add a line" })).toBeDefined();
  expect(screen.queryByText("Waiting for your last change to save first.")).toBeNull();
});

test("the browser's Back on a page goes back to the list (ui check, 16 Dec), and the app's Back takes that step back too", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Gate", []);
  showTab(sam);
  fireEvent.click(await screen.findByRole("button", { name: "Gate" }));
  await screen.findByRole("heading", { name: "Gate" });

  act(() => history.back());
  expect(await screen.findByRole("list", { name: "Projects" })).toBeDefined();
  expect(screen.queryByRole("heading", { name: "Gate" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Gate" }));
  expect(history.state).toEqual({ drawer: "page" });
  back();
  expect(await screen.findByRole("list", { name: "Projects" })).toBeDefined();
  await vi.waitFor(() => expect(history.state).toBeNull());
});

test("coming back to the list keeps its own scroll position; a page opens at its top", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Gate", []);
  showTab(sam);
  // As Chrome's does now (e2e, 16 Dec: an effect returning it broke Sign out).
  const scrolled = vi.spyOn(window, "scrollTo").mockImplementation((() => Promise.resolve()) as never);
  vi.spyOn(window, "scrollY", "get").mockReturnValue(420);
  fireEvent.click(await screen.findByRole("button", { name: "Gate" }));
  expect(scrolled).toHaveBeenLastCalledWith(0, 0);

  back();

  await screen.findByRole("list", { name: "Projects" });
  expect(scrolled).toHaveBeenLastCalledWith(0, 420);
  expect(() => cleanup()).not.toThrow();
  vi.restoreAllMocks();
});
