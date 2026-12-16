import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { ActAnswer } from "../backend";
import type { LineKind } from "../domain";
import { open, pageBy, samAndJo } from "./test-support";

afterEach(cleanup);

const box = () => screen.getByLabelText<HTMLInputElement>("Add a line");
const label = () => screen.getByRole("button", { name: /· make it/ });
const lines = () => within(screen.getByRole("list", { name: "Lines" })).getAllByRole("listitem").map((item) => item.textContent);
function type(words: string) {
  fireEvent.change(box(), { target: { value: words } });
}
const add = () => fireEvent.click(screen.getByRole("button", { name: "Add" }));
const storedWords = (backend: ReturnType<typeof samAndJo>["sam"]) => backend.stored().lines.map((line) => line.words);

test("the label says what will be saved as you type; a tap makes it Plain, and that holds for the next line until Where changes", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Winter tyres", [["Tyres", "heading"], ...[1, 2, 3].map((n): [string, LineKind] => [`Get tyre ${n}`, "tick"]), ["Garage", "heading"]]);
  await open(sam, "Winter tyres");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  expect(screen.getByLabelText<HTMLSelectElement>("Where").value).not.toBe("top");
  fireEvent.change(screen.getByLabelText("Where"), { target: { value: sam.stored().lines[0]?.id } });

  type("Pressure 32 psi");
  expect(label().textContent).toBe("Tick (like the rest of Tyres) · make it Plain");
  fireEvent.click(label());
  expect(label().textContent).toBe("Plain · make it a Tick");
  add();
  type("Locking nut");
  expect(label().textContent).toBe("Plain · make it a Tick");
  add();
  await vi.waitFor(() => expect(lines().slice(0, 6)).toEqual(["Tyres", "Get tyre 1", "Get tyre 2", "Get tyre 3", "Pressure 32 psi", "Locking nut"]));

  fireEvent.change(screen.getByLabelText("Where"), { target: { value: "end" } });
  type("Ring Smiths Garage");
  expect(label().textContent).toBe("Tick · make it Plain");
  await vi.waitFor(() => expect(sam.stored().lines.filter((line) => line.kind === "plain").map((line) => line.words)).toEqual(["Pressure 32 psi", "Locking nut"]));
});

test("after a list item the box starts the next with '- ', and an empty '- ' ends the list", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Shopping", []);
  await open(sam, "Shopping");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));

  type("- milk");
  expect(label().textContent).toBe("List item · make it a Tick");
  add();
  expect(box().value).toBe("- ");
  type("- eggs");
  add();
  add();

  expect(box().value).toBe("");
  await vi.waitFor(() => expect(lines()).toEqual(["• milk", "• eggs", expect.stringContaining("Add")]));
  await vi.waitFor(() => expect(storedWords(sam)).toEqual(["milk", "eggs"]));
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
  expect(label().textContent).toBe("Heading · make it a Tick");
  add();
  type("Jack");
  add();
  // Review 4, Q1: a heading went to the end of the page, and the page jumped there.
  await vi.waitFor(() => expect(lines().filter((line) => !line?.includes("Add"))).toEqual(["First things", "Spare wheel", "Jack", "Intro", "Tyres", "Nut", "Garage", "Ring"]));
  expect(screen.getByLabelText<HTMLSelectElement>("Where").selectedOptions[0]?.textContent).toBe("Under Spare wheel");
});

test("a paste of 10 lines adds each as Plain, list items kept, in order, sent one at a time; Undo takes them all back", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Packing", [["Already here", "plain"]]);
  let inFlight = 0;
  let most = 0;
  const act = sam.api.act;
  sam.api.act = async (command): Promise<ActAnswer> => {
    most = Math.max(most, ++inFlight);
    await new Promise((settle) => setTimeout(settle, 2));
    inFlight--;
    return act(command);
  };
  await open(sam, "Packing");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  const pasted = ["Call the vet", "- passports", "", "Book a van:", ...[5, 6, 7, 8, 9, 10, 11].map((n) => `Thing ${n}`)].join("\n");

  fireEvent.paste(box(), { clipboardData: { getData: () => pasted } });

  // Shown with their labels first (ui check, 16 Dec): nothing is added until Sam says so.
  const preview = within(screen.getByRole("list", { name: "Pasted lines" }));
  expect(preview.getAllByRole("listitem").slice(0, 3).map((item) => item.textContent)).toEqual(["Call the vetPlain", "• passportsList item", "Book a van:Plain"]);
  expect(sam.stored().lines).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Add 10 lines" }));

  expect(screen.queryByRole("list", { name: "Pasted lines" })).toBeNull();
  expect(screen.getByRole("status").textContent).toBe("Added 10 lines at the top.Undo");
  const expected = ["Call the vet", "passports", "Book a van:", ...[5, 6, 7, 8, 9, 10, 11].map((n) => `Thing ${n}`), "Already here"];
  await vi.waitFor(() => expect(sam.stored().lines.toSorted((a, b) => (a.position < b.position ? -1 : 1)).map((line) => line.words)).toEqual(expected));
  expect(most).toBe(1);
  expect(sam.stored().lines.filter((line) => line.kind !== "plain")).toEqual([]);
  expect(sam.stored().lines.find((line) => line.words === "passports")?.listItem).toBe(true);

  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
  await vi.waitFor(() => expect(sam.stored().lines.filter((line) => line.removedAt === undefined).map((line) => line.words)).toEqual(["Already here"]));
});

test("a slow paste (3.6 s for 10 on the real table): all 10 show at once, each says Not saved yet until its own answer comes", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Packing", []);
  const answers: (() => void)[] = [];
  const send = sam.api.act;
  sam.api.act = (command) => new Promise<void>((answer) => answers.push(answer)).then(() => send(command));
  await open(sam, "Packing");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  const pasted = Array.from({ length: 10 }, (_, n) => `Thing ${n + 1}`);

  fireEvent.paste(box(), { clipboardData: { getData: () => pasted.join("\n") } });
  fireEvent.click(screen.getByRole("button", { name: "Add 10 lines" }));

  const marked = () => lines().filter((line) => line?.startsWith("Thing")).map((line) => line?.endsWith("Not saved yet"));
  expect(marked()).toEqual(pasted.map(() => true));
  for (let saved = 1; saved <= 3; saved++) {
    await vi.waitFor(() => expect(answers).toHaveLength(saved));
    answers[saved - 1]?.();
    await vi.waitFor(() => expect(marked()).toEqual(pasted.map((_, n) => n >= saved)));
  }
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
