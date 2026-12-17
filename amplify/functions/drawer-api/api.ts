import { createHash } from "node:crypto";
import {
  circlesInvitedTo,
  decide,
  decideJoin,
  emailFrom,
  idFrom,
  workingInviteTo,
  inviteWorks,
  joinStep,
  isCurrentMember,
  newId,
  needsTitle,
  projectPage,
  visibleIdeas,
  visibleProjects,
  type Accepted,
  type Activity,
  type Aside,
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
  type Link,
  type LineId,
  type Member,
  type PageView,
  type PersonId,
  type Project,
  type ProjectId,
  type ProjectsView,
  type PutBack,
  type Reason,
  type ServerTime,
  type SetAside,
} from "../../../src/domain";
import { commandFrom } from "./command";
import { fetchTitle } from "./link-title";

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
  /** The Projects, hidden ones included. */
  projects(circleId: CircleId, ids: readonly ProjectId[]): Promise<Project[]>;
  /** Every Project in the Circle, hidden ones included, and all their lines, removed ones included: the one read the list makes. */
  projectList(circleId: CircleId): Promise<{ projects: Project[]; lines: Line[] }>;
  /** This person's own set-asides (Hide till tomorrow) in the Circle, run out or not. */
  asides(circleId: CircleId, person: PersonId): Promise<Aside[]>;
  /** A set-aside written or removed, only while its person is still a Member. No activity: it's never recorded. */
  writeAside(decision: SetAside | PutBack): Promise<Written>;
  /** Lines on this Project's page only, removed ones included. */
  lines(circleId: CircleId, projectId: ProjectId, ids: readonly LineId[] | "all"): Promise<Line[]>;
  /** Every action on this Project and its lines. */
  activityOn(circleId: CircleId, projectId: ProjectId): Promise<Activity[]>;
  /**
   * Stores a bare link's title, under the same conditions as any write: `by` is still a Member, the page is live
   * (not archived or hidden), the line is still there with the same address, no words and no title. Never over a name.
   */
  nameLink(by: PersonId, line: Pick<Line, "circleId" | "projectId" | "id" | "link">, change: Omit<Link, "url">): Promise<void>;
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
/**
 * How often `act` decides and writes before giving up with the plain error: a page's writes take turns on its
 * newest action, so a quick run of ticks or a paste loses races in the ordinary way. Each lost race waits a
 * random 20 to 150 ms before deciding again, so those still in flight spread out rather than colliding again.
 * At most four waits, about 0.6 s, well inside the function's 10 s.
 */
const actAttempts = 5;
const afterLostRace = () => new Promise((resolve) => setTimeout(resolve, 20 + Math.random() * 130));
/** Joining is one person's: a write that fails its condition three times running means it keeps changing under us. */
const joinAttempts = 3;

/**
 * Answers one AppSync request, as Amplify's generated resolver sends it: `fieldName`, `arguments`
 * and the caller's `identity`. Only a user-pool caller has a `sub`; anyone else is nobody.
 * Any failure reaches the caller as one plain message; the detail goes to the log.
 */
export async function answer(request: unknown, repository: Repository, now: ServerTime, userPool: UserPool, titleOf = fetchTitle): Promise<unknown> {
  try {
    return await answerOrThrow(request, repository, now, userPool, titleOf);
  } catch (error) {
    console.error(error);
    // No `cause`: the detail stays in the log and must not travel with the error to the caller.
    // oxlint-disable-next-line preserve-caught-error
    throw new Error(somethingWentWrong);
  }
}

