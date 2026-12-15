import type { ActivityId, CircleId, IdeaId, PersonId, ServerTime } from "./ids";

export interface Circle {
  id: CircleId;
  name: string;
  /** For Later and back tomorrow, which need a local day. Default "Europe/London". */
  timeZone: string;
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
export type IdeaState = "unsorted" | "later" | "deleted" | "promoted" | "added";

/** One sentence, visible only to its author in every state. */
export interface Idea {
  id: IdeaId;
  circleId: CircleId;
  createdBy: PersonId;
  createdAt: ServerTime;
  /** Exactly as the person typed it. */
  text: string;
  state: IdeaState;
}

/** The fields an action can change on an Idea: states and dates only, never words. */
export interface IdeaFields {
  state: IdeaState;
}

export type Verb = "idea.captured" | "idea.deleted" | "takenBack";

/** The stored record of one action. Written once, never edited. */
export interface Activity {
  /** The id of the command that made it. */
  id: ActivityId;
  circleId: CircleId;
  by: PersonId;
  at: ServerTime;
  verb: Verb;
  ideaId: IdeaId;
  /** Absent for a create: there was nothing before. */
  before?: IdeaFields;
  after: IdeaFields;
  /** Set on a take-back: the activity it took back. */
  undoes?: ActivityId;
}

/** What the domain core needs to know about one Circle to answer a read or decide a command. */
export interface CircleSnapshot {
  circle: Circle;
  members: readonly Member[];
  ideas: readonly Idea[];
  activity: readonly Activity[];
}
