import { timeOf, type ActivityId, type CircleId, type IdeaId, type LineId, type PersonId, type ProjectId, type ServerTime } from "./ids";
import { makeInvite, type MakeInvite } from "./joining";
import { decidePage, isPageRetry, takeBackOnPage, type PageCommand } from "./pages";
import { fieldNames, sameFields, type Activity, type CircleSnapshot, type EarlierWords, type Idea, type IdeaActivity, type IdeaFields, type Invite, type Line, type LineFields, type Project, type ProjectFields, type Worded } from "./records";
import { ideaSeenBy, isCurrentMember } from "./visibility";
import { checkIdeaWords } from "./words";

/** Every command a Member can send. The command id becomes the Activity's id. */
export type Command = CaptureIdea | ArchiveIdea | TakeBack | MakeInvite | PageCommand;

export interface CaptureIdea {
  type: "captureIdea";
  id: ActivityId;
  circleId: CircleId;
  /** Made by the client, so the new Idea can show before the server answers. */
  ideaId: IdeaId;
  text: string;
}

export interface ArchiveIdea {
  type: "archiveIdea";
  id: ActivityId;
  circleId: CircleId;
  ideaId: IdeaId;
}

/** Undo on screen. Applies the earlier activity's `before`, if what it wrote is still there. */
export interface TakeBack {
  type: "takeBack";
  id: ActivityId;
  circleId: CircleId;
  activityId: ActivityId;
}

/** What the handler writes, in one transaction with the activity. */
export type Change =
  /** Written only if no record has this id. */
  | { kind: "createIdea"; idea: Idea }
  /** Written only if the Idea's fields still equal `before`. */
  | { kind: "updateIdea"; ideaId: IdeaId; before: IdeaFields; after: IdeaFields }
  /** Written only if no Invite has this hash. */
  | { kind: "createInvite"; invite: Invite }
  /** Written only if no Project has this id. */
  | { kind: "createProject"; project: Project }
  /** Written only if no line has this id. */
  | { kind: "createLine"; line: Line }
  /**
   * Every page command but a create makes exactly one: it sets `lastActivity` to the activity's id (and
   * `lastActivityAt` to its time), written
   * only if it's still `lastActivityWas` and the Project's fields still equal `before`.
   */
  | { kind: "updateProject"; projectId: ProjectId; lastActivityWas: ActivityId; before: ProjectFields; after: ProjectFields; reworded?: Reworded }
  /** Written only if the line's fields still equal `before`, as for an Idea. */
  | { kind: "updateLine"; projectId: ProjectId; lineId: LineId; before: LineFields; after: LineFields; reworded?: Reworded };

/**
 * New words (a title, for a Project), with the words they replace added to the end of `earlier`. A line's Waiting on
 * name and link go with its words, replacing the ones it has: a line never gains or loses either (#95). Written only
 * if `earlier` still has `earlierLength` entries, the newest from `lastChange` (absent if none): ADR 0006 D2.
 */
export interface Reworded extends Worded {
  replaced: EarlierWords;
  earlierLength: number;
  lastChange?: ActivityId;
}

export interface Accepted {
  outcome: "accepted";
  /** Empty when the command was already done: a retry writes nothing new. */
  changes: readonly Change[];
  activity: Activity;
}

/**
 * - `notFound`: not a Member, no such record, or one you can't see. All look the same.
 * - `changedSince`: the record has changed since; nothing is overwritten.
 * - `invalid`: the command breaks a rule (blank or over-long words, a clock far off, Undo of a capture,
 *   or a command the rules would accept under an id that's already used).
 * - `tooManyChanges`: the words a record keeps wouldn't fit in storage any more; add a new line instead.
 */
export type Reason = "notFound" | "changedSince" | "invalid" | "tooManyChanges";

export interface Refused {
  outcome: "refused";
  reason: Reason;
}

/** The record is already as the command asks (a tick on a done Tick): success, with nothing written. */
export interface Unchanged {
  outcome: "unchanged";
}

export type Decision = Accepted | Refused | Unchanged;

/**
 * Decides one command, in ADR 0003 §4.3's order: membership, then a safe retry,
 * then the clock, then the rules for the command.
 * `now` is the server's time; the clock check compares it with the time inside `command.id`.
 */
export function decide(command: Command, actor: PersonId, snapshot: CircleSnapshot, now: ServerTime): Decision {
  // A command naming another Circle is treated as a Circle the actor isn't in.
  if (command.circleId !== snapshot.circle.id || !isCurrentMember(actor, snapshot)) return refused("notFound");

  const done = snapshot.activity.find((activity) => activity.id === command.id);
  if (done !== undefined && isRetry(command, actor, done)) return { outcome: "accepted", changes: [], activity: done };

  if (!withinClockWindow(command.id, Date.parse(now))) return refused("invalid");

  const decision = decideByRules(command, { id: command.id, circleId: snapshot.circle.id, by: actor, at: now }, snapshot);
  // Any other use of a used id gets the answer an unused id would, except where that is "accepted":
  // an id can't be written twice, and refusing means words aren't lost silently. So one case still
  // tells a used id from an unused one: a recent id with a command the rules would accept. It isn't
  // usable: ids carry 74 random bits, no Member is shown another's, and it works only within the
  // clock window (decision 16, proposed).
  return done !== undefined && decision.outcome === "accepted" ? refused("invalid") : decision;
}

