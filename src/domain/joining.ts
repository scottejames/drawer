import type { Decision } from "./decide";
import type { ActivityId, CircleId, InviteHash, PersonId, ServerTime } from "./ids";
import type { Activity, Invite, Member, MemberActivity } from "./records";
import { characters } from "./words";

/** Any Member's command to invite someone. The app makes the token and sends only its hash. */
export interface MakeInvite {
  type: "invite";
  id: ActivityId;
  circleId: CircleId;
  /** As typed; stored trimmed and lower-cased. */
  email: string;
  tokenHash: InviteHash;
}

/** A week: long enough to reach someone who's away, short enough that a forgotten link dies. */
export const inviteLifetimeSeconds = 7 * 24 * 60 * 60;

/** The email trimmed and lower-cased if it looks like one, otherwise undefined. Cognito compares emails without case. */
export function emailFrom(typed: string): string | undefined {
  const email = typed.trim().toLowerCase();
  return email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : undefined;
}

/** Called by `decide` once the inviter's membership, a retry and the clock have been checked. */
export function makeInvite(command: MakeInvite, recorded: Pick<Activity, "id" | "circleId" | "by" | "at">): Decision {
  const email = emailFrom(command.email);
  if (email === undefined) return { outcome: "refused", reason: "invalid" };
  const invite: Invite = {
    tokenHash: command.tokenHash,
    circleId: recorded.circleId,
    email,
    createdBy: recorded.by,
    expiresAt: secondsOf(recorded.at) + inviteLifetimeSeconds,
  };
  return {
    outcome: "accepted",
    changes: [{ kind: "createInvite", invite }],
    activity: { ...recorded, verb: "member.invited", invite: command.tokenHash },
  };
}

/** What the handler has read for one join, in ADR 0003 §4.3's order. */
export interface JoinSnapshot {
  /** The Invite stored under the token's hash; absent if it never existed, was used, or TTL removed it. */
  invite?: Invite;
  /** The signed-in email, only if Cognito has verified it. */
  email?: string;
  /** The person this sign-in already is, if any. */
  person?: PersonId;
  /**
   * Where a join sent again finds them once the invite is gone: by link, the Circle this person joined with
   * this invite; by Circle (an invite found by email), the Circle the request names.
   */
  joinedWith?: CircleId;
  /** The person's Member item in the Circle being joined, read only once the invite works or `joinedWith` names it. */
  member?: Member;
  /** Whether the chosen name is held in that Circle, read only once the invite works. */
  nameTaken: boolean;
}

/** What joining writes, in one transaction (table.ts). */
export interface Joining {
  /** Deleted, on condition it's still there and unexpired. */
  invite: Invite;
  member: Member;
  /** True when the Person and its sign-in lookup are created too. */
  newPerson: boolean;
  activity: MemberActivity;
}

/**
 * - `inviteDoesntWork`: missing, used, expired, or for another email. All look the same.
 * - `nameTaken` and `nameInvalid`: only ever reached by the invited person, signed in with the invited email.
 */
export type JoinRefusal = "inviteDoesntWork" | "nameTaken" | "nameInvalid";

export type JoinDecision =
  | { outcome: "joined"; joining: Joining }
  /** Already a current Member there, such as a join sent again after it worked: nothing to write. */
  | { outcome: "alreadyMember" }
  | { outcome: "refused"; reason: JoinRefusal };

/** Whether the invite can be used by this email now. TTL removes an invite late, so expiry is checked here. */
export function inviteWorks(invite: Invite | undefined, email: string | undefined, now: ServerTime): invite is Invite {
  return invite !== undefined && email?.toLowerCase() === invite.email && invite.expiresAt > secondsOf(now);
}

/** The Circles this email can join without the link, leaving out any they have a Member item in (rejoining arrives with St2). */
export function circlesInvitedTo(invites: readonly Invite[], email: string | undefined, memberOf: readonly CircleId[], now: ServerTime): CircleId[] {
  return workingInvites(invites, email, now)
    .map((invite) => invite.circleId)
    .filter((circleId) => !memberOf.includes(circleId));
}

/** The invite a join by Circle uses: this email's working one to that Circle, lasting longest if there are several. */
export function workingInviteTo(circleId: CircleId, invites: readonly Invite[], email: string | undefined, now: ServerTime): Invite | undefined {
  return workingInvites(invites, email, now).find((invite) => invite.circleId === circleId);
}

