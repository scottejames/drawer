import { useEffect, useState } from "react";
import { visibleProjects, type ActivityId, type PersonId, type ProjectId } from "../domain";
import { RetryAlert, Toast } from "../notices";
import { ProjectPage } from "./ProjectPage";
import { useRefresh } from "./refresh";
import type { useUndoable } from "./undoable";
import type { Projects } from "./use-projects";
import { dayWord } from "./who-when";

/** The Circle's Projects, newest activity first, and each one's page. A Project starts as an Idea. */
export function ProjectsTab({
  projects,
  undoable,
  open,
  onOpen,
  onUndo,
  onToIdeas,
}: {
  projects: Projects;
  undoable: ReturnType<typeof useUndoable>;
  /** The page open, and whether it opens with the add box (a Project just made). */
  open: { projectId: ProjectId; adding?: true } | undefined;
  onOpen: (open: { projectId: ProjectId } | undefined) => void;
  onUndo: (ids: readonly ActivityId[]) => void;
  onToIdeas: () => void;
}) {
  const { readList, readPage } = projects;
  const [showArchived, setShowArchived] = useState(false);

  // The list is read once here, then only when asked: opening it again, coming back, or a pull down.
  useEffect(() => void readList(), [readList]);
  useRefresh(() => void (open ? readPage(open.projectId) : readList()));

  const who = (person: PersonId) => (person === projects.reader ? "you" : projects.nameOf(person));

  function back() {
    onOpen(undefined);
    projects.clearProblem();
    void readList();
  }

  const shown = projects.reader && visibleProjects(projects.reader, projects.snapshot);
  const all = shown?.outcome === "found" ? shown.projects : [];
  const current = all.filter((project) => project.archived === undefined);
  const archived = all.filter((project) => project.archived !== undefined);
  const [now] = useState(() => new Date());
  return (
    <>
      {open && <ProjectPage key={open.projectId} projects={projects} undoable={undoable} projectId={open.projectId} adding={open.adding} onBack={back} />}
      {!open && projects.list === "loading" && <p className="quiet">Loading projects…</p>}
      {!open && projects.list === "failed" && <RetryAlert onRetry={() => void readList()}>Couldn't load the projects. Check your connection.</RetryAlert>}
      {!open && projects.list === "notFound" && <p>Ask someone for an invite.</p>}
      {!open && projects.list === "ready" && shown?.outcome === "found" && (
        <>
          {current.length === 0 ? (
            <div className="empty">
              <p className="quiet">Projects start as Ideas. Capture one, then tap it and choose Make it a project.</p>
              <button type="button" className="btn btn-secondary" onClick={onToIdeas}>
                Go to Ideas
              </button>
            </div>
          ) : (
            <ul className="rows" aria-label="Projects">
              {current.map((project) => (
                <li key={project.id}>
                  <button type="button" className="row" onClick={() => onOpen({ projectId: project.id })}>
                    {project.title}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {/* Quiet, at the bottom: archived Projects keep everything (Scott, 16 Dec). */}
          {archived.length > 0 && (
            <>
              <button type="button" className="fold" aria-expanded={showArchived} onClick={() => setShowArchived(!showArchived)}>
                Archived ({archived.length})
              </button>
              {showArchived && (
                <ul className="rows" aria-label="Archived projects">
                  {archived.map((project) => (
                    <li key={project.id}>
                      <button type="button" className="row" onClick={() => onOpen({ projectId: project.id })}>
                        {project.title}
                        {project.archived && <span className="meta">archived by {who(project.archived.by)}, {dayWord(project.archived.at, now)}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
      {projects.failing && <RetryAlert onRetry={projects.tryAgain}>Not saved yet. Check your connection.</RetryAlert>}
      {undoable.toast && <Toast text={undoable.toast.text} undoLabel={undoable.toast.undone ? "Redo" : "Undo"} onUndo={() => onUndo(undoable.toast?.undo ?? [])} />}
    </>
  );
}
