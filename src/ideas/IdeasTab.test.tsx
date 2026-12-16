import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { DrawerApi } from "../backend";
import { idFrom, newId, serverTime, type Activity, type ActivityId, type Command, type Idea, type IdeaId, type IdeaState, type PersonId } from "../domain";
import { fakeBackend, fakeHome } from "../fake-backend";
import { IdeasTab } from "./IdeasTab";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const sam = "01900000-0000-7000-8000-000000000002" as PersonId;
/** The tab on its own, with no Projects tab beside it. */
const alone = { onUnsaved: () => {}, making: new Set<IdeaId>(), onMake: () => {}, readAgain: 0, settled: () => Promise.resolve() };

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

/** Sam, signed in to Home, with these Ideas on the server (and the Archives of archived ones). Every command sent is recorded. */
function openIdeas(ideas: Idea[] = [], changes: Partial<DrawerApi> = {}) {
  const backend = fakeBackend({ signedInAs: "sam@example.com", ideas, activity: ideas.flatMap(archivingOf) });
  const sent: Command[] = [];
  const api: DrawerApi = {
    ...backend.api,
    act: (command) => {
      sent.push(command);
      return backend.api.act(command);
    },
    ...changes,
  };
  render(<IdeasTab api={api} circleId={fakeHome.id} {...alone} />);
  return { backend, sent };
}

const ideaBox = () => screen.getByLabelText("New idea") as HTMLInputElement;

function add(words: string) {
  fireEvent.change(ideaBox(), { target: { value: words } });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
}

const shownIdeas = () => within(screen.getByRole("list", { name: "Your ideas" })).getAllByRole("listitem").map((item) => item.textContent);

test("says it's loading, then lists your unsorted Ideas newest first, with archived ones folded away", async () => {
  openIdeas([idea(1, "repeat prescription"), idea(2, "fence blew down"), idea(3, "old one", "archived")]);

  expect(screen.getByText("Loading your ideas…")).toBeDefined();
  expect(screen.queryByText("No ideas yet.")).toBeNull();

  await screen.findByRole("list", { name: "Your ideas" });
  expect(shownIdeas()).toEqual(["fence blew down", "repeat prescription"]);
  expect(screen.getByText("Only you can see your ideas.")).toBeDefined();
  expect(screen.getByRole("button", { name: "Archived (1)", expanded: false })).toBeDefined();
  expect(screen.queryByText("old one")).toBeNull();
});

test("with no Ideas, says so once loaded", async () => {
  openIdeas();

  expect(await screen.findByText("No ideas yet.")).toBeDefined();
});

