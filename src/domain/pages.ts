// Commands on a Project's page (ADR 0004): one command changes one line or the Project itself, never the
// whole page, and each can be taken back under ADR 0006 D2's one condition.
import { localDateFrom, todayIn, withinNextDay, type LocalDate } from "./dates";
import { urlWorks } from "./links";
import type { Accepted, Change, Decision, Reason, Reworded } from "./decide";
import type { ActivityId, CircleId, IdeaId, LineId, PersonId, ProjectId } from "./ids";
import { byPosition, positionFrom, type Position } from "./position";
import { fieldNames, linesOf, onPage, present, sameFields, type Activity, type CircleSnapshot, type IdeaFields, type Line, type LineFields, type Mark, type Moved, type PageActivity, type Project, type ProjectFields, type Worded } from "./records";
import { ideaSeenBy, isCurrentMember, lastActionOn, lastChangeOn, lineSeenBy, projectOpenTo, projectSeenBy } from "./visibility";
import { checkIdeaWords, isBlank, utf8Bytes } from "./words";

export type PageCommand = RenameProject | AddLine | AddLines | ChangeLine | MarkLine | WaitingOnAction | MakeProject | ArchiveProject | MoveLines;

interface Sent {
  id: ActivityId;
  circleId: CircleId;
}

/** A line's kind, text and fields as the preview showed them (`readLine`): the server never reads words (ADR 0006 D10). */
export interface Shown extends Pick<Line, "words" | "kind" | "listItem" | "todo" | "date" | "waitOn"> {
  /** The first web address typed, taken out of the words, which are its name. */
  url?: string;
}

export interface AddLine extends Sent, Shown {
  type: "addLine";
  projectId: ProjectId;
  lineId: LineId;
  position: Position;
}

/** One line of a paste, read against the one before it (`readPaste`), with its own id and place. */
export type PastedLine = Pick<AddLine, "lineId" | "position" | keyof Shown>;

/**
 * A paste of several lines, saved all or nothing in one write and taken back in one step, so no
 * device ever shows half of it.
 */
export interface AddLines extends Sent {
  type: "addLines";
  projectId: ProjectId;
  lines: readonly PastedLine[];
}

/**
 * The most lines one paste may add. A paste is one DynamoDB transaction, which holds at most 100 items: its lines,
 * the Project, the action and the Member check. 50 is a round number well inside that.
 */
export const pasteLimit = 50;

/** A move (ADR 0007): the lines in page order, each with the key it has now (`from`) and its new one (`to`). */
export interface MoveLines extends Sent {
  type: "moveLines";
  projectId: ProjectId;
  lines: readonly MovedLine[];
}

export interface MovedLine extends Moved {
  lineId: LineId;
}

/**
 * The most lines one move may carry. A move is one DynamoDB transaction, which holds at most 100 items: its lines,
 * the Project, the action and the Member check.
 */
export const moveLimit = 97;

/**
 * The menu's one Save: the line's text and every field its kind has, as they're to be, never its kind. A
 * field left out is none. `lastChange` is the newest `earlier` entry's activity when the menu opened (absent if none),
 * so a change someone made meanwhile is never overwritten.
 */
export interface ChangeLine extends Sent, Omit<Shown, "kind" | "listItem"> {
  type: "changeLine";
  /** The line's page: a line is stored, and found, under its Project. */
  projectId: ProjectId;
  lineId: LineId;
  lastChange?: ActivityId;
}

export interface RenameProject extends Sent {
  type: "renameProject";
  projectId: ProjectId;
  title: string;
  lastChange?: ActivityId;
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

/** Archive or Bring back a whole Project: anyone who can edit it may. */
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
    case "chase":
    case "stopWaiting":
      return waitingOnAction(command, recorded, snapshot);
    case "moveLines":
      return moveLines(command, recorded, snapshot);
    default:
      return markLine(command, recorded, snapshot);
  }
}

/** Why a line's text and fields don't fit its kind: the app says it before sending, and the server refuses it. */
export type LineProblem = "noWords" | "tooLong" | "noDay" | "notADay" | "noName" | "badAddress" | "invalid";

