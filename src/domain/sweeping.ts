// The nightly clean-up (MODEL §7). Drop and Still waiting? No take a
// line off everyone's page at once, with the toast's Undo for 30 seconds; this plans erasing it for good, with its
// history and any copy of its words on an Idea. The sweeper writes the plan (amplify/functions/sweeper).
import type { ActivityId, IdeaId, LineId, ProjectId, ServerTime } from "./ids";
import { linesOf, type Activity, type Idea, type Line, type PageActivity } from "./records";

/** A line is erased an hour after it was dropped or ended: far past the toast's 30-second Undo, so they never race. */
const eraseAfterMs = 60 * 60 * 1000;

/** What the clean-up reads of one Circle: its actions first, then its lines and Ideas (see `erasuresFor`). */
export interface Stored {
  activity: readonly Activity[];
  lines: readonly Line[];
  ideas: readonly Idea[];
}

/** Erasing one line, and everything that names it. */
export interface Erasure {
  /**
   * The line, erased only while it still has the marks it was read with: one brought back by Undo, or dropped again,
   * meanwhile is left. Absent when only its history is left, by a run that stopped part-way.
   */
  line?: { projectId: ProjectId; lineId: LineId } & Pick<Line, "dropped" | "ended">;
  /**
   * Actions that name other lines too, a paste's or a move's: each loses this line, from its place in `lineIds`, and a
   * move (`moved`) its keys from the same place.
   */
  unname: readonly { activityId: ActivityId; lineId: LineId; index: number; moved?: true }[];
  /** Ideas made into this line by Add to a Project and still hidden as "added": their words are the line's. */
  ideas: readonly IdeaId[];
  /** Every other action naming the line. */
  actions: readonly ActivityId[];
}

/**
 * The plan for one Circle, in order, each erasure as if every one before it was written: so two lines of one paste
 * are each taken out of it, and the action goes with the last.
 *
 * Besides the lines due, any action naming a line that isn't stored is an orphan, left by a run that stopped, and
 * is erased the same way. Only the clean-up erases a line, and a line is written with its first action, so reading
 * the actions before the lines means a line added meanwhile can't make its action look like an orphan.
 */
export function erasuresFor(stored: Stored, now: ServerTime): Erasure[] {
  const due = stored.lines.filter((line) => {
    const at = markedAt(line);
    return at !== undefined && Date.parse(at) + eraseAfterMs <= Date.parse(now);
  });
  const kept = new Set(stored.lines.map((line) => line.id));
  const orphans = [...new Set(stored.activity.flatMap(linesOf))].filter((lineId) => !kept.has(lineId));
  /** Each action on a page with the lines it names, as the erasures so far leave them. */
  const named = stored.activity.filter((action): action is PageActivity => "projectId" in action).map((action) => ({ action, lines: [...linesOf(action)] }));
  const hidden = new Set(stored.ideas.filter((idea) => idea.state === "added").map((idea) => idea.id));

  function erasing(lineId: LineId): Omit<Erasure, "line"> {
    const unname: Erasure["unname"][number][] = [];
    const actions: ActivityId[] = [];
    const ideas: IdeaId[] = [];
    for (const { action, lines } of named) {
      const index = lines.indexOf(lineId);
      if (index < 0) continue;
      const idea = action.idea?.id;
      if (idea !== undefined && hidden.delete(idea)) ideas.push(idea);
      if (lines.length > 1) unname.push({ activityId: action.id, lineId, index, ...(action.moved && { moved: true as const }) });
      else actions.push(action.id);
      lines.splice(index, 1);
    }
    return { unname, ideas, actions };
  }

  return [
    ...due.map(({ projectId, id, dropped, ended }) => ({ line: { projectId, lineId: id, ...(dropped && { dropped }), ...(ended && { ended }) }, ...erasing(id) })),
    ...orphans.map(erasing),
  ];
}

/** When the line was dropped or ended, the later if both. */
function markedAt({ dropped, ended }: Line): ServerTime | undefined {
  return [dropped?.at, ended?.at].filter((at) => at !== undefined).toSorted().at(-1);
}
