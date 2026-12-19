import type { LocalDate } from "./dates";
import type { Link } from "./links";
import type { ActivityId, CircleId, IdeaId, InviteHash, LineId, PersonId, ProjectId, ServerTime } from "./ids";
import type { Position } from "./position";

export interface Circle {
  id: CircleId;
  name: string;
  /** "Today" for everyone in the Circle, whatever their phone says: Europe/London for Home. */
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

/** `promoted`: made into a Project. `added`: added to one as a line. Later arrives in St2. */
export const ideaStates = ["unsorted", "later", "archived", "promoted", "added"] as const;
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
  /** The Archive that archived it, so Undo from the Archived row can name it. Absent otherwise. */
  archivedIn?: ActivityId;
}

/** The fields an action can change on an Idea: states, dates and ids, never words. An absent field is "none". */
export interface IdeaFields {
  state: IdeaState;
  archivedIn?: ActivityId;
}

/**
 * A line's text and the text it keeps apart from it (a title is only words). Text, so never in the activity record:
 * a change keeps what it replaced in `earlier` (ADR 0006 D2).
 */
export interface Worded {
  words: string;
  /** Waiting on only: the name ("Dan", "the plumber"), apart from the text. */
  waitOn?: string;
  /** A web address on the line, apart from its kind; its words are the name. */
  link?: Link;
}

/** Words a change replaced, kept so Undo can put them back while the activity record holds no words (ADR 0006 D2). */
export interface EarlierWords extends Worded {
  /** The change that replaced them. */
  activityId: ActivityId;
}

/** A title and a page of lines (ADR 0004). In slice 2 everyone in the Circle sees every Project. */
export interface Project {
  id: ProjectId;
  circleId: CircleId;
  createdBy: PersonId;
  createdAt: ServerTime;
  /** Exactly as typed. */
  title: string;
  /** Titles a rename replaced, oldest first. Only ever added to. */
  earlier: readonly EarlierWords[];
  /**
   * The newest action on this Project or its lines, which orders the Projects list. Every page command
   * writes it with a condition on its value, so two writes to one page never interleave.
   */
  lastActivity: ActivityId;
  /** When the server took that action, which orders the list: the id was made on a phone, whose clock can be off. */
  lastActivityAt: ServerTime;
  /** Set by taking back its creation (ADR 0006 D4): every read leaves it out. */
  removedAt?: ServerTime;
  /** Who archived it, and when: it leaves the list for the Archived row, and is read-only until brought back. */
  archived?: Mark;
}

/** The fields an action can change on a Project, apart from its title. */
export type ProjectFields = Pick<Project, "removedAt" | "archived">;

export const lineKinds = ["plain", "heading", "tick", "date", "waitingOn"] as const;
/** Plain, Heading, Tick, Date and Waiting on (ADR 0005). */
export type LineKind = (typeof lineKinds)[number];

/** Who did something to a line, and when. */
export interface Mark {
  by: PersonId;
  at: ServerTime;
}

/** The fields an action can change on a line: its kind, marks and times, never words. An absent field is "none". */
export interface LineFields {
  kind?: LineKind;
  /** Plain only: shown with a bullet (ADR 0005, cue 0). */
  listItem?: true;
  /** Tick only. A done Tick can also be dropped. */
  done?: Mark;
  /** Tick only: the Member it's for ("For Jo"), from "@Jo" as typed, or picked in the menu. */
  todo?: PersonId;
  /** A Date's day, or a Tick's with a date, in the Circle's time zone. */
  date?: LocalDate;
  /** Waiting on only: the day it became one, in the Circle's time zone, by the server's clock. */
  since?: LocalDate;
  /** Waiting on only: the day someone last tapped I chased them, as `since` is kept. Who is in the activity. */
  chased?: LocalDate;
  /** Waiting on only: Still waiting? No. It stays as "No longer waiting on Dan", struck through, with Bring back. */
  ended?: Mark;
  /** A person's Drop: the line stays as a struck-through trace, with Bring back (ADR 0006 D4). */
  dropped?: Mark;
  /** Set by taking back its add (ADR 0006 D4): every read leaves it out. */
  removedAt?: ServerTime;
  /** Only a move changes it, and its action keeps it in `moved`, as each line moved has its own. */
  position?: Position;
}

/** The fields an action on a page can change: a line's, or a Project's. */
export type PageFields = LineFields & ProjectFields;

/**
 * One row on a Project's page: its kind, its text and its fields, read once from what was typed and never from its
 * text again (ADR 0005, as amended). The kind never changes.
 */
