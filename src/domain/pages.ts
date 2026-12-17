// Commands on a Project's page (ADR 0004): one command changes one line or the Project itself, never the
// whole page, and each can be taken back under ADR 0006 D2's one condition.
import { datesIn, localDateFrom, todayIn, withinNextDay, type LocalDate } from "./dates";
import { urlWorks } from "./links";
import type { Accepted, Change, Decision, Reason, Reworded } from "./decide";
import type { ActivityId, CircleId, IdeaId, LineId, PersonId, ProjectId } from "./ids";
import { positionFrom, type Position } from "./position";
import { fieldNames, linesOf, present, sameFields, type Activity, type CircleSnapshot, type IdeaFields, type Line, type LineFields, type Mark, type PageActivity, type Project, type ProjectFields, type Worded } from "./records";
import { ideaSeenBy, isCurrentMember, lastActionOn, lineSeenBy, projectOpenTo, projectSeenBy } from "./visibility";
import { checkIdeaWords, isBlank, utf8Bytes } from "./words";

export type PageCommand = RenameProject | AddLine | AddLines | ChangeLine | ChangeDate | MarkLine | WaitingOnAction | MakeProject | ArchiveProject;

interface Sent {
  id: ActivityId;
  circleId: CircleId;
}

/** Words, kind and fields as the label showed them: the server never infers again (ADR 0006 D10). */
type Shown = Pick<Line, "words" | "kind" | "listItem" | "todo" | "date" | "dateText" | "waitOn">;

export interface AddLine extends Sent, Shown {
  type: "addLine";
  projectId: ProjectId;
  lineId: LineId;
  position: Position;
  /** The first web address typed, taken out of the words, which are its name (Scott, 16 Dec). */
  url?: string;
}

/** One line of a paste, read as typing it would be (`inferPasted`), with its own id and place. */
export type PastedLine = Pick<AddLine, "lineId" | "position" | "url" | keyof Shown>;

/**
 * A paste of several lines, saved all or nothing in one write and taken back in one step (Scott, 16 Dec), so no
 * device ever shows half of it.
 */
export interface AddLines extends Sent {
  type: "addLines";
  projectId: ProjectId;
  lines: readonly PastedLine[];
}

/**
 * The most lines one paste may add. A paste is one DynamoDB transaction, which holds at most 100 items: its lines,
 * the Project, the action and the Member check. 50 leaves room for the checks later slices add (Only for).
 */
export const pasteLimit = 50;

/**
 * The editor's Save. `lastChange` is the newest `earlier` entry's activity when the editor opened (absent if
 * none), so a change someone made meanwhile is never overwritten.
 */
export interface ChangeLine extends Sent, Shown {
  type: "changeLine";
  /** The line's page: a line is stored, and found, under its Project. */
  projectId: ProjectId;
  lineId: LineId;
  lastChange?: ActivityId;
  /** The label said "no longer ticked": needed to make a done Tick into another kind. */
  untick?: true;
}

export interface RenameProject extends Sent {
  type: "renameProject";
  projectId: ProjectId;
  title: string;
  lastChange?: ActivityId;
}

/**
 * Change date, from a tap on a Date or a Tick with a date: the new day, and the new date as typed (`dateTextFor`), which
 * takes the old one's place in the words. `from` is the line's date when the menu opened: if it's not still the date,
 * someone changed it meanwhile ("Jo has changed this since"). Other changes to the words don't matter.
 */
export interface ChangeDate extends Sent {
  type: "changeDate";
  projectId: ProjectId;
  lineId: LineId;
  from: LocalDate;
  date: LocalDate;
  dateText: string;
}

/** A tap on a Waiting on: I chased them (`chase`), or Still waiting? No (`stopWaiting`). */
export interface WaitingOnAction extends Sent {
  type: "chase" | "stopWaiting";
  projectId: ProjectId;
  lineId: LineId;
}

/** One tap on a line, which sets or clears one mark. */
export interface MarkLine extends Sent {
  type: "tickLine" | "untickLine" | "dropLine" | "bringBackLine";
  projectId: ProjectId;
  lineId: LineId;
}

/** Make a Project from an Idea: its words become the title. */
export interface MakeProject extends Sent {
  type: "makeProject";
  ideaId: IdeaId;
  projectId: ProjectId;
}

/** Archive or Bring back a whole Project (Scott, 16 Dec): anyone who can edit it may. */
export interface ArchiveProject extends Sent {
  type: "archiveProject" | "bringBackProject";
  projectId: ProjectId;
}

