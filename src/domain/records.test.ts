import { describe, expect, test } from "vitest";
import { jo, sam } from "./fixtures";
import { serverTime } from "./ids";
import { sameFields, type LineFields, type Mark } from "./records";

describe("D2's take-back condition: what an action wrote is still there", () => {
  const at = serverTime(Date.UTC(2026, 11, 15, 9));
  const done: Mark = { by: jo.personId, at };

  test("a mark is the same by who and when, whatever order storage kept its keys in", () => {
    const reordered = { at, by: jo.personId } as Mark;

    expect(sameFields<LineFields>({ done: reordered }, {}, { done })).toBe(true);
    expect(sameFields<LineFields>({ done: { by: sam.personId, at } }, {}, { done })).toBe(false);
    expect(sameFields<LineFields>({ done: { by: jo.personId, at: serverTime(Date.UTC(2026, 11, 15, 10)) } }, {}, { done })).toBe(false);
  });

  test("a field the action left absent must still be absent", () => {
    expect(sameFields<LineFields>({ kind: "tick" }, { done }, {})).toBe(true);
    expect(sameFields<LineFields>({ kind: "tick", done }, { done }, {})).toBe(false);
  });

  test("the fields checked are those named in before or after, and no others", () => {
    expect(sameFields<LineFields>({ kind: "plain", dropped: done }, { kind: "tick" }, { kind: "plain" })).toBe(true);
    expect(sameFields<LineFields>({ kind: "tick" }, { kind: "tick" }, { kind: "plain" })).toBe(false);
  });
});
