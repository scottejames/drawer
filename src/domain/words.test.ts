import { expect, test } from "vitest";
import { utf8Bytes } from "./words";

test.each([
  ["", 0],
  ["Milk", 4],
  ["Zoë", 4],
  ["€5", 4],
  ["😀", 4],
  ["👍🏽", 8],
  // A lone surrogate can't be stored as itself: it's stored as U+FFFD.
  ["\ud83d", 3],
])("%j takes %i bytes in UTF-8, as storage counts it", (text, bytes) => {
  expect(utf8Bytes(text)).toBe(bytes);
});
