import { useEffect, useState, useSyncExternalStore } from "react";
import type { DrawerApi, IdeaShown } from "../backend";
import {
  applyAccepted,
  decide,
  homeTimeZone,
  changedSinceBy,
  linesOf,
  lastActionOnPage,
  needsTitle,
  projectPage,
  sectionOf,
  serverTime,
  todayIn,
  withinClockWindow,
  type CircleId,
  type CircleSnapshot,
  type Command,
  type Line,
  type LineId,
  type MemberName,
  type Pasted,
  type PersonId,
  type ProjectId,
  type Reason,
} from "../domain";
import { freshId } from "../fresh-id";
import { saveWatcher, type Saved } from "../ideas/save-watcher";
import type { Typed } from "./LineEditor";
import { whyRefused } from "../refusals";
import { lineSays } from "./LineShown";

export type Loading = "loading" | "failed" | "notFound";

export interface Notice {
  text: string;
  /** Not a refusal: it ended up as asked ("Already done by Jo."). */
  quiet?: true;
  projectId?: ProjectId;
  lineId?: LineId;
  /** Said in the toast, where it happened, wherever the page is scrolled: a move's. */
  inToast?: true;
}

/** A Save the server refused: what was typed, and the line as it was, kept on its page till its menu opens again. */
interface RefusedSave {
  typed: Typed;
  line: Line;
}

export interface Held {
  /** The Projects read so far, the lines and actions of the pages opened, and every change made here since. */
  snapshot: CircleSnapshot;
  /** A save failed and waits for Try again. */
  failing: boolean;
  /** Why the last refused command didn't happen, or a quiet note on one that was already done, and where it was. */
  notice?: Notice;
  reader?: PersonId;
  names: readonly MemberName[];
  list: Loading | "ready";
  pages: Partial<Record<ProjectId, Loading | "ready">>;
  /** Lines with a change the server hasn't answered yet, and how many. */
  unsaved: Partial<Record<LineId, number>>;
  /** Pastes the server refused, waiting to be shown again on their page. */
  refusedPastes: Partial<Record<ProjectId, readonly Pasted[]>>;
  /** Saves the server refused, held in memory until each line's menu opens again. */
  refusedSaves: Partial<Record<LineId, RefusedSave>>;
  /** Each Project's open Ticks for you, as the list last read it ("2 for you"). */
  forYou: Partial<Record<ProjectId, number>>;
}

/**
 * The Projects tab's data, for as long as the tab is there. Signing out unmounts the tab: nothing more may be
 * sent under whoever is signed in next.
 */
export function useProjects(api: DrawerApi, circleId: CircleId, onUnsaved: (unsaved: boolean) => void) {
  const [store] = useState(() => projectsStore(api, circleId, onUnsaved));
  useEffect(() => store.start(), [store]);
  return { ...store, ...useSyncExternalStore(store.subscribe, store.held) };
}

/**
 * The Circle's Projects and the pages opened, as this phone last read them plus its own changes. A change shows at
 * once, worked out by the same rules the server uses (`decide`), and is saved one at a time through the
 * save-watcher (ENGINEERING §4, §5). Others' changes arrive only when a list or page is read again (P20).
 */
