import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { IdeaId } from "./domain";
import { fakeHome, type FakeBackend } from "./fake-backend";
import { freshId } from "./fresh-id";
import { halfASecond, pageBy, samAndJo, showTab } from "./projects/test-support";

afterEach(cleanup);

const tab = (name: "Ideas" | "Projects") => fireEvent.click(screen.getByRole("tab", { name }));
const selected = () => screen.getAllByRole("tab").find((each) => each.getAttribute("aria-selected") === "true")?.textContent;
const ideaRows = () => within(screen.getByRole("list", { name: "Your ideas" })).queryAllByRole("button", { expanded: false }).map((row) => row.textContent);

const show = (backend: FakeBackend) => showTab(backend);

async function capture(text: string) {
  fireEvent.change(await screen.findByLabelText("New idea"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  await screen.findByRole("button", { name: text });
}

/** Sam on the Ideas tab with three Ideas captured, saved. */
async function threeIdeas(backend: FakeBackend) {
  show(backend);
  await screen.findByText(/Projects start as Ideas/);
  tab("Ideas");
  for (const text of ["Winter tyres", "Fix the gate", "Book the van"]) await capture(text);
  await vi.waitFor(() => expect(backend.stored().ideas).toHaveLength(3));
}

test("an Idea's choices are exactly Make it a project and Archive", async () => {
  const { sam } = samAndJo();
  await threeIdeas(sam);

  fireEvent.click(screen.getByRole("button", { name: "Fix the gate" }));

  const choices = screen.getByRole("button", { name: "Fix the gate", expanded: true }).nextElementSibling as HTMLElement;
  expect(within(choices).getAllByRole("button").map((choice) => choice.textContent)).toEqual(["Make it a project", "Archive"]);
});

test("Make it a project: the Idea's words become the title, it leaves Ideas, and Sam lands on the empty page with the add box open", async () => {
  const { sam } = samAndJo();
  await threeIdeas(sam);

  fireEvent.click(screen.getByRole("button", { name: "Fix the gate" }));
  fireEvent.click(screen.getByRole("button", { name: "Make it a project" }));

  await vi.waitFor(() => expect(selected()).toBe("Projects"));
  expect(screen.getByRole("heading", { name: "Fix the gate" })).toBeDefined();
  expect(document.activeElement).toBe(screen.getByLabelText("Add a line"));
  expect(screen.getByRole("status").textContent).toBe("Made Fix the gate a project.Undo");
  expect(screen.queryByRole("button", { name: "Undo making this project" })).toBeNull();
  await vi.waitFor(() => expect(sam.stored().projects.map((project) => project.title)).toEqual(["Fix the gate"]));
  expect(sam.stored().ideas.find((idea) => idea.text === "Fix the gate")?.state).toBe("promoted");
  tab("Ideas");
  expect(ideaRows()).toEqual(["Book the van", "Winter tyres"]);
});

test("Undo on the toast puts the Idea back in Ideas, and the Project is gone", async () => {
  const { sam } = samAndJo();
  await threeIdeas(sam);
  fireEvent.click(screen.getByRole("button", { name: "Fix the gate" }));
  fireEvent.click(screen.getByRole("button", { name: "Make it a project" }));
  await vi.waitFor(() => expect(sam.stored().projects).toHaveLength(1));

  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));

  await vi.waitFor(() => expect(selected()).toBe("Ideas"));
  expect(ideaRows()).toEqual(["Book the van", "Fix the gate", "Winter tyres"]);
  await vi.waitFor(() => expect(sam.stored().projects[0]?.removedAt).toBeDefined());
  expect(sam.stored().ideas.find((idea) => idea.text === "Fix the gate")?.state).toBe("unsorted");
});

test("Redo of Make it a project opens the page again, unless Sam has moved on; then the toast offers Open (live check, 16 Dec)", async () => {
  const { sam } = samAndJo();
  await threeIdeas(sam);
  fireEvent.click(screen.getByRole("button", { name: "Fix the gate" }));
  fireEvent.click(screen.getByRole("button", { name: "Make it a project" }));
  await vi.waitFor(() => expect(sam.stored().projects).toHaveLength(1));
  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
  await vi.waitFor(() => expect(ideaRows()).toContain("Fix the gate"));

  await halfASecond();
  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Redo" }));

  expect(await screen.findByRole("heading", { name: "Fix the gate" })).toBeDefined();
  expect(selected()).toBe("Projects");
  // Its Undo goes back to Ideas again.
  await halfASecond();
  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
  await vi.waitFor(() => expect(ideaRows()).toContain("Fix the gate"));

  // Redo, then typing a new Idea before it's answered: Sam stays where he is, and the toast offers Open.
  await halfASecond();
  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Redo" }));
  fireEvent.input(screen.getByLabelText("New idea"), { target: { value: "Ring the" } });
  await vi.waitFor(() => expect(ideaRows()).not.toContain("Fix the gate"));
  expect(selected()).toBe("Ideas");
  await within(screen.getByRole("status")).findByRole("button", { name: "Open" });
  await halfASecond();
  fireEvent.click(await within(screen.getByRole("status")).findByRole("button", { name: "Open" }));
  expect(await screen.findByRole("heading", { name: "Fix the gate" })).toBeDefined();
});