type Recorded = Pick<Activity, "id" | "circleId" | "by" | "at">;

/** Called by `decide` once membership, a retry and the clock have been checked. */
export function decidePage(command: PageCommand, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  switch (command.type) {
    case "makeProject":
      return makeProject(command, recorded, snapshot);
    case "renameProject":
      return renameProject(command, recorded, snapshot);
    case "addLine":
      return addLine(command, recorded, snapshot);
    case "addLines":
      return addLines(command, recorded, snapshot);
    case "archiveProject":
    case "bringBackProject":
      return archiveProject(command, recorded, snapshot);
    case "changeLine":
      return changeLine(command, recorded, snapshot);
    case "changeDate":
      return changeDate(command, recorded, snapshot);
    case "chase":
    case "stopWaiting":
      return waitingOnAction(command, recorded, snapshot);
    default:
      return markLine(command, recorded, snapshot);
  }
}

/** One line is one line: a paste of several is several adds. Only a `blank` line (or a bare link) has no words. */
function shapeWorks(shown: Shown, snapshot: CircleSnapshot, blank: boolean): boolean {
  return (blank || (checkIdeaWords(shown.words) === "ok" && !/[\r\n]/.test(shown.words))) && fieldsFit(shown, snapshot);
}

/**
 * A line's fields fit its kind (MODEL §3). The server checks their shape and never reads the words: a date is a real
 * day, with the text it was typed as in the words; a To do is a current Member's, on a Tick; a Waiting on's words
 * start with its name. A past date is fine: Change date can make one.
 */
function fieldsFit({ kind, listItem, todo, date, dateText, waitOn, words }: Shown, snapshot: CircleSnapshot): boolean {
  const dated = date === undefined ? dateText === undefined && kind !== "date" : (kind === "date" || kind === "tick") && localDateFrom(date) !== undefined && dateText !== undefined && dateText !== "" && words.includes(dateText);
  const forSomeone = todo === undefined || (kind === "tick" && isCurrentMember(todo, snapshot));
  const waiting = waitOn === undefined ? kind !== "waitingOn" : kind === "waitingOn" && !isBlank(waitOn) && words.startsWith(waitOn);
  return dated && forSomeone && waiting && (listItem === undefined || kind === "plain");
}

/**
 * A new line's words, its link if any, and a key that later adds can make keys beside. A blank line (Enter on an empty
 * box: Scott, 16 Dec) is stored the plainest way, as a Plain line whose words are "", so it needs no new kind or
 * field; a bare link has no words either, and shows its page's title or site name.
 */
function newLineWorks(command: PastedLine, snapshot: CircleSnapshot): boolean {
  const blank = command.words === "" && (command.url !== undefined || (command.kind === "plain" && command.listItem === undefined));
  const link = command.url === undefined || urlWorks(command.url);
  const fits = utf8Bytes(command.words) + utf8Bytes(command.url ?? "") <= lineBytes;
  return shapeWorks(command, snapshot, blank) && link && fits && positionFrom(command.position) !== undefined;
}

/**
 * The most bytes a new line's words and address may take. 1,000 characters as a person counts them can be far more
 * bytes (a letter can carry any number of accents), and a paste is one transaction, which DynamoDB caps at 4 MB:
 * 50 lines of 16,000 bytes stay well inside it, and inside its 400 KB an item. Ordinary words never come near it.
 */
export const lineBytes = 16_000;

/** The Idea being made into a Project: the actor's own, still unsorted. */
interface Sorting {
  idea: { text: string };
  change: Change;
  named: NonNullable<PageActivity["idea"]>;
}

function sorting(ideaId: IdeaId, recorded: Recorded, snapshot: CircleSnapshot): Sorting | "notFound" | "changedSince" {
  const idea = ideaSeenBy(recorded.by, ideaId, snapshot);
  if (idea === undefined) return "notFound";
  if (idea.state !== "unsorted") return "changedSince";
  const before: IdeaFields = { state: idea.state };
  const after: IdeaFields = { state: "promoted" };
  return { idea, change: { kind: "updateIdea", ideaId, before, after }, named: { id: ideaId, before, after } };
}

