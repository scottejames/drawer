import { act as reactAct, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { ActAnswer } from "../backend";
import { pasteLimit, type Command, type LineId } from "../domain";
import { freshId } from "../fresh-id";
import { fakeHome } from "../fake-backend";
import { open, pageBy, samAndJo } from "./test-support";

afterEach(() => (cleanup(), vi.restoreAllMocks()));

const box = () => screen.getByLabelText<HTMLInputElement>("Add a line");
const label = () => screen.getByRole("button", { name: /· make it/ });
const lines = () => within(screen.getByRole("list", { name: "Lines" })).getAllByRole("listitem").map((item) => item.textContent);
function type(words: string) {
  fireEvent.change(box(), { target: { value: words } });
}
const add = () => fireEvent.click(screen.getByRole("button", { name: "Add" }));
/** Long enough after an add that Enter on the empty box is a gap, not the key pressed again: the clock moves on. */
const later = () => vi.spyOn(Date, "now").mockReturnValue(Date.now() + 400);
const storedWords = (backend: ReturnType<typeof samAndJo>["sam"]) => backend.stored().lines.map((line) => line.words);

test("a line with no marker is like the line above where it lands; a tap on the label is for that line only", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Winter tyres", [["Garage", "heading"], ["Kwik Fit is cheapest", "plain"], ["Tyres", "heading"], ["Get tyre 1", "tick"]]);
  await open(sam, "Winter tyres");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  // At the end: the line above is a Tick.
  fireEvent.change(screen.getByLabelText("Where"), { target: { value: "end" } });

  type("Pressure 32 psi");
  expect(label().textContent).toBe("Tick (like the line above) · make it Plain");
  fireEvent.click(label());
  expect(label().textContent).toBe("Plain · make it a Tick");
  add();
  // The tap was for that line only: this one follows the line above, now Plain.
  type("Locking nut");
  expect(label().textContent).toBe("Plain · make it a Tick");
  type("-- Locking nut");
  expect(label().textContent).toBe("Tick · make it Plain");
  add();
  type("Spare wheel");
  expect(label().textContent).toBe("Tick (like the line above) · make it Plain");
  add();
  await vi.waitFor(() => expect(lines().slice(2, 7)).toEqual(["Tyres", "Get tyre 1", "Pressure 32 psi", "Locking nut", "Spare wheel"]));
  await vi.waitFor(() => expect(sam.stored().lines.filter((line) => line.kind === "tick").map((line) => line.words)).toEqual(["Get tyre 1", "Locking nut", "Spare wheel"]));

  fireEvent.change(screen.getByLabelText("Where"), { target: { value: "top" } });
  type("Ring Smiths Garage");
  expect(label().textContent).toBe("Plain · make it a Tick");
});

test("a list: '- ' once, then lines like it; Enter on the empty box adds a blank line, which ends the list", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Shopping", []);
  await open(sam, "Shopping");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));

  type("- milk");
  expect(label().textContent).toBe("List item · make it a Tick");
  add();
  expect(box().value).toBe("");
  type("eggs");
  expect(label().textContent).toBe("List item (like the line above) · make it a Tick");
  add();
  expect(screen.getByRole("button", { name: "Blank line" }).textContent).toBe("Blank line");
  later();
  fireEvent.keyDown(box(), { key: "Enter" });
  type("Shop shuts at 6");
  expect(label().textContent).toBe("Plain · make it a Tick");
  add();

  await vi.waitFor(() => expect(lines()).toEqual(["• milk", "• eggs", "", "Shop shuts at 6", expect.stringContaining("Add")]));
  // Shown as a small gap, which can be opened like any line, to type into or drop.
  fireEvent.click(screen.getByRole("button", { name: "A blank line" }));
  expect(screen.getByLabelText<HTMLInputElement>("Words").value).toBe("");
  await vi.waitFor(() => expect(sam.stored().lines.map(({ kind, words, listItem }) => [kind, words, listItem])).toEqual([["plain", "milk", true], ["plain", "eggs", true], ["plain", "", undefined], ["plain", "Shop shuts at 6", undefined]]));
});

test("a second heading, under a first and after a tap on the label, is saved as a heading, with no word limit (Scott, 16 Dec)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Write the drawer", []);
  await open(sam, "Write the drawer");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  for (const words of ["Overview:", "A family app", "-- Write the spec"]) {
    type(words);
    add();
  }
  type("Check the glossary");
  fireEvent.click(label());
  add();
  type("Another heading here:");
  expect(screen.getByRole("button", { name: /^Heading/u })).toBeDefined();
  add();
  type("These are key features:");
  add();
  await vi.waitFor(() =>
    expect(sam.stored().lines.map(({ kind, words }) => [kind, words])).toEqual([
      ["heading", "Overview"],
      ["plain", "A family app"],
      ["tick", "Write the spec"],
      ["plain", "Check the glossary"],
      ["heading", "Another heading here"],
      ["heading", "These are key features"],
    ]),
  );
});

