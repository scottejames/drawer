import { useRef } from "react";
import type { ActivityId, CircleId, Command, ProjectId } from "../domain";
import { freshId } from "../fresh-id";
import type { Saved } from "../ideas/save-watcher";
import { useToast } from "../notices";

/** What the toast says, and the actions its Undo takes back. */
export interface Undoable {
  text: string;
  undo: readonly ActivityId[];
  /** Set on a toast for an Undo, whose button is Redo; a Redo's toast offers Undo again. */
  undone?: true;
  /** A Project made once Sam had moved on: the toast offers to open it (review 4, Q3). */
  open?: ProjectId;
  /** The Project a Make it a project made: kept on its Undo's and Redo's toasts, so each knows where to go. */
  made?: ProjectId;
}

/** The Projects tab's one toast: each action says what it did, with an Undo of all of it for 6 seconds. */
export function useUndoable(act: (command: Command) => Promise<Saved>, circleId: CircleId) {
  const [toast, offer] = useToast<Undoable>();
  /** Double-tap guard (ENGINEERING §4): actions already taken back. */
  const undone = useRef(new Set<ActivityId>());

  /**
   * Sends the commands in order, with a toast to take them back. A command that isn't `accepted` (refused, or
   * `unchanged` because someone got there first) has nothing to take back, so it leaves the toast's Undo.
   * Settles with the server's answers, in order.
   */
  function perform(text: string, commands: readonly Command[], undoing = false, made?: ProjectId): Promise<Saved[]> {
    offer({ text, undo: commands.map((command) => command.id), ...(undoing && { undone: true as const }), ...(made && { made }) });
    return Promise.all(
      commands.map(async (command) => {
        const saved = await act(command);
        if (saved.outcome !== "accepted")
          offer((shown) => {
            const left = shown?.undo.filter((id) => id !== command.id) ?? [];
            return shown && left.length > 0 ? { ...shown, undo: left } : undefined;
          });
        return saved;
      }),
    );
  }

  /**
   * Taking back is itself an action, so "Undone." offers Redo, which takes the Undo back, and "Redone." offers Undo
   * again (decisions 29 and 31; ui check, 16 Dec: "Undone. Undo" read as nonsense).
   */
  function undo(ids: readonly ActivityId[]): Promise<Saved[]> | undefined {
    if (ids.some((id) => undone.current.has(id))) return;
    ids.forEach((id) => undone.current.add(id));
    const redoing = toast?.undone === true;
    // Newest first, so a paste is taken back from its last line up.
    return perform(redoing ? "Redone." : "Undone.", ids.toReversed().map((activityId): Command => ({ type: "takeBack", id: freshId(), circleId, activityId })), !redoing, toast?.made);
  }

  return { toast, offer, perform, undo };
}