/** Every Project comes from an Idea (Scott, 16 Dec): its words, already checked at capture, become the title. */
function makeProject({ projectId, ideaId }: MakeProject, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  const sorted = sorting(ideaId, recorded, snapshot);
  if (typeof sorted === "string") return refused(sorted);
  // Taken is notFound, not invalid, as for an Idea's id.
  if (snapshot.projects.some((project) => project.id === projectId)) return refused("notFound");
  const project: Project = { id: projectId, circleId: recorded.circleId, createdBy: recorded.by, createdAt: recorded.at, title: sorted.idea.text, earlier: [], lastActivity: recorded.id, lastActivityAt: recorded.at };
  return accepted([{ kind: "createProject", project }, sorted.change], { ...recorded, verb: "project.created", projectId, after: {}, idea: sorted.named });
}

function renameProject(command: RenameProject, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  const project = projectSeenBy(recorded.by, command.projectId, snapshot);
  if (project === undefined) return refused("notFound");
  if (project.archived !== undefined || project.earlier.at(-1)?.activityId !== command.lastChange) return refused("changedSince");
  if (checkIdeaWords(command.title) !== "ok" || command.title === project.title) return refused("invalid");
  if (!fitsInStorage(project, { words: command.title })) return refused("tooManyChanges");
  return accepted([touched(project, {}, {}, rewording(project, { words: command.title }, recorded.id))], { ...recorded, verb: "project.renamed", projectId: project.id, before: {}, after: {}, reworded: true });
}

/** The page lines are added to, if none of their ids is taken and it isn't archived. */
function addingTo(projectId: ProjectId, lineIds: readonly LineId[], recorded: Recorded, snapshot: CircleSnapshot): Project | "notFound" | "changedSince" {
  const project = projectSeenBy(recorded.by, projectId, snapshot);
  if (project === undefined || snapshot.lines.some((line) => lineIds.includes(line.id))) return "notFound";
  return project.archived === undefined ? project : "changedSince";
}

function newLine(added: PastedLine, project: Project, recorded: Recorded, today: LocalDate): Line {
  return {
    id: added.lineId,
    projectId: project.id,
    circleId: recorded.circleId,
    createdBy: recorded.by,
    createdAt: recorded.at,
    ...fieldsOf(added, today),
    ...wordedOf(added),
    ...(added.url !== undefined && { link: { url: added.url } }),
    position: added.position,
    earlier: [],
  };
}

/** A new line's fields: a Waiting on is since `today`. */
function fieldsOf({ kind, listItem, todo, date }: Shown, today: LocalDate): LineFields & Pick<Line, "kind"> {
  return present({ kind, listItem, todo, date, since: kind === "waitingOn" ? today : undefined });
}

/** Today in the Circle's time zone, by the server's clock (Scott, 16 Dec). */
const todayOf = (recorded: Recorded, snapshot: CircleSnapshot) => todayIn(snapshot.circle.timeZone, Date.parse(recorded.at));

function addLine(command: AddLine, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  const project = addingTo(command.projectId, [command.lineId], recorded, snapshot);
  if (typeof project === "string") return refused(project);
  if (!newLineWorks(command, snapshot)) return refused("invalid");
  const today = todayOf(recorded, snapshot);
  return accepted([{ kind: "createLine", line: newLine(command, project, recorded, today) }, touched(project)], { ...recorded, verb: "line.added", projectId: project.id, lineId: command.lineId, after: fieldsOf(command, today) });
}

/**
 * Every line, or none: one action names them all, in order. It keeps no kinds, as each line has its own and the
 * Undo needs none: a line whose kind changed has changed words too (decision 29), so it's no longer as created.
 */
function addLines(command: AddLines, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  const lineIds = command.lines.map((line) => line.lineId);
  const project = addingTo(command.projectId, lineIds, recorded, snapshot);
  if (typeof project === "string") return refused(project);
  const fits = lineIds.length > 0 && lineIds.length <= pasteLimit && new Set(lineIds).size === lineIds.length;
  if (!fits || !command.lines.every((line) => newLineWorks(line, snapshot))) return refused("invalid");
  const today = todayOf(recorded, snapshot);
  const created: Change[] = command.lines.map((line) => ({ kind: "createLine", line: newLine(line, project, recorded, today) }));
  return accepted([...created, touched(project)], { ...recorded, verb: "lines.added", projectId: project.id, lineIds, after: {} });
}