/**
 * What's wrong with a line's text and fields for its kind (MODEL §3), if anything, checking their shape and never
 * reading the words: one line of text, which may be "" (never other blanks) only when the line shows something else (a
 * day, a name or a link); a real day on a Date (always) or a Tick; a name on a Waiting on (always); a To do only on a Tick; a list mark
 * only on Plain; an address that works. A past date is fine. `date` is any text, as a phone's date field holds it.
 * Who a Tick is for is checked against the Members apart (`lineWorks`).
 */
export function lineProblem({ kind, listItem, todo, date, waitOn, words, url }: Omit<Shown, "date"> & { date?: string }): LineProblem | undefined {
  if (checkIdeaWords(words) === "tooLong") return "tooLong";
  if (kind === "date" && date === undefined) return "noDay";
  if (date !== undefined && localDateFrom(date) === undefined) return "notADay";
  if (kind === "waitingOn" && (waitOn === undefined || isBlank(waitOn))) return "noName";
  if (url !== undefined && !urlWorks(url)) return "badAddress";
  // Blank words are "" where they're made; any other blank is refused, so nothing shows as an empty name.
  if (isBlank(words) && (words !== "" || (date === undefined && waitOn === undefined && url === undefined))) return "noWords";
  const fits = utf8Bytes(words) + utf8Bytes(url ?? "") + utf8Bytes(waitOn ?? "") <= lineBytes;
  const shaped = (date === undefined || kind === "date" || kind === "tick") && (todo === undefined || kind === "tick") && (waitOn === undefined || kind === "waitingOn") && (listItem === undefined || kind === "plain");
  return shaped && fits && !/[\r\n]/.test(words + (waitOn ?? "")) ? undefined : "invalid";
}

/** A line that fits its kind, for a current Member if it's for anyone, or for the one it's already for (`kept`), who may have left. */
function lineWorks(line: Shown, snapshot: CircleSnapshot, kept?: PersonId): boolean {
  return lineProblem(line) === undefined && (line.todo === undefined || line.todo === kept || isCurrentMember(line.todo, snapshot));
}

/**
 * The most bytes a line's text, Waiting on name and address may take. 1,000 characters as a person counts them can be far more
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

/** Every Project comes from an Idea: its words, already checked at capture, become the title. */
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

const newLineWorks = (line: PastedLine, snapshot: CircleSnapshot) => lineWorks(line, snapshot) && positionFrom(line.position) !== undefined;

function newLine(added: PastedLine, project: Project, recorded: Recorded, today: LocalDate): Line {
  return {
    id: added.lineId,
    projectId: project.id,
    circleId: recorded.circleId,
    createdBy: recorded.by,
    createdAt: recorded.at,
    ...fieldsOf(added, today),
    ...present({ words: added.words, waitOn: added.waitOn, link: added.url === undefined ? undefined : { url: added.url } }),
    position: added.position,
    earlier: [],
  };
}

/** A new line's fields: a Waiting on is since `today`. */
function fieldsOf({ kind, listItem, todo, date }: Shown, today: LocalDate): LineFields & Pick<Line, "kind"> {
  return present({ kind, listItem, todo, date, since: kind === "waitingOn" ? today : undefined });
}

/** Today in the Circle's time zone, by the server's clock. */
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
 * Undo needs none: a kind never changes, and a line changed since has more in `earlier`, so it's no longer as created.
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

/**
 * The menu's Save: new text, and the fields the line's kind has. The kind, the list mark, a tick, and a Waiting
 * on's since and last chase stay as they are. A link's address can change but not be added or taken away; a new one
 * is fetched for its title again. It always replaces the words, so `earlier` names every change and `lastChange`
 * catches any made since the menu opened.
 */
