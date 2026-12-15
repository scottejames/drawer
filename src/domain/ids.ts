// Every id is a UUIDv7 string made by the client (ADR 0003 §1). Each kind gets its own
// brand, so passing a PersonId where an IdeaId belongs is a type error, not a privacy bug.
declare const kind: unique symbol;
type Id<Kind extends string> = string & { readonly [kind]: Kind };

export type CircleId = Id<"Circle">;
/** One human across all their Circles (ADR 0003 §2). Every stored reference to someone is this. */
export type PersonId = Id<"Person">;
export type IdeaId = Id<"Idea">;
/** A command's id, which becomes the id of the Activity it writes. */
export type ActivityId = Id<"Activity">;

/** Server time as an ISO 8601 UTC string. Never a wall-clock Date (glossary: Date). */
export type ServerTime = string & { readonly [kind]: "ServerTime" };

/** A time in ms since 1970 as server time. */
export function serverTime(ms: number): ServerTime {
  return new Date(ms).toISOString() as ServerTime;
}

/** Canonical lower case only, because ids are compared as strings. */
const uuidv7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** For the boundary (PR 3): the raw value as an id if it is a UUIDv7, otherwise undefined. */
export function idFrom<I extends CircleId | PersonId | IdeaId | ActivityId>(raw: unknown): I | undefined {
  return typeof raw === "string" && uuidv7.test(raw) ? (raw as I) : undefined;
}

/** The time, in ms since 1970, written into the first 48 bits of a UUIDv7; NaN if it can't be read. */
export function timeOf(id: ActivityId): number {
  return Number.parseInt(id.replaceAll("-", "").slice(0, 12), 16);
}
