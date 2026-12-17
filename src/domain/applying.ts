// What an accepted command leaves behind, as storage writes it (table.ts): the app shows a command this way
// before the server answers, and the in-memory fake stores it this way. Conditions are the server's job.
import type { Accepted, Change, Reworded } from "./decide";
import type { CircleSnapshot, Line, Project } from "./records";

/** The snapshot once the changes and the activity are written. A retry, which has no changes, writes nothing. */
export function applyAccepted(snapshot: CircleSnapshot, { changes, activity }: Accepted): CircleSnapshot {
  if (changes.length === 0) return snapshot;
  const written = changes.reduce(applyChange, snapshot);
  return { ...written, activity: [...written.activity, activity] };

  function applyChange(now: CircleSnapshot, change: Change): CircleSnapshot {
    switch (change.kind) {
      case "createIdea":
        return { ...now, ideas: [...now.ideas, change.idea] };
      case "createProject":
        return { ...now, projects: [...now.projects, change.project] };
      case "createLine":
        return { ...now, lines: [...now.lines, change.line] };
      case "updateIdea":
        return { ...now, ideas: now.ideas.map((idea) => (idea.id === change.ideaId ? updated(idea, change) : idea)) };
      case "updateProject": {
        const touched = (project: Project) => ({ ...reworded(updated(project, change), "title", change.reworded), lastActivity: activity.id, lastActivityAt: activity.at });
        return { ...now, projects: now.projects.map((project) => (project.id === change.projectId ? touched(project) : project)) };
      }
      case "updateLine": {
        const changed = (line: Line) => reworded(updated(line, change), "words", change.reworded);
        return { ...now, lines: now.lines.map((line) => (line.id === change.lineId && line.projectId === change.projectId ? changed(line) : line)) };
      }
      // An Invite isn't part of a Circle's snapshot.
      case "createInvite":
        return now;
    }
  }
}

/** `after`'s fields set, and a field named only in `before` removed: storage keeps no undefined. */
function updated<R extends object>(record: R, { before, after }: { before: object; after: object }): R {
  const next: Partial<Record<string, unknown>> = { ...(record as Record<string, unknown>) };
  for (const key of Object.keys(before)) delete next[key];
  return { ...next, ...after } as R;
}

/** New words, and for a line its date as typed and Waiting on name with them, each set or removed. */
function reworded<R extends Project | Line>(record: R, field: "title" | "words", change: Reworded | undefined): R {
  if (change === undefined) return record;
  const { words, replaced, earlierLength: _length, lastChange: _last, ...kept } = change;
  const next = { ...record, [field]: words, earlier: [...record.earlier, replaced] };
  return field === "title" ? next : { ...updated(next, { before: { dateText: "", waitOn: "" }, after: {} }), ...kept };
}
