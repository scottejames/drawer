import { describe, expect, test } from "vitest";
import { lineOn, projectBy, sam } from "../fixtures";
import type { Line } from "../records";
import { infer, inferEdited, inferPasted, linkToEdit, wordsToEdit } from "./infer";

/** A saved line of this kind, as the line above where a new one lands. */
const above = (fields: Partial<Line>) => lineOn(projectBy(sam, 1), 1, fields);
const tick = above({ kind: "tick", words: "Ring the garage" });
const listItem = above({ kind: "plain", listItem: true, words: "Milk" });
const heading = above({ kind: "heading", words: "Tyres" });
const plain = above({ kind: "plain", words: "Kwik Fit is cheapest" });
const blank = above({ kind: "plain", words: "" });

// Scott, 16 Dec: what a line is comes from what's typed, the same way every time.
describe("a heading: any line ending in ':'", () => {
  test.each([
    ["Tyres:", "Tyres"],
    ["Another heading here:", "Another heading here"],
    ["These are key features:", "These are key features"],
    ["  Things to take to the campsite in July:  ", "Things to take to the campsite in July"],
    // Colons before the end too (review 5, finding 3).
    ["Day 1: Saturday:", "Day 1: Saturday"],
    ["Kit's 10:30 train:", "Kit's 10:30 train"],
    ["Good sites https://pitchup.com:", "Good sites https://pitchup.com"],
  ])("%j is a heading, the ':' not kept, with no word limit", (typed, words) => {
    expect(infer(typed, undefined)).toEqual({ kind: "heading", words, label: "Heading", offers: ["keepPlain"] });
  });

  test("a second heading, typed under a first, is a heading (Scott's case on the test site)", () => {
    expect(infer("These are key features:", heading)).toMatchObject({ kind: "heading" });
    expect(infer("These are key features:", tick)).toMatchObject({ kind: "heading" });
  });

  test("a tap made on another label never blocks it", () => {
    expect(infer("Another heading here:", undefined, "plain")).toMatchObject({ kind: "heading" });
    expect(infer("Another heading here:", undefined, "tick")).toMatchObject({ kind: "heading" });
  });

  test("a tap on the Heading label keeps it Plain, ':' and all (Scott, 16 Dec, Q14)", () => {
    expect(infer("These are key features:", undefined, "keepPlain")).toEqual({ kind: "plain", words: "These are key features:", label: "Plain", offers: [], keptPlain: true });
    // Once the ':' is gone there's no heading to keep Plain, so nothing to offer back.
    expect(infer("These are key features", undefined, "keepPlain")).toEqual({ kind: "plain", words: "These are key features", label: "Plain", offers: ["tick"] });
  });

  test("- Things to pack: a marker at the start wins over the ':' at the end (Scott, 16 Dec, Q16)", () => {
    expect(infer("- Things to pack:", undefined)).toEqual({ kind: "plain", listItem: true, words: "Things to pack:", label: "List item", offers: ["tick"] });
  });

  test.each(["Tyres: Kwik Fit", ":"])("%j isn't a heading", (typed) => {
    expect(infer(typed, undefined).kind).not.toBe("heading");
  });

  // Scott, 17 Dec 2026 (#34): a line ending ":" is always a Heading, "@Name" in it and all.
  test.each([["Ring @Bob:", "Ring @Bob"], ["@Jo:", "@Jo"]])("%j is a heading", (typed, words) => {
    expect(infer(typed, undefined)).toMatchObject({ kind: "heading", words });
  });
});

describe("a list item: '- ' at the start", () => {
  test.each(["- Milk", "  -   Milk  "])("%j is a list item, the marker kept as the flag", (typed) => {
    expect(infer(typed, undefined)).toEqual({ kind: "plain", listItem: true, words: "Milk", label: "List item", offers: ["tick"] });
  });

  test.each(["* Milk", "• Milk", "-5 degrees tonight", "Milk - and eggs"])("%j isn't one: only '- ' is a marker", (typed) => {
    expect(infer(typed, undefined)).toEqual({ kind: "plain", words: typed.trim(), label: "Plain", offers: ["tick"] });
  });
});

describe("a Tick: '-- ' or a long dash at the start", () => {
  test.each(["-- Ring the garage", "—Ring the garage", "— Ring the garage", "  --   Ring the garage"])("%j is a Tick", (typed) => {
    expect(infer(typed, undefined)).toEqual({ kind: "tick", words: "Ring the garage", label: "Tick", offers: ["plain"] });
  });

  test("no verb guess: 'Ring the garage' alone is Plain", () => {
    expect(infer("Ring the garage", undefined)).toEqual({ kind: "plain", words: "Ring the garage", label: "Plain", offers: ["tick"] });
  });
});

