import { describe, expect, test } from "vitest";
import { following, goesAfter, placedAt, placesFor, whereAfter } from "./adding";
import { lineOn, projectBy, sam } from "./fixtures";
import { byPosition } from "./position";
import type { Line } from "./records";

const project = projectBy(sam, 1);
/** A page: an intro line, "Tyres:" with two lines, then "Garage:" with one. */
const intro = lineOn(project, 1, { words: "Intro" });
const tyres = lineOn(project, 2, { kind: "heading", words: "Tyres" });
const nut = lineOn(project, 3, { words: "Nut" });
const pressure = lineOn(project, 4, { words: "Pressure" });
const garage = lineOn(project, 5, { kind: "heading", words: "Garage" });
const ring = lineOn(project, 6, { kind: "tick", words: "Ring" });
const page = [intro, tyres, nut, pressure, garage, ring];

/** The page's words in order once lines with these keys are added. */
function wordsWith(lines: readonly Line[], keys: readonly string[]): string[] {
  const added = keys.map((position, n) => lineOn(project, 20 + n, { words: `New ${n + 1}`, position: position as Line["position"] }));
  return [...lines, ...added].toSorted(byPosition).map((line) => line.words);
}

describe("where a new line goes", () => {
  test.each([
    ["the top of the page", "top" as const, ["New 1", "Intro", "Tyres", "Nut", "Pressure", "Garage", "Ring"]],
    // One choice, one place: right under the heading, where it's seen, whether opened there or picked (re-check 8).
    ["under a heading: right under it", tyres.id, ["Intro", "Tyres", "New 1", "Nut", "Pressure", "Garage", "Ring"]],
    ["the end", "end" as const, ["Intro", "Tyres", "Nut", "Pressure", "Garage", "Ring", "New 1"]],
  ])("%s", (_where, where, words) => {
    expect(wordsWith(page, placesFor(page, where))).toEqual(words);
  });

  test("after the line just added, so lines typed one after another keep their order", () => {
    expect(wordsWith(page, placesFor(page, tyres.id, nut.id))).toEqual(["Intro", "Tyres", "Nut", "New 1", "Pressure", "Garage", "Ring"]);
  });

  test("a paste of several lines keeps its order, all in the one place, each with a key of its own", () => {
    const keys = placesFor(page, "top", undefined, 3);
    expect(keys.toSorted()).toEqual(keys);
    expect(new Set(keys).size).toBe(3);
    expect(wordsWith(page, placesFor(page, "top", undefined, 3))).toEqual(["New 1", "New 2", "New 3", "Intro", "Tyres", "Nut", "Pressure", "Garage", "Ring"]);
  });

  test("after a line that shares its key with another, the new line goes after both", () => {
    const twin = { ...lineOn(project, 7, { words: "Twin" }), position: nut.position };
    const tied = [...page, twin].toSorted(byPosition);
    expect(wordsWith(tied, placesFor(tied, tyres.id, nut.id))).toEqual(["Intro", "Tyres", "Nut", "Twin", "New 1", "Pressure", "Garage", "Ring"]);
  });

  test("under a heading with nothing under it, or one that's been dropped since (the end), and on an empty page", () => {
    const empty = [tyres, garage, ring];
    expect(wordsWith(empty, placesFor(empty, tyres.id))).toEqual(["Tyres", "New 1", "Garage", "Ring"]);
    const dropped = page.map((line) => (line.id === garage.id ? { ...garage, dropped: { by: sam.personId, at: garage.createdAt } } : line));
    expect(wordsWith(dropped, placesFor(dropped, garage.id))).toEqual(["Intro", "Tyres", "Nut", "Pressure", "Garage", "Ring", "New 1"]);
    expect(wordsWith([], placesFor([], "top"))).toEqual(["New 1"]);
  });
});

describe("where the add box opens", () => {
  test.each([
    ["the section of the last line you added or changed, after it", pressure, { where: tyres.id, after: pressure.id }],
    ["under a heading you added, after it", garage, { where: garage.id, after: garage.id }],
    ["the top, after a line above every heading", intro, { where: "top", after: intro.id }],
    // Scott, 16 Dec: where you can see it, next to the box; the end only when someone picks it in Where.
    // Review 4, Q2: at the end of a long first section, the box opened out of sight.
    ["otherwise right under the first heading", undefined, { where: tyres.id, after: tyres.id }],
  ])("%s", (_case, touched, opens) => {
    expect(whereAfter(page, touched?.id)).toEqual(opens);
  });

  test("the top of a page with no headings, or none at all", () => {
    expect(whereAfter([intro, nut], undefined)).toEqual({ where: "top" });
    expect(whereAfter([], undefined)).toEqual({ where: "top" });
  });
});

describe("where a line went, for the toast (ui check, 16 Dec: it said 'at the top' of a line that wasn't)", () => {
  test.each([
    ["at the top, above everything", "top" as const, undefined, { at: "top" }],
    ["under the heading whose section it's in", tyres.id, undefined, { under: tyres }],
    ["at the end, under the last heading", "end" as const, undefined, { under: garage }],
    ["after a line above every heading: neither top nor end, so nothing", "top" as const, intro.id, undefined],
  ])("%s", (_case, where, after, said) => {
    const [position] = placesFor(page, where, after);
    expect(placedAt(page, position as Line["position"])).toEqual(said);
  });

  test("the end of a page with no headings, and the top of an empty one", () => {
    const [last] = placesFor([intro, nut], "end");
    expect(placedAt([intro, nut], last as Line["position"])).toEqual({ at: "end" });
    const [first] = placesFor([], "end");
    expect(placedAt([], first as Line["position"])).toEqual({ at: "top" });
  });
});

describe("the line the next one goes after, where the add box sits so the new line is next to it", () => {
  test.each([
    ["the top: none, so the box sits above the page", "top" as const, undefined, undefined],
    ["a heading: the heading itself", tyres.id, undefined, tyres.id],
    ["the end: the last line", "end" as const, undefined, ring.id],
    ["after the line just added", tyres.id, nut.id, nut.id],
  ])("%s", (_case, where, after, line) => {
    expect(goesAfter(page, where, after)).toBe(line);
  });
});


describe("what Where says: the line the next one follows, when it isn't just the choice (household check 7)", () => {
  test.each([
    ["the top", "top" as const, undefined, undefined],
    ["under a heading, opened there", tyres.id, tyres.id, undefined],
    ["after the line just added", "top" as const, nut.id, nut],
    ["after the line just added under a heading", tyres.id, nut.id, nut],
    ["a line that's gone: the choice again, as goesAfter does", "end" as const, lineOn(project, 9).id, undefined],
  ])("%s", (_case, where, after, line) => {
    expect(following(page, where, after)).toBe(line);
  });
});