/** The same person sending the same command again gets the stored answer and nothing is written. */
function isRetry(command: Command, actor: PersonId, done: Activity): boolean {
  if (done.by !== actor) return false;
  switch (command.type) {
    case "takeBack":
      return done.verb === "takenBack" && done.undoes === command.activityId;
    case "invite":
      return done.verb === "member.invited" && done.invite === command.tokenHash;
    case "captureIdea":
    case "archiveIdea":
      return "ideaId" in done && done.verb === verbOf[command.type] && done.ideaId === command.ideaId;
    default:
      return isPageRetry(command, done);
  }
}

function decideByRules(command: Command, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  switch (command.type) {
    case "captureIdea":
      return captureIdea(command, recorded, snapshot);
    case "archiveIdea":
      return archiveIdea(command, recorded, snapshot);
    case "takeBack":
      return takeBack(command, recorded, snapshot);
    case "invite":
      return makeInvite(command, recorded);
    default:
      return decidePage(command, recorded, snapshot);
  }
}

const verbOf = { captureIdea: "idea.captured", archiveIdea: "idea.archived" } as const;

/** Keeps activity in order: the server refuses ids made on a clock this far off its own (ADR 0006 D8). */
const clockWindowMs = 10 * 60_000;

/**
 * Whether a command id was made within 10 minutes of `ms`, either way. The app uses it too, to tell a
 * save that waited too long from a phone whose clock is wrong.
 */
export function withinClockWindow(id: ActivityId, ms: number): boolean {
  // Written so that an id whose time can't be read (NaN) is outside.
  return Math.abs(timeOf(id) - ms) <= clockWindowMs;
}

/** Who did it, when, and under which id: the same on every activity a command writes. */
type Recorded = Pick<Activity, "id" | "circleId" | "by" | "at">;

function captureIdea(command: CaptureIdea, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  // Taken is notFound, not invalid, so a guessed id can't confirm that someone else's Idea exists.
  if (snapshot.ideas.some((idea) => idea.id === command.ideaId)) return refused("notFound");
  if (checkIdeaWords(command.text) !== "ok") return refused("invalid");

  const after: IdeaFields = { state: "unsorted" };
  const idea: Idea = {
    id: command.ideaId,
    circleId: recorded.circleId,
    createdBy: recorded.by,
    createdAt: recorded.at,
    text: command.text,
    ...after,
  };
  return {
    outcome: "accepted",
    changes: [{ kind: "createIdea", idea }],
    activity: { ...recorded, verb: "idea.captured", ideaId: idea.id, after },
  };
}

function archiveIdea(command: ArchiveIdea, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  const idea = ideaSeenBy(recorded.by, command.ideaId, snapshot);
  if (idea === undefined) return refused("notFound");
  if (idea.state === "archived") return refused("changedSince");
  const after: IdeaFields = { state: "archived", archivedIn: recorded.id };
  return updateIdea(idea, valuesNow(idea, after), after, { ...recorded, verb: "idea.archived" });
}

/** Applies the earlier activity's `before`, only if what it wrote is still there (ADR 0006 D2). */
function takeBack(command: TakeBack, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  const named = snapshot.activity.find((activity) => activity.id === command.activityId);
  if (named !== undefined && "projectId" in named) return takeBackOnPage(named, recorded, snapshot);
  // A Member's activity (an invite, a join) can't be taken back; it's as if it weren't there.
  const earlier = named !== undefined && "ideaId" in named ? named : undefined;
  // Visibility comes first, so someone else's capture is notFound rather than invalid.
  const idea = earlier && ideaSeenBy(recorded.by, earlier.ideaId, snapshot);
  if (earlier === undefined || idea === undefined) return refused("notFound");
  // Only a capture has no `before`, and slice 1 has no Undo of a capture (Scott, 15 Dec).
  if (earlier.before === undefined) return refused("invalid");
  if (!sameFields(idea, earlier.before, earlier.after)) return refused("changedSince");
  return updateIdea(idea, earlier.after, earlier.before, { ...recorded, verb: "takenBack", undoes: earlier.id });
}

// Works from the keys of the fields being written, so a field added to IdeaFields (Later's date)
// is recorded in `before` and checked on take-back without another edit.
function valuesNow(idea: Idea, fields: IdeaFields): IdeaFields {
  const values = { ...fields };
  fieldNames(fields).forEach(<K extends keyof IdeaFields>(key: K) => {
    // An absent field has no key, so storage never has to store undefined.
    if (idea[key] === undefined) delete values[key];
    else values[key] = idea[key];
  });
  return values;
}

function updateIdea(
  idea: Idea,
  before: IdeaFields,
  after: IdeaFields,
  activity: Recorded & Pick<IdeaActivity, "verb" | "undoes">,
): Accepted {
  return {
    outcome: "accepted",
    changes: [{ kind: "updateIdea", ideaId: idea.id, before, after }],
    activity: { ...activity, ideaId: idea.id, before, after },
  };
}

function refused(reason: Reason): Refused {
  return { outcome: "refused", reason };
}
