import { describe, expect, test } from "vitest";
import { idFrom, serverTime } from "./ids";

describe("reading an id at the boundary", () => {
  test("accepts a UUIDv7 in lower case", () => {
    expect(idFrom("019b2133-7e80-7000-8000-0000000003e9")).toBe("019b2133-7e80-7000-8000-0000000003e9");
  });

  test.each([
    ["a UUIDv4", "019b2133-7e80-4000-8000-0000000003e9"],
    ["the wrong variant", "019b2133-7e80-7000-c000-0000000003e9"],
    ["upper case, which would compare unequal to the same id", "019B2133-7E80-7000-8000-0000000003E9"],
    ["no dashes", "019b21337e80700080000000000003e9"],
    ["words", "not-a-uuid"],
    ["nothing", ""],
    ["a number", 42],
    ["missing", undefined],
  ])("refuses %s", (_what, raw) => {
    expect(idFrom(raw)).toBeUndefined();
  });
});

test("server time is an ISO 8601 UTC string, to the millisecond", () => {
  expect(serverTime(Date.UTC(2026, 11, 15, 10, 0, 0, 5))).toBe("2026-12-15T10:00:00.005Z");
});
