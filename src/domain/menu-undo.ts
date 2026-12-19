// The Undo in a line's menu: anyone who can change a page can undo anything there; only the doer's is on the line
// itself (`ownUndo`).
import { decide } from "./decide";
import type { ActivityId, PersonId, ServerTime } from "./ids";
import type { Activity, CircleSnapshot, Line, PageActivity } from "./records";
import { lastActionOn } from "./visibility";

/**
 * What the menu offers to undo: a change, a chase, a move ("Moved by Jo, Sat · Undo"), and the person's own Add of the line, alone or in a paste (the kind
 * never changes, so whoever typed it wrong takes it back, with no trace; anyone else Drops it). Ticks and drops have
 * their own buttons.
 */
const offered = (action: Activity, person: PersonId) =>
  action.verb === "line.changed" || action.verb === "line.chased" || action.verb === "line.moved" || ((action.verb === "line.added" || action.verb === "lines.added") && action.by === person);

/**
 * The newest such action on the line that `person` could take back now, as `decide` would answer it: not only the
 * line's newest action, so Sam's chase can still be undone after he has ended the wait and undone that.
 * `id` and `now` are the take-back's, as it would be sent.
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