function changeLine(command: ChangeLine, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  const found = lineSeenBy(recorded.by, command.lineId, snapshot);
  if (found === undefined || found.project.id !== command.projectId) return refused("notFound");
  const { line, project } = found;
  if (project.archived !== undefined || line.dropped !== undefined || line.ended !== undefined || line.earlier.at(-1)?.activityId !== command.lastChange) return refused("changedSince");
  // A link line may have no words of its own: its title or site name shows instead (review 7).
  if (!shapeWorks(command, snapshot, command.words === "" && line.link !== undefined)) return refused("invalid");
  const { kind, listItem, todo, date } = command;
  // A Waiting on stays since the day it became one.
  const since = kind === "waitingOn" ? (line.since ?? todayOf(recorded, snapshot)) : undefined;
  const next: LineFields = { kind, listItem, done: kind === "tick" ? line.done : undefined, todo, date, since, chased: since && line.chased };
  // A done Tick made into another kind loses its tick: only if the label said so.
  if (line.done !== undefined && next.done === undefined && !command.untick) return refused("changedSince");
  const { before, after } = differences(line, next);
  if (command.words === line.words && fieldNames(before, after).length === 0) return refused("invalid");
  if (!fitsInStorage(line, command)) return refused("tooManyChanges");
  return accepted(
    [{ kind: "updateLine", projectId: project.id, lineId: line.id, before, after, reworded: rewording(line, command, recorded.id) }, touched(project)],
    { ...recorded, verb: "line.changed", projectId: project.id, lineId: line.id, before, after, reworded: true },
  );
}

/** Change date: the date as typed is replaced where it stands in the words, and nothing else of them changes. */
function changeDate(command: ChangeDate, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  const found = lineSeenBy(recorded.by, command.lineId, snapshot);
  if (found === undefined || found.project.id !== command.projectId) return refused("notFound");
  const { line, project } = found;
  const { date: was, dateText: wasTyped } = line;
  if (project.archived !== undefined || line.dropped !== undefined || was === undefined || wasTyped === undefined || was !== command.from) return refused("changedSince");
  // As a whole date: "12 Jan" is never the start of "12 Janets" (review of #25-#28, finding 6).
  const at = datesIn(line.words).find((each) => each.text === wasTyped)?.at;
  if (at === undefined) return refused("changedSince");
  const next = { ...wordedOf(line), words: line.words.slice(0, at) + command.dateText + line.words.slice(at + wasTyped.length), dateText: command.dateText };
  const fits = localDateFrom(command.date) !== undefined && command.date !== was && !isBlank(command.dateText) && !/[\r\n]/.test(command.dateText);
  if (!fits || checkIdeaWords(next.words) !== "ok") return refused("invalid");
  if (!fitsInStorage(line, next)) return refused("tooManyChanges");
  const before: LineFields = { date: was };
  const after: LineFields = { date: command.date };
  return accepted(
    [{ kind: "updateLine", projectId: project.id, lineId: line.id, before, after, reworded: rewording(line, next, recorded.id) }, touched(project)],
    { ...recorded, verb: "line.dateChanged", projectId: project.id, lineId: line.id, before, after, reworded: true },
  );
}

/**
 * I chased them sets `chased` to today in the Circle's time zone (again today is `unchanged`); Still waiting? No sets
 * `ended`, and its Undo is Bring back. Either is changedSince on a line that's no longer an open Waiting on.
 */
function waitingOnAction(command: WaitingOnAction, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  const found = lineSeenBy(recorded.by, command.lineId, snapshot);
  if (found === undefined || found.project.id !== command.projectId) return refused("notFound");
  const { line, project } = found;
  if (project.archived !== undefined || line.kind !== "waitingOn" || line.dropped !== undefined || line.ended !== undefined) return refused("changedSince");
  const today = todayOf(recorded, snapshot);
  if (command.type === "chase" && line.chased === today) return { outcome: "unchanged" };
  const before: LineFields = command.type === "chase" ? present({ chased: line.chased }) : {};
  const after: LineFields = command.type === "chase" ? { chased: today } : { ended: { by: recorded.by, at: recorded.at } };
  return accepted(
    [{ kind: "updateLine", projectId: project.id, lineId: line.id, before, after }, touched(project)],
    { ...recorded, verb: verbOf[command.type], projectId: project.id, lineId: line.id, before, after },
  );
}

/**
 * A change of a line's date from one day to another, by Change date or by editing the date in the words (#27, 17 Dec):
 * either way the line shows "was" and has the same Undo. So does a Redo of one, which moves the date again (#89,
 * Scott, 17 Dec). An Undo, or a date added or taken away, isn't one.
 */
