import { timeOf, type ActivityId, type CircleId, type IdeaId, type PersonId, type ServerTime } from "./ids";
import type { Activity, CircleSnapshot, Idea, IdeaFields } from "./records";
import { ideaSeenBy, isCurrentMember } from "./visibility";

/** Every command a Member can send in slice 1. The command id becomes the Activity's id. */
export type Command = CaptureIdea | DeleteIdea | TakeBack;

export interface CaptureIdea {
  type: "captureIdea";
  id: ActivityId;
  circleId: CircleId;
  /** Made by the client, so the new Idea can show before the server answers. */
  ideaId: IdeaId;
  text: string;
}

export interface DeleteIdea {
  type: "deleteIdea";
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
  | { kind: "updateIdea"; ideaId: IdeaId; before: IdeaFields; after: IdeaFields };

export interface Accepted {
  outcome: "accepted";
  /** Empty when the command was already done: a retry writes nothing new. */
  changes: readonly Change[];
  activity: Activity;
}

/**
 * - `notFound`: not a Member, no such record, or one you can't see. All look the same.
 * - `changedSince`: the record has changed since; nothing is overwritten.
 * - `invalid`: the command breaks a rule (blank or over-long words, a clock far off, Undo of a capture).
 */
export type Reason = "notFound" | "changedSince" | "invalid";

export interface Refused {
  outcome: "refused";
  reason: Reason;
}

export type Decision = Accepted | Refused;

/**
 * Decides one command, in ADR 0003 §4.3's order: membership, then a safe retry,
 * then the clock, then the rules for the command.
 * `now` is the server's time; the clock check compares it with the time inside `command.id`.
 */
export function decide(command: Command, actor: PersonId, snapshot: CircleSnapshot, now: ServerTime): Decision {
  if (!isCurrentMember(actor, snapshot)) return refused("notFound");

  const done = snapshot.activity.find((activity) => activity.id === command.id);
  if (done !== undefined) return done.by === actor ? { outcome: "accepted", changes: [], activity: done } : refused("notFound");

  if (Math.abs(timeOf(command.id) - Date.parse(now)) > clockWindowMs) return refused("invalid");

  const recorded = { id: command.id, circleId: command.circleId, by: actor, at: now };
  switch (command.type) {
    case "captureIdea":
      return captureIdea(command, recorded, snapshot);
    case "deleteIdea":
      return deleteIdea(command, recorded, snapshot);
    case "takeBack":
      return takeBack(command, recorded, snapshot);
  }
}

/** Keeps activity in order: the server refuses ids made on a clock this far off its own (ADR 0006 D8). */
const clockWindowMs = 10 * 60_000;

/** Scott, 15 Dec: an Idea is one sentence, so 1,000 characters is plenty. */
const longestIdea = 1000;

/** Who did it, when, and under which id: the same on every activity a command writes. */
type Recorded = Pick<Activity, "id" | "circleId" | "by" | "at">;

function captureIdea(command: CaptureIdea, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  // Taken is notFound, not invalid, so a guessed id can't confirm that someone else's Idea exists.
  if (snapshot.ideas.some((idea) => idea.id === command.ideaId)) return refused("notFound");
  // Counted in code points, so an emoji is one character, as a person would count it.
  const length = [...command.text].length;
  if (command.text.trim() === "" || length > longestIdea) return refused("invalid");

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

function deleteIdea(command: DeleteIdea, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  const idea = ideaSeenBy(recorded.by, command.ideaId, snapshot);
  if (idea === undefined) return refused("notFound");
  if (idea.state === "deleted") return refused("changedSince");
  return change(idea, { state: idea.state }, { state: "deleted" }, { ...recorded, verb: "idea.deleted" });
}

/** Applies the earlier activity's `before`, only if what it wrote is still there (ADR 0006 D2). */
function takeBack(command: TakeBack, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  const earlier = snapshot.activity.find((activity) => activity.id === command.activityId);
  // Visibility comes first, so someone else's capture is notFound rather than invalid.
  const idea = earlier && ideaSeenBy(recorded.by, earlier.ideaId, snapshot);
  if (earlier === undefined || idea === undefined) return refused("notFound");
  // Only a capture has no `before`, and slice 1 has no Undo of a capture (Scott, 15 Dec).
  if (earlier.before === undefined) return refused("invalid");
  if (idea.state !== earlier.after.state) return refused("changedSince");
  return change(idea, earlier.after, earlier.before, { ...recorded, verb: "takenBack", undoes: earlier.id });
}

function change(
  idea: Idea,
  before: IdeaFields,
  after: IdeaFields,
  activity: Recorded & Pick<Activity, "verb" | "undoes">,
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
