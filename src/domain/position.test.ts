import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { uuidv7At } from "./fixtures";
import type { LineId } from "./ids";
import { byPosition, positionBetween, positionFrom, type Position } from "./position";

const key = (raw: string) => raw as Position;
/** A key's shape: base-36 digits, not ending in "0". */
const wellFormed = (made: string) => /^[0-9a-z]*[1-9a-z]$/.test(made);

describe("a key between two others", () => {
  test.each([
    ["an empty page", undefined, undefined],
    ["the start of a page", undefined, "i"],
    ["the end of a page", "i", undefined],
    ["the smallest digit", undefined, "01"],
    ["the largest digit at the end", "zz", undefined],
  ])("sorts strictly between them, for %s", (_where, before, after) => {
    const made = positionBetween(before === undefined ? undefined : key(before), after === undefined ? undefined : key(after));

    if (before !== undefined) expect(made > before).toBe(true);
    if (after !== undefined) expect(made < after).toBe(true);
    expect(wellFormed(made)).toBe(true);
  });

  test("for any two keys in order, and refused for two that are equal or the wrong way round (property)", () => {
    const keys = fc.stringMatching(/^[0-9a-z]{0,8}[1-9a-z]$/);
    fc.assert(
      fc.property(keys, keys, (a, b) => {
        if (a >= b) {
          expect(() => positionBetween(key(a), key(b))).toThrow();
          return;
        }
        const made = positionBetween(key(a), key(b));
        expect(key(a) < made && made < key(b)).toBe(true);
        expect(wellFormed(made)).toBe(true);
      }),
    );
  });

  test.each([
    ["no key", undefined, ""],
    ["a key that is only 0", undefined, "0"],
    ["a key ending in 0", "a", "a0"],
    ["capitals", undefined, "A"],
    ["other characters", "i-1", undefined],
  ])("a badly formed key (%s) is refused, never looped on", (_what, before, after) => {
    expect(() => positionBetween(before === undefined ? undefined : key(before), after === undefined ? undefined : key(after))).toThrow();
  });

  test("for any strings at all it gives a key between them or throws, and never loops (property)", () => {
    const anything = fc.option(fc.oneof(fc.string({ maxLength: 6 }), fc.stringMatching(/^[0-9a-z]{0,6}$/)), { nil: undefined });
    fc.assert(
      fc.property(anything, anything, (a, b) => {
        let made: Position;
        try {
          made = positionBetween(a === undefined ? undefined : key(a), b === undefined ? undefined : key(b));
        } catch {
          return;
        }
        expect(wellFormed(made)).toBe(true);
        if (a !== undefined) expect(made > a).toBe(true);
        if (b !== undefined) expect(made < b).toBe(true);
      }),
    );
  });

  test.each([
    ["equal", "i", "i"],
    ["the wrong way round", "j", "i"],
  ])("two keys that are %s are refused, never looped on", (_what, before, after) => {
    expect(() => positionBetween(key(before), key(after))).toThrow();
  });

  test.each([
    ["the start", (keys: Position[]) => positionBetween(undefined, keys[0])],
    ["the end", (keys: Position[]) => positionBetween(keys.at(-1), undefined)],
    ["one gap", (keys: Position[]) => positionBetween(keys[0], keys[1])],
  ])("1,000 lines added at %s stay in order, each key under 1,000 characters", (_where, add) => {
    const keys = [positionBetween(undefined, undefined)];
    keys.push(positionBetween(keys[0], undefined));
    for (let n = 0; n < 1000; n += 1) {
      keys.push(add(keys));
      keys.sort();
    }

    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.every((made) => wellFormed(made) && made.length <= 1000)).toBe(true);
  });
});

test("lines sort by position, and two lines with the same position by id, so both stay in a fixed order", () => {
  const line = (position: string, n: number) => ({ position: key(position), id: uuidv7At<LineId>(Date.UTC(2026, 11, 15), n) });
  const samsLine = line("i", 1);
  const josLine = line("i", 2);
  const first = line("a", 3);

  expect([josLine, samsLine, first].toSorted(byPosition)).toEqual([first, samsLine, josLine]);
  expect(byPosition(samsLine, samsLine)).toBe(0);
});

describe("a key sent by the app", () => {
  test("is read when it has a key's shape", () => {
    fc.assert(
      fc.property(fc.array(fc.boolean(), { maxLength: 30 }), (steps) => {
        let made = positionBetween(undefined, undefined);
        for (const toEnd of steps) made = toEnd ? positionBetween(made, undefined) : positionBetween(undefined, made);
        return positionFrom(made) === made;
      }),
    );
    expect(positionFrom("z".repeat(1000))).toBe("z".repeat(1000));
  });

  test.each<[string, unknown]>([
    ["no key", ""],
    ["a key ending in 0, which would be a second key for the same place", "i0"],
    ["capitals", "I"],
    ["other characters", "i-1"],
    ["a key over 1,000 digits", "z".repeat(1001)],
    ["a number", 5],
    ["nothing", undefined],
  ])("is refused for %s", (_what, sent) => {
    expect(positionFrom(sent)).toBeUndefined();
  });
});
