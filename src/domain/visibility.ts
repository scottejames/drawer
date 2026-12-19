import type { ActivityId, IdeaId, LineId, PersonId, ProjectId, ServerTime } from "./ids";
import { byPosition } from "./position";
import { forYouCounts } from "./for-you";
import { linesOf, onPage, present, type Activity, type CircleSnapshot, type Idea, type Line, type Member, type PageActivity, type Project } from "./records";

export type IdeasView = { outcome: "found"; ideas: readonly Idea[] } | { outcome: "refused"; reason: "notFound" };

/**
 * The Ideas a person sees in this Circle: only their own, in every state, newest first.
 * Someone who isn't a current Member gets notFound, the same as for a Circle that doesn't exist.
 */
export function visibleIdeas(person: PersonId, snapshot: Pick<CircleSnapshot, "members" | "ideas">): IdeasView {
  if (!isCurrentMember(person, snapshot)) return { outcome: "refused", reason: "notFound" };
  const own = snapshot.ideas.filter((idea) => idea.createdBy === person);
  return { outcome: "found", ideas: own.toSorted(newestFirst) };
}

/** The Ideas list's order. UUIDv7 ids sort by the time they were made, so the newest has the largest id. */
export function newestFirst(a: { id: string }, b: { id: string }): number {
  return a.id === b.id ? 0 : a.id < b.id ? 1 : -1;
}

/** A Member of this Circle who hasn't left. Checked before anything else is read or changed. */
export function isCurrentMember(person: PersonId, snapshot: Pick<CircleSnapshot, "members">): boolean {
  return snapshot.members.some((member) => member.personId === person && member.leftAt === undefined);
}

/** The Idea, if this person can see it: an Idea is visible only to its author, in every state. */
export function ideaSeenBy(person: PersonId, ideaId: IdeaId, snapshot: CircleSnapshot): Idea | undefined {
  return snapshot.ideas.find((idea) => idea.id === ideaId && idea.createdBy === person);
}

/**
 * A Member's name, which the app shows for who added, did or changed something, and when they left, if they have: a
 * line typed reads only current Members' names (`Reading`).
 */
export type MemberName = Pick<Member, "personId" | "name" | "leftAt">;

/**
 * Who's who, for the app: the person reading, and every Member's name, including ones who've left (their lines stay
 * theirs); and the Circle's time zone, whose today a line typed is read against.
 */
interface Names {
  reader: PersonId;
  names: readonly MemberName[];
  timeZone: string;
}

function namesFor(reader: PersonId, snapshot: Pick<CircleSnapshot, "members" | "circle">): Names {
  return { reader, names: snapshot.members.map(({ personId, name, leftAt }) => present({ personId, name, leftAt })), timeZone: snapshot.circle.timeZone };
}

/** A Project on the list, with how many of the reader's open Ticks are on it: "2 for you". */
export interface ListedProject extends Project {
  forYou: number;
}

export type ProjectsView = ({ outcome: "found"; projects: readonly ListedProject[] } & Names) | { outcome: "refused"; reason: "notFound" };

/**
 * The Projects list: every Project this person may see, the one with the newest action first, each with its "for you"
 * count: their open Ticks there.
 */
export function visibleProjects(person: PersonId, snapshot: CircleSnapshot): ProjectsView {
  if (!isCurrentMember(person, snapshot)) return { outcome: "refused", reason: "notFound" };
  const counts = forYouCounts(person, snapshot.lines);
  // An archived Project is read-only, so nothing there is counted.
  const forYou = (project: Project) => (project.archived === undefined ? (counts.get(project.id) ?? 0) : 0);
  const seen = snapshot.projects.filter((project) => projectSeenBy(person, project.id, snapshot) !== undefined).map((project) => ({ ...project, forYou: forYou(project) }));
  return { outcome: "found", ...namesFor(person, snapshot), projects: seen.toSorted((a, b) => latestFirst({ at: a.lastActivityAt, id: a.lastActivity }, { at: b.lastActivityAt, id: b.lastActivity })) };
}

export type PageView =
  | ({
      outcome: "found";
      project: Project;
      lines: readonly Line[];
      activity: readonly PageActivity[];
    } & Names)
  | { outcome: "refused"; reason: "notFound" };

/**
 * A Project's page: its lines in order, and the actions on it, newest first,
 * for Undo on a line and "Jo has changed this since". Missing, hidden and not-yours all look the same.
 * A dropped or ended line is left out, for everyone at once, till the nightly clean-up erases it (MODEL §7).
 */
export function projectPage(person: PersonId, projectId: ProjectId, snapshot: CircleSnapshot): PageView {
  const project = projectSeenBy(person, projectId, snapshot);
  if (project === undefined) return { outcome: "refused", reason: "notFound" };
  const lines = snapshot.lines.filter((line) => line.projectId === project.id && onPage(line));
  const activity = snapshot.activity
    .filter((action): action is PageActivity => "projectId" in action && action.projectId === project.id)
    .map((action) => (action.by === person ? action : withoutIdea(action)));
  return { outcome: "found", project, lines: lines.toSorted(byPosition), activity: activity.toSorted(latestFirst), ...namesFor(person, snapshot) };
}

