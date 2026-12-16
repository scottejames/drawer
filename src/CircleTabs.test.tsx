import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { IdeaId } from "./domain";
import { fakeHome, type FakeBackend } from "./fake-backend";
import { freshId } from "./fresh-id";
import { pageBy, samAndJo, showTab } from "./projects/test-support";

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

test("an Idea's choices are exactly Make it a project and Delete", async () => {
  const { sam } = samAndJo();
  await threeIdeas(sam);

  fireEvent.click(screen.getByRole("button", { name: "Fix the gate" }));

  const choices = screen.getByRole("button", { name: "Fix the gate", expanded: true }).nextElementSibling as HTMLElement;
  expect(within(choices).getAllByRole("button").map((choice) => choice.textContent)).toEqual(["Make it a project", "Delete"]);
});

test("Make it a project: the Idea's words become the title, it leaves Ideas, and Sam lands on the empty page with the add box open", async () => {
  const { sam } = samAndJo();
  await threeIdeas(sam);

  fireEvent.click(screen.getByRole("button", { name: "Fix the gate" }));
  fireEvent.click(screen.getByRole("button", { name: "Make it a project" }));

  expect(selected()).toBe("Projects");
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

  expect(selected()).toBe("Ideas");
  expect(ideaRows()).toEqual(["Book the van", "Fix the gate", "Winter tyres"]);
  await vi.waitFor(() => expect(sam.stored().projects[0]?.removedAt).toBeDefined());
  expect(sam.stored().ideas.find((idea) => idea.text === "Fix the gate")?.state).toBe("unsorted");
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

test("an Idea deleted on Sam's other phone can't be made a project: it says so, and nothing is made", async () => {
  const { sam } = samAndJo();
  await threeIdeas(sam);
  const gate = sam.stored().ideas.find((idea) => idea.text === "Fix the gate");
  expect(await sam.api.act({ type: "deleteIdea", id: freshId(), circleId: fakeHome.id, ideaId: gate?.id as IdeaId })).toEqual({ outcome: "accepted" });

  fireEvent.click(screen.getByRole("button", { name: "Fix the gate" }));
  fireEvent.click(screen.getByRole("button", { name: "Make it a project" }));

  expect(await screen.findByText("You've changed this since, on another device, so nothing was changed.")).toBeDefined();
  expect(sam.stored().projects).toEqual([]);
  // Back on the list, which has nothing in it.
  fireEvent.click(screen.getByRole("button", { name: "‹ Projects" }));
  expect(await screen.findByText(/Projects start as Ideas/)).toBeDefined();
  // Ideas, shown again, is read again: the Idea is in the Deleted row, as the other phone left it.
  tab("Ideas");
  await vi.waitFor(() => expect(ideaRows()).toEqual(["Book the van", "Winter tyres"]));
  expect(screen.getByRole("button", { name: "Deleted" })).toBeDefined();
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
