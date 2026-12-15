import { describe, expect, test } from "vitest";
import { idFrom, newId, serverTime, timeOf, type ActivityId } from "./ids";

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

describe("making a new id", () => {
  const random = Uint8Array.from([0xff, 0xee, 0xdd, 0xcc, 0xbb, 0xaa, 0x99, 0x88, 0x77, 0x66]);
  const ms = Date.UTC(2026, 11, 15, 10, 0, 0);

  test("is a UUIDv7 holding the time, with the version and variant bits set over the random ones", () => {
    expect(newId(ms, random)).toBe("01a27925-0900-7fee-9dcc-bbaa99887766");
  });

  test("reads back at the boundary and gives back its time", () => {
    const id = newId<ActivityId>(ms, random);
    expect(idFrom(id)).toBe(id);
    expect(timeOf(id)).toBe(ms);
  });
});
