import { useRef } from "react";
import type { ActivityId, CircleId, Command } from "../domain";
import { freshId } from "../fresh-id";
import type { Saved } from "../ideas/save-watcher";
import { useToast } from "../notices";

/** What the toast says, and the actions its Undo takes back. */
export interface Undoable {
  text: string;
  undo: readonly ActivityId[];
}

/** The Projects tab's one toast: each action says what it did, with an Undo of all of it for 6 seconds. */
export function useUndoable(act: (command: Command) => Promise<Saved>, circleId: CircleId) {
  const [toast, offer] = useToast<Undoable>();
  /** Double-tap guard (ENGINEERING §4): actions already taken back. */
  const undone = useRef(new Set<ActivityId>());

  /**
   * Sends the commands in order, with a toast to take them back. A command that isn't `accepted` (refused, or
   * `unchanged` because someone got there first) has nothing to take back, so it leaves the toast's Undo.
   */
  function perform(text: string, commands: readonly Command[]) {
    offer({ text, undo: commands.map((command) => command.id) });
    for (const command of commands) {
      void act(command).then((saved) => {
        if (saved.outcome === "accepted") return;
        offer((shown) => {
          const left = shown?.undo.filter((id) => id !== command.id) ?? [];
          return shown && left.length > 0 ? { ...shown, undo: left } : undefined;
        });
      });
    }
  }

  /** Taking back is itself an action, so the "Undone." toast's Undo puts it all back (decisions 29 and 31). */
  function undo(ids: readonly ActivityId[]) {
    if (ids.some((id) => undone.current.has(id))) return;
    ids.forEach((id) => undone.current.add(id));
    // Newest first, so a paste is taken back from its last line up.
    perform("Undone.", ids.toReversed().map((activityId): Command => ({ type: "takeBack", id: freshId(), circleId, activityId })));
  }

  return { toast, offer, perform, undo };
}
