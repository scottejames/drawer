import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { DrawerApi } from "../backend";
import { idFrom, newId, serverTime, type Command, type Idea, type IdeaId, type IdeaState, type PersonId } from "../domain";
import { fakeBackend, fakeHome } from "../fake-backend";
import { IdeasTab } from "./IdeasTab";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const sam = "01900000-0000-7000-8000-000000000002" as PersonId;

function idea(n: number, text: string, state: IdeaState = "unsorted"): Idea {
  const createdAt = Date.UTC(2026, 11, 14, 9, n);
  return {
    id: newId<IdeaId>(createdAt, new Uint8Array(10).fill(n)),
    circleId: fakeHome.id,
    createdBy: sam,
    createdAt: serverTime(createdAt),
    text,
    state,
  };
}

/** Sam, signed in to Home, with these Ideas on the server. Every command sent is recorded. */
function openIdeas(ideas: Idea[] = [], changes: Partial<DrawerApi> = {}) {
  const backend = fakeBackend({ signedInAs: "sam@example.com", ideas });
  const sent: Command[] = [];
  const api: DrawerApi = {
    ...backend.api,
    act: (command) => {
      sent.push(command);
      return backend.api.act(command);
    },
    ...changes,
  };
  render(<IdeasTab api={api} circleId={fakeHome.id} />);
  return { backend, sent };
}

const ideaBox = () => screen.getByLabelText("New idea") as HTMLInputElement;

function add(words: string) {
  fireEvent.change(ideaBox(), { target: { value: words } });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
}

const shownIdeas = () => within(screen.getByRole("list", { name: "Your ideas" })).getAllByRole("listitem").map((item) => item.textContent);

test("says it's loading, then lists your unsorted Ideas newest first, without deleted ones", async () => {
  openIdeas([idea(1, "repeat prescription"), idea(2, "fence blew down"), idea(3, "old one", "deleted")]);

  expect(screen.getByText("Loading your ideas…")).toBeDefined();
  expect(screen.queryByText("No ideas yet.")).toBeNull();

  await screen.findByRole("list", { name: "Your ideas" });
  expect(shownIdeas()).toEqual(["fence blew down", "repeat prescription"]);
  expect(screen.getByText("Only you can see your ideas.")).toBeDefined();
});

test("with no Ideas, says so once loaded", async () => {
  openIdeas();

  expect(await screen.findByText("No ideas yet.")).toBeDefined();
});

test("if the list can't load, says so plainly and Try again loads it", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com", ideas: [idea(1, "repeat prescription")] });
  backend.failNext(1);
  render(<IdeasTab api={backend.api} circleId={fakeHome.id} />);

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Couldn't load your ideas. Check your connection.Try again");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  expect(screen.getByText("Loading your ideas…")).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
  await screen.findByRole("list", { name: "Your ideas" });
  expect(shownIdeas()).toEqual(["repeat prescription"]);
});

test("someone no longer in the Circle is asked to get an invite", async () => {
  openIdeas([], { ideas: async () => ({ outcome: "refused", reason: "notFound" }) });

  expect(await screen.findByText("Ask someone for an invite.")).toBeDefined();
});

