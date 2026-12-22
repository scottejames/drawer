import { act as reactAct, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { ActAnswer } from "../backend";
import { pasteLimit, type Command, type LineId } from "../domain";
import { freshId } from "../fresh-id";
import { fakeHome, fakeJo, type FakeBackend } from "../fake-backend";
import { halfASecond, open, pageBy, samAndJo } from "./test-support";

afterEach(() => (cleanup(), vi.restoreAllMocks()));

const box = () => screen.getByLabelText<HTMLInputElement>("Add a line");
const preview = () => screen.getByRole("group", { name: "Preview" });
const plain = () => within(preview()).getByRole("button", { name: "Plain" });
const lines = () => within(screen.getByRole("list", { name: "Lines" })).getAllByRole("listitem").map((item) => item.textContent);
function type(words: string) {
  fireEvent.change(box(), { target: { value: words } });
}
const add = () => fireEvent.click(screen.getByRole("button", { name: "Add" }));
const storedWords = (backend: FakeBackend) => backend.stored().lines.map((line) => line.words);
/** The pasted lines as their previews show them. */
const pastedShown = () => within(screen.getByRole("list", { name: "Pasted lines" })).getAllByRole("listitem").map((item) => item.textContent);

/** Sam's empty page, with the add box open. */
async function adding(sam: FakeBackend) {
  await pageBy(sam, "Winter tyres", []);
  await open(sam, "Winter tyres");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
}

// Today is Wed 16 Dec 2026 in London, unless a test says otherwise.
beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true, advanceTimeDelta: 1, now: new Date("2026-12-16T12:00:00Z") }));
afterEach(() => vi.useRealTimers());

