// The Undo in a line's menu (Scott, 16 Dec: anyone who can change a page can undo anything; only the doer's is on the
// line itself, `ownUndo`).
import { decide } from "./decide";
import type { ActivityId, PersonId, ServerTime } from "./ids";
import type { CircleSnapshot, Line, PageActivity } from "./records";
import { lastActionOn } from "./visibility";

/** What the menu offers to undo: a change of words, a chase, a Change date. Ticks and drops have their own buttons. */
const offered: readonly string[] = ["line.changed", "line.chased", "line.dateChanged"];

/**
 * The newest such action on the line that `person` could take back now, as `decide` would answer it: not only the
 * line's newest action, so Sam's chase can still be undone after he has ended the wait and undone that (household
 * check, 16 Dec). `id` and `now` are the take-back's, as it would be sent.
 */
export function menuUndo(person: PersonId, line: Line, snapshot: CircleSnapshot, { id, now }: { id: ActivityId; now: ServerTime }): PageActivity | undefined {
  let rest = snapshot.activity.filter((action) => offered.includes(action.verb));
  for (let newest = lastActionOn([line.id], rest); newest !== undefined; newest = lastActionOn([line.id], rest)) {
    const decision = decide({ type: "takeBack", id, circleId: line.circleId, activityId: newest.id }, person, snapshot, now);
    if (decision.outcome === "accepted") return newest;
    const tried = newest;
    rest = rest.filter((action) => action !== tried);
  }
  return undefined;
}
