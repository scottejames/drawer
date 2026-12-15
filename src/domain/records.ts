import type { ActivityId, CircleId, IdeaId, InviteHash, PersonId, ServerTime } from "./ids";

export interface Circle {
  id: CircleId;
  name: string;
}

/** A person's membership of one Circle. */
export interface Member {
  circleId: CircleId;
  personId: PersonId;
  /** Unique within the Circle. */
  name: string;
  /** Once set, the person can no longer read or change anything in this Circle. */
  leftAt?: ServerTime;
}

/** Slice 1 writes only `unsorted` and `deleted`; the rest arrive with Later and Projects. */
export const ideaStates = ["unsorted", "later", "deleted", "promoted", "added"] as const;
export type IdeaState = (typeof ideaStates)[number];

/** One sentence, visible only to its author in every state. */
export interface Idea {
  id: IdeaId;
  circleId: CircleId;
  createdBy: PersonId;
  createdAt: ServerTime;
  /** Exactly as the person typed it. */
  text: string;
  state: IdeaState;
  /** The Delete that deleted it, so Undo from the Deleted row can name it. Absent otherwise. */
  deletedIn?: ActivityId;
}

/** The fields an action can change on an Idea: states, dates and ids, never words. An absent field is "none". */
export interface IdeaFields {
  state: IdeaState;
  deletedIn?: ActivityId;
}

export const verbs = ["idea.captured", "idea.deleted", "takenBack", "member.invited", "member.joined"] as const;
export type Verb = (typeof verbs)[number];

/** Who did it, when, and under which id: the same on every activity. */
interface Recorded {
  /** The id of the command that made it. */
  id: ActivityId;
  circleId: CircleId;
  by: PersonId;
  at: ServerTime;
}

/** The stored record of one action. Written once, never edited. */
export type Activity = IdeaActivity | MemberActivity;

export interface IdeaActivity extends Recorded {
  verb: "idea.captured" | "idea.deleted" | "takenBack";
  ideaId: IdeaId;
  /** Absent for a create: there was nothing before. */
  before?: IdeaFields;
  after: IdeaFields;
  /** Set on a take-back: the activity it took back. */
  undoes?: ActivityId;
}

/** Making an Invite, or joining with one (`by` is the person who joined). Never the email. */
export interface MemberActivity extends Recorded {
  verb: "member.invited" | "member.joined";
  invite: InviteHash;
}

/**
 * How someone joins a Circle: it works once, only for this email, until it expires (ADR 0003 §2, §4.3).
 * Stored under its token's hash; DynamoDB's TTL removes it some time after `expiresAt`.
 */
export interface Invite {
  tokenHash: InviteHash;
  circleId: CircleId;
  /** Trimmed and lower-cased. */
  email: string;
  createdBy: PersonId;
  /** Seconds since 1970, the form DynamoDB's TTL reads. */
  expiresAt: number;
}

/** What the domain core needs to know about one Circle to answer a read or decide a command. */
export interface CircleSnapshot {
  circle: Circle;
  members: readonly Member[];
  ideas: readonly Idea[];
  activity: readonly Activity[];
}