describe("the preview: the row as it will look on the page, before Add (P19, #95)", () => {
  test.each([
    ["Dentist 12 Jan", "Dentist · Tue 12 JanPlain"],
    ["Pay by 12 Jan", "Pay · Tue 12 JanPlain"],
    ["Sat 9 Jan", "Sat 9 JanPlain"],
    // A date with no year is the next one coming, said with its year when that's far off (#35).
    ["Party 12 Dec", "Party · Sun 12 Dec 2027Plain"],
    ["-- Book a van 9 Jan @Jo", "Book a van · Sat 9 JanFor JoPlain"],
    ["Ask @Jo for the key", "Ask Jo for the keyFor JoPlain"],
    ["@Sam sort the bins", "Sam sort the binsFor youPlain"],
    ["waiting on Dan about the quote", "Waiting on Dan about the quotePlain"],
    ["waiting on the plumber", "Waiting on the plumberPlain"],
    ["- milk", "• milkPlain"],
    ["Garages:", "GaragesPlain"],
    ["Ring the garage", "Ring the garage"],
    ["-- Paid deposit 12 Dec 2026", "Paid deposit 12 Dec 2026Plain12 Dec is past, kept as words"],
    ["Dentist Wed 12 Jan", "Dentist Wed 12 Jan12 Jan is a Tuesday, kept as words"],
    ["Dentist 12 Jan or 14 Jan", "Dentist 12 Jan or 14 JanMore than one date, kept as words"],
    ["Ask @Kit for the key", "Ask @Kit for the keyKit isn't a Member, kept as words"],
    ["-- Buy a hose 30 Feb", "Buy a hose 30 FebPlain30 Feb isn't a day, kept as words"],
    ["Bring the ladder @Jo 9 Jan", "Bring the ladder @Jo · Sat 9 JanPlain@Jo stays as words on a Date"],
    ["https://www.pitchup.com/sites", "pitchup.comNamed by its page title once added"],
    // Words typed with it are its name, for good.
    ["Good site https://www.pitchup.com/sites", "Good site"],
  ])("%j shows %j", async (typed, shown) => {
    const { sam } = samAndJo();
    await adding(sam);
    type(typed);
    expect(preview().textContent).toBe(shown);
  });

  test("nothing typed, nothing shown", async () => {
    const { sam } = samAndJo();
    await adding(sam);
    expect(screen.queryByRole("group", { name: "Preview" })).toBeNull();
    type("   ");
    expect(screen.queryByRole("group", { name: "Preview" })).toBeNull();
  });

  test.each(["\u200b", "-- \u200b", "\u200b:", "--", "-", "—", "waiting on", "Waiting for "])("%j has no words to add: no preview, and Add is off, by Enter too (#96)", async (typed) => {
    const { sam } = samAndJo();
    await adding(sam);
    type(typed);
    expect(screen.queryByRole("group", { name: "Preview" })).toBeNull();
    expect(screen.getByRole("button", { name: "Add" })).toHaveProperty("disabled", true);
    fireEvent.submit(box());
    expect(screen.queryByRole("status")).toBeNull();
    expect(sam.stored().lines).toEqual([]);
  });

  test("Jo pastes 12 lines, one of them '--' alone: it has no row, isn't added, and the button counts the 11 (#96)", async () => {
    const { sam } = samAndJo();
    await adding(sam);
    const things = Array.from({ length: 11 }, (_, n) => `Thing ${n + 1}`);
    fireEvent.paste(box(), { clipboardData: { getData: () => [...things.slice(0, 5), "--", ...things.slice(5)].join("\n") } });
    expect(pastedShown()).toEqual(things);
    fireEvent.click(screen.getByRole("button", { name: "Add 11 lines" }));
    await vi.waitFor(() => expect(storedWords(sam)).toEqual(things));
  });

  test("Add saves what the preview shows: the text, the kind and its fields", async () => {
    const { sam } = samAndJo();
    await adding(sam);
    for (const typed of ["Pay by 12 Jan", "waiting on Dan about the quote", "-- Book a van 9 Jan @Jo", "- milk", "Garages:"]) {
      type(typed);
      add();
    }
    await vi.waitFor(() => expect(sam.stored().lines).toHaveLength(5));
    expect(sam.stored().lines.map(({ kind, words, date, todo, waitOn, listItem, since }) => ({ kind, words, date, todo, waitOn, listItem, since }))).toEqual([
      { kind: "date", words: "Pay", date: "2027-01-12" },
      { kind: "waitingOn", words: "about the quote", waitOn: "Dan", since: "2026-12-16" },
      { kind: "tick", words: "Book a van", date: "2027-01-09", todo: fakeJo },
      { kind: "plain", words: "milk", listItem: true },
      { kind: "heading", words: "Garages" },
    ]);
    // On the page as the preview showed it.
    expect(lines().slice(0, 3)).toEqual(["Pay · Tue 12 Jan", "Waiting on Dan about the quotesince today", "Book a van · Sat 9 JanFor Jo"]);
  });

  test("one tap on Plain keeps every word as typed, while the line is typed, and only for that line", async () => {
    const { sam } = samAndJo();
    await adding(sam);
    type("Dentist 12 Jan");
    fireEvent.click(plain());
    expect(preview().textContent).toBe("Dentist 12 JanPlain");
    expect(plain().getAttribute("aria-pressed")).toBe("true");
    // Typing on keeps it Plain ("show Plain at once and keep it").
    type("Dentist 12 Jan, 3pm");
    expect(preview().textContent).toBe("Dentist 12 Jan, 3pmPlain");
    add();
    type("Optician 14 Jan");
    expect(preview().textContent).toBe("Optician · Thu 14 JanPlain");
    expect(plain().getAttribute("aria-pressed")).toBe("false");
    add();
    await vi.waitFor(() => expect(sam.stored().lines.map(({ kind, words, date }) => [kind, words, date])).toEqual([["plain", "Dentist 12 Jan, 3pm", undefined], ["date", "Optician", "2027-01-14"]]));
  });

  test("a second tap on Plain gives the line back as read; the tap leaves the typing in the box, so Enter adds (ui test 2, N3)", async () => {
    const { sam } = samAndJo();
    await adding(sam);
    type("-- Ring @Jo:");
    box().blur();
    fireEvent.click(plain());
    expect(document.activeElement).toBe(box());
    expect(preview().textContent).toBe("-- Ring @Jo:Plain");
    fireEvent.click(plain());
    expect(preview().textContent).toBe("RingFor JoPlain");
  });

  test("after a Tick, a line with no marker is Plain: only a list item carries on", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Shopping", [["- eggs", "plain", { listItem: true }], ["Ring the shop", "tick"]]);
    await open(sam, "Shopping");
    fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
    fireEvent.change(screen.getByLabelText("Where"), { target: { value: "end" } });
    type("butter");
    expect(preview().textContent).toBe("butter");
    add();
    await vi.waitFor(() => expect(sam.stored().lines.at(-1)).toMatchObject({ kind: "plain", words: "butter" }));
    expect(sam.stored().lines.at(-1)?.listItem).toBeUndefined();
  });

  test("straight after a list item, a line with no marker is a list item, said in the preview; it carries on, and Plain keeps it plain (Scott, 18 Dec)", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Shopping", [["eggs", "plain", { listItem: true }]]);
    await open(sam, "Shopping");
    fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
    // At the top, nothing is before it.
    type("butter");
    expect(preview().textContent).toBe("butter");
    fireEvent.change(screen.getByLabelText("Where"), { target: { value: "end" } });
    expect(preview().textContent).toBe("• butterPlainAfter a list item");
    add();
    // After the list item just added, too; a cue of its own still wins.
    type("Dentist 12 Jan");
    expect(preview().textContent).toBe("Dentist · Tue 12 JanPlain");
    type("jam");
    expect(preview().textContent).toBe("• jamPlainAfter a list item");
    fireEvent.click(plain());
    expect(preview().textContent).toBe("jamPlain");
    add();
    // After a Plain line, Plain.
    type("tea");
    expect(preview().textContent).toBe("tea");
    add();
    await vi.waitFor(() => expect(sam.stored().lines).toHaveLength(4));
    expect(sam.stored().lines.map(({ kind, words, listItem }) => [kind, words, listItem])).toEqual([
      ["plain", "eggs", true],
      ["plain", "butter", true],
      ["plain", "jam", undefined],
      ["plain", "tea", undefined],
    ]);
    expect(lines().slice(0, 4)).toEqual(["• eggs", "• butter", "jam", "tea"]);
  });

  test("a paste after a list item: each line against the one before it, as it will be saved", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Shopping", [["eggs", "plain", { listItem: true }]]);
    await open(sam, "Shopping");
    fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
    fireEvent.change(screen.getByLabelText("Where"), { target: { value: "end" } });
    fireEvent.paste(box(), { clipboardData: { getData: () => "butter\nbread\n-- Ring the shop\njam" } });
    expect(pastedShown()).toEqual(["• butterPlainAfter a list item", "• breadPlainAfter a list item", "Ring the shopPlain", "jam"]);
    fireEvent.click(screen.getByRole("button", { name: "Plain: butter" }));
    expect(pastedShown()).toEqual(["butterPlain", "bread", "Ring the shopPlain", "jam"]);
    fireEvent.click(screen.getByRole("button", { name: "Plain: butter" }));
    fireEvent.click(screen.getByRole("button", { name: "Add 4 lines" }));
    await vi.waitFor(() => expect(sam.stored().lines).toHaveLength(5));
    expect(sam.stored().lines.slice(1).map(({ kind, words, listItem }) => [kind, words, listItem])).toEqual([
      ["plain", "butter", true],
      ["plain", "bread", true],
      ["tick", "Ring the shop", undefined],
      ["plain", "jam", undefined],
    ]);
  });

  test("a paste: a blank line ends the list, so the line after it is Plain (Scott, 18 Dec)", async () => {
    const { sam } = samAndJo();
    await adding(sam);
    fireEvent.paste(box(), { clipboardData: { getData: () => "- flour\n- eggs\n\nMix it all together." } });
    expect(pastedShown()).toEqual(["• flourPlain", "• eggsPlain", "Mix it all together."]);
    fireEvent.click(screen.getByRole("button", { name: "Add 3 lines" }));
    await vi.waitFor(() => expect(sam.stored().lines.map(({ words, listItem }) => [words, listItem])).toEqual([["flour", true], ["eggs", true], ["Mix it all together.", undefined]]));
  });

  test("there's no blank line: an empty box adds nothing, by Add or by Enter", async () => {
    const { sam } = samAndJo();
    await adding(sam);
    expect(screen.getByRole("button", { name: "Add" })).toHaveProperty("disabled", true);
    type("  ");
    expect(screen.getByRole("button", { name: "Add" })).toHaveProperty("disabled", true);
    fireEvent.submit(box());
    // Nothing sent, so nothing said: no "Added." and no refusal.
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    type("- milk");
    add();
    add();
    fireEvent.submit(box());
    await new Promise((settle) => setTimeout(settle, 20));
    expect(sam.stored().lines.map(({ words }) => words)).toEqual(["milk"]);
  });
});

