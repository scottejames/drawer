import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DrawerApi } from "../backend";
import { checkIdeaWords, visibleProjects, type CircleId, type ProjectId } from "../domain";
import { freshId } from "../fresh-id";
import { RetryAlert, Toast } from "../notices";
import { ProjectPage } from "./ProjectPage";
import { useRefresh } from "./refresh";
import { useUndoable } from "./undoable";
import { useProjects } from "./use-projects";

/** The Circle's Projects, newest activity first, a new one from a title, and each one's page. */
export function ProjectsTab({ api, circleId, onUnsaved }: { api: DrawerApi; circleId: CircleId; onUnsaved: (unsaved: boolean) => void }) {
  const projects = useProjects(api, circleId, onUnsaved);
  const { readList, readPage } = projects;
  const undoable = useUndoable(projects.act, circleId);
  const [open, setOpen] = useState<ProjectId>();
  const [tooLong, setTooLong] = useState(false);
  const box = useRef<HTMLInputElement>(null);

  // The list is read once here, then only when asked: opening it again, coming back, or a pull down.
  useEffect(() => void readList(), [readList]);
  useRefresh(() => void (open ? readPage(open) : readList()));

  function create(event: FormEvent) {
    event.preventDefault();
    const input = box.current;
    if (input === null) return;
    // Read and cleared straight from the box, so a second submit before React re-renders finds it empty.
    const title = input.value;
    const check = checkIdeaWords(title);
    setTooLong(check === "tooLong");
    if (check !== "ok") return;
    input.value = "";
    const projectId = freshId<ProjectId>();
    projects.made(projectId);
    undoable.perform(`Made ${title.trim()}.`, [{ type: "createProject", id: freshId(), circleId, projectId, title }]);
    setOpen(projectId);
  }

  function back() {
    setOpen(undefined);
    projects.clearProblem();
    void readList();
  }

  const shown = projects.reader && visibleProjects(projects.reader, projects.snapshot);
  return (
    <>
      {open && <ProjectPage projects={projects} undoable={undoable} projectId={open} onBack={back} />}
      {!open && projects.list === "loading" && <p className="quiet">Loading projects…</p>}
      {!open && projects.list === "failed" && <RetryAlert onRetry={() => void readList()}>Couldn't load the projects. Check your connection.</RetryAlert>}
      {!open && projects.list === "notFound" && <p>Ask someone for an invite.</p>}
      {!open && projects.list === "ready" && shown?.outcome === "found" && (
        <>
          <form className="field-row" onSubmit={create}>
            <label className="visually-hidden" htmlFor="project-title">
              New project
            </label>
            <input id="project-title" ref={box} autoComplete="off" placeholder="+ New project…" onChange={() => setTooLong(false)} />
            <button type="submit" className="btn btn-secondary">
              Make
            </button>
          </form>
          {tooLong && <p role="alert">A title can be up to 1,000 characters.</p>}
          {shown.projects.length === 0 ? (
            <p className="quiet empty">No projects yet.</p>
          ) : (
            <ul className="rows" aria-label="Projects">
              {shown.projects.map((project) => (
                <li key={project.id}>
                  <button type="button" className="row" onClick={() => setOpen(project.id)}>
                    {project.title}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {projects.failing && <RetryAlert onRetry={projects.tryAgain}>Not saved yet. Check your connection.</RetryAlert>}
      {projects.problem && <p role="alert">{projects.problem}</p>}
      {undoable.toast && <Toast text={undoable.toast.text} onUndo={() => undoable.undo(undoable.toast?.undo ?? [])} />}
    </>
  );
}