test("Add captures the words exactly as typed, at the top, and keeps the box ready for the next", async () => {
  const { backend, sent } = openIdeas([idea(1, "repeat prescription")]);
  await screen.findByRole("list", { name: "Your ideas" });

  fireEvent.change(ideaBox(), { target: { value: "  the fence blew down, get it replaced " } });
  // A tap on Add moves focus to the button in a real browser; jsdom doesn't, so do it here.
  screen.getByRole("button", { name: "Add" }).focus();
  fireEvent.click(screen.getByRole("button", { name: "Add" }));

  expect(shownIdeas()).toEqual(["  the fence blew down, get it replaced ", "repeat prescription"]);
  expect(ideaBox().value).toBe("");
  expect(document.activeElement).toBe(ideaBox());
  await vi.waitFor(() => expect(backend.stored().ideas).toHaveLength(2));
  const [capture] = sent;
  expect(capture).toMatchObject({ type: "captureIdea", circleId: fakeHome.id, text: "  the fence blew down, get it replaced " });
  expect(idFrom(capture?.id)).toBeDefined();
  expect(capture?.type === "captureIdea" && idFrom(capture.ideaId)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
});

test("blank words send nothing", async () => {
  const { sent } = openIdeas();
  await screen.findByText("No ideas yet.");

  add(" ​ ");

  expect(sent).toEqual([]);
  expect(screen.getByText("No ideas yet.")).toBeDefined();
});

test("words over 1,000 characters are kept in the box with a plain message, and not sent", async () => {
  const { sent } = openIdeas();
  await screen.findByText("No ideas yet.");

  add("a".repeat(1001));

  expect(screen.getByRole("alert")).toHaveProperty("textContent", "An idea can be up to 1,000 characters.");
  expect(ideaBox().value).toHaveLength(1001);
  expect(sent).toEqual([]);
});

test("two submits before React re-renders capture once", async () => {
  const { sent } = openIdeas();
  await screen.findByText("No ideas yet.");
  fireEvent.change(ideaBox(), { target: { value: "repeat prescription" } });

  const form = ideaBox().closest("form") as HTMLFormElement;
  fireEvent.submit(form);
  fireEvent.submit(form);

  await vi.waitFor(() => expect(sent).toHaveLength(1));
  expect(shownIdeas()).toEqual(["repeat prescription"]);
});

test("Delete takes the Idea out at once and offers Undo, which puts it back in its place", async () => {
  const prescription = idea(1, "repeat prescription");
  const { backend } = openIdeas([prescription, idea(2, "fence blew down")]);
  await screen.findByRole("list", { name: "Your ideas" });

  fireEvent.click(screen.getByRole("button", { name: "repeat prescription" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));

  expect(shownIdeas()).toEqual(["fence blew down"]);
  expect(screen.getByRole("status")).toHaveProperty("textContent", "Deleted.Undo");
  await vi.waitFor(() => expect(backend.stored().ideas.find((i) => i.id === prescription.id)?.state).toBe("deleted"));

  fireEvent.click(screen.getByRole("button", { name: "Undo" }));

  expect(shownIdeas()).toEqual(["fence blew down", "repeat prescription"]);
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  await vi.waitFor(() => expect(backend.stored().ideas.find((i) => i.id === prescription.id)?.state).toBe("unsorted"));
});

test("Undo straight away, before the Delete has saved, still lands after it", async () => {
  const fence = idea(1, "fence blew down");
  const { backend, sent } = openIdeas([fence]);
  await screen.findByRole("list", { name: "Your ideas" });

  fireEvent.click(screen.getByRole("button", { name: "fence blew down" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));

  await vi.waitFor(() => expect(sent.map((c) => c.type)).toEqual(["deleteIdea", "takeBack"]));
  await vi.waitFor(() => expect(backend.stored().ideas[0]?.state).toBe("unsorted"));
  expect(sent[1]).toMatchObject({ activityId: sent[0]?.id });
  expect(screen.queryByRole("alert")).toBeNull();
});

test("the Deleted toast goes after a few seconds", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  openIdeas([idea(1, "fence blew down")]);
  await screen.findByRole("list", { name: "Your ideas" });
  fireEvent.click(screen.getByRole("button", { name: "fence blew down" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));

  act(() => vi.advanceTimersByTime(6000));

  expect(screen.queryByRole("status")).toBeNull();
});

test("a save that fails stays on screen and says so; Try again resends the same command once", async () => {
  const { backend, sent } = openIdeas();
  await screen.findByText("No ideas yet.");
  backend.failNext(1);

  add("repeat prescription");

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Not saved yet. Check your connection.Try again");
  expect(shownIdeas()).toEqual(["repeat prescription"]);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  await vi.waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
  expect(backend.stored().ideas).toHaveLength(1);
});

test("a refused capture puts the words back in the box, with a plain reason", async () => {
  openIdeas([], { act: async () => ({ outcome: "refused", reason: "invalid" }) });
  await screen.findByText("No ideas yet.");

  add("repeat prescription");

  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "That didn't save. Check your phone's date and time are right, then try again.",
  );
  await screen.findByText("No ideas yet.");
  expect(ideaBox().value).toBe("repeat prescription");
});

test("a refused Delete shows the list as the server has it", async () => {
  const fence = idea(1, "fence blew down");
  openIdeas([fence], { act: async () => ({ outcome: "refused", reason: "changedSince" }) });
  await screen.findByRole("list", { name: "Your ideas" });

  fireEvent.click(screen.getByRole("button", { name: "fence blew down" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "This has changed since, so nothing was changed.");
  await vi.waitFor(() => expect(shownIdeas()).toEqual(["fence blew down"]));
});
