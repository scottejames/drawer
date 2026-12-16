import { describe, expect, test } from "vitest";
import { jo, lineOn, projectBy, sam } from "../fixtures";
import type { Line, LineFields } from "../records";
import { infer, inferChange, keepsWords, sectionOf, wordsToEdit, type Section } from "./infer";

const done = { done: { by: jo.personId, at: "2026-12-14T09:00:00.000Z" } } as LineFields;
const dropped = { dropped: { by: jo.personId, at: "2026-12-14T09:00:00.000Z" } } as LineFields;

/** A section called "Tyres" holding lines of these kinds. */
function tyres(...kinds: LineFields[]): Section {
  return { name: "Tyres", lines: kinds.map((fields, n) => lineOn(projectBy(sam, 1), n, fields)) };
}
const tick: LineFields = { kind: "tick" };
const plain: LineFields = { kind: "plain" };
const tickHeavy = tyres(tick, tick, plain);
const plainHeavy = tyres(plain, plain, tick);

describe("cue 0: a list item", () => {
  test.each(["- Milk", "* Milk", "• Milk", "  -   Milk  "])("%j is a list item, the marker kept as the flag, not the words", (typed) => {
    expect(infer(typed, undefined)).toEqual({ kind: "plain", listItem: true, words: "Milk", label: "List item" });
  });

  test("no other cue is tried: a heading or a verb after the marker stays a list item, even in a tick-heavy section", () => {
    expect(infer("- Tyres:", tickHeavy)).toMatchObject({ kind: "plain", listItem: true, words: "Tyres:" });
    expect(infer("- Buy milk", tickHeavy)).toMatchObject({ kind: "plain", listItem: true, words: "Buy milk", label: "List item" });
  });

  test("a bare marker is an empty list item, which ends the list", () => {
    expect(infer("- ", undefined)).toMatchObject({ kind: "plain", listItem: true, words: "" });
  });

  test.each(["-5 degrees tonight", "*important", "Milk - and eggs"])("%j has no marker at the start, so isn't one", (typed) => {
    expect(infer(typed, undefined)).not.toHaveProperty("listItem");
  });
});

describe("cue 4: a heading", () => {
  test.each([
    ["Tyres:", "Tyres"],
    ["Who to ask :", "Who to ask"],
    ["Things to take camping:", "Things to take camping"],
  ])("%j is a Heading, saved without its colon", (typed, words) => {
    expect(infer(typed, undefined)).toEqual({ kind: "heading", words, label: "Heading" });
  });

  test.each(["Five words is too many:", "Tyres: Kwik Fit", "Call: Jo", ":", "@Jo:", "Ring @Bob:"])("%j isn't a heading", (typed) => {
    expect(infer(typed, undefined).kind).not.toBe("heading");
  });

  test("comes before the section, so a heading typed into a tick-heavy section is still a heading", () => {
    expect(infer("Spares:", tickHeavy)).toMatchObject({ kind: "heading", label: "Heading" });
  });
});

describe("cue 5: the section", () => {
  test("the same words get a different label under a tick-heavy section, and the label says why", () => {
    expect(infer("Spare wheel", undefined)).toEqual({ kind: "plain", words: "Spare wheel", label: "Plain" });
    expect(infer("Spare wheel", tickHeavy)).toEqual({ kind: "tick", words: "Spare wheel", label: "Tick (like the rest of Tyres)" });
  });

  test("a Plain-heavy section overrules the verb list, and says so", () => {
    expect(infer("Call the garage", plainHeavy)).toEqual({ kind: "plain", words: "Call the garage", label: "Plain (like the rest of Tyres)" });
  });

  test("a Plain-heavy section isn't named when it agrees with the words anyway", () => {
    expect(infer("Spare wheel", plainHeavy).label).toBe("Plain");
  });

  test.each([
    ["two lines", tyres(tick, tick)],
    ["a tie", tyres(tick, tick, plain, plain)],
    ["done Ticks, which are a record", tyres(tick, { ...tick, ...done }, { ...tick, ...done }, plain)],
    ["dropped lines, which are gone from the work", tyres(tick, { ...tick, ...dropped }, { ...tick, ...dropped })],
    ["headings, which aren't Ticks or Plain", tyres(tick, tick, { kind: "heading" })],
    ["an empty section", tyres()],
  ])("has no opinion with %s", (_what, section) => {
    expect(infer("Spare wheel", section)).toMatchObject({ kind: "plain", label: "Plain" });
  });

  test("with no opinion, the verb list decides: a tie doesn't overrule it", () => {
    expect(infer("Call the garage", tyres(tick, tick, plain, plain))).toEqual({ kind: "tick", words: "Call the garage", label: "Tick" });
  });

  test("a list item counts as Plain", () => {
    expect(infer("Call the garage", tyres({ ...plain, listItem: true }, { ...plain, listItem: true }, tick)).kind).toBe("plain");
  });

  test.each(["Tyres Fri", "Tyres 17/12", "Tyres tomorrow", "Tyres 18 Dec", "Tyres Dec 18th"])(
    "%j still follows the section, but the label doesn't name it: the words hold a date the reader can't read yet",
    (typed) => {
      expect(infer(typed, tickHeavy)).toMatchObject({ kind: "tick", label: "Tick" });
    },
  );

  test("before anything is typed, the label says what the section would make", () => {
    expect(infer("", tickHeavy)).toEqual({ kind: "tick", words: "", label: "Tick (like the rest of Tyres)" });
    expect(infer("", undefined)).toEqual({ kind: "plain", words: "", label: "Plain" });
  });
});