function movesDate(action: PageActivity, activity: readonly PageActivity[]): boolean {
  if (action.before?.date === undefined || action.after.date === undefined) return false;
  if (action.verb === "line.dateChanged" || action.verb === "line.changed") return true;
  // A Redo takes back an Undo: it moves the date if what that Undo took back did.
  const undone = action.verb === "takenBack" ? activity.find((each) => each.id === action.undoes) : undefined;
  const original = undone?.verb === "takenBack" ? activity.find((each) => each.id === undone.undoes) : undefined;
  return original !== undefined && movesDate(original, activity);
}

/**
 * "was 12 Jan" (Scott, 16 Dec): the date a change of date replaced, from its action's `before`, never from the words;
 * shown until the end of the day after the change, in the Circle's time zone. Only while that change is the newest
 * action on the line to touch its date: after an Undo, there's none. After a Redo, it shows again until the end of
 * the day after the Redo, since that's when the date moved again (#89).
 */
export function dateWas(line: Line, activity: readonly PageActivity[], today: LocalDate, timeZone: string): LocalDate | undefined {
  const changes = activity.filter((action) => linesOf(action).includes(line.id) && (action.before?.date !== undefined || action.after.date !== undefined));
  const newest = lastActionOn([line.id], changes);
  if (newest === undefined || !movesDate(newest, activity)) return undefined;
  return withinNextDay(newest.at, today, timeZone) ? newest.before?.date : undefined;
}

/**
 * The Undo shown on the line, only to whoever chased or changed the date, either way (Scott, 16 Dec; #27), or did a
 * Redo of that change (#89): while it's the line's newest action, for as long as "was" shows. Anyone else's way back is in the line's menu.
 */
export function ownUndo(line: Line, activity: readonly PageActivity[], reader: PersonId, today: LocalDate, timeZone: string): ActivityId | undefined {
  const newest = lastActionOn([line.id], activity);
  const live = newest !== undefined && (newest.verb === "line.chased" || movesDate(newest, activity));
  return newest && live && newest.by === reader && withinNextDay(newest.at, today, timeZone) ? newest.id : undefined;
}

/** The action that ended a Waiting on ("No longer waiting on Dan"), which its Bring back takes back. */
export function endedBy(line: Line, activity: readonly PageActivity[]): PageActivity | undefined {
  return lastActionOn([line.id], activity.filter((action) => action.after.ended !== undefined));
}

const marks = {
  tickLine: { field: "done", sets: true },
  untickLine: { field: "done", sets: false },
  dropLine: { field: "dropped", sets: true },
  bringBackLine: { field: "dropped", sets: false },
} as const;

function markLine(command: MarkLine, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  const found = lineSeenBy(recorded.by, command.lineId, snapshot);
  if (found === undefined || found.project.id !== command.projectId) return refused("notFound");
  const { line, project } = found;
  if (project.archived !== undefined) return refused("changedSince");
  const { field, sets } = marks[command.type];
  // The line changed since the person saw it: it's dropped, or no longer a Tick.
  if (field === "done" && (line.kind !== "tick" || line.dropped !== undefined)) return refused("changedSince");
  // Already as asked: two people ticking at once both get what they wanted (lead, 15 Dec). A drop or
  // bring back that someone else got to first is still changedSince.
  if ((line[field] !== undefined) === sets) return field === "done" ? { outcome: "unchanged" } : refused("changedSince");
  const mark: Mark = { by: recorded.by, at: recorded.at };
  const before: LineFields = sets ? {} : { [field]: line[field] };
  const after: LineFields = sets ? { [field]: mark } : {};
  return accepted(
    [{ kind: "updateLine", projectId: project.id, lineId: line.id, before, after }, touched(project)],
    { ...recorded, verb: verbOf[command.type], projectId: project.id, lineId: line.id, before, after },
  );
}

/** Archive sets `archived`, Bring back clears it. One already as asked is changedSince: someone got there first. */
function archiveProject(command: ArchiveProject, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  const project = projectSeenBy(recorded.by, command.projectId, snapshot);
  if (project === undefined) return refused("notFound");
  const archiving = command.type === "archiveProject";
  if ((project.archived === undefined) !== archiving) return refused("changedSince");
  const before: ProjectFields = archiving ? {} : { archived: project.archived };
  const after: ProjectFields = archiving ? { archived: { by: recorded.by, at: recorded.at } } : {};
  return accepted([touched(project, before, after)], { ...recorded, verb: verbOf[command.type], projectId: project.id, before, after });
}

