import { useEffect, useState } from "react";
import { lastActionOnPage, projectPage, type Line, type PersonId, type ProjectId } from "../domain";
import { freshId } from "../fresh-id";
import { RetryAlert } from "../notices";
import type { useUndoable } from "./undoable";
import type { Projects } from "./use-projects";
import { addedRuns, dayWord } from "./who-when";

/** One Project's page: its lines in order, with who added them, ticks, and a way back from every change (P16). */
export function ProjectPage({ projects, undoable, projectId, onBack }: { projects: Projects; undoable: ReturnType<typeof useUndoable>; projectId: ProjectId; onBack: () => void }) {
  const { openPage } = projects;
  const { perform } = undoable;
  const circleId = projects.snapshot.circle.id;
  /** "today" is the day the page was opened. */
  const [now] = useState(() => new Date());

  useEffect(() => openPage(projectId), [openPage, projectId]);

  function mark(line: Line, type: "tickLine" | "untickLine" | "bringBackLine", text: string) {
    perform(text, [{ type, id: freshId(), circleId, projectId, lineId: line.id }]);
  }

  const status = projects.pages[projectId] ?? "loading";
  const page = projects.reader && projectPage(projects.reader, projectId, projects.snapshot);
  const reader = projects.reader;
  const who = (person: PersonId) => (person === reader ? "you" : projects.nameOf(person));
  const runs = page?.outcome === "found" && reader ? addedRuns(page.lines, reader) : new Map<string, number>();
  // While nothing else has happened on it, making the Project can still be taken back (decision 31).
  const newest = page?.outcome === "found" && page.lines.length === 0 ? lastActionOnPage(projectId, projects.snapshot.activity) : undefined;
  const made = newest?.verb === "project.created" ? newest : undefined;
  return (
    <section aria-labelledby="project-title-shown">
      <button type="button" className="link back" onClick={onBack}>
        ‹ Projects
      </button>
      {page?.outcome === "found" && <h2 id="project-title-shown">{page.project.title}</h2>}
      {status === "loading" && <p className="quiet">{projects.failing ? "Waiting for your last change to save first." : "Loading…"}</p>}
      {(status === "notFound" || (status === "ready" && page?.outcome !== "found")) && <p>That isn't in the Drawer any more.</p>}
      {status === "failed" && <RetryAlert onRetry={() => openPage(projectId)}>Couldn't load this project. Check your connection.</RetryAlert>}
      {status === "ready" && page?.outcome === "found" && (
        <ul className="page" aria-label="Lines">
          {page.lines.map((line) => {
            const run = runs.get(line.id);
            const meta = [
              line.done && `done by ${who(line.done.by)}, ${dayWord(line.done.at, now)}`,
              run && `added by ${who(line.createdBy)}, ${dayWord(line.createdAt, now)}${run > 1 ? ` (${run} lines)` : ""}`,
              projects.unsaved[line.id] && "Not saved yet",
            ].filter(Boolean);
            return (
              <li key={line.id} className={`line ${line.kind}${line.dropped ? " dropped" : ""}`}>
                {line.dropped ? (
                  <>
                    <span className="words">
                      <s>{line.words}</s> <span className="quiet">Dropped</span>
                    </span>
                    <button type="button" className="link" onClick={() => mark(line, "bringBackLine", "Brought back.")}>
                      Bring back
                    </button>
                  </>
                ) : (
                  <>
                    {line.kind === "tick" && (
                      <button
                        type="button"
                        className="tick-box"
                        aria-pressed={line.done !== undefined}
                        aria-label={`${line.done ? "Untick" : "Tick"} ${line.words}`}
                        onClick={() => (line.done ? mark(line, "untickLine", "Unticked.") : mark(line, "tickLine", "Ticked."))}
                      >
                        {line.done ? "✓" : ""}
                      </button>
                    )}
                    <span className="words">
                      {line.listItem && <span aria-hidden="true">• </span>}
                      {line.kind === "heading" ? <h3>{line.words}</h3> : line.words}
                      {meta.length > 0 && <span className="meta">{meta.join(" · ")}</span>}
                    </span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {made && (
        <button type="button" className="link" onClick={() => perform("Undone.", [{ type: "takeBack", id: freshId(), circleId, activityId: made.id }])}>
          Undo making this project
        </button>
      )}
    </section>
  );
}
