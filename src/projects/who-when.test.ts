import { describe, expect, test } from "vitest";
import type { Line, LineId, LocalDate, PersonId, ServerTime } from "../domain";
import { addedRuns, dayWord, dayWordOf } from "./who-when";

// Local times, so the tests hold in any time zone: the phone shows its own day.
const at = (day: number, hour = 9) => new Date(2026, 11, day, hour).toISOString() as ServerTime;
const now = new Date(2026, 11, 15, 12);

describe("the day in 'added by Jo, Tue'", () => {
  test.each([
    [at(15, 0), "today"],
    [at(14, 23), "Mon"],
    [at(9), "Wed"],
    [at(8), "8 Dec"],
    [new Date(2025, 11, 16).toISOString() as ServerTime, "16 Dec 2025"],
  ])("%s is %s", (when, word) => {
    expect(dayWord(when, now)).toBe(word);
  });
});

test.each([
  ["2026-12-15", "today"],
  ["2026-12-14", "Mon"],
  ["2026-12-09", "Wed"],
  ["2026-12-08", "8 Dec"],
  ["2025-12-16", "16 Dec 2025"],
])("a day in the Circle's time zone, %s, is said as a time is: %s ('since Tue', 'chased Mon')", (date, word) => {
  expect(dayWordOf(date as LocalDate, "2026-12-15" as LocalDate)).toBe(word);
});

describe("runs of lines one person added together", () => {
  const sam = "sam" as PersonId;
  const jo = "jo" as PersonId;
  const line = (n: number, by: PersonId, fields: Partial<Line> = {}) => ({ id: `l${n}` as LineId, createdBy: by, createdAt: at(14), kind: "plain" as const, ...fields });

  test("show once, on the first line, with how many; a heading, a dropped line, another person or another day starts a new run", () => {
    const lines = [
      line(1, jo),
      line(2, jo),
      line(3, jo),
      line(4, jo, { kind: "heading" }),
      line(5, jo),
      line(6, jo, { createdAt: at(15) }),
      line(7, jo, { dropped: { by: jo, at: at(15) } }),
      line(8, jo),
      line(9, sam),
      line(10, jo),
    ];
    expect([...addedRuns(lines, sam)]).toEqual([
      ["l1", 3],
      ["l5", 1],
      ["l6", 1],
      ["l8", 1],
      ["l10", 1],
    ]);
  });

  test("your own lines say nothing", () => {
    expect([...addedRuns([line(1, sam), line(2, sam)], sam)]).toEqual([]);
  });
});
