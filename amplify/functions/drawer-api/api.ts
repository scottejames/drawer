import { createHash } from "node:crypto";
import {
  circlesInvitedTo,
  decide,
  decideJoin,
  emailFrom,
  idFrom,
  workingInviteTo,
  inviteWorks,
  isCurrentMember,
  newId,
  visibleIdeas,
  type Accepted,
  type Activity,
  type ActivityId,
  type Circle,
  type CircleId,
  type CircleSnapshot,
  type Command,
  type IdeaId,
  type Idea,
  type IdeasView,
  type Invite,
  type InviteHash,
  type Joining,
  type JoinRefusal,
  type Line,
  type LineId,
  type Member,
  type PersonId,
  type Project,
  type ProjectId,
  type Reason,
  type ServerTime,
} from "../../../src/domain";
import { commandFrom } from "./command";

/** What a transaction did: `conflict` when any of its conditions failed, so nothing was written. */
export type Written = "written" | "conflict";

/** Storage, as the handler needs it. Every read is strongly consistent, so a reload sees the write that beat ours. */
export interface Repository {
  personFor(cognitoSub: string): Promise<PersonId | undefined>;
  /** Every Circle the person has a membership item for, including ones they've left. */
  circlesOf(person: PersonId): Promise<CircleId[]>;
  /** The person's Member item in this Circle, read before anything else of the Circle. */
  member(circleId: CircleId, person: PersonId): Promise<Member | undefined>;
  circle(circleId: CircleId): Promise<Pick<CircleSnapshot, "circle" | "members"> | undefined>;
  /** The Circle item alone, without its Members: all someone invited to it may see. */
  circleOnly(circleId: CircleId): Promise<Circle | undefined>;
  ideas(circleId: CircleId, ids: readonly IdeaId[] | "all"): Promise<Idea[]>;
  activity(circleId: CircleId, ids: readonly ActivityId[]): Promise<Activity[]>;
  /** The Projects, hidden ones included; "all" is every Project in the Circle. */
  projects(circleId: CircleId, ids: readonly ProjectId[] | "all"): Promise<Project[]>;
  /** Lines on this Project's page only, removed ones included. */
  lines(circleId: CircleId, projectId: ProjectId, ids: readonly LineId[] | "all"): Promise<Line[]>;
  /** Every action on this Project and its lines. */
  activityOn(circleId: CircleId, projectId: ProjectId): Promise<Activity[]>;
  /** The changes and the activity in one transaction, each with its condition, and only while the actor is still a Member. */
  write(accepted: Accepted): Promise<Written>;
  invite(tokenHash: InviteHash): Promise<Invite | undefined>;
  /** The Invites stored for this email, whether or not they still work. */
  invitesFor(email: string): Promise<Invite[]>;
  /** The Circle this person joined with this invite, from their membership items. */
  joinedWith(person: PersonId, tokenHash: InviteHash): Promise<CircleId | undefined>;
  /** Whether a Member of the Circle holds this name, compared trimmed and lower-cased. */
  nameTaken(circleId: CircleId, name: string): Promise<boolean>;
  /** Everything joining writes, in one transaction with ADR 0003 §4.3's conditions. */
  join(joining: Joining, cognitoSub: string): Promise<Written>;
}

/** Cognito's user pool, as the handler needs it: email lives only there and in a pending Invite (ADR 0003 §2). */
export interface UserPool {
  /** The person's email, lower-cased as an Invite's is, only if Cognito has verified it. */
  verifiedEmail(cognitoUsername: string): Promise<string | undefined>;
  /** Makes sure this email can sign in, with no email from Cognito: the inviter sends the link themselves. */
  letSignIn(email: string): Promise<void>;
}

export type ActAnswer = { outcome: "accepted" } | { outcome: "unchanged" } | { outcome: "refused"; reason: Reason };
export type JoinAnswer = { outcome: "accepted" } | { outcome: "refused"; reason: JoinRefusal };

const notFound = { outcome: "refused", reason: "notFound" } as const;
/** All a caller ever learns of a failure: the detail could name records, tables or the account. */
const somethingWentWrong = "Something went wrong. Try again.";
/** A write that fails its condition three times running means the Idea keeps changing under us. */
const attempts = 3;

/**
 * Answers one AppSync request, as Amplify's generated resolver sends it: `fieldName`, `arguments`
 * and the caller's `identity`. Only a user-pool caller has a `sub`; anyone else is nobody.
 * Any failure reaches the caller as one plain message; the detail goes to the log.
 */
export async function answer(request: unknown, repository: Repository, now: ServerTime, userPool: UserPool): Promise<unknown> {
  try {
    return await answerOrThrow(request, repository, now, userPool);
  } catch (error) {
    console.error(error);
    // No `cause`: the detail stays in the log and must not travel with the error to the caller.
    // oxlint-disable-next-line preserve-caught-error
    throw new Error(somethingWentWrong);
  }
}