/**
 * The page's lines with those the reader has open, or has a refused Save on, put back in their places, as they were,
 * if someone dropped or ended them meanwhile: each stays till its menu is closed, so the reader's words aren't lost.
 */
export function keepingOpen(lines: readonly Line[], open: readonly Line[]): readonly Line[] {
  const gone = open.filter((line, n) => !lines.some((shown) => shown.id === line.id) && open.findIndex((each) => each.id === line.id) === n);
  return gone.length === 0 ? lines : [...lines, ...gone].toSorted(byPosition);
}

/** An Idea is private to its author (decision 3), so another Member isn't told which one an action sorted. */
function withoutIdea(action: PageActivity): PageActivity {
  const shown = { ...action };
  delete shown.idea;
  return shown;
}

/**
 * The Project, hidden or not, if this person may see it: in slice 2, every current Member sees every
 * Project. Slice 4's Only for is checked here, so every read and command gets it.
 */
export function projectOpenTo(person: PersonId, projectId: ProjectId, snapshot: CircleSnapshot): Project | undefined {
  return isCurrentMember(person, snapshot) ? snapshot.projects.find((project) => project.id === projectId) : undefined;
}

/** The Project, if this person may see it and it isn't hidden by a take-back. */
export function projectSeenBy(person: PersonId, projectId: ProjectId, snapshot: CircleSnapshot): Project | undefined {
  const project = projectOpenTo(person, projectId, snapshot);
  return project?.removedAt === undefined ? project : undefined;
}

/** The line and its Project, if this person may see the Project and neither is hidden. */
export function lineSeenBy(person: PersonId, lineId: LineId, snapshot: CircleSnapshot): { line: Line; project: Project } | undefined {
  const line = snapshot.lines.find((candidate) => candidate.id === lineId && candidate.removedAt === undefined);
  const project = line && projectSeenBy(person, line.projectId, snapshot);
  return line && project && { line, project };
}

/**
 * The newest action on any of these lines (one, or a paste's), for "Jo has changed this since" when a Save or Undo is refused: its `by` is who
 * (a tick, a drop or an Undo leave no words in `earlier`, so it can't come from there). For PR 3, from the
 * activity the page read returns: PR 3 names the newest action by someone else, and says "you, on another
 * device" only when there's none.
 */
export function lastActionOn(lineIds: readonly LineId[], activity: readonly Activity[]): PageActivity | undefined {
  return activity.filter((action): action is PageActivity => linesOf(action).some((id) => lineIds.includes(id))).toSorted(latestFirst)[0];
}

/**
 * The newest action on any of these lines that changed them: a move, or its Undo or Redo, doesn't (ADR 0007 D6), so a
 * line's own Undo of a chase or a date, and its author's "Undo adding it", outlast a move.
 */
export function lastChangeOn(lineIds: readonly LineId[], activity: readonly Activity[]): PageActivity | undefined {
  return lastActionOn(lineIds, activity.filter((action) => !("moved" in action)));
}

/**
 * Newest first by when the server took it, then by id. An id was made on a phone, which the server lets be
 * up to 10 minutes off its own clock, so ids alone can put a later action first.
 */
function latestFirst(a: { at: ServerTime; id: ActivityId }, b: { at: ServerTime; id: ActivityId }): number {
  if (a.at !== b.at) return a.at < b.at ? 1 : -1;
  return newestFirst(a, b);
}

/**
 * Who to name in "Jo has changed this since", when a command by `refused` is refused: the newest action by anyone
 * else on the line (on any of them, for a paste's Undo), or anywhere on the page for a command on the Project itself (decision 40). Only what's news
 * counts: an action the phone hadn't `seen` when the command was made, or, for a
 * command made knowing the line's or title's last change (`knew`), a change of words after that one. So an older
 * action by someone else, even the line's add, isn't blamed. None means it was `refused` themselves, on another
 * device.
 */
export function changedSinceBy(
  on: { projectId: ProjectId; lines?: readonly LineId[] },
  activity: readonly Activity[],
  refused: PersonId,
  seen: readonly Activity[] = [],
  knew?: { change: ActivityId | undefined },
): PageActivity | undefined {
  const known = new Set(seen.map((action) => action.id));
  const last = activity.find((action) => action.id === knew?.change);
  const reworded = (action: Activity) => knew !== undefined && "reworded" in action && action.reworded === true && (last === undefined || latestFirst(action, last) < 0);
  const byOthers = activity.filter((action) => action.by !== refused && (!known.has(action.id) || reworded(action)));
  return on.lines === undefined || on.lines.length === 0 ? lastActionOnPage(on.projectId, byOthers) : lastActionOn(on.lines, byOthers);
}

/** The newest action anywhere on a Project's page, newest as for `lastActionOn`. */
export function lastActionOnPage(projectId: ProjectId, activity: readonly Activity[]): PageActivity | undefined {
  return activity.filter((action): action is PageActivity => "projectId" in action && action.projectId === projectId).toSorted(latestFirst)[0];
}