test("the box follows what you add: it sits under the new line, with the focus; a heading goes there too, and the next line under it", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Winter tyres", [["Intro", "plain"], ["Tyres", "heading"], ["Nut", "plain"], ["Garage", "heading"], ["Ring", "tick"]]);
  await open(sam, "Winter tyres");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  fireEvent.change(screen.getByLabelText("Where"), { target: { value: "top" } });

  type("First things");
  add();
  await vi.waitFor(() => expect(lines()[0]).toBe("First things"));
  expect(lines()[1]).toContain("Add");
  expect(document.activeElement).toBe(box());

  type("Spare wheel:");
  expect(screen.getByRole("button", { name: /^Heading/u })).toBeDefined();
  add();
  type("Jack");
  add();
  // Review 4, Q1: a heading went to the end of the page, and the page jumped there.
  await vi.waitFor(() => expect(lines().filter((line) => !line?.includes("Add"))).toEqual(["First things", "Spare wheel", "Jack", "Intro", "Tyres", "Nut", "Garage", "Ring"]));
  expect(screen.getByLabelText<HTMLSelectElement>("Where").selectedOptions[0]?.textContent).toBe('After "Jack"');
});

test("a paste of 11 lines adds each read as typing would, a blank line kept, in order, in one command; Undo takes it all back in one step, and Redo puts it all back (Scott, 16 Dec)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Packing", [["Already here", "plain"]]);
  const sent: Command[] = [];
  const act = sam.api.act;
  sam.api.act = (command) => (sent.push(command), act(command));
  await open(sam, "Packing");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  const pasted = ["Call the vet", "- passports", "", "Book a van:", ...[5, 6, 7, 8, 9, 10, 11].map((n) => `Thing ${n}`)].join("\n");

  fireEvent.paste(box(), { clipboardData: { getData: () => pasted } });

  // Shown with their labels first (ui check, 16 Dec): nothing is added until Sam says so.
  const preview = within(screen.getByRole("list", { name: "Pasted lines" }));
  expect(preview.getAllByRole("listitem").slice(0, 5).map((item) => item.textContent)).toEqual(["Call the vetPlain · make it a Tick", "• passportsList item · make it a Tick", "Blank line", "Book a vanHeading · make it Plain", "Thing 5Plain · make it a Tick"]);
  expect(sam.stored().lines).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Add 11 lines" }));

  expect(screen.queryByRole("list", { name: "Pasted lines" })).toBeNull();
  expect(screen.getByRole("status").textContent).toBe("Added 11 lines at the top.Undo");
  const expected = ["Call the vet", "passports", "", "Book a van", ...[5, 6, 7, 8, 9, 10, 11].map((n) => `Thing ${n}`), "Already here"];
  const live = () => sam.stored().lines.filter((line) => line.removedAt === undefined).toSorted((a, b) => (a.position < b.position ? -1 : 1)).map((line) => line.words);
  await vi.waitFor(() => expect(live()).toEqual(expected));
  expect(sent.map((command) => command.type)).toEqual(["addLines"]);
  expect(sam.stored().lines.filter((line) => line.kind !== "plain").map((line) => line.words)).toEqual(["Book a van"]);
  expect(sam.stored().lines.find((line) => line.words === "passports")?.listItem).toBe(true);

  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
  await vi.waitFor(() => expect(live()).toEqual(["Already here"]));
  fireEvent.click(await within(screen.getByRole("status")).findByRole("button", { name: "Redo" }));
  await vi.waitFor(() => expect(live()).toEqual(expected));
  expect(sent.map((command) => command.type)).toEqual(["addLines", "takeBack", "takeBack"]);
});

test("a slow paste: all 10 show at once, each saying Not saved yet until the paste's one answer comes", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Packing", []);
  let answer = () => {};
  const send = sam.api.act;
  sam.api.act = (command) => new Promise<void>((answered) => (answer = answered)).then(() => send(command));
  await open(sam, "Packing");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  const pasted = Array.from({ length: 10 }, (_, n) => `Thing ${n + 1}`);

  fireEvent.paste(box(), { clipboardData: { getData: () => pasted.join("\n") } });
  fireEvent.click(screen.getByRole("button", { name: "Add 10 lines" }));

  const marked = () => lines().filter((line) => line?.startsWith("Thing")).map((line) => line?.endsWith("Not saved yet"));
  expect(marked()).toEqual(pasted.map(() => true));
  answer();
  await vi.waitFor(() => expect(marked()).toEqual(pasted.map(() => false)));
});