describe("no marker: like the line directly above", () => {
  test("after a Tick, a Tick: a checklist typed with '--' once", () => {
    expect(infer("Check the spare", tick)).toEqual({ kind: "tick", words: "Check the spare", label: "Tick (like the line above)", offers: ["plain"] });
  });

  test("after a list item, a list item", () => {
    expect(infer("Eggs", listItem)).toEqual({ kind: "plain", listItem: true, words: "Eggs", label: "List item (like the line above)", offers: ["tick"] });
  });

  test.each([
    ["a heading", heading],
    ["a Plain line", plain],
    ["a blank line, which resets", blank],
    ["nothing, at the top", undefined],
  ])("after %s, Plain", (_case, line) => {
    expect(infer("Check the spare", line)).toEqual({ kind: "plain", words: "Check the spare", label: "Plain", offers: ["tick"] });
  });

  test("a marker always wins, over the line above and over a ':'", () => {
    expect(infer("- Things to pack:", undefined)).toMatchObject({ kind: "plain", listItem: true, words: "Things to pack:" });
    expect(infer("- Eggs", tick)).toMatchObject({ kind: "plain", listItem: true });
    expect(infer("-- Eggs", listItem)).toMatchObject({ kind: "tick" });
    expect(infer("Eggs:", tick)).toMatchObject({ kind: "heading" });
  });
});

describe("a tap on the label: this line only", () => {
  test("Plain or Tick, whatever the marker or the line above", () => {
    expect(infer("Check the spare", tick, "plain")).toEqual({ kind: "plain", words: "Check the spare", label: "Plain", offers: ["tick"] });
    expect(infer("- Milk", undefined, "tick")).toEqual({ kind: "tick", words: "Milk", label: "Tick", offers: ["plain"] });
    expect(infer("-- Milk", undefined, "plain")).toEqual({ kind: "plain", words: "Milk", label: "Plain", offers: ["tick"] });
  });
});

test.each(["  ", "-", "- ", "--", "-- ", "—", "— "])("%j, a marker with nothing after it, is a blank line", (typed) => {
  expect(infer(typed, tick)).toEqual({ kind: "plain", words: "", label: "Blank line", offers: [] });
});

test("a list of bare links carries on: a line after a list item with no words is a list item", () => {
  expect(infer("https://b.example.com", above({ kind: "plain", listItem: true, words: "" }))).toMatchObject({ kind: "plain", listItem: true });
});

describe("a paste: each line read exactly as typing would (ui test 4, #5; Scott's Q1, any line)", () => {
  test("headings, markers, the line above, and an empty line as a blank line", () => {
    const read = inferPasted("\nPasted:\n- pa\n-- pb\npc\n\nlast\n\n", undefined);
    expect(read.map((line) => [line.kind, line.listItem, line.words])).toEqual([
      ["heading", undefined, "Pasted"],
      ["plain", true, "pa"],
      ["tick", undefined, "pb"],
      // Like the line above, as typed.
      ["tick", undefined, "pc"],
      ["plain", undefined, ""],
      ["plain", undefined, "last"],
    ]);
  });

  test("the first line follows the line where the paste lands", () => {
    expect(inferPasted("Pegs\nMallet", tick).map(({ kind }) => kind)).toEqual(["tick", "tick"]);
  });
});

describe("the line editor: the words open with their marker, and Save reads them again", () => {
  test.each([
    [{ kind: "tick", words: "Ring the garage" }, "-- Ring the garage"],
    [{ kind: "plain", listItem: true, words: "Milk" }, "- Milk"],
    [{ kind: "heading", words: "Tyres" }, "Tyres:"],
    [{ kind: "plain", words: "Kwik Fit" }, "Kwik Fit"],
  ] as const)("%o opens as %j, which reads back as the same kind", (line, opened) => {
    expect(wordsToEdit(line)).toBe(opened);
    expect(infer(opened, undefined)).toMatchObject(line);
  });
});

describe("editing a link line (review 7): the box shows its name, and the kind is judged with the address put back", () => {
  const url = "https://www.eastwickfarm.example.com/camping";
  const link = (fields: Partial<Line>) => above({ words: "", link: { url }, ...fields });

  test.each([
    ["a bare link", link({}), "eastwickfarm.example.com"],
    ["a bare link with its title", link({ link: { url, title: "Eastwick Farm" } }), "Eastwick Farm"],
    ["a named Tick", link({ kind: "tick", words: "Book it" }), "-- Book it"],
    ["a heading", link({ kind: "heading", words: "Good sites" }), "Good sites:"],
    ["a line with no link", above({ words: "Ring Smiths" }), "Ring Smiths"],
  ])("%s opens with its name and marker", (_what, line, opened) => {
    expect(linkToEdit(line)).toBe(opened);
  });

  test.each([
    ["Read this:", link({ words: "Read this:" }), undefined, { kind: "plain", words: "Read this:" }],
    ["Good sites:", link({ kind: "heading", words: "Good sites" }), undefined, { kind: "heading", words: "Good sites" }],
    ["Good sites:", link({ kind: "heading", words: "Good sites" }), "keepPlain", { kind: "plain", words: "Good sites:" }],
    // An address typed in the box stays as words; only the line's own address comes back out.
    ["See https://pitchup.com too", link({ words: "Campsite" }), undefined, { kind: "plain", words: "See https://pitchup.com too" }],
    [url, link({ words: "Campsite" }), undefined, { kind: "plain", words: url }],
    // The box as it opened: the words stay as stored, "" for a bare link, whatever the kind becomes.
    ["eastwickfarm.example.com", link({}), "tick", { kind: "tick", words: "" }],
    ["Eastwick Farm", link({ link: { url, title: "Eastwick Farm" } }), undefined, { kind: "plain", words: "" }],
  ] as const)("%j on %#", (text, line, escape, read) => {
    expect(inferEdited(text, line, escape)).toMatchObject(read);
  });
});
