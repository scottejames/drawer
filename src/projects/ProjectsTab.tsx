import { useEffect, useState } from "react";
import { visibleProjects, type PersonId, type ProjectId } from "../domain";
import { freshId } from "../fresh-id";
import { LoadFailed } from "../notices";
import { ProjectPage } from "./ProjectPage";
import type { useUndoable } from "./undoable";
import type { Projects } from "./use-projects";
import { dayWord } from "./who-when";

/** The page open, and whether it opens with the add box (a Project just made). */
export interface OpenPage {
  projectId: ProjectId;
  adding?: true;
}

/** The Circle's Projects, newest activity first, and each one's page. A Project starts as an Idea. */
export function ProjectsTab({
  projects,
  undoable,
  open,
  onOpen,
  onClose,
  onToIdeas,
}: {
  projects: Projects;
  undoable: ReturnType<typeof useUndoable>;
  open: OpenPage | undefined;
  onOpen: (open: { projectId: ProjectId }) => void;
  /** Back to the list, which is read again. */
  onClose: () => void;
  onToIdeas: () => void;
}) {
  const { readList } = projects;
  const [showArchived, setShowArchived] = useState(false);

  // The list is read once here, then only when asked: opening it again, coming back, or a pull down.
  useEffect(() => void readList(), [readList]);

  const who = (person: PersonId) => (person === projects.reader ? "you" : projects.nameOf(person));

  const shown = projects.reader && visibleProjects(projects.reader, projects.snapshot);
  const all = shown?.outcome === "found" ? shown.projects : [];
  const current = all.filter((project) => project.archived === undefined);
  const archived = all.filter((project) => project.archived !== undefined);
  const [now] = useState(() => new Date());
  return (
    <>
      {open && <ProjectPage key={open.projectId} projects={projects} undoable={undoable} projectId={open.projectId} adding={open.adding} onBack={onClose} />}
      {!open && projects.list === "loading" && <p className="quiet">Loading projects…</p>}
      {!open && projects.list === "failed" && <LoadFailed onRetry={() => void readList()}>Couldn't load the projects. Check your connection.</LoadFailed>}
      {!open && projects.list === "notFound" && <p>Ask someone for an invite.</p>}
      {!open && projects.list === "ready" && shown?.outcome === "found" && (
        <>
          {current.length === 0 ? (
            <div className="empty">
              <p className="quiet">Projects start as Ideas. Capture one, then tap it and choose Make it a project.</p>
              <button type="button" className="link" onClick={onToIdeas}>
                Go to Ideas
              </button>
            </div>
          ) : (
            <ul className="rows" aria-label="Projects">
              {current.map((project) => {
                const forYou = projects.forYou[project.id] ?? 0;
                return (
                  <li key={project.id}>
                    <button type="button" className="row" onClick={() => onOpen({ projectId: project.id })}>
                      {project.title}
                      {/* Your open Ticks there; no other count (Scott, 16 Dec). */}
                      {forYou > 0 && (
                        <>
                          {" "}
                          <span className="meta">{forYou} for you</span>
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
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
                    <li key={project.id} className="side-row">
                      <button type="button" className="row" onClick={() => onOpen({ projectId: project.id })}>
                        {project.title}
                        {project.archived && <span className="meta">archived by {who(project.archived.by)}, {dayWord(project.archived.at, now)}</span>}
                      </button>
                      {/* On the row, as for Ideas (ui test 4). */}
                      <button
                        type="button"
                        className="btn btn-secondary btn-compact"
                        aria-label={`Bring back ${project.title}`}
                        onClick={() => void undoable.perform(`Brought back ${project.title}.`, { type: "bringBackProject", id: freshId(), circleId: project.circleId, projectId: project.id })}
                      >
                        Bring back
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}