test(`a paste of more than ${pasteLimit} lines says so and can't be added; ${pasteLimit} can`, async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Packing", []);
  await open(sam, "Packing");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  const pasteOf = (count: number) => fireEvent.paste(box(), { clipboardData: { getData: () => Array.from({ length: count }, (_, n) => `Thing ${n + 1}`).join("\n") } });

  pasteOf(pasteLimit + 13);
  expect(screen.getByRole("alert").textContent).toBe(`That's ${pasteLimit + 13} lines: a paste can add up to ${pasteLimit} at a time.`);
  expect(screen.getByRole("button", { name: `Add ${pasteLimit + 13} lines` })).toHaveProperty("disabled", true);
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

  pasteOf(pasteLimit);
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: `Add ${pasteLimit} lines` }));
  await vi.waitFor(() => expect(sam.stored().lines).toHaveLength(pasteLimit));
});

test("a paste of one line says so in the singular", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Packing", []);
  await open(sam, "Packing");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));

  fireEvent.paste(box(), { clipboardData: { getData: () => "Tent\n" } });
  fireEvent.click(screen.getByRole("button", { name: "Add 1 line" }));

  expect(screen.getByRole("status").textContent).toBe("Added 1 line at the top.Undo");
});

test("a pasted bare link gets its title once the paste is saved, as a typed one does", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Camping", []);
  await open(sam, "Camping");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));

  fireEvent.paste(box(), { clipboardData: { getData: () => "Tent\nhttps://www.eastwickfarm.example.com/camping" } });
  fireEvent.click(screen.getByRole("button", { name: "Add 2 lines" }));

  expect(await screen.findByRole("link", { name: "Title of eastwickfarm.example.com" })).toBeDefined();
});

test("Jo drops one line of Sam's paste: his Undo says so, and takes none of it back", async () => {
  const { sam, jo } = samAndJo();
  const { projectId } = await pageBy(sam, "Packing", []);
  await open(sam, "Packing");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  fireEvent.paste(box(), { clipboardData: { getData: () => "Tent\nPegs\nMallet" } });
  fireEvent.click(screen.getByRole("button", { name: "Add 3 lines" }));
  await vi.waitFor(() => expect(storedWords(sam)).toEqual(["Tent", "Pegs", "Mallet"]));
  const pegs = sam.stored().lines.find((line) => line.words === "Pegs");
  expect(await jo.api.act({ type: "dropLine", id: freshId(), circleId: fakeHome.id, projectId, lineId: pegs?.id as LineId })).toEqual({ outcome: "accepted" });

  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Jo has dropped this line since, so nothing was changed.");
  expect(sam.stored().lines.filter((line) => line.removedAt !== undefined)).toEqual([]);
});