async function answerOrThrow(request: unknown, repository: Repository, now: ServerTime, userPool: UserPool, titleOf: typeof fetchTitle): Promise<unknown> {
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
    case "projects":
      return projects(repository, person, args?.["circleId"], now);
    case "project":
      return project(repository, person, args?.["circleId"], args?.["projectId"]);
    case "circles":
      return person === undefined ? [] : circles(repository, person);
    case "act":
      return act(repository, userPool, person, args?.["command"], now);
    case "linkTitle":
      return linkTitle(repository, person, args, titleOf);
    case "invitedTo":
      return typeof sub === "string" && typeof identity?.username === "string" ? invitedTo(repository, userPool, identity.username, person, now) : [];
    case "checkInvite":
      return typeof sub === "string" && typeof identity?.username === "string" ? checkInvite(repository, userPool, identity.username, person, args, now) : notJoinable;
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

/** The list, with each Project's "for you" count: its lines come back with the Projects anyway (MODEL §8). */
async function projects(repository: Repository, person: PersonId | undefined, sentCircleId: unknown, now: ServerTime): Promise<ProjectsView> {
  const circleId = idFrom<CircleId>(sentCircleId);
  const found = circleId && (await membershipOf(repository, person, circleId));
  if (person === undefined || circleId === undefined || !found) return notFound;
  const [{ projects: all, lines }, asides] = await Promise.all([repository.projectList(circleId), repository.asides(circleId, person)]);
  return visibleProjects(person, { ...found, ideas: [], activity: [], lines, projects: all, asides }, now);
}

/**
 * A Project's page. The Project, its lines and its actions are all read whatever is found, so a missing
 * Project, a hidden one and (from slice 4) one that isn't yours cost the same reads.
 */
async function project(repository: Repository, person: PersonId | undefined, sentCircleId: unknown, sentProjectId: unknown): Promise<PageView> {
  const circleId = idFrom<CircleId>(sentCircleId);
  const projectId = idFrom<ProjectId>(sentProjectId);
  const found = circleId && projectId && (await membershipOf(repository, person, circleId));
  if (person === undefined || circleId === undefined || projectId === undefined || !found) return notFound;
  const named = await repository.projects(circleId, [projectId]);
  const lines = await repository.lines(circleId, projectId, "all");
  const activity = await repository.activityOn(circleId, projectId);
  return projectPage(person, projectId, { ...found, ideas: [], projects: named, lines, activity });
}

/** How many times the server tries to reach a site for a bare link's title before it gives up. */
const titleTries = 3;

/**
 * A bare link's title (Scott, 16 Dec): fetched after the line's add was answered, so it never holds up a save, and
 * tried again on a later load if the site couldn't be reached, up to `titleTries` (review 6). Only for a line the
 * caller can see. The title, or null: none found, or a name was typed.
 */
async function linkTitle(repository: Repository, person: PersonId | undefined, args: Record<string, unknown> | undefined, titleOf: typeof fetchTitle): Promise<string | null> {
  const circleId = idFrom<CircleId>(args?.["circleId"]);
  const projectId = idFrom<ProjectId>(args?.["projectId"]);
  const lineId = idFrom<LineId>(args?.["lineId"]);
  const found = person && circleId && projectId && lineId && (await membershipOf(repository, person, circleId));
  if (!found) return null;
  const named = await repository.projects(circleId, [projectId]);
  const lines = await repository.lines(circleId, projectId, [lineId]);
  const page = projectPage(person, projectId, { ...found, ideas: [], projects: named, lines, activity: [] });
  const line = page.outcome === "found" && page.project.archived === undefined ? page.lines.find((each) => each.id === lineId) : undefined;
  if (line?.link === undefined) return null;
  if (!needsTitle(line)) return line.words === "" ? line.link.title || null : null;
  // "" when the site answered with none, so it isn't fetched again. When it couldn't be reached, the try is counted,
  // and after the third it's "" too.
  const title = await titleOf(line.link.url);
  const tries = (line.link.tries ?? 0) + 1;
  await repository.nameLink(person, line, title !== undefined ? { title } : tries >= titleTries ? { title: "", tries } : { tries });
  return title || null;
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
 * Five failed writes in a row is an error, not a refusal: no rule refused the command.
 */
async function act(repository: Repository, userPool: UserPool, person: PersonId | undefined, sent: unknown, now: ServerTime): Promise<ActAnswer> {
  const command = commandFrom(sent);
  if (command === undefined) return { outcome: "refused", reason: "invalid" };
  if (person === undefined) return notFound;
  for (let attempt = 0; attempt < actAttempts; attempt++) {
    if (attempt > 0) await afterLostRace();
    const snapshot = await snapshotFor(repository, person, command);
    if (snapshot === undefined) return notFound;
    const decision = decide(command, person, snapshot, now);
    if (decision.outcome === "refused") return decision;
    // Already as asked (a tick on a done Tick): nothing to write, and the app offers no Undo.
    if (decision.outcome === "unchanged") return decision;
    // Hide till tomorrow or its Undo. A conflict means the caller has just left: decided again, that's notFound.
    if (decision.outcome === "setAside" || decision.outcome === "putBack") {
      if ((await repository.writeAside(decision)) === "conflict") continue;
      return { outcome: "accepted" };
    }
    // A retry has nothing to write: the first attempt already did.
    if (decision.changes.length > 0 && (await repository.write(decision)) === "conflict") continue;
    // After the write, so a refused invite lets nobody in; on a retry too, in case Cognito failed the first time.
    const invited = command.type === "invite" && emailFrom(command.email);
    if (invited) await userPool.letSignIn(invited);
    return { outcome: "accepted" };
  }
  throw new Error(`act ${command.id}: the write failed its condition ${actAttempts} times`);
}

/**
 * For a current Member: the Circle's Members plus only the records the command names.
 * The order matters. The command's own activity is read last, so a resend whose first delivery
 * commits between two reads sees that activity whenever it sees any change it made. An Undo's
 * target is read first (an activity never changes). The rest may be read at slightly different
 * moments. That's safe only while every write to a line also writes its Project, conditioned on the
 * Project's newest action: a decision made on a mixed read then fails and is made again. A write that
 * touches a line alone (src/domain/README.md, "next step") must condition on everything it read.
 */
async function snapshotFor(repository: Repository, person: PersonId, command: Command): Promise<CircleSnapshot | undefined> {
  const found = await membershipOf(repository, person, command.circleId);
  if (found === undefined) return undefined;
  const { circleId } = command;
  const target = command.type === "takeBack" ? await repository.activity(circleId, [command.activityId]) : [];
  const named = namedBy(command, target[0]);
  const idea = named.ideaId ? await repository.ideas(circleId, [named.ideaId]) : [];
  const page = named.projectId ? await repository.projects(circleId, [named.projectId]) : [];
  const lines = named.projectId && named.lines ? await repository.lines(circleId, named.projectId, named.lines) : [];
  const own = await repository.activity(circleId, [command.id]);
  return { ...found, ideas: idea, projects: page, lines, activity: [...target, ...own] };
}

/** What a command names, to be read for it. */
interface Named {
  ideaId?: IdeaId;
  projectId?: ProjectId;
  lines?: readonly LineId[] | "all";
}

/**
 * The records a command needs. An Undo reads an Idea, a Project and all that page's lines whatever its
 * target is, even a missing one (with the activity's own id, which names nothing), so a missing target,
 * someone else's and one on a hidden page all cost the same reads. Its page's lines are all read because
 * taking back a create checks the page is still empty.
 */
function namedBy(command: Command, target: Activity | undefined): Named {
  switch (command.type) {
    case "invite":
      return {};
    case "captureIdea":
    case "archiveIdea":
      return { ideaId: command.ideaId };
    case "takeBack": {
      // The client makes every kind of id, so a record could have this one. That's safe: with the target
      // missing, decide answers notFound without looking at what was read.
      const namesNothing = command.activityId as string;
      const page = target && "projectId" in target ? target : undefined;
      const ideaId = target && "ideaId" in target ? target.ideaId : page?.idea?.id;
      return { ideaId: ideaId ?? (namesNothing as IdeaId), projectId: page?.projectId ?? (namesNothing as ProjectId), lines: "all" };
    }
    case "makeProject":
      return { ideaId: command.ideaId, projectId: command.projectId };
    case "renameProject":
    case "archiveProject":
    case "bringBackProject":
      return { projectId: command.projectId };
    case "addLines":
      return { projectId: command.projectId, lines: command.lines.map((line) => line.lineId) };
    default:
      return { projectId: command.projectId, lines: [command.lineId] };
  }
}

const doesntWork = { outcome: "refused", reason: "inviteDoesntWork" } as const;

/** Only the caller's own email's invites are read, and only each Circle's own item is sent. */
async function invitedTo(repository: Repository, userPool: UserPool, username: string, person: PersonId | undefined, now: ServerTime): Promise<Pick<Circle, "id" | "name">[]> {
  const email = await userPool.verifiedEmail(username);
  if (email === undefined) return [];
  const [invites, memberOf] = await Promise.all([repository.invitesFor(email), person ? repository.circlesOf(person) : []]);
  const found = await Promise.all(circlesInvitedTo(invites, email, memberOf, now).map((circleId) => repository.circleOnly(circleId)));
  return found.flatMap((circle) => (circle ? [{ id: circle.id, name: circle.name }] : []));
}

const notJoinable = { outcome: "doesntWork" } as const;

/**
 * The Join step's check of a link, before a name is asked for, with joinCircle's reads by link: the invite, the
 * caller's email and (if they're someone already) which Circle they joined with it; then their Member item there.
 * Every failure stops after the same reads, naming nothing. Only someone the link lets in learns the Circle's name.
 */
async function checkInvite(repository: Repository, userPool: UserPool, username: string, person: PersonId | undefined, args: Record<string, unknown> | undefined, now: ServerTime) {
  const by = joinByFrom({ token: args?.["token"] });
  if (by === undefined || !("tokenHash" in by)) return notJoinable;
  const { invite, email, joinedWith } = await invitedBy(repository, userPool, username, person, by, now);
  const circleId = inviteWorks(invite, email, now) ? invite.circleId : joinedWith;
  const member = person && circleId && (await repository.member(circleId, person));
  const step = joinStep({ invite, email, person, joinedWith, ...(member && { member }) }, now);
  if (step.outcome === "doesntWork") return notJoinable;
  return { outcome: step.outcome, circle: await repository.circleOnly(step.circleId) };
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
  for (let attempt = 0; attempt < joinAttempts; attempt++) {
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
  throw new Error(`joinCircle: the write failed its condition ${joinAttempts} times`);
}