async function answerOrThrow(request: unknown, repository: Repository, now: ServerTime, userPool: UserPool): Promise<unknown> {
  const { fieldName, arguments: args, identity } = request as {
    fieldName?: unknown;
    arguments?: Record<string, unknown>;
    identity?: { sub?: unknown; username?: unknown } | null;
  };
  const sub = identity?.sub;
  const person = typeof sub === "string" ? await repository.personFor(sub) : undefined;
  switch (fieldName) {
    case "ideas":
      return ideas(repository, person, args?.["circleId"]);
    case "circles":
      return person === undefined ? [] : circles(repository, person);
    case "act":
      return act(repository, userPool, person, args?.["command"], now);
    case "invitedTo":
      return typeof sub === "string" && typeof identity?.username === "string" ? invitedTo(repository, userPool, identity.username, person, now) : [];
    case "joinCircle":
      return typeof sub === "string" && typeof identity?.username === "string"
        ? joinCircle(repository, userPool, { sub, username: identity.username }, person, args, now)
        : doesntWork;
    default:
      throw new Error(`No operation ${String(fieldName)}`);
  }
}

async function ideas(repository: Repository, person: PersonId | undefined, sentCircleId: unknown): Promise<IdeasView> {
  const circleId = idFrom<CircleId>(sentCircleId);
  const found = circleId && (await membershipOf(repository, person, circleId));
  if (person === undefined || circleId === undefined || !found) return notFound;
  return visibleIdeas(person, { ...found, ideas: await repository.ideas(circleId, "all") });
}

/**
 * The Circle and its Members, only for a current Member. The caller's own Member item is read
 * first and nothing else is read unless it's current, so a non-member, a former Member and a
 * missing Circle all stop after the same single read.
 */
async function membershipOf(repository: Repository, person: PersonId | undefined, circleId: CircleId) {
  const member = person === undefined ? undefined : await repository.member(circleId, person);
  if (person === undefined || member === undefined || member.leftAt !== undefined) return undefined;
  const found = await repository.circle(circleId);
  return found && isCurrentMember(person, found) ? found : undefined;
}

async function circles(repository: Repository, person: PersonId): Promise<Circle[]> {
  const found = await Promise.all(
    (await repository.circlesOf(person)).map((circleId) => membershipOf(repository, person, circleId)),
  );
  return found.flatMap((circle) => (circle ? [circle.circle] : []));
}

/**
 * Loads what the command names, lets the domain core decide, and writes the answer.
 * If a condition fails, it reloads and decides again (src/domain/README.md): a retry that
 * raced its first attempt then gets the retry's answer, and a real change gets changedSince.
 * Three failed writes in a row is an error, not a refusal: no rule refused the command.
 */
async function act(repository: Repository, userPool: UserPool, person: PersonId | undefined, sent: unknown, now: ServerTime): Promise<ActAnswer> {
  const command = commandFrom(sent);
  if (command === undefined) return { outcome: "refused", reason: "invalid" };
  if (person === undefined) return notFound;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const snapshot = await snapshotFor(repository, person, command);
    if (snapshot === undefined) return notFound;
    const decision = decide(command, person, snapshot, now);
    if (decision.outcome === "refused") return decision;
    // Already as asked (a tick on a done Tick): nothing to write, and the app offers no Undo.
    if (decision.outcome === "unchanged") return decision;
    // A retry has nothing to write: the first attempt already did.
    if (decision.changes.length > 0 && (await repository.write(decision)) === "conflict") continue;
    // After the write, so a refused invite lets nobody in; on a retry too, in case Cognito failed the first time.
    const invited = command.type === "invite" && emailFrom(command.email);
    if (invited) await userPool.letSignIn(invited);
    return { outcome: "accepted" };
  }
  throw new Error(`act ${command.id}: the write failed its condition ${attempts} times`);
}

/**
 * For a current Member: the Circle's Members plus only the records the command names.
 * The order matters. The Idea is read before the command's own activity, so a resend whose
 * first delivery commits between the two reads sees that activity whenever it sees the change.
 * An Undo's target is read first (an activity never changes), and its Idea is looked up even
 * when the target is missing, so a missing activity and someone else's cost the same reads.
 */
async function snapshotFor(repository: Repository, person: PersonId, command: Command): Promise<CircleSnapshot | undefined> {
  const found = await membershipOf(repository, person, command.circleId);
  if (found === undefined) return undefined;
  if (command.type === "invite") return { ...found, ...noPages, ideas: [], activity: await repository.activity(command.circleId, [command.id]) };
  // command.ts doesn't accept page commands until slice 2 PR 2, which reads what they name.
  if (command.type !== "captureIdea" && command.type !== "deleteIdea" && command.type !== "takeBack") return undefined;
  const target = command.type === "takeBack" ? await repository.activity(command.circleId, [command.activityId]) : [];
  // The client makes both kinds of id, so an Idea could have this id. That's safe: when the target
  // is missing, decide answers notFound without looking at the Idea, and the reads are the same.
  const earlier = target[0];
  const ideaId =
    command.type === "takeBack"
      ? earlier && "ideaId" in earlier
        ? earlier.ideaId
        : (command.activityId as string as IdeaId)
      : command.ideaId;
  const named = await repository.ideas(command.circleId, [ideaId]);
  const own = await repository.activity(command.circleId, [command.id]);
  return { ...found, ...noPages, ideas: named, activity: [...target, ...own] };
}

