import type { ActivityId, CircleId, IdeaId, PersonId, ServerTime } from "./ids";
import type { Activity, CircleSnapshot, Idea, IdeaFields } from "./records";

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
 * - `invalid`: the command breaks a rule (blank words, a clock far off, Undo of a capture).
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
export function decide(
  _command: Command,
  _actor: PersonId,
  _snapshot: CircleSnapshot,
  _now: ServerTime,
): Decision {
  throw new Error("decide: not implemented");
}
