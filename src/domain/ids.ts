// Every id is a UUIDv7 string made by the client (ADR 0003 §1). Each kind gets its own
// brand, so passing a PersonId where an IdeaId belongs is a type error, not a privacy bug.
declare const kind: unique symbol;
type Id<Kind extends string> = string & { readonly [kind]: Kind };

export type CircleId = Id<"Circle">;
/** One human across all their Circles (ADR 0003 §2). Every stored reference to someone is this. */
export type PersonId = Id<"Person">;
export type IdeaId = Id<"Idea">;
export type ProjectId = Id<"Project">;
/** One line on a Project's page (ADR 0004). */
export type LineId = Id<"Line">;
/** A command's id, which becomes the id of the Activity it writes. */
export type ActivityId = Id<"Activity">;

/**
 * An Invite's token as stored: its SHA-256, as 64 lower-case hex digits. The token itself is only in
 * the link the inviter sends, so a copy of the table can't be used to join (ADR 0003 §2).
 */
export type InviteHash = string & { readonly [kind]: "InviteHash" };

/** For the boundary: the raw value as an InviteHash if it has that shape, otherwise undefined. */
export function inviteHashFrom(raw: unknown): InviteHash | undefined {
  return typeof raw === "string" && /^[0-9a-f]{64}$/.test(raw) ? (raw as InviteHash) : undefined;
}

/** Every kind of id a client makes or a boundary reads. */
type RecordId = CircleId | PersonId | IdeaId | ProjectId | LineId | ActivityId;

/** Server time as an ISO 8601 UTC string. Never a wall-clock Date (glossary: Date). */
export type ServerTime = string & { readonly [kind]: "ServerTime" };

/** A time in ms since 1970 as server time. */
export function serverTime(ms: number): ServerTime {
  return new Date(ms).toISOString() as ServerTime;
}

/** Canonical lower case only, because ids are compared as strings. */
const uuidv7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** For the boundary (PR 3): the raw value as an id if it is a UUIDv7, otherwise undefined. */
export function idFrom<I extends RecordId>(raw: unknown): I | undefined {
  return typeof raw === "string" && uuidv7.test(raw) ? (raw as I) : undefined;
}

/** A new UUIDv7 made at `ms` from 10 random bytes (RFC 9562), for the client and the seed to make ids with. */
export function newId<I extends RecordId>(ms: number, random: Uint8Array): I {
  const bits = [...random].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const time = ms.toString(16).padStart(12, "0");
  const variant = ((Number.parseInt(bits.slice(4, 6), 16) & 0x3f) | 0x80).toString(16);
  return `${time.slice(0, 8)}-${time.slice(8)}-7${bits.slice(1, 4)}-${variant}${bits.slice(6, 8)}-${bits.slice(8, 20)}` as I;
}

/** The time, in ms since 1970, written into the first 48 bits of a UUIDv7; NaN if it can't be read. */
export function timeOf(id: ActivityId): number {
  return Number.parseInt(id.replaceAll("-", "").slice(0, 12), 16);
}