describe("a paste that doesn't save leaves none of it saved, and one message (Scott, 16 Dec)", () => {
  /** Sam pastes three lines on a page Jo can read; the paste's first send fails as `fails` says. */
  async function pasteFailing(fails: (send: () => Promise<ActAnswer>) => Promise<ActAnswer>, beforeAdd = () => {}) {
    const { sam, jo } = samAndJo();
    const { projectId } = await pageBy(sam, "Packing", [["Already here", "plain"]]);
    const send = sam.api.act;
    let first = true;
    sam.api.act = (command) => {
      if (command.type !== "addLines" || !first) return send(command);
      first = false;
      return fails(() => send(command));
    };
    await open(sam, "Packing");
    fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
    fireEvent.paste(box(), { clipboardData: { getData: () => "Tent\nPegs\nMallet" } });
    beforeAdd();
    fireEvent.click(screen.getByRole("button", { name: "Add 3 lines" }));
    const josPage = async () => {
      const page = await jo.api.project(fakeHome.id, projectId);
      return page.outcome === "found" ? page.lines.map((line) => line.words) : [];
    };
    return { sam, josPage };
  }
  const tryAgainSavesItAll = async ({ sam, josPage }: Awaited<ReturnType<typeof pasteFailing>>) => {
    expect(screen.getAllByRole("alert").map((alert) => alert.textContent)).toEqual(["Not saved yet. Check your connection.Try again"]);
    expect(lines().filter((line) => line?.endsWith("Not saved yet"))).toHaveLength(3);
    expect(await josPage()).toEqual(["Already here"]);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await vi.waitFor(() => expect(storedWords(sam)).toEqual(["Already here", "Tent", "Pegs", "Mallet"]));
    expect(await josPage()).toEqual(["Tent", "Pegs", "Mallet", "Already here"]);
  };

  test("the send throws: Not saved yet on every line, nothing on Jo's page, and Try again saves it all at once", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const pasting = await pasteFailing(() => Promise.reject(new Error("Network error")));
    await screen.findByRole("button", { name: "Try again" });
    await tryAgainSavesItAll(pasting);
  });

  test("no answer in 10 s: the same", async () => {
    let pasting: Awaited<ReturnType<typeof pasteFailing>>;
    try {
      pasting = await pasteFailing(() => new Promise<never>(() => {}), () => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
      await reactAct(async () => void vi.advanceTimersByTime(9_999));
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
      await reactAct(async () => void vi.advanceTimersByTime(1));
    } finally {
      vi.useRealTimers();
    }
    await tryAgainSavesItAll(pasting);
  });

  test.each([
    ["throws", () => Promise.reject(new Error("Network error"))],
    ["never answers", () => new Promise<never>(() => {})],
  ])("saved, but the answer is lost (the send %s after the write): Jo sees all of it, and Try again leaves it once, with one action", async (_what, lost) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    let pasting: Awaited<ReturnType<typeof pasteFailing>>;
    try {
      pasting = await pasteFailing((send) => send().then(lost), () => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
      await reactAct(async () => void vi.advanceTimersByTime(10_000));
    } finally {
      vi.useRealTimers();
    }
    const { sam, josPage } = pasting;
    expect(await josPage()).toEqual(["Tent", "Pegs", "Mallet", "Already here"]);

    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: "Try again" })).toBeNull());
    expect(storedWords(sam)).toEqual(["Already here", "Tent", "Pegs", "Mallet"]);
    expect(sam.stored().activity.filter((action) => action.verb === "lines.added")).toHaveLength(1);
    await vi.waitFor(() => expect(lines().filter((line) => line?.endsWith("Not saved yet"))).toEqual([]));
    // The resend was answered as done, not refused.
    expect(screen.queryByRole("alert")).toBeNull();
    expect([...document.querySelectorAll("li[data-line]")].map((line) => line.textContent)).toEqual(["Tent", "Pegs", "Mallet", "Already here"]);
  });

  test("saved, its answer lost, then Try again: the toast's Undo still hides every line", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { josPage } = await pasteFailing((send) => send().then(() => Promise.reject(new Error("Network error"))));
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: "Try again" })).toBeNull());

    fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
    await vi.waitFor(async () => expect(await josPage()).toEqual(["Already here"]));
  });

  test("refused after Sam has left the page: coming back, the pasted lines are shown again", async () => {
    let refuse = () => {};
    await pasteFailing(() => new Promise<ActAnswer>((answer) => (refuse = () => answer({ outcome: "refused", reason: "invalid" }))));
    fireEvent.click(screen.getByRole("button", { name: "‹ Projects" }));
    refuse();
    await vi.waitFor(() => expect(screen.queryByText(/Not saved yet/u)).toBeNull());

    fireEvent.click(await screen.findByRole("button", { name: "Packing" }));
    const preview = await screen.findByRole("list", { name: "Pasted lines" });
    expect(within(preview).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["TentPlain · make it a Tick", "PegsPlain · make it a Tick", "MalletPlain · make it a Tick"]);
  });

  test("refused while another paste is shown: that one stays, and the refused one is shown once it's added or put back", async () => {
    let refuse = () => {};
    await pasteFailing(() => new Promise<ActAnswer>((answer) => (refuse = () => answer({ outcome: "refused", reason: "invalid" }))));
    fireEvent.paste(box(), { clipboardData: { getData: () => "Torch\nStove" } });
    const shown = () => within(screen.getByRole("list", { name: "Pasted lines" })).getAllByRole("listitem").map((item) => item.textContent);

    refuse();
    await screen.findByRole("alert");
    expect(shown()).toEqual(["TorchPlain · make it a Tick", "StovePlain · make it a Tick"]);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await vi.waitFor(() => expect(shown()).toEqual(["TentPlain · make it a Tick", "PegsPlain · make it a Tick", "MalletPlain · make it a Tick"]));
  });

  test("refused: no line of it stays on the page, one message says why, and the pasted lines are shown again to add", async () => {
    const { sam, josPage } = await pasteFailing(async () => ({ outcome: "refused", reason: "invalid" }));

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "That didn't save. Check your phone's date and time are right, then try again.");
    // The page's own lines, not the preview's, which sits among them.
    const onPage = () => [...document.querySelectorAll("li[data-line]")].map((line) => line.textContent);
    await vi.waitFor(() => expect(onPage()).toEqual(["Already here"]));
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(within(screen.getByRole("list", { name: "Pasted lines" })).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["TentPlain · make it a Tick", "PegsPlain · make it a Tick", "MalletPlain · make it a Tick"]);
    expect(await josPage()).toEqual(["Already here"]);

    fireEvent.click(screen.getByRole("button", { name: "Add 3 lines" }));
    await vi.waitFor(() => expect(storedWords(sam)).toEqual(["Already here", "Tent", "Pegs", "Mallet"]));
  });
});