describe("cue 6: the verb list", () => {
  test.each(["Call the garage", "pick up the van", "Pick  up the van", "Ask @Jo about Sat", "Pay £30 deposit", "Renew Zoë's pass"])(
    "%j starts with a verb, then a word: a Tick",
    (typed) => {
      expect(infer(typed, undefined)).toMatchObject({ kind: "tick", label: "Tick" });
    },
  );

  test.each(["Call: Mon", "Buy 2 tyres", "Callum's number", "Get", "Order number 4471", "Garage to call back"])(
    "%j isn't a verb then a word: Plain",
    (typed) => {
      expect(infer(typed, undefined).kind).toBe("plain");
    },
  );
});

describe("tapping the label (Plain or Tick)", () => {
  test("Plain keeps the words exactly, whatever cue they hold, apart from a list marker", () => {
    expect(infer("Tyres:", tickHeavy, "plain")).toEqual({ kind: "plain", words: "Tyres:", label: "Plain" });
    expect(infer("Call the garage", undefined, "plain")).toEqual({ kind: "plain", words: "Call the garage", label: "Plain" });
    expect(infer("- Milk", undefined, "plain")).toMatchObject({ kind: "plain", listItem: true });
  });

  test("Tick makes a Tick, even under a Plain-heavy section, and takes a list marker off the words", () => {
    expect(infer("Spare wheel", plainHeavy, "tick")).toEqual({ kind: "tick", words: "Spare wheel", label: "Tick" });
    expect(infer("- Buy milk", undefined, "tick")).toEqual({ kind: "tick", words: "Buy milk", label: "Tick" });
  });
});

describe("the section a line goes into", () => {
  const project = projectBy(sam, 1);
  const first = lineOn(project, 0, { kind: "tick" });
  const tyresHeading = lineOn(project, 1, { kind: "heading", words: "Tyres" });
  const tyre1 = lineOn(project, 2, { kind: "tick" });
  const tyre2 = lineOn(project, 3, { kind: "tick" });
  const sparesHeading = lineOn(project, 4, { kind: "heading", words: "Spares" });
  const spare = lineOn(project, 5);
  const page: Line[] = [first, tyresHeading, tyre1, tyre2, sparesHeading, spare];

  test("under a heading: the lines up to the next heading", () => {
    expect(sectionOf(page, tyresHeading.id)).toEqual({ name: "Tyres", lines: [tyre1, tyre2] });
  });

  test("at the end: the last heading's section", () => {
    expect(sectionOf(page, "end")).toEqual({ name: "Spares", lines: [spare] });
    expect(sectionOf(page, sparesHeading.id)).toEqual(sectionOf(page, "end"));
  });

  test("at the end of a page with no headings: the whole page", () => {
    const noHeadings = [first, tyre1, tyre2];
    expect(sectionOf(noHeadings, "end")).toEqual({ name: "the page", lines: noHeadings });
  });

  test("a heading with nothing under it is an empty section", () => {
    expect(sectionOf([...page, lineOn(project, 6, { kind: "heading", words: "Notes" })], "end")).toEqual({ name: "Notes", lines: [] });
  });

  test("a dropped heading starts no section: its lines belong to the heading above", () => {
    const droppedSpares = { ...sparesHeading, dropped: { by: jo.personId, at: "2026-12-14T09:00:00.000Z" } } as Line;
    const withDropped = [first, tyresHeading, tyre1, tyre2, droppedSpares, spare];

    expect(sectionOf(withDropped, "end")).toEqual({ name: "Tyres", lines: [tyre1, tyre2, droppedSpares, spare] });
    // Adding right under the struck-through heading adds to the section it's in.
    expect(sectionOf(withDropped, droppedSpares.id)).toEqual(sectionOf(withDropped, "end"));
    // With no heading above it, it's in no section, like the top of the page.
    expect(sectionOf([first, droppedSpares, spare, tyresHeading, tyre1], droppedSpares.id)).toBeUndefined();
  });

  test("the top of the page, or a line that isn't a heading, is no section", () => {
    expect(sectionOf(page, "top")).toBeUndefined();
    expect(sectionOf(page, first.id)).toBeUndefined();
  });
});

