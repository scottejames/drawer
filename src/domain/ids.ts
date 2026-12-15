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

/** The time, in ms since 1970, written into the first 48 bits of a UUIDv7. */
export function timeOf(id: ActivityId): number {
  return Number.parseInt(id.replaceAll("-", "").slice(0, 12), 16);
}
