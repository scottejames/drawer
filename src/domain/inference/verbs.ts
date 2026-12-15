// The verb list (ADR 0005 cue 6; ADR 0006 D10), from the round 10 prototype. A line starting with one of
// these, then a word, is a Tick when its section has no opinion. A change here affects only lines typed
// afterwards (ADR 0005's one-way door), so record it in CHANGELOG.md.
// "book", "order" and "check" count only alongside a date, so they arrive with the date cue in slice 3.
export const verbList = [
  "pick up",
  "fill in",
  "call",
  "ring",
  "phone",
  "text",
  "email",
  "buy",
  "get",
  "collect",
  "send",
  "pay",
  "take",
  "bring",
  "pack",
  "fix",
  "ask",
  "chase",
  "print",
  "renew",
  "cancel",
  "return",
] as const;
