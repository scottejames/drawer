import { useEffect, useState } from "react";
import { lastActionOn, lastActionOnPage, projectPage, whereAfter, type Line, type LineId, type PersonId, type ProjectId } from "../domain";
import { freshId } from "../fresh-id";
import { RetryAlert } from "../notices";
import { AddBox, type Adding } from "./AddBox";
import { LineEditor } from "./LineEditor";
import type { useUndoable } from "./undoable";
import type { Projects } from "./use-projects";
import { addedRuns, dayWord } from "./who-when";

/** One Project's page: its lines in order, with who added them, ticks, and a way back from every change (P16). */
export function ProjectPage({ projects, undoable, projectId, onBack }: { projects: Projects; undoable: ReturnType<typeof useUndoable>; projectId: ProjectId; onBack: () => void }) {
  const { openPage, typed } = projects;
  const { perform } = undoable;
  const circleId = projects.snapshot.circle.id;
  /** "today" is the day the page was opened. */
  const [now] = useState(() => new Date());
  const [adding, setAdding] = useState<Adding>();
  /** The line last added or changed here in this visit: the add box opens in its section. */
  const [touched, setTouched] = useState<LineId>();
  const [editing, setEditing] = useState<LineId>();

  useEffect(() => openPage(projectId), [openPage, projectId]);
  // Words in the box that aren't a line yet ("- " alone is only the start of one).
  const typing = adding !== undefined && adding.text.replace(/^\s*-\s*/, "").trim() !== "";
  useEffect(() => {
    typed("add", typing);
    return () => typed("add", false);
  }, [typed, typing]);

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
  const lines = page?.outcome === "found" ? page.lines : [];
  const anchor = adding?.after !== undefined && lines.some((line) => line.id === adding.after && line.dropped === undefined) ? adding.after : undefined;
  const addBox = adding && (
    <AddBox
      page={lines}
      adding={adding}
      onChange={setAdding}
      onAdd={(text, commands) => {
        perform(text, commands);
        const last = commands.at(-1);
        if (last && "lineId" in last) setTouched(last.lineId);
      }}
      onClose={() => setAdding(undefined)}
      ids={{ circleId, projectId }}
    />
  );
  return (
    <section aria-labelledby="project-title-shown">
      <button type="button" className="link back" onClick={onBack}>
        ‹ Projects
      </button>
      {page?.outcome === "found" && <h2 id="project-title-shown">{page.project.title}</h2>}
      {status === "loading" && <p className="quiet">{projects.failing ? "Waiting for your last change to save first." : "Loading…"}</p>}
      {(status === "notFound" || (status === "ready" && page?.outcome !== "found")) && <p>That isn't in the Drawer any more.</p>}
      {status === "failed" && <RetryAlert onRetry={() => openPage(projectId)}>Couldn't load this project. Check your connection.</RetryAlert>}
      {status === "ready" && page?.outcome === "found" && !adding && (
        <button type="button" className="link" onClick={() => setAdding({ ...whereAfter(lines, touched), text: "" })}>
          + Add a line
        </button>
      )}
      {anchor === undefined && addBox}
      {status === "ready" && page?.outcome === "found" && (
        <ul className="page" aria-label="Lines">
          {page.lines.map((line) => {
            const run = runs.get(line.id);
            const meta = [
              line.done && `done by ${who(line.done.by)}, ${dayWord(line.done.at, now)}`,
              run && `added by ${who(line.createdBy)}, ${dayWord(line.createdAt, now)}${run > 1 ? ` (${run} lines)` : ""}`,
              projects.unsaved[line.id] && "Not saved yet",
            ].filter(Boolean);
            return [
              <li key={line.id} className={`line ${line.kind}${line.dropped ? " dropped" : ""}`}>
                {editing === line.id ? (
                  <LineEditor
                    line={line}
                    lastAction={lastActionOn(line.id, page.activity)}
                    ids={{ circleId, projectId }}
                    who={who}
                    when={(at) => dayWord(at, now)}
                    send={projects.act}
                    perform={perform}
                    toast={(text, ids) => undoable.offer({ text, undo: ids })}
                    typed={typed}
                    onClose={(saved) => (setEditing(undefined), saved && setTouched(line.id))}
                  />
                ) : line.dropped ? (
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
                    {line.kind === "heading" ? (
                      <h3>
                        <button type="button" className="words" onClick={() => setEditing(line.id)}>
                          {line.words}
                        </button>
                      </h3>
                    ) : (
                      <button type="button" className="words" onClick={() => setEditing(line.id)}>
                        {line.listItem && <span aria-hidden="true">• </span>}
                        {line.words}
                        {meta.length > 0 && <span className="meta">{meta.join(" · ")}</span>}
                      </button>
                    )}
                  </>
                )}
              </li>,
              line.id === anchor && (
                <li key={`add-${line.id}`} className="add-inline">
                  {addBox}
                </li>
              ),
            ];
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