/** What an Idea or invite command reads of Projects: nothing. */
const noPages = { projects: [], lines: [] };

const doesntWork = { outcome: "refused", reason: "inviteDoesntWork" } as const;

/** Only the caller's own email's invites are read, and only each Circle's own item is sent. */
async function invitedTo(repository: Repository, userPool: UserPool, username: string, person: PersonId | undefined, now: ServerTime): Promise<Circle[]> {
  const email = await userPool.verifiedEmail(username);
  if (email === undefined) return [];
  const [invites, memberOf] = await Promise.all([repository.invitesFor(email), person ? repository.circlesOf(person) : []]);
  const found = await Promise.all(circlesInvitedTo(invites, email, memberOf, now).map((circleId) => repository.circleOnly(circleId)));
  return found.flatMap((circle) => (circle ? [circle] : []));
}

/** A join names its invite by the link's token, or by the Circle when found by email: never both. */
type JoinBy = { tokenHash: InviteHash } | { circleId: CircleId };

function joinByFrom(args: Record<string, unknown> | undefined): JoinBy | undefined {
  // An argument that wasn't given may arrive as null.
  const token = args?.["token"] ?? undefined;
  const sentCircle = args?.["circleId"] ?? undefined;
  // The token travels only in the link; the table holds its hash.
  if (typeof token === "string" && sentCircle === undefined) return { tokenHash: createHash("sha256").update(token).digest("hex") as InviteHash };
  const circleId = idFrom<CircleId>(sentCircle);
  return token === undefined && circleId !== undefined ? { circleId } : undefined;
}

/**
 * The invite a join names, the caller's verified email, and the Circle a join sent again would find them in.
 * By Circle, only this email's own invites are read, so naming a Circle reveals nothing unless they're invited to it,
 * and a current Member of it gets the success a join sent again after it worked gets.
 */
async function invitedBy(repository: Repository, userPool: UserPool, username: string, person: PersonId | undefined, by: JoinBy, now: ServerTime) {
  const email = await userPool.verifiedEmail(username);
  if ("tokenHash" in by) {
    return { invite: await repository.invite(by.tokenHash), email, joinedWith: person && (await repository.joinedWith(person, by.tokenHash)) };
  }
  const invite = email === undefined ? undefined : workingInviteTo(by.circleId, await repository.invitesFor(email), email, now);
  return { invite, email, joinedWith: person && by.circleId };
}

/**
 * Redeems an invite: the one operation allowed before membership, authorised by the invite (ADR 0003 §4.3).
 * By link, every invite failure does the same reads: the invite, the caller's email, and (if the caller is
 * already someone) which Circle they joined with it. Only once the invite works, or they joined with it before,
 * is anything of a Circle read. By Circle, the caller's own invites take the place of the first and last.
 * A failed condition is reloaded and decided again, as for `act`.
 */
async function joinCircle(
  repository: Repository,
  userPool: UserPool,
  { sub, username }: { sub: string; username: string },
  signedIn: PersonId | undefined,
  args: Record<string, unknown> | undefined,
  now: ServerTime,
): Promise<JoinAnswer> {
  const by = joinByFrom(args);
  const name = args?.["name"];
  if (by === undefined || typeof name !== "string") return doesntWork;
  let person = signedIn;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const { invite, email, joinedWith } = await invitedBy(repository, userPool, username, person, by, now);
    const works = inviteWorks(invite, email, now);
    const circleId = works ? invite.circleId : joinedWith;
    const member = person && circleId && (await repository.member(circleId, person));
    const nameTaken = works && (await repository.nameTaken(invite.circleId, name));
    const random = () => crypto.getRandomValues(new Uint8Array(10));
    const fresh = { person: newId<PersonId>(Date.parse(now), random()), activity: newId<ActivityId>(Date.parse(now), random()) };
    const decision = decideJoin(name, { invite, email, person, joinedWith, member, nameTaken }, now, fresh);
    if (decision.outcome === "refused") return decision;
    if (decision.outcome === "alreadyMember" || (await repository.join(decision.joining, sub)) === "written") return { outcome: "accepted" };
    // Another request (this person in another tab, perhaps) may have made their Person meanwhile.
    person = await repository.personFor(sub);
  }
  throw new Error(`joinCircle: the write failed its condition ${attempts} times`);
}
