import { expect, test } from "vitest";
import { positionBetween, sectionOf, type Line, type LineId, type LineKind, type LocalDate, type Position } from "../domain";
import { movedSaid, movedTo, whereSaid, type Carried } from "./moving";

const today = "2026-12-19" as LocalDate;

/** A page in order: each line's key after the one before. */
function pageOf(...lines: [string, LineKind?][]): Line[] {
  let position: Position | undefined;
  return lines.map(([words, kind = "plain"], n) => {
    position = positionBetween(position, undefined);
    return { id: `l${n}` as LineId, words, kind, position } as Line;
  });
}

const restOf = (page: readonly Line[], moving: readonly Line[]) => page.filter((line) => !moving.includes(line));

const party = pageOf(["Pay deposit", "tick"], ["Food", "heading"], ["Cake", "tick"], ["Crisps"], ["Gifts", "heading"], ["Card"]);
const at = (text: string) => party.find((line) => line.words === text) as Line;
/** What moves with the line with these words: it, or its section. */
const movingWith = (text: string): Carried => {
  const line = at(text);
  return line.kind === "heading" ? (sectionOf(line, party).map((id) => party.find((each) => each.id === id)) as unknown as Carried) : [line];
};

test.each([
  ["the top", 0],
  ["between two lines", 2],
  ["the end", 5],
])("new keys at %s fall between the neighbours there, and the page reads in the new order", (_what, slot) => {
  const moving: Carried = [at("Crisps")];
  const rest = restOf(party, moving);
  const moved = movedTo(rest, moving, slot);
  const placed = [...rest.slice(0, slot), { ...at("Crisps"), position: moved?.[0]?.to }, ...rest.slice(slot)];
  expect(moved?.[0]).toMatchObject({ lineId: at("Crisps").id, from: at("Crisps").position });
  expect(placed.map((line) => line.position)).toEqual(placed.map((line) => line.position).toSorted());
});

test("a section's keys keep its lines together and in order, between its new neighbours", () => {
  const moving = movingWith("Food");
  const rest = restOf(party, moving);
  const moved = movedTo(rest, moving, 3) ?? [];
  expect(moved.map((line) => line.lineId)).toEqual(moving.map((line) => line.id));
  const keys = moved.map((line) => line.to);
  expect(keys).toEqual(keys.toSorted());
  expect(new Set(keys).size).toBe(3);
  expect(keys[0] && keys[0] > at("Card").position).toBe(true);
});

test("between two lines that share a key, no key fits: no move", () => {
  const [a, b, c] = pageOf(["A"], ["B"], ["C"]) as [Line, Line, Line];
  const tied = [a, { ...b, position: a.position }];
  expect(movedTo(tied, [c], 1)).toBeUndefined();
});

test.each([
  ["under a heading: its name", "Card", 2, "Moved Card to Food."],
  ["at the very top", "Card", 0, "Moved Card to the top."],
  ["at the end, after the last heading's lines", "Pay deposit", 5, "Moved Pay deposit to Gifts."],
])("the toast names the line and where it went: %s", (_what, line, slot, said) => {
  const moving = movingWith(line);
  expect(movedSaid(restOf(party, moving), moving, slot, today)).toBe(said);
});

test.each([
  ["between loose lines above every heading, it doesn't guess a place", 1, "Moved Ring Jo."],
  ["last on a page with no headings", 2, "Moved Ring Jo to the end."],
])("the toast for a loose line %s", (_what, slot, said) => {
  const page = pageOf(["Pay deposit"], ["Book hall"], ["Ring Jo"], ...(slot === 1 ? [["Food", "heading"] as [string, LineKind]] : []));
  const moving: Carried = [page[2] as Line];
  expect(movedSaid(restOf(page, moving), moving, slot, today)).toBe(said);
});

test.each([
  ["Food", 1, "Moved Food and its 2 lines above Gifts."],
  ["Food", 3, "Moved Food and its 2 lines to the end."],
  ["Gifts", 1, "Moved Gifts and its 1 line above Food."],
])("a section's toast counts its lines and says where: %s to %i", (heading, slot, said) => {
  const moving = movingWith(heading);
  expect(movedSaid(restOf(party, moving), moving, slot, today)).toBe(said);
});

test.each([
  ["under a heading, counted in its section", "Card", 2, "Card, under Food, 1 of 3"],
  ["at the end of a section", "Card", 4, "Card, under Food, 3 of 3"],
  ["above every heading", "Card", 0, "Card, at the top, 1 of 2"],
])("where a moving line is, said aloud: %s", (_what, line, slot, said) => {
  const moving = movingWith(line);
  expect(whereSaid(restOf(party, moving), moving, slot, today)).toBe(said);
});

test.each([
  [1, "Food and its 2 lines, above Gifts"],
  [3, "Food and its 2 lines, at the end"],
])("where a moving section is, said aloud, slot %i", (slot, said) => {
  const moving = movingWith("Food");
  expect(whereSaid(restOf(party, moving), moving, slot, today)).toBe(said);
});