test("under a heading with nothing under it yet: the line goes right under that heading, before the next", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Winter tyres", [["Tyres", "heading"], ["Garage", "heading"], ["Ring Smiths", "tick"]]);
  await open(sam, "Winter tyres");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  fireEvent.change(screen.getByLabelText("Where"), { target: { value: sam.stored().lines[0]?.id } });

  type("Check the pressure");
  add();

  await vi.waitFor(() => expect(lines().filter((line) => !line?.includes("Add"))).toEqual(["Tyres", "Check the pressure", "Garage", "Ring Smiths"]));
});

test("added with no signal: it shows at once, waits as Not saved yet, and saves once on Try again", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Winter tyres", []);
  await open(sam, "Winter tyres");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  sam.failNext(1);

  type("Ring Smiths Garage");
  add();

  expect(lines()[0]).toContain("Ring Smiths Garage");
  expect(await screen.findByText(/Not saved yet/)).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await vi.waitFor(() => expect(storedWords(sam)).toEqual(["Ring Smiths Garage"]));
  await new Promise((settle) => setTimeout(settle, 20));
  expect(sam.stored().lines).toHaveLength(1);
});

test("a paste can be put back: Cancel adds nothing and leaves the box as it was", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Packing", []);
  await open(sam, "Packing");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  type("Passports");

  fireEvent.paste(box(), { clipboardData: { getData: () => "Call the vet\nBook a van" } });
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

  expect(screen.queryByRole("list", { name: "Pasted lines" })).toBeNull();
  expect(box().value).toBe("Passports");
  await new Promise((settle) => setTimeout(settle, 20));
  expect(sam.stored().lines).toEqual([]);
});

test("the toast says where the line went, truly, and a heading by its own words", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Christmas", [["Izzy", "heading"], ["Scarf", "tick"], ["Jo", "heading"], ["Book", "tick"]]);
  await open(sam, "Christmas");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));

  // Opens right under the first heading, and Where says so (Scott, 16 Dec; review 4, Q2); the box sits where the
  // line will go.
  expect(screen.getByLabelText<HTMLSelectElement>("Where").selectedOptions[0]?.textContent).toBe("Under Izzy");
  expect(lines().slice(0, 3)).toEqual(["Izzy", expect.stringContaining("Add"), "Scarf"]);
  type("Batteries");
  add();
  expect(screen.getByRole("status").textContent).toBe("Added under Izzy: Plain.Undo");
  expect(lines().slice(0, 4)).toEqual(["Izzy", expect.stringMatching(/^Batteries/), expect.stringContaining("Add"), "Scarf"]);

  type("Sam:");
  add();
  expect(screen.getByRole("status").textContent).toBe("Added a heading: Sam.Undo");
  expect(lines().slice(0, 4)).toEqual(["Izzy", expect.stringMatching(/^Batteries/), expect.stringMatching(/^Sam/), expect.stringContaining("Add")]);
});

test("adding keeps the box where the finger is: the page scrolls by as much as the box moved down", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Packing", [["Already here", "plain"]]);
  await open(sam, "Packing");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  const scrolled = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
  // The box before the Add is 300 px down; the one made under the new line, 52 px lower.
  const before = box();
  vi.spyOn(HTMLInputElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLInputElement) {
    return { top: this === before ? 300 : 352 } as DOMRect;
  });

  type("Passports");
  add();

  expect(scrolled).toHaveBeenCalledWith(0, 52);
  vi.restoreAllMocks();
});

test("Where always shows its choice, on a page with no headings too", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Packing", [["Passports", "plain"]]);
  await open(sam, "Packing");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));

  expect(screen.getByLabelText<HTMLSelectElement>("Where").selectedOptions[0]?.textContent).toBe("Top of the page");
});

test("the label's tap leaves the typing in the box, so Enter adds (ui test 2, N3)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Shopping", []);
  await open(sam, "Shopping");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  type("Buy cheese");
  box().blur();

  fireEvent.click(label());

  expect(document.activeElement).toBe(box());
});