describe("an Idea's words as a line", () => {
  test("may lose only the list marker or a heading's colon, and their outer spaces", () => {
    expect(keepsWords(" Book the van ", "Book the van")).toBe(true);
    expect(keepsWords("- Milk", "Milk")).toBe(true);
    expect(keepsWords("Tyres:", "Tyres")).toBe(true);
    expect(keepsWords("Book the van", "Book the van!")).toBe(false);
    expect(keepsWords("Book the van", "Book")).toBe(false);
  });

  test("are what infer saves, for every cue", () => {
    for (const idea of ["- Milk", "Tyres:", "Call the garage", "  Spare wheel  "]) {
      expect(keepsWords(idea, infer(idea, tickHeavy).words)).toBe(true);
    }
  });
});

describe("the line editor: a saved kind changes only for a cue in the new words, or the person's tap", () => {
  const saved = (fields: Partial<Line>) => lineOn(projectBy(sam, 1), 1, fields);

  test.each([
    ["a typo fixed on a Tick stays a Tick, verb or not", saved({ kind: "tick", words: "Measure the gap" }), "Measure the gaps", undefined, { kind: "tick", words: "Measure the gaps", label: "Tick" }],
    ["a Plain line starting with a verb stays Plain", saved({ kind: "plain", words: "Note" }), "Ring the garage", undefined, { kind: "plain", words: "Ring the garage", label: "Plain" }],
    ["a list marker makes a list item", saved({ kind: "tick", words: "Milk" }), "- Milk", undefined, { kind: "plain", listItem: true, words: "Milk", label: "List item" }],
    ["a list item's marker taken away makes it Plain", saved({ kind: "plain", listItem: true, words: "Milk" }), "Milk", undefined, { kind: "plain", words: "Milk", label: "Plain" }],
    ["a heading's ':' makes a heading", saved({ kind: "plain", words: "Tyres" }), "Tyres:", undefined, { kind: "heading", words: "Tyres", label: "Heading" }],
    ["a heading's ':' taken away makes it Plain", saved({ kind: "heading", words: "Tyres" }), "Tyres", undefined, { kind: "plain", words: "Tyres", label: "Plain" }],
    ["the Tick tap", saved({ kind: "plain", words: "Milk" }), "Milk", "tick" as const, { kind: "tick", words: "Milk", label: "Tick" }],
    ["the Plain tap", saved({ kind: "tick", words: "Milk" }), "Milk", "plain" as const, { kind: "plain", words: "Milk", label: "Plain" }],
    // A cue counts only if it's new (P19): a pasted "Book a van:" was saved Plain, and stays so.
    ["a Plain line whose words already end in ':', saved unchanged, stays Plain", saved({ kind: "plain", words: "Book a van:" }), "Book a van:", undefined, { kind: "plain", words: "Book a van:", label: "Plain" }],
    ["a typo fixed in it stays Plain, ':' and all", saved({ kind: "plain", words: "Book a vna:" }), "Book a van:", undefined, { kind: "plain", words: "Book a van:", label: "Plain" }],
    ["a Tick whose words end in ':' stays a Tick", saved({ kind: "tick", words: "Ring them:" }), "Ring them back:", undefined, { kind: "tick", words: "Ring them back:", label: "Tick" }],
    ["the ':' taken away and typed again is still the same cue", saved({ kind: "plain", words: "Book a van:" }), "Book a van", undefined, { kind: "plain", words: "Book a van", label: "Plain" }],
  ])("%s", (_case, line, typed, escape, shown) => {
    expect(inferChange(line, typed, escape)).toEqual(shown);
  });

  test("the words a line opens with in the editor give back its kind", () => {
    for (const line of [saved({ kind: "plain", listItem: true, words: "Milk" }), saved({ kind: "heading", words: "Tyres" }), saved({ kind: "tick", words: "Milk" })]) {
      expect(inferChange(line, wordsToEdit(line))).toMatchObject({ kind: line.kind, words: line.words, ...(line.listItem && { listItem: true }) });
    }
  });
});