/**
 * Undo of an action on a page (ADR 0006 D2), only if what it wrote is still there: its fields still equal
 * `after`, and if it replaced words, the newest `earlier` entry is still its own. Taking back a create hides
 * the record (D4), and only while it's exactly as created: a Project with no lines, or a line not ticked,
 * changed or dropped since. Anyone who can see every record it names may take it back (decision 3).
 * A paste's action names several lines: all of them are taken back, or none (Scott, 16 Dec).
 */
export function takeBackOnPage(earlier: PageActivity, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  // Hidden records are found too: a take-back of a take-back brings them back.
  const project = projectOpenTo(recorded.by, earlier.projectId, snapshot);
  const named = linesOf(earlier);
  const lines = named.flatMap((id) => snapshot.lines.filter((candidate) => candidate.id === id));
  const idea = earlier.idea && ideaSeenBy(recorded.by, earlier.idea.id, snapshot);
  // A line's action needs its page there; the Project's own can bring it back.
  const pageGone = named.length > 0 && (lines.length < named.length || project?.removedAt !== undefined);
  if (project === undefined || pageGone || (earlier.idea !== undefined && idea === undefined)) return refused("notFound");
  // An archived page is read-only: only what archived it can be taken back.
  if (project.archived !== undefined && !("archived" in earlier.after)) return refused("changedSince");

  const records: (Project | Line)[] = lines.length > 0 ? lines : [project];
  const stillThere =
    records.every((record) => (earlier.before === undefined ? asCreated(record, earlier.after, snapshot) : sameFields(record, earlier.before, earlier.after))) &&
    (!earlier.reworded || records[0]?.earlier.at(-1)?.activityId === earlier.id) &&
    (idea === undefined || earlier.idea === undefined || sameFields(idea, earlier.idea.before, earlier.idea.after));
  if (!stillThere) return refused("changedSince");

  const before: LineFields = earlier.before === undefined ? {} : earlier.after;
  const after: LineFields = earlier.before ?? { removedAt: recorded.at };
  // As for the commands: a dropped line's words and tick don't change, and only a Tick can be done.
  const marksDropped = (line: Line) => line.dropped !== undefined && (earlier.reworded || "done" in before || "done" in after);
  if (lines.some((line) => marksDropped(line) || leavesDoneOnNonTick(line, before, after) || forFormerMember(line, before, after, snapshot))) return refused("changedSince");
  // Only an action on one record replaces words.
  const [record = project] = records;
  const restored = earlier.reworded ? record.earlier.at(-1) : undefined;
  if (restored && !fitsInStorage(record, restored)) return refused("tooManyChanges");
  const reworded = restored && rewording(record, restored, recorded.id);
  const sorted = earlier.idea && { id: earlier.idea.id, before: earlier.idea.after, after: earlier.idea.before };
  const changes: Change[] =
    lines.length > 0
      ? [...lines.map((line): Change => ({ kind: "updateLine", projectId: project.id, lineId: line.id, before, after, ...(reworded && { reworded }) })), touched(project)]
      : [touched(project, before, after, reworded)];
  if (sorted) changes.push({ kind: "updateIdea", ideaId: sorted.id, before: sorted.before, after: sorted.after });
  return accepted(changes, {
    ...recorded,
    verb: "takenBack",
    projectId: project.id,
    ...(earlier.lineIds ? { lineIds: earlier.lineIds } : earlier.lineId && { lineId: earlier.lineId }),
    before,
    after,
    ...(reworded && { reworded: true }),
    ...(sorted && { idea: sorted }),
    undoes: earlier.id,
  });
}

/** A record as its create left it: not hidden, never changed, not ticked or dropped, and a Project with no lines. */
function asCreated(record: Project | Line, after: LineFields, snapshot: CircleSnapshot): boolean {
  if (record.removedAt !== undefined || record.earlier.length > 0) return false;
  if (!("words" in record)) return !snapshot.lines.some((line) => line.projectId === record.id && line.removedAt === undefined);
  return sameFields(record, {}, after) && record.done === undefined && record.dropped === undefined;
}

/**
 * Whether the take-back would give the line a To do, or bring back a line that has one, for someone who's no longer a
 * Member: as add and change refuse (review of 3a, finding 2). A line already theirs keeps it through other Undos.
 */
