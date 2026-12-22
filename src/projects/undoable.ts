import { useEffect, useRef, useState } from "react";
import type { ActivityId, CircleId, Command, ProjectId } from "../domain";
import { freshId } from "../fresh-id";
import type { Saved } from "../ideas/save-watcher";

/** What the toast says, and the action its Undo takes back. */
export interface Undoable {
  text: string;
  undo: ActivityId;
  /** Set on a toast for an Undo, whose button is Redo; a Redo's toast offers Undo again. */
  undone?: true;
  /** A Project made once Sam had moved on: the toast offers to open it. */
  open?: ProjectId;
  /** A Drop that turned out done already (the line was gone, or it was sent again): its toast has no Undo. */
  withoutUndo?: true;
  /** The Project a Make it a project made: kept on its Undo's and Redo's toasts, so each knows where to go. */
  made?: ProjectId;
}

/** A row of the toast: until when it shows, and whether it's a Drop's (or a Still waiting? No's). */
interface Row extends Undoable {
  until: number;
  dropped: boolean;
}

/** Long enough to reach Undo, short enough not to linger. */
const shortUndoMs = 6000;

/** A Drop and a Still waiting? No take the line off everyone's page, and a move can surprise, so their Undo stays longer. */
const longUndoMs = 30_000;

/**
 * A toast whose change hasn't been saved yet, beside "Not saved yet", never says it's done: the menu's
 * "Saved." isn't said at all until it is.
 */
export const untilSaved = (text: string) => `${text === "Saved." ? "" : `${text} `}It'll save when you're back online.`;

/**
 * The Projects tab's toast, a row per action: each says what it did, with an Undo of it for 6 seconds; a Drop's or a
 * move's, for 30. A Drop's (or a Still waiting? No's) keeps its own row while its Undo lasts, as the line can't come
 * back any other way. A take-back's row takes the place of what it took back; any other action's, the last row that
 * isn't a Drop's, or one more. So a row never moves under the pointer.
 */
export function useUndoable(act: (command: Command) => Promise<Saved>, circleId: CircleId) {
  const [rows, setRows] = useState<readonly Row[]>([]);
  /** The rows as they are now, for changes made one after another before the next render. */
  const rowsNow = useRef<readonly Row[]>([]);
  const show = (next: readonly Row[]) => ((rowsNow.current = next), setRows(next));
  /** Moves whose 30 seconds are running: covered by another row, one comes back once that row goes. */
  const moves = useRef<Row[]>([]);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const running = timers.current;
    return () => running.forEach(clearTimeout);
  }, []);

  /** A row goes when its time is up; if it was the only one that isn't a Drop's, a move still in its 30 seconds comes back. */
  function goesAt(row: Row) {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      const left = rowsNow.current.filter((each) => each !== row);
      if (left.length === rowsNow.current.length) return;
      moves.current = moves.current.filter((move) => move.until - Date.now() >= 1000);
      const back = left.some((each) => !each.dropped) ? undefined : moves.current.findLast((move) => !left.some((each) => each.undo === move.undo));
      if (back) goesAt(back);
      show(back ? [...left, back] : left);
    }, row.until - Date.now());
    timers.current.add(timer);
  }

  /**
   * Shows a new row: a take-back's where what it took back was; a Drop's as one more; any other in place of the last
   * row that isn't a Drop's, or as one more. Given a function, changes the last such row instead, keeping its time.
   */
  function offer(next: Undoable | ((shown: Undoable | undefined) => Undoable | undefined), dropped = false, lasts = shortUndoMs, takesBack?: ActivityId) {
    const shown = rowsNow.current;
    const other = shown.findLastIndex((row) => !row.dropped);
    const current = shown[other];
    if (typeof next === "function") {
      const changed = current && next(current);
      const row = current && changed && { ...current, ...changed };
      if (row) goesAt(row);
      return show(shown.flatMap((each) => (each !== current ? [each] : row ? [row] : [])));
    }
    const row = { ...next, until: Date.now() + lasts, dropped };
    goesAt(row);
    const taken = shown.findIndex((each) => each.undo === takesBack);
    const place = taken >= 0 ? taken : dropped ? -1 : other;
    show(place < 0 ? [...shown, row] : shown.map((each, n) => (n === place ? row : each)));
  }
  /** Double-tap guard (ENGINEERING §4): actions already taken back. */
  const undone = useRef(new Set<ActivityId>());
  /** Actions sent and not yet answered by the server. */
  const [unanswered, setUnanswered] = useState<ReadonlySet<ActivityId>>(new Set());

  /**
   * Sends the command, with a row to take it back. A command that isn't `accepted` (refused, or `unchanged` because
   * someone got there first) has nothing to take back, so its row goes. Settles with the server's answer.
   */
  async function perform(text: string, command: Command, undoing = false, made?: ProjectId): Promise<Saved> {
    const offered: Undoable = { text, undo: command.id, ...(undoing && { undone: true as const }), ...(made && { made }) };
    const dropping = command.type === "dropLine" || command.type === "stopWaiting";
    const long = dropping || command.type === "moveLines";
    if (command.type === "moveLines") moves.current.push({ ...offered, until: Date.now() + longUndoMs, dropped: false });
    // A take-back by any way (the toast, Ctrl+Z, the menu) ends its action's 30 seconds: its Undo would be stale.
    const takesBack = command.type === "takeBack" ? command.activityId : undefined;
    if (takesBack) moves.current = moves.current.filter((move) => move.undo !== takesBack);
    offer(offered, dropping, long ? longUndoMs : shortUndoMs, takesBack);
    setUnanswered((now) => new Set(now).add(command.id));
    const saved = await act(command);
    setUnanswered((now) => new Set([...now].filter((id) => id !== command.id)));
    if (saved.outcome !== "accepted") {
      moves.current = moves.current.filter((move) => move.undo !== command.id);
      const done = dropping && saved.outcome === "unchanged";
      const answered = rowsNow.current.flatMap((row) => (row.undo !== command.id ? [row] : done ? [{ ...row, withoutUndo: true as const }] : []));
      answered.forEach((row) => row.undo === command.id && goesAt(row));
      show(answered);
    }
    return saved;
  }

  /**
   * Taking back is itself an action, so "Undone." offers Redo, which takes the Undo back, and "Redone." offers Undo
   * again (decisions 29 and 31), never "Undone. Undo".
   */
  function undo({ undo: activityId, undone: redoing, made }: Undoable): Promise<Saved> | undefined {
    if (undone.current.has(activityId)) return;
    undone.current.add(activityId);
    return perform(redoing ? "Redone." : "Undone.", { type: "takeBack", id: freshId(), circleId, activityId }, !redoing, made);
  }

  /** The row's own action is still waiting for the server. */
  const unsaved = (row: Undoable) => unanswered.has(row.undo);
  return { rows, offer, perform, undo, unsaved };
}