test("a link: the other words are its name, a bare link shows its site, and either opens in a new tab (Scott, 16 Dec)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Camping", []);
  await open(sam, "Camping");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));

  type("-- Book the campsite https://pitchup.com/sites/123 and https://example.com/b");
  add();
  type("https://www.eastwickfarm.example.com/camping");
  add();
  // The site name at once; then the page's title, which the server fetches once (the fake makes one up: a guess).
  expect(screen.getByRole("link", { name: "eastwickfarm.example.com" }).getAttribute("href")).toBe("https://www.eastwickfarm.example.com/camping");

  // The second address stays plain words after the link (ui test 4).
  const named = await screen.findByRole("link", { name: "Book the campsite and" });
  expect(named.getAttribute("href")).toBe("https://pitchup.com/sites/123");
  expect(named.getAttribute("target")).toBe("_blank");
  expect(named.getAttribute("rel")).toBe("noopener noreferrer");
  expect(screen.getByRole("button", { name: "Tick Book the campsite and https://example.com/b" })).toBeDefined();
  expect((await screen.findByRole("link", { name: "Title of eastwickfarm.example.com" })).getAttribute("href")).toBe("https://www.eastwickfarm.example.com/camping");
  await vi.waitFor(() =>
    expect(sam.stored().lines.map(({ kind, words, link }) => [kind, words, link])).toEqual([
      ["tick", "Book the campsite and https://example.com/b", { url: "https://pitchup.com/sites/123" }],
      // Like the line above: a Tick.
      ["tick", "", { url: "https://www.eastwickfarm.example.com/camping", title: "Title of eastwickfarm.example.com" }],
    ]),
  );
});

test("renaming a link: the editor shows the name and the address apart, and a new name keeps the address", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Camping", []);
  await open(sam, "Camping");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  type("https://www.eastwickfarm.example.com/camping");
  add();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));

  // The name box shows the link's name as it's shown, never an empty "Blank line" (household live check 4).
  fireEvent.click(await screen.findByRole("button", { name: "Change Title of eastwickfarm.example.com" }));
  expect(screen.getByLabelText<HTMLInputElement>("Link name").value).toBe("Title of eastwickfarm.example.com");
  expect(screen.getByRole("button", { name: /^Plain/u })).toBeDefined();
  expect(screen.getByText("https://www.eastwickfarm.example.com/camping")).toBeDefined();
  // Saved as it was, nothing changes: the title stays the server's.
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(screen.queryByLabelText("Link name")).toBeNull();
  expect(sam.stored().lines[0]).toMatchObject({ words: "", link: { title: "Title of eastwickfarm.example.com" } });

  fireEvent.click(screen.getByRole("button", { name: "Change Title of eastwickfarm.example.com" }));
  fireEvent.change(screen.getByLabelText("Link name"), { target: { value: "Eastwick Farm campsite" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  expect((await screen.findByRole("link", { name: "Eastwick Farm campsite" })).getAttribute("href")).toBe("https://www.eastwickfarm.example.com/camping");
  await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ words: "Eastwick Farm campsite", link: { url: "https://www.eastwickfarm.example.com/camping" } }));
});

test("a bare link made a Tick keeps no words of its own, so its title still names it; an address typed as its name stays words (review 7)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Camping", []);
  await open(sam, "Camping");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  type("https://www.eastwickfarm.example.com/camping");
  add();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));

  fireEvent.click(await screen.findByRole("button", { name: "Change Title of eastwickfarm.example.com" }));
  fireEvent.click(screen.getByRole("button", { name: /^Plain/u }));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ kind: "tick", words: "", link: { title: "Title of eastwickfarm.example.com" } }));

  fireEvent.click(await screen.findByRole("button", { name: "Change Title of eastwickfarm.example.com" }));
  fireEvent.change(screen.getByLabelText("Link name"), { target: { value: "-- See https://pitchup.com too" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await vi.waitFor(() =>
    expect(sam.stored().lines[0]).toMatchObject({ kind: "tick", words: "See https://pitchup.com too", link: { url: "https://www.eastwickfarm.example.com/camping" } }),
  );
});

test("a heading can carry a link: it shows as a heading whose words can be tapped (review 5, finding 3)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Camping", []);
  await open(sam, "Camping");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  type("Good sites https://pitchup.com:");
  add();

  const heading = await screen.findByRole("heading", { name: "Good sites" });
  expect(within(heading).getByRole("link", { name: "Good sites" }).getAttribute("href")).toBe("https://pitchup.com");
  await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ kind: "heading", words: "Good sites", link: { url: "https://pitchup.com" } }));
});

