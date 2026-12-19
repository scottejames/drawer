import { useRef, useState } from "react";
import type { ActivityId, CircleId, Command, ProjectId } from "../domain";
import { freshId } from "../fresh-id";
import type { Saved } from "../ideas/save-watcher";
import { useToast } from "../notices";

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
  /** How long the toast and its Undo stay, when not the usual 6 seconds. */
  lasts?: number;
}

/** A Drop and a Still waiting? No take the line off everyone's page, so their Undo stays longer. */
const dropUndoMs = 30_000;

/**
 * A toast whose change hasn't been saved yet, beside "Not saved yet", never says it's done: the menu's
 * "Saved." isn't said at all until it is.
 */
export const untilSaved = (text: string) => `${text === "Saved." ? "" : `${text} `}It'll save when you're back online.`;

/** The Projects tab's one toast: each action says what it did, with an Undo of it for 6 seconds; a Drop's, for 30. */
export function useUndoable(act: (command: Command) => Promise<Saved>, circleId: CircleId) {
  /** Drops whose 30 seconds are running: another toast covers one only while it lasts, then the Drop's comes back. */
  const drops = useRef<{ toast: Undoable; until: number }[]>([]);
  const [toast, offer] = useToast<Undoable>(() => {
    drops.current = drops.current.filter(({ until }) => until - Date.now() >= 1000);
    const latest = drops.current.at(-1);
    return latest && { ...latest.toast, lasts: latest.until - Date.now() };
  });
  /** Double-tap guard (ENGINEERING §4): actions already taken back. */
  const undone = useRef(new Set<ActivityId>());
  /** Actions sent and not yet answered by the server. */
  const [unanswered, setUnanswered] = useState<ReadonlySet<ActivityId>>(new Set());

  /**
   * Sends the command, with a toast to take it back. A command that isn't `accepted` (refused, or `unchanged` because
   * someone got there first) has nothing to take back, so its toast goes. Settles with the server's answer.
   */
  async function perform(text: string, command: Command, undoing = false, made?: ProjectId): Promise<Saved> {
    const offered: Undoable = { text, undo: command.id, ...(undoing && { undone: true as const }), ...(made && { made }) };
    const dropping = command.type === "dropLine" || command.type === "stopWaiting";
    if (dropping) drops.current.push({ toast: offered, until: Date.now() + dropUndoMs });
    offer(dropping ? { ...offered, lasts: dropUndoMs } : offered);
    setUnanswered((now) => new Set(now).add(command.id));
    const saved = await act(command);
    setUnanswered((now) => new Set([...now].filter((id) => id !== command.id)));
    if (saved.outcome !== "accepted") {
      drops.current = drops.current.filter((held) => held.toast.undo !== command.id);
      const done = dropping && saved.outcome === "unchanged" ? { text, undo: command.id, withoutUndo: true as const } : undefined;
      offer((shown) => (shown?.undo === command.id ? done : shown));
    }
    return saved;
  }

  /**
   * Taking back is itself an action, so "Undone." offers Redo, which takes the Undo back, and "Redone." offers Undo
   * again (decisions 29 and 31), never "Undone. Undo".
   */
  function undo(activityId: ActivityId): Promise<Saved> | undefined {
    if (undone.current.has(activityId)) return;
    undone.current.add(activityId);
    drops.current = drops.current.filter((held) => held.toast.undo !== activityId);
    const redoing = toast?.undone === true;
    return perform(redoing ? "Redone." : "Undone.", { type: "takeBack", id: freshId(), circleId, activityId }, !redoing, toast?.made);
  }

  /** The toast's own action is still waiting for the server. */
  const unsaved = toast !== undefined && unanswered.has(toast.undo);
  return { toast, offer, perform, undo, unsaved };
}