test("the whole Circle sees the Project, and its page says nothing of the Idea it came from", async () => {
  const { sam, jo } = samAndJo();
  await threeIdeas(sam);
  fireEvent.click(screen.getByRole("button", { name: "Winter tyres" }));
  fireEvent.click(screen.getByRole("button", { name: "Make it a project" }));
  await vi.waitFor(() => expect(sam.stored().projects).toHaveLength(1));
  expect(screen.getByRole("region", { name: "Winter tyres" }).textContent).not.toMatch(/idea/i);
  cleanup();

  show(jo);
  fireEvent.click(await screen.findByRole("button", { name: "Winter tyres" }));
  expect(await screen.findByRole("heading", { name: "Winter tyres" })).toBeDefined();
  expect(screen.getByRole("region", { name: "Winter tyres" }).textContent).not.toMatch(/idea/i);
});

test("there's no box to make a Project from a title: an empty Projects tab points to Ideas", async () => {
  const { sam } = samAndJo();
  show(sam);

  expect((await screen.findByText(/Projects start as Ideas/)).textContent).toBe("Projects start as Ideas. Capture one, then tap it and choose Make it a project.");
  expect(screen.queryByLabelText("New project")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Go to Ideas" }));
  expect(selected()).toBe("Ideas");
});

test("an Idea archived on Sam's other phone can't be made a project: it says so, and nothing is made", async () => {
  const { sam } = samAndJo();
  await threeIdeas(sam);
  const gate = sam.stored().ideas.find((idea) => idea.text === "Fix the gate");
  expect(await sam.api.act({ type: "archiveIdea", id: freshId(), circleId: fakeHome.id, ideaId: gate?.id as IdeaId })).toEqual({ outcome: "accepted" });

  fireEvent.click(screen.getByRole("button", { name: "Fix the gate" }));
  fireEvent.click(screen.getByRole("button", { name: "Make it a project" }));

  // Sam stays on Ideas, told once (review A3: he was taken to a dead page, told twice), and Ideas is read again:
  // the Idea is in the Archived row, as the other phone left it.
  expect(await screen.findByText("You've changed this since, on another device, so nothing was changed.")).toBeDefined();
  expect(screen.getAllByText(/changed this since|isn't in the Drawer/)).toHaveLength(1);
  expect(selected()).toBe("Ideas");
  expect(sam.stored().projects).toEqual([]);
  await vi.waitFor(() => expect(ideaRows()).toEqual(["Book the van", "Winter tyres"]));
  expect(screen.getByRole("button", { name: "Archived (1)" })).toBeDefined();
});

test("Make waits for its Idea's own save: in a tunnel, it's made once the Idea is saved, and only then opens (review A1)", async () => {
  const { sam } = samAndJo();
  show(sam);
  await screen.findByText(/Projects start as Ideas/);
  tab("Ideas");
  sam.failNext(1);
  await capture("Fix the gate");
  expect(await screen.findByText(/Not saved yet/)).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: "Fix the gate" }));
  fireEvent.click(screen.getByRole("button", { name: "Make it a project" }));

  expect(await screen.findByText("Making Fix the gate a project…")).toBeDefined();
  expect(selected()).toBe("Ideas");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await vi.waitFor(() => expect(selected()).toBe("Projects"));
  expect(screen.getByRole("heading", { name: "Fix the gate" })).toBeDefined();
  expect(screen.queryByText(/isn't in the Drawer|changed this since/)).toBeNull();
  await vi.waitFor(() => expect(sam.stored().projects.map((project) => project.title)).toEqual(["Fix the gate"]));
  expect(sam.stored().ideas.map((idea) => idea.state)).toEqual(["promoted"]);
});

test("Make it a project twice on an Idea still saving makes one Project", async () => {
  const { sam } = samAndJo();
  show(sam);
  await screen.findByText(/Projects start as Ideas/);
  tab("Ideas");
  sam.failNext(1);
  await capture("Fix the gate");
  fireEvent.click(screen.getByRole("button", { name: "Fix the gate" }));
  fireEvent.click(screen.getByRole("button", { name: "Make it a project" }));
  fireEvent.click(screen.getByRole("button", { name: "Fix the gate" }));
  fireEvent.click(screen.getByRole("button", { name: "Make it a project" }));

  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  await vi.waitFor(() => expect(selected()).toBe("Projects"));
  await vi.waitFor(() => expect(sam.stored().projects).toHaveLength(1));
});

test("Archive straight after Undo of a Make waits for the Undo to save: the Project goes and the Idea is archived (review A1)", async () => {
  const { sam } = samAndJo();
  await threeIdeas(sam);
  fireEvent.click(screen.getByRole("button", { name: "Fix the gate" }));
  fireEvent.click(screen.getByRole("button", { name: "Make it a project" }));
  await screen.findByRole("heading", { name: "Fix the gate" });
  // The Undo is slow to reach the server.
  const { act: send } = sam.api;
  let arrive = () => {};
  const slow = new Promise<void>((settle) => (arrive = settle));
  vi.spyOn(sam.api, "act").mockImplementation(async (command) => {
    if (command.type === "takeBack") await slow;
    return send(command);
  });

  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
  tab("Ideas");
  fireEvent.click(await screen.findByRole("button", { name: "Fix the gate" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  await new Promise((settle) => setTimeout(settle, 20));
  arrive();

  // Both happen, in the order tapped: the Project is gone and the Idea archived (the Undo was refused, the Project kept).
  await vi.waitFor(() => expect(sam.stored().ideas.find((idea) => idea.text === "Fix the gate")?.state).toBe("archived"));
  expect(sam.stored().projects[0]?.removedAt).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("switching to the Projects tab reads the list again, as coming back to the app does", async () => {
  const { sam, jo } = samAndJo();
  show(sam);
  await screen.findByText(/Projects start as Ideas/);
  tab("Ideas");
  await pageBy(jo, "Christmas", []);

  act(() => tab("Projects"));

  expect(await screen.findByRole("button", { name: "Christmas" })).toBeDefined();
});

test("coming back to the app on the Ideas tab reads Ideas: one captured on Sam's other phone appears (review A5)", async () => {
  const { sam } = samAndJo();
  await threeIdeas(sam);
  await sam.api.act({ type: "captureIdea", id: freshId(), circleId: fakeHome.id, ideaId: freshId(), text: "Ring the vet" });

  act(() => void document.dispatchEvent(new Event("visibilitychange")));

  await vi.waitFor(() => expect(ideaRows()).toContain("Ring the vet"));
});

test("a Make that lands after Sam has started typing a new Idea leaves him there, with Open on the toast (review 4, Q3)", async () => {
  const { sam } = samAndJo();
  await threeIdeas(sam);
  const { act: send } = sam.api;
  let arrive = () => {};
  const slow = new Promise<void>((settle) => (arrive = settle));
  vi.spyOn(sam.api, "act").mockImplementation(async (command) => {
    if (command.type === "makeProject") await slow;
    return send(command);
  });
  fireEvent.click(screen.getByRole("button", { name: "Fix the gate" }));
  fireEvent.click(screen.getByRole("button", { name: "Make it a project" }));
  await screen.findByText("Making Fix the gate a project…");

  fireEvent.input(screen.getByLabelText("New idea"), { target: { value: "Ring the" } });
  arrive();

  await vi.waitFor(() => expect(screen.getByRole("status").textContent).toBe("Made Fix the gate a project.OpenUndo"));
  expect(selected()).toBe("Ideas");
  expect(screen.getByLabelText<HTMLInputElement>("New idea").value).toBe("Ring the");
  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Open" }));
  expect(selected()).toBe("Projects");
  expect(screen.getByRole("heading", { name: "Fix the gate" })).toBeDefined();
});

test("the Projects tab, tapped on a project page, goes back to the list, as ‹ Projects does (ui re-check 5, #2)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Gate", []);
  show(sam);
  fireEvent.click(await screen.findByRole("button", { name: "Gate" }));
  expect(await screen.findByRole("button", { name: "‹ Projects" })).toBeDefined();

  tab("Projects");

  expect(await screen.findByRole("list", { name: "Projects" })).toBeDefined();
  expect(screen.queryByRole("button", { name: "‹ Projects" })).toBeNull();
});
