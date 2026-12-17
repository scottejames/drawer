// The Undo in a line's menu (Scott, 16 Dec: anyone who can change a page can undo anything; only the doer's is on the
// line itself, `ownUndo`).
import { decide } from "./decide";
import type { ActivityId, PersonId, ServerTime } from "./ids";
import type { Activity, CircleSnapshot, Line, PageActivity } from "./records";
import { lastActionOn } from "./visibility";

/**
 * What the menu offers to undo: a change, a chase, and the person's own Add of the line (R4, #95: the kind never
 * changes, so whoever typed it wrong takes it back, with no trace; anyone else Drops it). Ticks and drops have their
 * own buttons. A paste's Add isn't offered: one line's menu never takes back other lines.
 */
const offered = (action: Activity, person: PersonId) => action.verb === "line.changed" || action.verb === "line.chased" || (action.verb === "line.added" && action.by === person);

/**
 * The newest such action on the line that `person` could take back now, as `decide` would answer it: not only the
 * line's newest action, so Sam's chase can still be undone after he has ended the wait and undone that (household
 * check, 16 Dec). `id` and `now` are the take-back's, as it would be sent.
 */
export function menuUndo(person: PersonId, line: Line, snapshot: CircleSnapshot, { id, now }: { id: ActivityId; now: ServerTime }): PageActivity | undefined {
  let rest = snapshot.activity.filter((action) => offered(action, person));
  for (let newest = lastActionOn([line.id], rest); newest !== undefined; newest = lastActionOn([line.id], rest)) {
    const decision = decide({ type: "takeBack", id, circleId: line.circleId, activityId: newest.id }, person, snapshot, now);
    if (decision.outcome === "accepted") return newest;
    const tried = newest;
    rest = rest.filter((action) => action !== tried);
  }
  return undefined;
}