/** One per Circle, the one lasting longest; the hash settles a tie, so the answer doesn't depend on read order. */
function workingInvites(invites: readonly Invite[], email: string | undefined, now: ServerTime): Invite[] {
  const working = invites
    .filter((invite) => inviteWorks(invite, email, now))
    .toSorted((a, b) => b.expiresAt - a.expiresAt || (a.tokenHash < b.tokenHash ? -1 : 1));
  return working.filter((invite, n) => working.findIndex((other) => other.circleId === invite.circleId) === n);
}

/** What the Join step shows before asking for a name: the Circle a link joins, or that it's joined already, or doesn't work. */
export type JoinStep = { outcome: "works" | "alreadyMember"; circleId: CircleId } | { outcome: "doesntWork" };

/**
 * The invite half of `decideJoin`, in its order, so the app can check a link before asking for a name: a working
 * invite names its Circle; a current Member of the Circle it names (a link already used) is in already. Every
 * other case is the one `doesntWork`. A former Member's item is still there; rejoining arrives with leaving (St2).
 */
export function joinStep({ invite, email, joinedWith, member }: Omit<JoinSnapshot, "nameTaken">, now: ServerTime): JoinStep {
  const works = inviteWorks(invite, email, now);
  const circleId = works ? invite.circleId : joinedWith;
  if (member !== undefined && member.circleId === circleId && member.leftAt === undefined) return { outcome: "alreadyMember", circleId: member.circleId };
  return works && member === undefined ? { outcome: "works", circleId: invite.circleId } : { outcome: "doesntWork" };
}

/** A name is up to 40 characters as a person counts them: enough for a nickname, short enough for a label. */
const longestName = 40;

/**
 * Decides `joinCircle(token, name)`. The invite is checked before anything else, so the name's answers
 * reach only the invited person. `fresh` holds the ids a join may need: a new Person's and the activity's.
 */
export function decideJoin(
  name: string,
  snapshot: JoinSnapshot,
  now: ServerTime,
  fresh: { person: PersonId; activity: ActivityId },
): JoinDecision {
  const { invite, person } = snapshot;
  const step = joinStep(snapshot, now);
  if (step.outcome === "alreadyMember") return { outcome: "alreadyMember" };
  if (step.outcome === "doesntWork" || invite === undefined) return { outcome: "refused", reason: "inviteDoesntWork" };

  if (checkName(name) !== "ok") return { outcome: "refused", reason: "nameInvalid" };
  const chosen = cleanName(name);
  if (snapshot.nameTaken) return { outcome: "refused", reason: "nameTaken" };

  const joiner = person ?? fresh.person;
  return {
    outcome: "joined",
    joining: {
      invite,
      newPerson: person === undefined,
      member: { circleId: invite.circleId, personId: joiner, name: chosen },
      activity: { id: fresh.activity, circleId: invite.circleId, by: joiner, at: now, verb: "member.joined", invite: invite.tokenHash },
    },
  };
}

/**
 * A name as it's stored and counted: no invisible format characters (the ones an Idea's `isBlank`
 * ignores), then one Unicode form (NFC), and runs of spaces folded to one and trimmed. Stripping
 * comes first, or an invisible character between a letter and its accent would survive into the key.
 * So "Sam" with a zero-width space, or "Zoë" typed with a separate accent, can't pass for a different name.
 */
export function cleanName(name: string): string {
  return name.replace(/\p{Cf}/gu, "").normalize("NFC").replace(/\s+/gu, " ").trim();
}

/** What makes two names the same in a Circle (the `NAME#` key): the clean name, ignoring case. */
export function nameKey(name: string): string {
  return cleanName(name).toLowerCase();
}

/** Whether this can be a Member's name, counted once cleaned. The app checks before sending, as `decideJoin` does. */
export function checkName(name: string): "ok" | "blank" | "tooLong" {
  const clean = cleanName(name);
  if (clean === "") return "blank";
  return characters(clean) > longestName ? "tooLong" : "ok";
}

/** A server time in whole seconds, as invite expiry (and DynamoDB TTL) counts it. */
export function secondsOf(time: ServerTime): number {
  return Math.floor(Date.parse(time) / 1000);
}