function changeLine(command: ChangeLine, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  const found = lineSeenBy(recorded.by, command.lineId, snapshot);
  if (found === undefined || found.project.id !== command.projectId) return refused("notFound");
  const { line, project } = found;
  if (project.archived !== undefined || line.dropped !== undefined || line.ended !== undefined || line.earlier.at(-1)?.activityId !== command.lastChange) return refused("changedSince");
  const { words, todo, date, waitOn, url } = command;
  if (!lineWorks({ kind: line.kind, words, todo, date, waitOn, url }, snapshot, line.todo) || (url === undefined) !== (line.link === undefined)) return refused("invalid");
  const next = present({ words, waitOn, link: url === line.link?.url ? line.link : url === undefined ? undefined : { url } });
  const { before, after } = differences(line, { todo, date });
  const unchanged = next.words === line.words && next.waitOn === line.waitOn && next.link === line.link && fieldNames(before, after).length === 0;
  if (unchanged) return refused("invalid");
  if (!fitsInStorage(line, next)) return refused("tooManyChanges");
  return accepted(
    [{ kind: "updateLine", projectId: project.id, lineId: line.id, before, after, reworded: rewording(line, next, recorded.id) }, touched(project)],
    { ...recorded, verb: "line.changed", projectId: project.id, lineId: line.id, before, after, reworded: true },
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
 * A change of a line's date from one day to another, in the menu: the line shows "was" and has its Undo. So does a
 * Redo of one, which moves the date again. An Undo, or a date added or taken away, isn't one.
 */
function movesDate(action: PageActivity, activity: readonly PageActivity[]): boolean {
  if (action.before?.date === undefined || action.after.date === undefined) return false;
  if (action.verb === "line.changed") return true;
  // A Redo takes back an Undo: it moves the date if what that Undo took back did.
  const undone = action.verb === "takenBack" ? activity.find((each) => each.id === action.undoes) : undefined;
  const original = undone?.verb === "takenBack" ? activity.find((each) => each.id === undone.undoes) : undefined;
  return original !== undefined && movesDate(original, activity);
}

/**
 * "was 12 Jan": the date a change of date replaced, from its action's `before`, never from the words;
 * shown until the end of the day after the change, in the Circle's time zone. Only while that change is the newest
 * action on the line to touch its date: after an Undo, there's none. After a Redo, it shows again until the end of
 * the day after the Redo, since that's when the date moved again.
 */
export function dateWas(line: Line, activity: readonly PageActivity[], today: LocalDate, timeZone: string): LocalDate | undefined {
  const changes = activity.filter((action) => linesOf(action).includes(line.id) && (action.before?.date !== undefined || action.after.date !== undefined));
  const newest = lastActionOn([line.id], changes);
  if (newest === undefined || !movesDate(newest, activity)) return undefined;
  return withinNextDay(newest.at, today, timeZone) ? newest.before?.date : undefined;
}

/**
 * The Undo shown on the line, only to whoever chased or changed the date, either way, or did a
 * Redo of that change: while it's the line's newest action, for as long as "was" shows. Anyone else's way back is in the line's menu.
 */
export function ownUndo(line: Line, activity: readonly PageActivity[], reader: PersonId, today: LocalDate, timeZone: string): ActivityId | undefined {
  const newest = lastChangeOn([line.id], activity);
  const live = newest !== undefined && (newest.verb === "line.chased" || movesDate(newest, activity));
  return newest && live && newest.by === reader && withinNextDay(newest.at, today, timeZone) ? newest.id : undefined;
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
  // Already as asked: two people ticking at once both get what they wanted. A drop or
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

/** Rewrites only the lines' keys (ADR 0007 D5), if they may move there (`moveProblem`). */
function moveLines(command: MoveLines, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  const project = projectSeenBy(recorded.by, command.projectId, snapshot);
  if (project === undefined) return refused("notFound");
  const sent = command.lines;
  const shaped = sent.length > 0 && sent.length <= moveLimit && sent.every((line) => positionFrom(line.to) !== undefined);
  if (!shaped || sent.every((line) => line.from === line.to)) return refused("invalid");
  if (project.archived !== undefined) return refused("changedSince");
  const problem = moveProblem(pageOf(project, snapshot), sent);
  return problem === undefined ? repositioned(project, sent, { ...recorded, verb: "line.moved" }) : refused(problem);
}

/** The lines on a Project's page, in order. */
const pageOf = (project: Project, snapshot: CircleSnapshot) => snapshot.lines.filter((line) => line.projectId === project.id && onPage(line)).toSorted(byPosition);

/**
 * Why these lines can't move from `from` to `to`, if anything: one line that isn't a heading, or a heading with exactly
 * its section, every line on the page at the key sent (else someone moved, dropped or added something since, and so one
 * line can't be sent twice); landing together in the order sent, a heading between sections (the line after its
 * section is a heading, or there's none).
 */
function moveProblem(page: readonly Line[], lines: readonly MovedLine[]): "changedSince" | "invalid" | undefined {
  const ids = lines.map((line) => line.lineId);
  const moving = lines.map((each) => page.find((line) => line.id === each.lineId && line.position === each.from));
  const [first] = moving;
  if (first === undefined || moving.some((line) => line === undefined)) return "changedSince";
  if (first.kind !== "heading" && lines.length > 1) return "invalid";
  if (first.kind === "heading" && sectionOf(first, page).join() !== ids.join()) return "changedSince";
  const after = page.map((line) => ({ ...line, position: lines.find((each) => each.lineId === line.id)?.to ?? line.position })).toSorted(byPosition);
  const start = after.findIndex((line) => line.id === first.id);
  const together = ids.every((id, n) => after[start + n]?.id === id);
  const next = after[start + ids.length];
  return together && (first.kind !== "heading" || next === undefined || next.kind === "heading") ? undefined : "invalid";
}

/** A heading's section: the heading, and the lines under it down to the next heading, as ids in page order. */
export function sectionOf(heading: Line, page: readonly Line[]): LineId[] {
  const rest = page.slice(page.indexOf(heading) + 1);
  const end = rest.findIndex((line) => line.kind === "heading");
  return [heading, ...(end < 0 ? rest : rest.slice(0, end))].map((line) => line.id);
}

/** Each line's key from `from` to `to`, written only while it's still `from`, in one action that keeps them all. */
function repositioned(project: Project, lines: readonly MovedLine[], activity: Recorded & Pick<PageActivity, "verb" | "undoes">): Decision {
  const changes = lines.map(({ lineId, from, to }): Change => ({ kind: "updateLine", projectId: project.id, lineId, before: { position: from }, after: { position: to } }));
  return accepted([...changes, touched(project)], { ...activity, projectId: project.id, lineIds: lines.map((line) => line.lineId), before: {}, after: {}, moved: lines.map(({ from, to }) => ({ from, to })) });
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
 * A paste's action names several lines: all of them are taken back, or none.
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
  if (earlier.moved !== undefined) return moveBack(earlier, earlier.moved, project, recorded, snapshot);

  const records: (Project | Line)[] = lines.length > 0 ? lines : [project];
  const stillThere =
    records.every((record) => (earlier.before === undefined ? asCreated(record, earlier, snapshot) : sameFields(record, earlier.before, earlier.after))) &&
    (!earlier.reworded || records[0]?.earlier.at(-1)?.activityId === earlier.id) &&
    (idea === undefined || earlier.idea === undefined || sameFields(idea, earlier.idea.before, earlier.idea.after));
  if (!stillThere) return refused("changedSince");

  const before: LineFields = earlier.before === undefined ? {} : earlier.after;
  const after: LineFields = earlier.before ?? { removedAt: recorded.at };
  // As for the commands: a dropped line's words and tick don't change.
  const marksDropped = (line: Line) => line.dropped !== undefined && (earlier.reworded || "done" in before || "done" in after);
  if (lines.some((line) => marksDropped(line) || forFormerMember(line, before, after, snapshot))) return refused("changedSince");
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

/**
 * Every line a move moved goes back, or none: only while each is still where the move put it, and only where a move
 * there could go now (`moveProblem`), leaving out lines dropped since. Else it's changedSince: the page changed round it.
 */
function moveBack(earlier: PageActivity, moved: readonly Moved[], project: Project, recorded: Recorded, snapshot: CircleSnapshot): Decision {
  const back = linesOf(earlier).map((lineId, n) => ({ lineId, from: moved[n]?.to, to: moved[n]?.from }));
  if (!back.every((line): line is MovedLine => line.to !== undefined && snapshot.lines.find((each) => each.id === line.lineId && each.projectId === project.id)?.position === line.from)) return refused("changedSince");
  const page = pageOf(project, snapshot);
  if (moveProblem(page, back.filter((line) => page.some((each) => each.id === line.lineId))) !== undefined) return refused("changedSince");
  return repositioned(project, back, { ...recorded, verb: "takenBack", undoes: earlier.id });
}

/**
 * A record as its create left it: not hidden, never changed, and for a line, nothing marked on it and its add still its
 * newest action, so nothing has happened to it since, even something taken back (a tick then untick, a chase undone).
 * The marks matter when the server took a later action in the same millisecond, whose id may sort first. A Project
 * also has no lines.
 */
function asCreated(record: Project | Line, created: PageActivity, snapshot: CircleSnapshot): boolean {
  if (record.removedAt !== undefined || record.earlier.length > 0) return false;
  if (!("words" in record)) return !snapshot.lines.some((line) => line.projectId === record.id && onPage(line));
  const marked = [record.done, record.dropped, record.chased, record.ended].some((mark) => mark !== undefined);
  return !marked && lastChangeOn([record.id], snapshot.activity)?.id === created.id;
}

/**
 * Whether the take-back would give the line a To do, or bring back a line that has one, for someone who's no longer a
 * Member: as add and change refuse. A line already theirs keeps it through other Undos.
 */
function forFormerMember(line: Line, before: LineFields, after: LineFields, snapshot: CircleSnapshot): boolean {
  const todo = after.todo ?? ("removedAt" in before ? line.todo : undefined);
  return todo !== undefined && !isCurrentMember(todo, snapshot);
}

/** The fields `next` changes on the line: their values now as `before`, the new ones as `after`. No key for an absent value. */
function differences(line: Line, next: Pick<LineFields, "todo" | "date">): { before: LineFields; after: LineFields } {
  const before: LineFields = {};
  const after: LineFields = {};
  for (const key of ["todo", "date"] as const) {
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
const wordedOf = (record: Project | Worded): Worded => ("words" in record ? present({ words: record.words, waitOn: record.waitOn, link: record.link }) : { words: record.title });

/**
 * Storage holds 400 KB an item (DynamoDB's limit), and a record's `earlier` only grows, so words that wouldn't
 * fit are refused before the write: an honest answer, where a failed write would only say "try again".
 * Each entry counts its words (and a line's Waiting on name, and its link's address and title) in UTF-8 bytes plus
 * 64 for its activity id and field names, and the record's words now and its new words count as entries. The rest
 * of the 400 KB is far more than a record's other fields.
 */
const storedWordsBudget = 300_000;

function fitsInStorage(record: Project | Line, next: Worded): boolean {
  const kept: Worded[] = [...record.earlier, wordedOf(record), next];
  const bytes = ({ words, waitOn = "", link }: Worded) => utf8Bytes(words) + utf8Bytes(waitOn) + utf8Bytes(link?.url ?? "") + utf8Bytes(link?.title ?? "") + 64;
  return kept.reduce((total, entry) => total + bytes(entry), 0) <= storedWordsBudget;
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
  chase: "line.chased",
  stopWaiting: "line.waitEnded",
  moveLines: "line.moved",
} as const;

/** Whether `done` is this page command already done: the same verb, on the same record, sorting the same Idea. */
export function isPageRetry(command: PageCommand, done: Activity): boolean {
  if (!("projectId" in done) || done.verb !== verbOf[command.type]) return false;
  const lines = "lines" in command ? command.lines.map((line) => line.lineId) : "lineId" in command ? [command.lineId] : [];
  const idea = "ideaId" in command ? command.ideaId : undefined;
  return done.projectId === command.projectId && linesOf(done).join() === lines.join() && done.idea?.id === idea;
}