function forFormerMember(line: Line, before: LineFields, after: LineFields, snapshot: CircleSnapshot): boolean {
  const todo = after.todo ?? ("removedAt" in before ? line.todo : undefined);
  return todo !== undefined && !isCurrentMember(todo, snapshot);
}

/** Whether the line, once `before` is replaced by `after`, would be done without being a Tick. */
function leavesDoneOnNonTick(line: Line, before: LineFields, after: LineFields): boolean {
  const kept = <K extends "kind" | "done">(key: K): LineFields[K] => (key in after ? after[key] : key in before ? undefined : line[key]);
  return kept("done") !== undefined && kept("kind") !== "tick";
}

/** The fields `next` changes on the line: their values now as `before`, the new ones as `after`. No key for an absent value. */
function differences(line: Line, next: LineFields): { before: LineFields; after: LineFields } {
  const before: LineFields = {};
  const after: LineFields = {};
  for (const key of ["kind", "listItem", "done", "todo", "date", "since", "chased"] as const) {
    if (sameFields(line, {}, { [key]: next[key] })) continue;
    if (line[key] !== undefined) Object.assign(before, { [key]: line[key] });
    if (next[key] !== undefined) Object.assign(after, { [key]: next[key] });
  }
  return { before, after };
}

function touched(project: Project, before: ProjectFields = {}, after: ProjectFields = {}, reworded?: Reworded): Change {
  return { kind: "updateProject", projectId: project.id, lastActivityWas: project.lastActivity, before, after, ...(reworded && { reworded }) };
}

/** New words for `record`, keeping the ones they replace, on D2's condition that `earlier` is as it is now. */
function rewording(record: Project | Line, next: Worded, activityId: PageActivity["id"]): Reworded {
  const lastChange = record.earlier.at(-1)?.activityId;
  return { ...wordedOf(next), replaced: { ...wordedOf(record), activityId }, earlierLength: record.earlier.length, ...(lastChange && { lastChange }) };
}

/** Just the words (a Project's title) and the text kept with them. */
const wordedOf = (record: Project | Worded): Worded => ("words" in record ? present({ words: record.words, dateText: record.dateText, waitOn: record.waitOn }) : { words: record.title });

/**
 * Storage holds 400 KB an item (DynamoDB's limit), and a record's `earlier` only grows, so words that wouldn't
 * fit are refused before the write: an honest answer, where a failed write would only say "try again".
 * Each entry counts its words (and a line's date as typed and Waiting on name) in UTF-8 bytes plus 64 for its
 * activity id and field names, and the record's words now and its new words count as entries. The rest of the
 * 400 KB is far more than a record's other fields.
 */
const storedWordsBudget = 300_000;

function fitsInStorage(record: Project | Line, next: Worded): boolean {
  const kept: Worded[] = [...record.earlier, wordedOf(record), next];
  return kept.reduce((total, { words, dateText = "", waitOn = "" }) => total + utf8Bytes(words) + utf8Bytes(dateText) + utf8Bytes(waitOn) + 64, 0) <= storedWordsBudget;
}

function accepted(changes: Change[], activity: PageActivity): Accepted {
  return { outcome: "accepted", changes, activity };
}

function refused(reason: Reason): Decision {
  return { outcome: "refused", reason };
}

const verbOf = {
  makeProject: "project.created",
  renameProject: "project.renamed",
  addLine: "line.added",
  addLines: "lines.added",
  archiveProject: "project.archived",
  bringBackProject: "project.broughtBack",
  changeLine: "line.changed",
  tickLine: "line.ticked",
  untickLine: "line.unticked",
  dropLine: "line.dropped",
  bringBackLine: "line.broughtBack",
  changeDate: "line.dateChanged",
  chase: "line.chased",
  stopWaiting: "line.waitEnded",
} as const;

/** Whether `done` is this page command already done: the same verb, on the same record, sorting the same Idea. */
export function isPageRetry(command: PageCommand, done: Activity): boolean {
  if (!("projectId" in done) || done.verb !== verbOf[command.type]) return false;
  const lines = "lines" in command ? command.lines.map((line) => line.lineId) : "lineId" in command ? [command.lineId] : [];
  const idea = "ideaId" in command ? command.ideaId : undefined;
  return done.projectId === command.projectId && linesOf(done).join() === lines.join() && done.idea?.id === idea;
}