test("if the list can't load, says so plainly and Try again loads it", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com", ideas: [idea(1, "repeat prescription")] });
  backend.failNext(1);
  render(<IdeasTab api={backend.api} circleId={fakeHome.id} {...alone} />);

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

test("Archive takes the Idea out at once and offers Undo, which puts it back in its place", async () => {
  const prescription = idea(1, "repeat prescription");
  const { backend } = openIdeas([prescription, idea(2, "fence blew down")]);
  await screen.findByRole("list", { name: "Your ideas" });

  fireEvent.click(screen.getByRole("button", { name: "repeat prescription" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));

  expect(shownIdeas()).toEqual(["fence blew down"]);
  expect(screen.getByRole("status")).toHaveProperty("textContent", "Archived repeat prescription.Undo");
  await vi.waitFor(() => expect(backend.stored().ideas.find((i) => i.id === prescription.id)?.state).toBe("archived"));

  fireEvent.click(screen.getByRole("button", { name: "Undo" }));

  expect(shownIdeas()).toEqual(["fence blew down", "repeat prescription"]);
  expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  await vi.waitFor(() => expect(backend.stored().ideas.find((i) => i.id === prescription.id)?.state).toBe("unsorted"));
});

test("Undo straight away, before the Archive has saved, still lands after it", async () => {
  const fence = idea(1, "fence blew down");
  const { backend, sent } = openIdeas([fence]);
  await screen.findByRole("list", { name: "Your ideas" });

  fireEvent.click(screen.getByRole("button", { name: "fence blew down" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));

  await vi.waitFor(() => expect(sent.map((c) => c.type)).toEqual(["archiveIdea", "takeBack"]));
  await vi.waitFor(() => expect(backend.stored().ideas[0]?.state).toBe("unsorted"));
  expect(sent[1]).toMatchObject({ activityId: sent[0]?.id });
  expect(screen.queryByRole("alert")).toBeNull();
});

test("the Archived toast goes after a few seconds", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  openIdeas([idea(1, "fence blew down")]);
  await screen.findByRole("list", { name: "Your ideas" });
  fireEvent.click(screen.getByRole("button", { name: "fence blew down" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));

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
  expect(screen.getByRole("button", { name: "Add" })).toHaveProperty("disabled", false);
});

test("Add is off while the box has no words, as in a page's add box (household check 7)", async () => {
  openIdeas([]);
  await screen.findByText("No ideas yet.");
  const addButton = () => screen.getByRole("button", { name: "Add" });
  expect(addButton()).toHaveProperty("disabled", true);
  fireEvent.change(ideaBox(), { target: { value: "   " } });
  expect(addButton()).toHaveProperty("disabled", true);
  fireEvent.change(ideaBox(), { target: { value: "repeat prescription" } });
  expect(addButton()).toHaveProperty("disabled", false);
  fireEvent.click(addButton());
  expect(addButton()).toHaveProperty("disabled", true);
});

test("a refused Archive shows the list as the server has it", async () => {
  const fence = idea(1, "fence blew down");
  openIdeas([fence], { act: async () => ({ outcome: "refused", reason: "changedSince" }) });
  await screen.findByRole("list", { name: "Your ideas" });

  fireEvent.click(screen.getByRole("button", { name: "fence blew down" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "This has changed since, so nothing was changed.");
  await vi.waitFor(() => expect(shownIdeas()).toEqual(["fence blew down"]));
});

/** A promise the test opens when it chooses, to hold an answer back. */
function gate() {
  let open = () => {};
  const opened = new Promise<void>((settle) => (open = settle));
  return { opened, open: () => open() };
}

const ago = (n: number) => idea(n, "fence blew down");

test("Try again more than 10 minutes later says the save waited too long, not that the clock is wrong", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const { backend } = openIdeas();
  await screen.findByText("No ideas yet.");
  backend.failNext(1);
  add("repeat prescription");
  await screen.findByRole("alert");

  vi.setSystemTime(Date.now() + 11 * 60_000);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  expect(await screen.findByText("That waited too long to save, so it didn't. Try it again.")).toBeDefined();
  expect(ideaBox().value).toBe("repeat prescription");
  expect(backend.stored().ideas).toEqual([]);
});

test("a refused change reloads only once the changes queued behind it are saved, so none vanish", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com", ideas: [ago(1)] });
  const deleteAnswered = gate();
  const captureAnswered = gate();
  const api: DrawerApi = {
    ...backend.api,
    act: async (command) => {
      await (command.type === "archiveIdea" ? deleteAnswered : captureAnswered).opened;
      return command.type === "archiveIdea" ? { outcome: "refused", reason: "changedSince" } : backend.api.act(command);
    },
  };
  render(<IdeasTab api={api} circleId={fakeHome.id} {...alone} />);
  await screen.findByRole("list", { name: "Your ideas" });
  fireEvent.click(screen.getByRole("button", { name: "fence blew down" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  add("call the council");

  deleteAnswered.open();
  await screen.findByRole("alert");
  await new Promise((settle) => setTimeout(settle, 20));
  expect(shownIdeas()).toContain("call the council");

  captureAnswered.open();
  await vi.waitFor(() => expect(shownIdeas()).toEqual(["call the council", "fence blew down"]));
});

test("a change made while the list reloads isn't undone by that reload", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com", ideas: [ago(1)] });
  const reloadAnswered = gate();
  let reloads = 0;
  const api: DrawerApi = {
    ...backend.api,
    ideas: async (circleId) => {
      const answer = await backend.api.ideas(circleId);
      if (reloads++ === 1) await reloadAnswered.opened;
      return answer;
    },
    act: async (command) => (command.type === "archiveIdea" ? { outcome: "refused", reason: "changedSince" } : backend.api.act(command)),
  };
  render(<IdeasTab api={api} circleId={fakeHome.id} {...alone} />);
  await screen.findByRole("list", { name: "Your ideas" });
  fireEvent.click(screen.getByRole("button", { name: "fence blew down" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  await screen.findByRole("alert");
  add("call the council");
  await vi.waitFor(() => expect(backend.stored().ideas).toHaveLength(2));

  reloadAnswered.open();

  await new Promise((settle) => setTimeout(settle, 20));
  expect(shownIdeas()).toEqual(["call the council", "fence blew down"]);
});

test("a refused Archive takes its toast away, and the Idea can be archived again", async () => {
  const refuse = vi.fn(async () => ({ outcome: "refused", reason: "changedSince" }) as const);
  openIdeas([ago(1)], { act: refuse });
  await screen.findByRole("list", { name: "Your ideas" });

  fireEvent.click(screen.getByRole("button", { name: "fence blew down" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));

  await screen.findByRole("alert");
  expect(screen.queryByRole("status")).toBeNull();
  await vi.waitFor(() => expect(shownIdeas()).toEqual(["fence blew down"]));
  fireEvent.click(screen.getByRole("button", { name: "fence blew down" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  await vi.waitFor(() => expect(refuse).toHaveBeenCalledTimes(2));
});

test("two taps on Archive, or on Undo, before React re-renders send one command each", async () => {
  const { sent } = openIdeas([ago(1)]);
  await screen.findByRole("list", { name: "Your ideas" });
  fireEvent.click(screen.getByRole("button", { name: "fence blew down" }));

  const archiveButton = screen.getByRole("button", { name: "Archive" });
  act(() => {
    archiveButton.click();
    archiveButton.click();
  });
  const undo = screen.getByRole("button", { name: "Undo" });
  act(() => {
    undo.click();
    undo.click();
  });

  await vi.waitFor(() => expect(sent.map((command) => command.type)).toEqual(["archiveIdea", "takeBack"]));
  await new Promise((settle) => setTimeout(settle, 20));
  expect(sent).toHaveLength(2);
  expect(shownIdeas()).toEqual(["fence blew down"]);
});

test("an Idea archived, brought back and archived again is archived again", async () => {
  const { backend } = openIdeas([ago(1)]);
  await screen.findByRole("list", { name: "Your ideas" });
  fireEvent.click(screen.getByRole("button", { name: "fence blew down" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  await vi.waitFor(() => expect(backend.stored().ideas[0]?.state).toBe("archived"));
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  await vi.waitFor(() => expect(backend.stored().ideas[0]?.state).toBe("unsorted"));

  fireEvent.click(screen.getByRole("button", { name: "fence blew down" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));

  await screen.findByText("No ideas yet.");
  await vi.waitFor(() => expect(backend.stored().ideas[0]?.state).toBe("archived"));
});

/** An Idea its author archived with the Archive `n`, which the Archived row can take back. */
function archivedIdea(n: number, text: string): Idea {
  const archivedIn = newId<ActivityId>(Date.UTC(2026, 11, 14, 10, n), new Uint8Array(10).fill(n));
  return { ...idea(n, text, "archived"), archivedIn };
}

function archivingOf({ id, circleId, createdBy, archivedIn }: Idea): Activity[] {
  if (archivedIn === undefined) return [];
  const at = serverTime(Date.UTC(2026, 11, 14, 10));
  const after = { state: "archived" as const, archivedIn };
  return [{ id: archivedIn, circleId, by: createdBy, at, verb: "idea.archived", ideaId: id, before: { state: "unsorted" }, after }];
}

const archivedRow = () => within(screen.getByRole("list", { name: "Archived ideas" }));

test("the Archived row lists your archived Ideas, and Bring back there takes that Archive back under a new id", async () => {
  const prescription = archivedIdea(1, "repeat prescription");
  const { backend, sent } = openIdeas([prescription, archivedIdea(2, "fence blew down"), idea(3, "call the council")]);
  await screen.findByRole("list", { name: "Your ideas" });

  fireEvent.click(screen.getByRole("button", { name: /^Archived \(/, expanded: false }));
  expect(archivedRow().getAllByRole("listitem").map((item) => item.textContent)).toEqual([
    "fence blew downBring back",
    "repeat prescriptionBring back",
  ]);
  fireEvent.click(archivedRow().getAllByRole("button", { name: "Bring back" })[1] as HTMLElement);

  expect(shownIdeas()).toEqual(["call the council", "repeat prescription"]);
  expect(screen.getByRole("status").textContent).toBe("Brought back repeat prescription.Undo");
  await vi.waitFor(() => expect(backend.stored().ideas.find((i) => i.id === prescription.id)?.state).toBe("unsorted"));
  expect(sent[0]).toMatchObject({ type: "takeBack", activityId: prescription.archivedIn });
  expect(sent[0]?.id).not.toBe(prescription.archivedIn);
  expect(backend.stored().ideas.find((i) => i.id === prescription.id)).not.toHaveProperty("archivedIn");

  // Its Undo archives it again, as a Project's Bring back does (ui test 4, #3).
  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
  expect(screen.getByRole("status").textContent).toBe("Archived repeat prescription.Undo");
  await vi.waitFor(() => expect(backend.stored().ideas.find((i) => i.id === prescription.id)?.state).toBe("archived"));
  expect(shownIdeas()).toEqual(["call the council"]);
});

test("with nothing archived there's no Archived row", async () => {
  openIdeas([idea(1, "repeat prescription")]);
  await screen.findByRole("list", { name: "Your ideas" });

  expect(screen.queryByRole("button", { name: /^Archived \(/ })).toBeNull();
});

test("a second Archive doesn't lose the first one's way back: both are in the Archived row", async () => {
  const { backend } = openIdeas([idea(1, "repeat prescription"), idea(2, "fence blew down")]);
  await screen.findByRole("list", { name: "Your ideas" });
  for (const text of ["fence blew down", "repeat prescription"]) {
    fireEvent.click(screen.getByRole("button", { name: text }));
    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  }
  await vi.waitFor(() => expect(backend.stored().ideas.every((i) => i.state === "archived")).toBe(true));

  fireEvent.click(screen.getByRole("button", { name: /^Archived \(/ }));
  fireEvent.click(archivedRow().getAllByRole("button", { name: "Bring back" })[0] as HTMLElement);

  expect(shownIdeas()).toEqual(["fence blew down"]);
  await vi.waitFor(() => expect(backend.stored().ideas.find((i) => i.text === "fence blew down")?.state).toBe("unsorted"));
});

test("when several saves waited too long, every one's words come back, each with Add again", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const { backend } = openIdeas();
  await screen.findByText("No ideas yet.");
  backend.failNext(1);
  add("repeat prescription");
  add("call the council");
  await screen.findByText(/Not saved yet/);

  vi.setSystemTime(Date.now() + 11 * 60_000);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  await vi.waitFor(() => expect(screen.getByRole("list", { name: "Not saved" })).toBeDefined());
  expect(screen.getByRole("heading", { name: "Not saved" })).toBeDefined();
  expect(ideaBox().value).toBe("repeat prescription");
  const notSaved = within(screen.getByRole("list", { name: "Not saved" }));
  expect(notSaved.getByRole("listitem").textContent).toBe("call the councilAdd again");
  // It changes something, so it's an outlined button (Scott, 16 Dec).
  expect(notSaved.getByRole("button", { name: "Add again" }).className).toBe("btn btn-secondary btn-compact");
  fireEvent.click(notSaved.getByRole("button", { name: "Add again" }));

  await vi.waitFor(() => expect(backend.stored().ideas.map((i) => i.text)).toEqual(["call the council"]));
  expect(screen.queryByRole("list", { name: "Not saved" })).toBeNull();
});

test("a refused Archive's toast goes at once, even while saves queued behind it are still failing", async () => {
  const deleteAnswered = gate();
  openIdeas([ago(1)], {
    act: async (command) => {
      if (command.type !== "archiveIdea") return { outcome: "failed" };
      await deleteAnswered.opened;
      return { outcome: "refused", reason: "changedSince" };
    },
  });
  await screen.findByRole("list", { name: "Your ideas" });
  fireEvent.click(screen.getByRole("button", { name: "fence blew down" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  add("call the council");

  deleteAnswered.open();

  await screen.findByText(/Not saved yet/);
  await vi.waitFor(() => expect(screen.queryByRole("status")).toBeNull());
});

test("a refused capture leaves the list at once, even while a save behind it is failing, so it never shows twice", async () => {
  const firstAnswered = gate();
  let calls = 0;
  openIdeas([], {
    act: async () => {
      if (++calls > 1) return { outcome: "failed" };
      await firstAnswered.opened;
      return { outcome: "refused", reason: "invalid" };
    },
  });
  await screen.findByText("No ideas yet.");
  add("repeat prescription");
  add("call the council");

  firstAnswered.open();

  await vi.waitFor(() => expect(ideaBox().value).toBe("repeat prescription"));
  expect(shownIdeas()).toEqual(["call the council"]);
});

test("two taps on Add again before React re-renders add the words once", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const { backend, sent } = openIdeas();
  await screen.findByText("No ideas yet.");
  backend.failNext(1);
  add("repeat prescription");
  add("call the council");
  await screen.findByText(/Not saved yet/);
  vi.setSystemTime(Date.now() + 11 * 60_000);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  const addAgain = await screen.findByRole("button", { name: "Add again" });
  const sentBefore = sent.length;

  act(() => {
    addAgain.click();
    addAgain.click();
  });

  await vi.waitFor(() => expect(backend.stored().ideas).toHaveLength(1));
  await new Promise((settle) => setTimeout(settle, 20));
  expect(sent.length - sentBefore).toBe(1);
});

test("a refused Archive leaves no Undo for it in the Archived row, even while a save behind it is failing", async () => {
  const deleteAnswered = gate();
  openIdeas([ago(1)], {
    act: async (command) => {
      if (command.type !== "archiveIdea") return { outcome: "failed" };
      await deleteAnswered.opened;
      return { outcome: "refused", reason: "changedSince" };
    },
  });
  await screen.findByRole("list", { name: "Your ideas" });
  fireEvent.click(screen.getByRole("button", { name: "fence blew down" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  add("call the council");

  deleteAnswered.open();
  await screen.findByText(/Not saved yet/);
  fireEvent.click(screen.getByRole("button", { name: /^Archived \(/ }));

  expect(archivedRow().getAllByRole("listitem").map((item) => item.textContent)).toEqual(["fence blew down"]);
});
