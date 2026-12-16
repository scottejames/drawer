import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { ActivityId, ProjectId } from "../domain";
import { fakeBackend, fakeHome, type FakeBackend } from "../fake-backend";
import { freshId as id } from "../fresh-id";
import { ProjectsTab } from "./ProjectsTab";
import { samAndJo, showTab } from "./test-support";

afterEach(cleanup);

const rows = () => screen.getAllByRole("listitem").map((row) => row.textContent);

function make(backend: FakeBackend, title: string) {
  return backend.api.act({ type: "createProject", id: id<ActivityId>(), circleId: fakeHome.id, projectId: id<ProjectId>(), title });
}

function makeHere(title: string) {
  fireEvent.change(screen.getByLabelText("New project"), { target: { value: title } });
  fireEvent.click(screen.getByRole("button", { name: "Make" }));
}

const toastUndo = () => within(screen.getByRole("status")).getByRole("button", { name: "Undo" });

test("the list is the Circle's Projects, newest activity first; a new one goes at the top", async () => {
  const { sam, jo } = samAndJo();
  await make(jo, "Christmas");
  await make(sam, "Gate");
  render(<ProjectsTab api={sam.api} circleId={fakeHome.id} onUnsaved={() => {}} />);
  await screen.findByText("Gate");
  expect(rows()).toEqual(["Gate", "Christmas"]);

  makeHere("Winter tyres");
  expect(rows()).toEqual(["Winter tyres", "Gate", "Christmas"]);
  await vi.waitFor(() => expect(sam.stored().projects).toHaveLength(3));
  expect(sam.stored().projects.map((project) => project.title)).toEqual(["Christmas", "Gate", "Winter tyres"]);
});

test("Jo's new Project arrives when Sam comes back to the app, not while he's looking", async () => {
  const { sam, jo } = samAndJo();
  await make(sam, "Gate");
  render(<ProjectsTab api={sam.api} circleId={fakeHome.id} onUnsaved={() => {}} />);
  await screen.findByText("Gate");

  await make(jo, "Christmas");
  await new Promise((settle) => setTimeout(settle, 20));
  expect(rows()).toEqual(["Gate"]);

  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  await vi.waitFor(() => expect(rows()).toEqual(["Christmas", "Gate"]));
});

test("a pull down from the top reads the list again; a short one doesn't", async () => {
  const { sam, jo } = samAndJo();
  render(<ProjectsTab api={sam.api} circleId={fakeHome.id} onUnsaved={() => {}} />);
  await screen.findByText("No projects yet.");
  await make(jo, "Christmas");
  const pull = (distance: number) => {
    fireEvent.touchStart(window, { touches: [{ clientY: 100 }] });
    fireEvent.touchEnd(window, { changedTouches: [{ clientY: 100 + distance }] });
  };

  pull(40);
  await new Promise((settle) => setTimeout(settle, 20));
  expect(screen.getByText("No projects yet.")).toBeDefined();
  pull(120);
  expect(await screen.findByText("Christmas")).toBeDefined();
});

test("a list that can't be read says so, and Try again reads it", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  backend.failNext(1);
  render(<ProjectsTab api={backend.api} circleId={fakeHome.id} onUnsaved={() => {}} />);

  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

  expect(await screen.findByText("No projects yet.")).toBeDefined();
});

test("a title over 1,000 characters is refused before sending, and the words stay in the box", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  render(<ProjectsTab api={backend.api} circleId={fakeHome.id} onUnsaved={() => {}} />);
  const box = await screen.findByLabelText<HTMLInputElement>("New project");

  fireEvent.change(box, { target: { value: "x".repeat(1001) } });
  fireEvent.click(screen.getByRole("button", { name: "Make" }));

  expect(screen.getByRole("alert").textContent).toBe("A title can be up to 1,000 characters.");
  expect(box.value).toHaveLength(1001);
});

test("a Project made with no signal shows at once, and saves on Try again", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  render(<ProjectsTab api={backend.api} circleId={fakeHome.id} onUnsaved={() => {}} />);
  await screen.findByText("No projects yet.");
  backend.failNext(1);

  makeHere("Winter tyres");

  expect(await screen.findByText(/Not saved yet/)).toBeDefined();
  expect(rows()).toEqual(["Winter tyres"]);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await vi.waitFor(() => expect(backend.stored().projects).toHaveLength(1));
});

test("Make says so with an Undo; Undo takes the Project away, and Undone's own Undo puts it back", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  showTab(backend);
  await screen.findByText("No projects yet.");

  makeHere("Wniter tyres");
  expect(screen.getByRole("status").textContent).toBe("Made Wniter tyres.Undo");
  await vi.waitFor(() => expect(backend.stored().projects).toHaveLength(1));
  fireEvent.click(toastUndo());

  expect(screen.getByRole("status").textContent).toBe("Undone.Undo");
  expect(screen.getByText("No projects yet.")).toBeDefined();
  // Sam glances at another app and back: the list read then holds nothing of the hidden Project.
  await vi.waitFor(() => expect(backend.stored().projects[0]?.removedAt).toBeDefined());
  const read = vi.spyOn(backend.api, "projects");
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
  await vi.waitFor(() => expect(read).toHaveBeenCalled());
  await read.mock.results[0]?.value;

  fireEvent.click(toastUndo());
  await vi.waitFor(() => expect(rows()).toEqual(["Wniter tyres"]));
  await vi.waitFor(() => expect(screen.getByRole("status").textContent).toBe("Undone.Undo"));
});

test("Undo of Make after Jo has added a line: Jo has changed this since, and her line stays", async () => {
  const { sam, jo } = samAndJo();
  showTab(sam);
  await screen.findByText("No projects yet.");
  makeHere("Winter tyres");
  await vi.waitFor(() => expect(sam.stored().projects).toHaveLength(1));
  const projectId = sam.stored().projects[0]?.id as ProjectId;
  await jo.api.act({ type: "addLine", id: id(), circleId: fakeHome.id, projectId, lineId: id(), words: "Ring Smiths Garage", kind: "tick", position: "i" as never });

  fireEvent.click(toastUndo());

  expect((await screen.findByRole("alert")).textContent).toBe("Jo has changed this since, so nothing was changed.");
  expect(rows()).toEqual(["Winter tyres"]);
  expect(jo.stored().lines.map((line) => line.words)).toEqual(["Ring Smiths Garage"]);
});

test("a refusal whose re-read fails: the screen goes back to how it was, and the reason names no one", async () => {
  const { sam, jo } = samAndJo();
  showTab(sam);
  await screen.findByText("No projects yet.");
  makeHere("Winter tyres");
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

  expect((await screen.findByRole("alert")).textContent).toBe("This has changed since, so nothing was changed.");
  expect(rows()).toEqual(["Winter tyres"]);
});