export interface Line extends LineFields, Worded {
  id: LineId;
  projectId: ProjectId;
  circleId: CircleId;
  createdBy: PersonId;
  createdAt: ServerTime;
  kind: LineKind;
  /** Its text: what was typed, trimmed, less its markers, a date, a Waiting on's name, the "@" before a name, and a link. */
  words: string;
  position: Position;
  /** Words a change replaced, oldest first. Only ever added to. */
  earlier: readonly EarlierWords[];
}

export const verbs = ["idea.captured", "idea.archived", "takenBack", "member.invited", "member.joined"] as const;
export const pageVerbs = [
  "project.created",
  "project.renamed",
  "project.archived",
  "project.broughtBack",
  "line.added",
  "lines.added",
  "line.changed",
  "line.ticked",
  "line.unticked",
  "line.dropped",
  "line.broughtBack",
  "line.chased",
  "line.waitEnded",
  "line.moved",
] as const;
export type Verb = (typeof verbs)[number] | (typeof pageVerbs)[number];

/** Who did it, when, and under which id: the same on every activity. */
interface Recorded {
  /** The id of the command that made it. */
  id: ActivityId;
  circleId: CircleId;
  by: PersonId;
  at: ServerTime;
}

/** The stored record of one action. Written once, never edited. */
export type Activity = IdeaActivity | MemberActivity | PageActivity;

export interface IdeaActivity extends Recorded {
  verb: "idea.captured" | "idea.archived" | "takenBack";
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
 * An action on a Project's page: on the Project itself (no `lineId`), on one line, or on a paste's lines (`lineIds`). A Project's fields
 * are only `removedAt` and `archived`. Words are never here: a change keeps the words it replaced in the record's `earlier`.
 */
export interface PageActivity extends Recorded {
  verb: (typeof pageVerbs)[number] | "takenBack";
  projectId: ProjectId;
  lineId?: LineId;
  /** Every line a paste added, in order, in place of `lineId`: its Undo takes them all back, and its Redo brings them back. */
  lineIds?: readonly LineId[];
  /** Absent for a create: there was nothing before. Holds only the fields it changed. */
  before?: PageFields;
  after: PageFields;
  /** It replaced the words (or the title), which are now the newest entry in `earlier`, under this activity's id. */
  reworded?: true;
  /** The Idea it sorted: made into this Project. */
  idea?: { id: IdeaId; before: IdeaFields; after: IdeaFields };
  /** Set on a take-back: the activity it took back. */
  undoes?: ActivityId;
  /** A move's keys, one for each line in `lineIds`, in the same order: its Undo puts each `from` back. */
  moved?: readonly Moved[];
}

/** Where one line was moved from and to. */
export interface Moved {
  from: Position;
  to: Position;
}

/**
 * A line on its page: not taken back, dropped or ended. A dropped or ended one is off everyone's page at once, till
 * the nightly clean-up erases it (MODEL §7).
 */
export const onPage = (line: Line) => line.removedAt === undefined && line.dropped === undefined && line.ended === undefined;

/** The lines an action names: one, every line of a paste, or none for an action on the Project itself. */
export function linesOf(action: Activity): readonly LineId[] {
  if (!("projectId" in action)) return [];
  return action.lineIds ?? (action.lineId === undefined ? [] : [action.lineId]);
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

/**
 * D2's take-back condition, for every record: every field named in `before` or `after` still has `after`'s
 * value (absent means absent). A mark is the same if it's by the same person at the same time, whatever
 * order storage kept its keys in.
 */
export function sameFields<F extends object>(record: F, before: Partial<F>, after: Partial<F>): boolean {
  return fieldNames(before, after).every((key) => same(record[key], after[key]));
}

function same(a: unknown, b: unknown): boolean {
  if (isMark(a) && isMark(b)) return a.by === b.by && a.at === b.at;
  return a === b;
}

function isMark(value: unknown): value is Mark {
  return typeof value === "object" && value !== null;
}

/** The record with its absent fields left out, not named as undefined: storage keeps no undefined. */
export function present<T extends object>(record: T): T {
  return Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)) as T;
}

/** The keys of all these fields together. */
export function fieldNames<F extends object>(...fields: Partial<F>[]): (keyof F)[] {
  // Object.keys is typed string[]; these are the fields' own keys.
  return [...new Set(fields.flatMap((each) => Object.keys(each)))] as (keyof F)[];
}

/** What the domain core needs to know about one Circle to answer a read or decide a command. */
export interface CircleSnapshot {
  circle: Circle;
  members: readonly Member[];
  ideas: readonly Idea[];
  projects: readonly Project[];
  /** Lines of the Projects above, including removed ones (a take-back may bring them back). */
  lines: readonly Line[];
  activity: readonly Activity[];
}
