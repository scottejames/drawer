import {
  decide,
  idFrom,
  isCurrentMember,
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
  type PersonId,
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
  circle(circleId: CircleId): Promise<Pick<CircleSnapshot, "circle" | "members"> | undefined>;
  ideas(circleId: CircleId, ids: readonly IdeaId[] | "all"): Promise<Idea[]>;
  activity(circleId: CircleId, ids: readonly ActivityId[]): Promise<Activity[]>;
  /** The changes and the activity in one transaction, each with its condition. */
  write(accepted: Accepted): Promise<Written>;
}

export type ActAnswer = { outcome: "accepted" } | { outcome: "refused"; reason: Reason };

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
export async function answer(request: unknown, repository: Repository, now: ServerTime): Promise<unknown> {
  try {
    return await answerOrThrow(request, repository, now);
  } catch (error) {
    console.error(error);
    // No `cause`: the detail stays in the log and must not travel with the error to the caller.
    // oxlint-disable-next-line preserve-caught-error
    throw new Error(somethingWentWrong);
  }
}

async function answerOrThrow(request: unknown, repository: Repository, now: ServerTime): Promise<unknown> {
  const { fieldName, arguments: args, identity } = request as {
    fieldName?: unknown;
    arguments?: Record<string, unknown>;
    identity?: { sub?: unknown } | null;
  };
  const sub = identity?.sub;
  const person = typeof sub === "string" ? await repository.personFor(sub) : undefined;
  switch (fieldName) {
    case "ideas":
      return ideas(repository, person, args?.["circleId"]);
    case "circles":
      return person === undefined ? [] : circles(repository, person);
    case "act":
      return act(repository, person, args?.["command"], now);
    default:
      throw new Error(`No operation ${String(fieldName)}`);
  }
}

async function ideas(repository: Repository, person: PersonId | undefined, sentCircleId: unknown): Promise<IdeasView> {
  const circleId = idFrom<CircleId>(sentCircleId);
  const found = circleId && (await membershipOf(repository, person, circleId));
  if (person === undefined || circleId === undefined || !found) return notFound;
  return visibleIdeas(person, { ...found, ideas: await repository.ideas(circleId, "all"), activity: [] });
}

/**
 * The Circle and its Members, only if the person is a current Member: checked before any of
 * the Circle's content is read, so a non-member and a missing Circle take the same path.
 */
async function membershipOf(repository: Repository, person: PersonId | undefined, circleId: CircleId) {
  const found = person === undefined ? undefined : await repository.circle(circleId);
  return found && person !== undefined && isCurrentMember(person, { ...found, ideas: [], activity: [] }) ? found : undefined;
}

async function circles(repository: Repository, person: PersonId): Promise<Circle[]> {
  const found = await Promise.all((await repository.circlesOf(person)).map((circleId) => repository.circle(circleId)));
  return found.flatMap((circle) =>
    circle && isCurrentMember(person, { ...circle, ideas: [], activity: [] }) ? [circle.circle] : [],
  );
}

/**
 * Loads what the command names, lets the domain core decide, and writes the answer.
 * If a condition fails, it reloads and decides again (src/domain/README.md): a retry that
 * raced its first attempt then gets the retry's answer, and a real change gets changedSince.
 */
async function act(repository: Repository, person: PersonId | undefined, sent: unknown, now: ServerTime): Promise<ActAnswer> {
  const command = commandFrom(sent);
  if (command === undefined) return { outcome: "refused", reason: "invalid" };
  if (person === undefined) return notFound;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const snapshot = await snapshotFor(repository, person, command);
    if (snapshot === undefined) return notFound;
    const decision = decide(command, person, snapshot, now);
    if (decision.outcome === "refused") return decision;
    // A retry has nothing to write: the first attempt already did.
    if (decision.changes.length === 0 || (await repository.write(decision)) === "written") return { outcome: "accepted" };
  }
  return { outcome: "refused", reason: "changedSince" };
}

/** For a current Member: the Circle's Members plus only the records the command names: its own id, and the Idea it acts on. */
async function snapshotFor(repository: Repository, person: PersonId, command: Command): Promise<CircleSnapshot | undefined> {
  const found = await membershipOf(repository, person, command.circleId);
  if (found === undefined) return undefined;
  const named = command.type === "takeBack" ? [command.id, command.activityId] : [command.id];
  const activity = await repository.activity(command.circleId, named);
  const ideaIds = command.type === "takeBack" ? activity.map((earlier) => earlier.ideaId) : [command.ideaId];
  return { ...found, ideas: await repository.ideas(command.circleId, ideaIds), activity };
}