test("a heading goes where the box is, like any line, and the next lines go under it", async () => {
  const { sam } = samAndJo();
  await adding(sam);
  for (const words of ["Overview:", "A family app", "-- Write the spec", "Another heading here:", "These are key features:"]) {
    type(words);
    add();
  }
  await vi.waitFor(() =>
    expect(sam.stored().lines.map(({ kind, words }) => [kind, words])).toEqual([
      ["heading", "Overview"],
      ["plain", "A family app"],
      ["tick", "Write the spec"],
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
  expect(preview().textContent).toBe("Spare wheelPlain");
  add();
  type("Jack");
  add();
  // Review 4, Q1: a heading went to the end of the page, and the page jumped there.
  await vi.waitFor(() => expect(lines().filter((line) => !line?.includes("Add"))).toEqual(["First things", "Spare wheel", "Jack", "Intro", "Tyres", "Nut", "Garage", "Ring"]));
  expect(screen.getByLabelText<HTMLSelectElement>("Where").selectedOptions[0]?.textContent).toBe('After "Jack"');
});

test("a paste of 11 lines previews each read alone, an empty one left out, each with its own Plain; then one command adds them in order, and Undo takes it all back in one step, and Redo puts it all back (Scott, 16 Dec)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Packing", [["Already here", "plain"]]);
  const sent: Command[] = [];
  const act = sam.api.act;
  sam.api.act = (command) => (sent.push(command), act(command));
  await open(sam, "Packing");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  const pasted = ["Call the vet", "- passports", "", "Book a van:", "Dentist 12 Jan", "butter", ...[7, 8, 9, 10, 11].map((n) => `Thing ${n}`)].join("\n");

  fireEvent.paste(box(), { clipboardData: { getData: () => pasted } });

  // Shown as they'll look first (ui check, 16 Dec): nothing is added until Sam says so.
  expect(pastedShown().slice(0, 5)).toEqual(["Call the vet", "• passportsPlain", "Book a vanPlain", "Dentist · Tue 12 JanPlain", "butter"]);
  fireEvent.click(screen.getByRole("button", { name: "Plain: Dentist 12 Jan" }));
  expect(pastedShown().slice(0, 5)).toEqual(["Call the vet", "• passportsPlain", "Book a vanPlain", "Dentist 12 JanPlain", "butter"]);
  expect(sam.stored().lines).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Add 10 lines" }));

  expect(screen.queryByRole("list", { name: "Pasted lines" })).toBeNull();
  expect(screen.getByRole("status").textContent).toBe("Added 10 lines at the top.Undo");
  const expected = ["Call the vet", "passports", "Book a van", "Dentist 12 Jan", "butter", ...[7, 8, 9, 10, 11].map((n) => `Thing ${n}`), "Already here"];
  const live = () => sam.stored().lines.filter((line) => line.removedAt === undefined).toSorted((a, b) => (a.position < b.position ? -1 : 1)).map((line) => line.words);
  await vi.waitFor(() => expect(live()).toEqual(expected));
  expect(sent.map((command) => command.type)).toEqual(["addLines"]);
  expect(sam.stored().lines.filter((line) => line.kind !== "plain").map((line) => line.words)).toEqual(["Book a van"]);
  expect(sam.stored().lines.filter((line) => line.listItem).map((line) => line.words)).toEqual(["passports"]);

  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
  await vi.waitFor(() => expect(live()).toEqual(["Already here"]));
  await halfASecond();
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

describe("a paste holding one line goes in the box, as if typed, with the same preview (#50)", () => {
  const paste = (text: string) => fireEvent.paste(box(), { clipboardData: { getData: () => text } });

  test.each(["-- Book a van 9 Jan @Jo\n", "\r\n-- Book a van 9 Jan @Jo\r\n\r\n", "--\n-- Book a van 9 Jan @Jo"])("%j", async (text) => {
    const { sam } = samAndJo();
    await adding(sam);
    paste(text);
    expect(screen.queryByRole("list", { name: "Pasted lines" })).toBeNull();
    expect(box().value).toBe("-- Book a van 9 Jan @Jo");
    expect(preview().textContent).toBe("Book a van · Sat 9 JanFor JoPlain");
    add();
    expect(screen.getByRole("status").textContent).toBe("Added at the top.Undo");
    await vi.waitFor(() => expect(sam.stored().lines).toMatchObject([{ kind: "tick", words: "Book a van", date: "2027-01-09", todo: fakeJo }]));
  });

  test("into words already typed: where the cursor is, over what's selected", async () => {
    const { sam } = samAndJo();
    await adding(sam);
    type("Buy milk today");
    box().setSelectionRange(4, 8);
    paste("oat milk\n");
    expect(box().value).toBe("Buy oat milk today");
    expect(box().selectionStart).toBe("Buy oat milk".length);
  });

  test("a browser that can't type it in: the words still land, over what's selected", async () => {
    const { sam } = samAndJo();
    await adding(sam);
    vi.spyOn(document, "execCommand").mockReturnValue(false);
    type("Buy milk today");
    box().setSelectionRange(4, 8);
    paste("oats\n");
    expect(box().value).toBe("Buy oats today");
    expect(preview().textContent).toBe("Buy oats today");
  });

  test("too long: said on Add, as for typing", async () => {
    const { sam } = samAndJo();
    await adding(sam);
    paste(`${"a".repeat(1001)}\n`);
    add();
    expect(screen.getByRole("alert").textContent).toBe("A line can be up to 1,000 characters.");
    expect(sam.stored().lines).toEqual([]);
  });
});

test("a paste's words nobody can see are none: a link shows its title", async () => {
  const { sam } = samAndJo();
  await adding(sam);
  fireEvent.paste(box(), { clipboardData: { getData: () => "Tent\n\u200b https://www.eastwickfarm.example.com/camping" } });
  fireEvent.click(screen.getByRole("button", { name: "Add 2 lines" }));

  expect(await screen.findByRole("link", { name: "Title of eastwickfarm.example.com" })).toBeDefined();
  expect(storedWords(sam)).toEqual(["Tent", ""]);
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
    await screen.findByRole("list", { name: "Pasted lines" });
    expect(pastedShown()).toEqual(["Tent", "Pegs", "Mallet"]);
  });

  test("refused while another paste is shown: that one stays, and the refused one is shown once it's added or put back", async () => {
    let refuse = () => {};
    await pasteFailing(() => new Promise<ActAnswer>((answer) => (refuse = () => answer({ outcome: "refused", reason: "invalid" }))));
    fireEvent.paste(box(), { clipboardData: { getData: () => "Torch\nStove" } });
    const shown = () => within(screen.getByRole("list", { name: "Pasted lines" })).getAllByRole("listitem").map((item) => item.textContent);

    refuse();
    await screen.findByRole("alert");
    expect(shown()).toEqual(["Torch", "Stove"]);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await vi.waitFor(() => expect(shown()).toEqual(["Tent", "Pegs", "Mallet"]));
  });

  test("refused: no line of it stays on the page, one message says why, and the pasted lines are shown again to add", async () => {
    const { sam, josPage } = await pasteFailing(async () => ({ outcome: "refused", reason: "invalid" }));

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "That didn't save. Check your phone's date and time are right, then try again.");
    // The page's own lines, not the preview's, which sits among them.
    const onPage = () => [...document.querySelectorAll("li[data-line]")].map((line) => line.textContent);
    await vi.waitFor(() => expect(onPage()).toEqual(["Already here"]));
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(within(screen.getByRole("list", { name: "Pasted lines" })).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Tent", "Pegs", "Mallet"]);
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
  expect(screen.getByRole("status").textContent).toBe("Added under Izzy.Undo");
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

describe("with the keyboard up, the preview stays in sight while typing (P19: seen before Add)", () => {
  /** The keyboard leaves 500 px; the box is `boxTop` down it, and the add box ends `below` px under the box. */
  async function typing(boxTop: number, below: number) {
    const { sam } = samAndJo();
    await adding(sam);
    vi.stubGlobal("visualViewport", { offsetTop: 0, height: 500 });
    let scrolledBy = 0;
    const scrolled = vi.spyOn(window, "scrollBy").mockImplementation((_x, y) => void (scrolledBy += Number(y)));
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const top = boxTop - scrolledBy;
      return (this.matches("form.add-box") ? { top, bottom: top + below } : { top, bottom: top + 44 }) as DOMRect;
    });
    return scrolled;
  }
  afterEach(() => vi.unstubAllGlobals());

  test("the box low on the page: typing scrolls the page up until the add box's foot is in sight", async () => {
    const scrolled = await typing(452, 240);
    type("-- Book the van 9 Jan @Jo");
    expect(scrolled).toHaveBeenCalledWith(0, 192);
  });

  test("the box high on the page, the preview already in sight: nothing moves", async () => {
    const scrolled = await typing(80, 240);
    type("-- Book the van 9 Jan @Jo");
    expect(scrolled).not.toHaveBeenCalled();
  });

  test("not as the box is made: opened again with its words kept, it stays where it is", async () => {
    const scrolled = await typing(452, 240);
    // Typed with the keyboard down, so nothing scrolls yet.
    vi.stubGlobal("visualViewport", { offsetTop: 0, height: 844 });
    type("Book the van");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    vi.stubGlobal("visualViewport", { offsetTop: 0, height: 500 });
    scrolled.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
    expect(box().value).toBe("Book the van");
    expect(scrolled.mock.calls.filter(([, y]) => y !== 0)).toEqual([]);
  });

  test("no further than keeps the box in sight", async () => {
    const scrolled = await typing(300, 900);
    type("Book the van");
    expect(scrolled).toHaveBeenCalledWith(0, 300);
  });
});

test("Where always shows its choice, on a page with no headings too", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Packing", [["Passports", "plain"]]);
  await open(sam, "Packing");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));

  expect(screen.getByLabelText<HTMLSelectElement>("Where").selectedOptions[0]?.textContent).toBe("Top of the page");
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

  // The link's name is shown as it is, a second address and all.
  const named = await screen.findByRole("link", { name: "Book the campsite and https://example.com/b" });
  expect(named.getAttribute("href")).toBe("https://pitchup.com/sites/123");
  expect(named.getAttribute("target")).toBe("_blank");
  expect(named.getAttribute("rel")).toBe("noopener noreferrer");
  expect(screen.getByRole("button", { name: "Tick Book the campsite and https://example.com/b" })).toBeDefined();
  expect((await screen.findByRole("link", { name: "Title of eastwickfarm.example.com" })).getAttribute("href")).toBe("https://www.eastwickfarm.example.com/camping");
  await vi.waitFor(() =>
    expect(sam.stored().lines.map(({ kind, words, link }) => [kind, words, link])).toEqual([
      ["tick", "Book the campsite and https://example.com/b", { url: "https://pitchup.com/sites/123" }],
      // Read on its own words: Plain, never like the line above (R1).
      ["plain", "", { url: "https://www.eastwickfarm.example.com/camping", title: "Title of eastwickfarm.example.com" }],
    ]),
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
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(screen.queryByLabelText(/^Link name/u)).toBeNull();
  expect(sam.stored().lines[0]).toMatchObject({ words, kind });
  expect(sam.stored().lines[0]?.earlier).toEqual([]);
});

test("with two addresses, the link's name is shown as it is, the second address in it", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Reading", []);
  await open(sam, "Reading");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  type("Two https://example.com/1 and https://example.com/2");
  add();

  const link = await screen.findByRole("link", { name: "Two and https://example.com/2" });
  expect(link.getAttribute("href")).toBe("https://example.com/1");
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
    // Said as the row says it, day and all.
    type("Dentist 12 Jan");
    add();
    expect(whereSays()).toBe('After "Dentist · Tue 12 Jan"');
    await vi.waitFor(() => expect(inOrder()).toEqual(["Tent", "Mallet", "Dentist · Tue 12 Jan"]));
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