test("a bare link still without its title asks for it when its page loads (review 5, finding 4)", async () => {
  const { sam } = samAndJo();
  // Added where the title wasn't asked for, or the answer was lost.
  await pageBy(sam, "Camping", [["", "plain", { url: "https://www.eastwickfarm.example.com/camping" }]]);
  expect(sam.stored().lines[0]?.link).toEqual({ url: "https://www.eastwickfarm.example.com/camping" });
  await open(sam, "Camping");

  expect((await screen.findByRole("link", { name: "Title of eastwickfarm.example.com" })).getAttribute("href")).toBe("https://www.eastwickfarm.example.com/camping");
  await vi.waitFor(() => expect(sam.stored().lines[0]?.link?.title).toBe("Title of eastwickfarm.example.com"));
});

test("a tap on the Heading label keeps the line Plain, ':' and all (Scott, 16 Dec, Q14)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Moving", []);
  await open(sam, "Moving");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  type("Ring the van people at 10:");
  fireEvent.click(label());
  add();
  await vi.waitFor(() => expect(sam.stored().lines.map(({ kind, words }) => [kind, words])).toEqual([["plain", "Ring the van people at 10:"]]));
});

test("a second tap, after 'make it Plain', offers the Heading back and gives it, so the label is always what's saved (review 6, finding 1)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Moving", []);
  await open(sam, "Moving");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  type("Book a van:");
  fireEvent.click(label());
  expect(label().textContent).toBe("Plain · make it a Heading");
  fireEvent.click(label());
  expect(label().textContent).toBe("Heading · make it Plain");
  add();
  await vi.waitFor(() => expect(sam.stored().lines.map(({ kind, words }) => [kind, words])).toEqual([["heading", "Book a van"]]));
});

test.each([
  ["Read this: https://example.com/a", "Read this:", "plain"],
  ["-- https://example.com/b", "", "tick"],
  ["Good sites https://pitchup.com:", "Good sites", "heading"],
])("%j: Change then Save with no edit changes nothing, the kind judged with the address in, as typing did (ui test 4, 1 and 2)", async (typed, words, kind) => {
  const { sam } = samAndJo();
  await pageBy(sam, "Reading", []);
  await open(sam, "Reading");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  type(typed);
  add();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ words, kind }));

  fireEvent.click(await screen.findByRole("button", { name: /^Change / }));
  expect(screen.queryByRole("button", { name: /^Blank line/u })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(screen.queryByLabelText("Link name")).toBeNull();
  expect(sam.stored().lines[0]).toMatchObject({ words, kind });
  expect(sam.stored().lines[0]?.earlier).toEqual([]);
});

test("with two addresses, the second stays plain words after the link's name, not inside it (ui test 4, #6)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Reading", []);
  await open(sam, "Reading");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  type("Two https://example.com/1 and https://example.com/2");
  add();

  const link = await screen.findByRole("link", { name: "Two and" });
  expect(link.getAttribute("href")).toBe("https://example.com/1");
  expect(link.parentElement?.textContent).toContain("Two and https://example.com/2");
});

test("the Add button never adds a blank line, so fast taps add a line once; only Enter on an empty box adds a gap (ui test 4, #4)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Shopping", []);
  await open(sam, "Shopping");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  expect(screen.getByRole("button", { name: "Add" })).toHaveProperty("disabled", true);
  type("- double tap");
  add();
  add();
  add();
  type("--");
  expect(screen.getByRole("button", { name: "Add" })).toHaveProperty("disabled", true);
  later();
  fireEvent.keyDown(box(), { key: "Enter" });

  await vi.waitFor(() => expect(sam.stored().lines.map(({ words, listItem }) => [words, listItem])).toEqual([["double tap", true], ["", undefined]]));
});

test("leaving never asks: words typed and not added are kept on this phone, and come back in the open box (Scott, 16 Dec, review 7 #4)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Shopping", []);
  await open(sam, "Shopping");
  const asked = vi.spyOn(window, "confirm");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  type("Ring the vet");

  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.queryByLabelText("Add a line")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  expect(box().value).toBe("Ring the vet");

  fireEvent.click(screen.getByRole("button", { name: "‹ Projects" }));
  fireEvent.click(await screen.findByRole("button", { name: "Shopping" }));
  expect((await screen.findByLabelText<HTMLInputElement>("Add a line")).value).toBe("Ring the vet");

  // A reload: the app made anew.
  cleanup();
  await open(sam, "Shopping");
  expect((await screen.findByLabelText<HTMLInputElement>("Add a line")).value).toBe("Ring the vet");
  expect(asked).not.toHaveBeenCalled();

  // Adding them is the end of them; so is emptying the box.
  add();
  type("Buy");
  type("");
  cleanup();
  await open(sam, "Shopping");
  expect(screen.queryByLabelText("Add a line")).toBeNull();
});

