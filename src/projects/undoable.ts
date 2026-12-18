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
  /** A Project made once Sam had moved on: the toast offers to open it (review 4, Q3). */
  open?: ProjectId;
  /** The Project a Make it a project made: kept on its Undo's and Redo's toasts, so each knows where to go. */
  made?: ProjectId;
}

/**
 * A toast whose change hasn't been saved yet, beside "Not saved yet", never says it's done (#28, 17 Dec): the menu's
 * "Saved." isn't said at all until it is.
 */
export const untilSaved = (text: string) => `${text === "Saved." ? "" : `${text} `}It'll save when you're back online.`;

/** The Projects tab's one toast: each action says what it did, with an Undo of it for 6 seconds. */
export function useUndoable(act: (command: Command) => Promise<Saved>, circleId: CircleId) {
  const [toast, offer] = useToast<Undoable>();
  /** Double-tap guard (ENGINEERING §4): actions already taken back. */
  const undone = useRef(new Set<ActivityId>());
  /** Actions sent and not yet answered by the server. */
  const [unanswered, setUnanswered] = useState<ReadonlySet<ActivityId>>(new Set());

  /**
   * Sends the command, with a toast to take it back. A command that isn't `accepted` (refused, or `unchanged` because
   * someone got there first) has nothing to take back, so its toast goes. Settles with the server's answer.
   */
  async function perform(text: string, command: Command, undoing = false, made?: ProjectId): Promise<Saved> {
    offer({ text, undo: command.id, ...(undoing && { undone: true as const }), ...(made && { made }) });
    setUnanswered((now) => new Set(now).add(command.id));
    const saved = await act(command);
    setUnanswered((now) => new Set([...now].filter((id) => id !== command.id)));
    if (saved.outcome !== "accepted") offer((shown) => (shown?.undo === command.id ? undefined : shown));
    return saved;
  }

  /**
   * Taking back is itself an action, so "Undone." offers Redo, which takes the Undo back, and "Redone." offers Undo
   * again (decisions 29 and 31; ui check, 16 Dec: "Undone. Undo" read as nonsense).
   */
  function undo(activityId: ActivityId): Promise<Saved> | undefined {
    if (undone.current.has(activityId)) return;
    undone.current.add(activityId);
    const redoing = toast?.undone === true;
    return perform(redoing ? "Redone." : "Undone.", { type: "takeBack", id: freshId(), circleId, activityId }, !redoing, toast?.made);
  }

  /** The toast's own action is still waiting for the server. */
  const unsaved = toast !== undefined && unanswered.has(toast.undo);
  return { toast, offer, perform, undo, unsaved };
}