function projectsStore(api: DrawerApi, circleId: CircleId, onUnsaved: (unsaved: boolean) => void) {
  // Home's time zone until the first read brings the Circle's own.
  const empty: CircleSnapshot = { circle: { id: circleId, name: "", timeZone: homeTimeZone }, members: [], ideas: [], projects: [], lines: [], activity: [] };
  let held: Held = { snapshot: empty, names: [], list: "loading", pages: {}, failing: false, unsaved: {}, refusedPastes: {}, refusedSaves: {}, forYou: {} };
  const listeners = new Set<() => void>();
  const change = (update: (now: Held) => Held) => {
    held = update(held);
    listeners.forEach((listener) => listener());
  };
  /** What a reload would lose: changes not yet answered, and words typed but not yet sent (in the add box or editor). */
  let saving = false;
  const typing = new Set<"add" | "edit">();
  /** Bare links whose title has been asked for. */
  const asked = new Set<LineId>();
  const report = () => onUnsaved(saving || typing.size > 0);
  const watcher = saveWatcher(api, (state) => {
    if (state.failing !== held.failing) change((now) => ({ ...now, failing: state.failing }));
    saving = state.unsaved;
    report();
  });
  /** Counts changes made on screen, so a read that crossed one can tell. */
  const edits = { current: 0 };

  async function read<A>(ask: () => Promise<A>): Promise<A> {
    await watcher.idle();
    const before = edits.current;
    const answer = await ask();
    return edits.current === before ? answer : read(ask);
  }

  const members = (names: readonly MemberName[]) => names.map((name) => ({ ...name, circleId }));

  /** A read that failed leaves a list or page already on screen as it was: nothing moves under the person (P20). */
  const statusAfter = (answer: { outcome: string }, shown: Loading | "ready" | undefined) =>
    answer.outcome !== "failed" ? "notFound" : shown === "ready" ? "ready" : "failed";

  /** False if the server couldn't be reached. */
  async function readList(): Promise<boolean> {
    const answer = await read(() => api.projects(circleId));
    if (answer.outcome !== "found") {
      change((now) => ({ ...now, list: statusAfter(answer, now.list) }));
      return answer.outcome !== "failed";
    }
    const forYou = Object.fromEntries(answer.projects.map((project) => [project.id, project.forYou]));
    change((now) => ({
      ...now,
      reader: answer.reader,
      names: answer.names,
      list: "ready",
      forYou,
      snapshot: { ...now.snapshot, circle: { ...now.snapshot.circle, timeZone: answer.timeZone }, members: members(answer.names), projects: answer.projects },
    }));
    return true;
  }

  /** False if the server couldn't be reached. */
  async function readPage(projectId: ProjectId): Promise<boolean> {
    const answer = await read(() => api.project(circleId, projectId));
    if (answer.outcome !== "found") {
      change((now) => ({ ...now, pages: { ...now.pages, [projectId]: statusAfter(answer, now.pages[projectId]) } }));
      return answer.outcome !== "failed";
    }
    change(({ snapshot, ...now }) => ({
      ...now,
      reader: answer.reader,
      names: answer.names,
      pages: { ...now.pages, [projectId]: "ready" },
      snapshot: {
        ...snapshot,
        circle: { ...snapshot.circle, timeZone: answer.timeZone },
        members: members(answer.names),
        projects: [...snapshot.projects.filter((project) => project.id !== projectId), answer.project],
        lines: [...snapshot.lines.filter((line) => line.projectId !== projectId), ...answer.lines],
        activity: [...snapshot.activity.filter((action) => !("projectId" in action) || action.projectId !== projectId), ...answer.activity],
      },
    }));
    for (const line of answer.lines) if (needsTitle(line)) void titleFor(projectId, line.id);
    return true;
  }

  /** The page and lines a command acts on, directly or through the action it takes back: several for a paste. */
  function actedOn(command: Command): { projectId?: ProjectId; lines: readonly LineId[] } {
    if (command.type === "addLines" || command.type === "moveLines") return { projectId: command.projectId, lines: command.lines.map((line) => line.lineId) };
    if (command.type !== "takeBack") return { ...("projectId" in command && { projectId: command.projectId }), lines: "lineId" in command ? [command.lineId] : [] };
    const target = held.snapshot.activity.find((action) => action.id === command.activityId);
    return target && "projectId" in target ? { projectId: target.projectId, lines: linesOf(target) } : { lines: [] };
  }

  function nameOf(person: PersonId): string {
    return held.names.find((name) => name.personId === person)?.name ?? "Someone";
  }

  /** A move, or a take-back of one. */
  function moving(command: Command): boolean {
    const target = command.type === "takeBack" ? held.snapshot.activity.find((action) => action.id === command.activityId) : undefined;
    return command.type === "moveLines" || target?.verb === "line.moved";
  }

  /** Where a refusal is said: a move's in the toast; others by the line, or under the title for several (a paste's are gone). */
  function noticeAt(command: Command): Omit<Notice, "text"> {
    const { projectId, lines: [lineId, ...more] } = actedOn(command);
    if (moving(command)) return { ...(projectId && { projectId }), inToast: true };
    return { ...(projectId && { projectId }), ...(lineId && more.length === 0 && { lineId }) };
  }

  /** Why a refused command didn't happen, said once the page is as the server has it. */
  function why(command: Command, reason: Reason, seen: CircleSnapshot["activity"]): string {
    const on = actedOn(command);
    const { reader, snapshot } = held;
    if (reason !== "changedSince" || on.projectId === undefined || reader === undefined) return whyRefused(command.id, reason);
    // A read-only page: whatever was asked, it was archived since (decision 55).
    const archived = command.type !== "bringBackProject" && snapshot.projects.find((project) => project.id === on.projectId)?.archived;
    if (archived) return archived.by === reader ? "You archived this project on another device, so nothing was changed." : `${nameOf(archived.by)} archived this project, so nothing was changed.`;
    // Only what this phone hadn't seen when the command was made counts.
    const knew = command.type === "changeLine" || command.type === "renameProject" ? { change: command.lastChange } : undefined;
    // A section's move, or its Undo, is refused for a line new to it too, so it's asked of the section as it is now.
    const heading = moving(command) ? snapshot.lines.find((each) => each.id === on.lines[0] && each.kind === "heading") : undefined;
    const page = heading && projectPage(reader, on.projectId, snapshot);
    const lines = heading && page?.outcome === "found" ? sectionOf(heading, page.lines) : on.lines;
    const since = changedSinceBy({ projectId: on.projectId, lines }, snapshot.activity, reader, seen, knew);
    // A refused Save says what the row now shows, so the words it would have replaced are on screen (Scott, 18 Dec, G).
    const line = command.type === "changeLine" && since?.verb !== "line.dropped" ? snapshot.lines.find((each) => each.id === command.lineId) : undefined;
    const to = line ? ` to "${lineSays(line, todayIn(snapshot.circle.timeZone, Date.now()))}"` : "";
    if (since === undefined) return `You've changed this${to} since, on another device, so nothing was changed.`;
    // "moved" only where a move was asked for or taken back: a move since says nothing of why a tick's Undo was refused.
    const what = since.verb === "line.dropped" ? "dropped this line" : since.verb === "line.moved" && moving(command) ? "moved this" : `changed this${to}`;
    return `${nameOf(since.by)} has ${what} since, so nothing was changed.`;
  }

  /**
   * Someone else got there first: the line or Project is as Sam wanted, and he's told whose it is: a tick, or an Archive or Bring back of the same Project at the same time.
   */
  function alreadyDone(command: Command, at: Omit<Notice, "text">): Notice | undefined {
    const { snapshot, reader } = held;
    const who = (person: PersonId | undefined) => (person === undefined ? "Someone" : person === reader ? "You, on another device," : nameOf(person));
    const said = (text: string): Notice => ({ text, quiet: true, ...at });
    if (command.type === "tickLine") {
      const done = snapshot.lines.find((line) => line.id === command.lineId)?.done;
      return done && said(`Already done by ${done.by === reader ? "you, on another device" : nameOf(done.by)}.`);
    }
    if (command.type !== "archiveProject" && command.type !== "bringBackProject") return undefined;
    const project = snapshot.projects.find((each) => each.id === command.projectId);
    if (command.type === "archiveProject") return project?.archived && said(`${who(project.archived.by)} archived this already.`);
    const back = lastActionOnPage(command.projectId, snapshot.activity.filter((action) => action.verb === "project.broughtBack"));
    return project && project.archived === undefined ? said(`${who(back?.by)} brought this back already.`) : undefined;
  }

  /**
   * A bare link's title, apart from the save queue: asked for once its add is answered, and when a
   * page read finds one still without it. Once each while the app is open; the server stops after 3 tries.
   */
  async function titleFor(projectId: ProjectId, lineId: LineId) {
    if (asked.has(lineId)) return;
    asked.add(lineId);
    const title = await api.linkTitle(circleId, projectId, lineId);
    if (title === undefined) return;
    const named = (line: Line) => (line.id === lineId && line.link ? { ...line, link: { ...line.link, title } } : line);
    change(({ snapshot, ...now }) => ({ ...now, snapshot: { ...snapshot, lines: snapshot.lines.map(named) } }));
  }

  /**
   * A Drop (or Still waiting? No) is done whatever stood in its way: refused as `notFound`, the line had gone
   * already; refused for waiting too long to be sent, it's sent again as new. Either is `unchanged`, with no Undo.
   */
  async function dropSettled(command: Command, saved: Saved): Promise<Saved> {
    if ((command.type !== "dropLine" && command.type !== "stopWaiting") || saved.outcome !== "refused") return saved;
    if (saved.reason === "notFound") return { outcome: "unchanged" };
    if (saved.reason !== "invalid" || withinClockWindow(command.id, Date.now())) return saved;
    const again = await watcher.save({ ...command, id: freshId() });
    return again.outcome === "accepted" ? { outcome: "unchanged" } : again;
  }

  /**
   * Shows the command at once and saves it. Anything but `accepted` reads the page (or list) again, so the
   * screen ends up as the server has it; a refusal then says why. If that read fails, the screen goes back to
   * how it was before the command and says it couldn't load: a guess is never left showing, or named from.
   */
  async function act(command: Command): Promise<Saved> {
    change((now) => ({ ...now, notice: undefined }));
    const { reader, snapshot: before } = held;
    const shown = reader && decide(command, reader, before, serverTime(Date.now()));
    if (shown?.outcome === "accepted") {
      edits.current++;
      change((now) => ({ ...now, snapshot: applyAccepted(now.snapshot, shown) }));
    }
    const { projectId, lines } = actedOn(command);
    const waiting = (more: number) => lines.length > 0 && change((now) => ({ ...now, unsaved: { ...now.unsaved, ...Object.fromEntries(lines.map((id) => [id, (now.unsaved[id] ?? 0) + more])) } }));
    waiting(1);
    const saved = await dropSettled(command, await watcher.save(command));
    waiting(-1);
    const added = command.type === "addLines" ? command.lines : command.type === "addLine" ? [command] : [];
    if (saved.outcome === "accepted" && projectId) for (const line of added) if (line.url !== undefined) void titleFor(projectId, line.lineId);
    // The server and this phone agree, so the screen is right. (The phone may not hold what the server does, such
    // as a hidden Project an Undo brings back.)
    if (saved.outcome === "accepted" && shown?.outcome === "accepted") return saved;
    const reached = await (projectId ? readPage(projectId) : readList());
    if (!reached) change((now) => ({ ...now, snapshot: before, ...(projectId ? { pages: { ...now.pages, [projectId]: "failed" } } : { list: "failed" }) }));
    // Only this store changes the Ideas it holds, so one the server didn't take is as it was. A Project that
    // wasn't made goes off the list.
    if (saved.outcome !== "accepted") change(({ snapshot, ...now }) => ({ ...now, snapshot: { ...snapshot, ideas: before.ideas, ...(command.type === "makeProject" && { projects: snapshot.projects.filter((project) => project.id !== command.projectId) }) } }));
    // A refusal is said by its line; a paste's, under the title, as its lines are gone.
    const at = noticeAt(command);
    if (saved.outcome === "unchanged" && reached) change((now) => ({ ...now, notice: alreadyDone(command, at) }));
    if (saved.outcome !== "refused") return saved;
    // Only a page read just now can say who changed it since, or that it's already as asked.
    const already = reached && command.type !== "tickLine" ? alreadyDone(command, at) : undefined;
    const text = reached ? why(command, saved.reason, before.activity) : whyRefused(command.id, saved.reason);
    change((now) => ({ ...now, notice: already ?? { text, ...at } }));
    return saved;
  }

  return {
    held: () => held,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start() {
      watcher.start();
      return () => watcher.stop();
    },
    tryAgain: watcher.tryAgain,
    /** Settles once every change made here has its answer. */
    idle: watcher.idle,
    readList,
    readPage,
    /** Opens a page: "Loading…" only the first time; after that it shows what was read, and reads again. */
    openPage(projectId: ProjectId) {
      if (held.pages[projectId] !== "ready") change((now) => ({ ...now, pages: { ...now.pages, [projectId]: "loading" } }));
      void readPage(projectId);
    },
    /**
     * A page made here from an Idea starts empty: there's nothing to read before adding to it. The Idea is held
     * too, so Make it a project and its Undo can be decided here (an Idea is only ever read by the Ideas tab).
     */
    made(projectId: ProjectId, idea: IdeaShown) {
      const { reader } = held;
      const sorting = reader && { ...idea, circleId, createdBy: reader, createdAt: serverTime(Date.now()) };
      change(({ snapshot, ...now }) => ({
        ...now,
        pages: { ...now.pages, [projectId]: "ready" },
        snapshot: { ...snapshot, ideas: [...snapshot.ideas.filter((each) => each.id !== idea.id), ...(sorting ? [sorting] : [])] },
      }));
    },
    act,
    nameOf,
    /** Whether words are typed in the add box or an editor and not yet sent. */
    typing: () => typing.size > 0,
    typed(box: "add" | "edit", words: boolean) {
      if (words) typing.add(box);
      else typing.delete(box);
      report();
    },
    clearProblem: () => change((now) => ({ ...now, notice: undefined })),
    /** Says why something asked for here can't be done, before anything is sent. */
    tell: (notice: Notice) => change((now) => ({ ...now, notice })),
    /** Says why a command this phone has decided the server would refuse isn't sent, as the server's refusal would. */
    refusedHere: (command: Command, reason: Reason, seen: CircleSnapshot["activity"]) => change((now) => ({ ...now, notice: { text: why(command, reason, seen), ...noticeAt(command) } })),
    pasteRefused: (projectId: ProjectId, lines: readonly Pasted[]) => change((now) => ({ ...now, refusedPastes: { ...now.refusedPastes, [projectId]: lines } })),
    /** Only that paste: one refused since is still to be shown. */
    pasteShown: (projectId: ProjectId, lines: readonly Pasted[]) =>
      change((now) => (now.refusedPastes[projectId] === lines ? { ...now, refusedPastes: { ...now.refusedPastes, [projectId]: undefined } } : now)),
    saveRefused: (line: Line, typed: Typed) => change((now) => ({ ...now, refusedSaves: { ...now.refusedSaves, [line.id]: { line, typed } } })),
    /** The line's menu is open, with what was held, if anything. */
    saveShown: (lineId: LineId) => change((now) => (now.refusedSaves[lineId] === undefined ? now : { ...now, refusedSaves: { ...now.refusedSaves, [lineId]: undefined } })),
  };
}

export type Projects = ReturnType<typeof useProjects>;