test("a line's changed words, not saved, are kept too, and it opens changing again; Save is the end of them (review 7 #4)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Shopping", [["Ring the vet", "plain"], ["Milk", "plain"]]);
  await open(sam, "Shopping");
  fireEvent.click(screen.getByRole("button", { name: /^Milk/u }));
  fireEvent.change(screen.getByLabelText("Words"), { target: { value: "Milk, semi-skimmed" } });
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  fireEvent.click(screen.getByRole("button", { name: /^Milk/u }));
  expect(screen.getByLabelText<HTMLInputElement>("Words").value).toBe("Milk, semi-skimmed");

  cleanup();
  await open(sam, "Shopping");
  expect((await screen.findByLabelText<HTMLInputElement>("Words")).value).toBe("Milk, semi-skimmed");
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await vi.waitFor(() => expect(storedWords(sam)).toEqual(["Ring the vet", "Milk, semi-skimmed"]));

  cleanup();
  await open(sam, "Shopping");
  expect(screen.queryByLabelText("Words")).toBeNull();
});

test("Enter pressed again fast after an add doesn't add gaps; a pause, then Enter, does (ui re-check 5, #1)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Shopping", []);
  await open(sam, "Shopping");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    type("milk");
    add();
    for (let n = 0; n < 3; n++) fireEvent.keyDown(box(), { key: "Enter" });
    vi.setSystemTime(Date.now() + 400);
    fireEvent.keyDown(box(), { key: "Enter" });
  } finally {
    vi.useRealTimers();
  }
  await vi.waitFor(() => expect(sam.stored().lines.map(({ words }) => words)).toEqual(["milk", ""]));
});

describe("Where says exactly where the next line lands, and it lands there (household check 7)", () => {
  /** The page's lines in order, without the add box's row. */
  const inOrder = () => lines().filter((line) => !line?.includes("Where"));
  const whereSays = () => screen.getByLabelText<HTMLSelectElement>("Where").selectedOptions[0]?.textContent;
  const paste = (text: string) => {
    fireEvent.paste(box(), { clipboardData: { getData: () => text } });
    fireEvent.click(screen.getByRole("button", { name: /^Add \d+ lines$/u }));
  };

  test("a fresh page: the top, then after each line added", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Camping", []);
    await open(sam, "Camping");
    fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
    expect(whereSays()).toBe("Top of the page");
    type("Tent");
    add();
    expect(whereSays()).toBe('After "Tent"');
    type("Mallet");
    add();
    expect(whereSays()).toBe('After "Mallet"');
    await vi.waitFor(() => expect(inOrder()).toEqual(["Tent", "Mallet"]));
  });

  test("a page with a heading: under it, then after the line added", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Camping", [["Kit", "heading"], ["Stove", "plain"]]);
    await open(sam, "Camping");
    fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
    expect(whereSays()).toBe("Under Kit");
    type("Tent");
    add();
    expect(whereSays()).toBe('After "Tent"');
    type("Mallet");
    add();
    await vi.waitFor(() => expect(inOrder()).toEqual(["Kit", "Tent", "Mallet", "Stove"]));
  });

  test("\"Under Packing\" is one place, right under the heading, whether it opened there or was picked (re-check 8, F2)", async () => {
    const { sam } = samAndJo();
    const { added } = await pageBy(sam, "Camping", [["Packing", "heading"], ["Tent", "plain"], ["Food", "heading"]]);
    await open(sam, "Camping");
    fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
    type("s1");
    add();
    fireEvent.change(screen.getByLabelText("Where"), { target: { value: added[0]?.lineId } });
    expect(whereSays()).toBe("Under Packing");
    type("s2");
    add();
    await vi.waitFor(() => expect(inOrder()).toEqual(["Packing", "s2", "s1", "Tent", "Food"]));
  });

  test("a page opened again starts at the same place every time", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Camping", [["Tent", "plain"], ["Mallet", "plain"]]);
    await open(sam, "Camping");
    fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
    expect(whereSays()).toBe("Top of the page");
    type("Pegs");
    add();
    expect(whereSays()).toBe('After "Pegs"');
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await vi.waitFor(() => expect(inOrder()).toEqual(["Pegs", "Tent", "Mallet"]));

    cleanup();
    await open(sam, "Camping");
    fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
    expect(whereSays()).toBe("Top of the page");
  });

  test("typed, then pasted, then typed: each lands after the last, as Where says", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Camping", [["Stove", "plain"]]);
    await open(sam, "Camping");
    fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
    type("Tent");
    add();
    paste("Pegs\nMallet");
    expect(whereSays()).toBe('After "Mallet"');
    type("Torch");
    add();
    await vi.waitFor(() => expect(inOrder()).toEqual(["Tent", "Pegs", "Mallet", "Torch", "Stove"]));
    expect(whereSays()).toBe('After "Torch"');
  });
});
