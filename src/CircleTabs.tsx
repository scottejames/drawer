import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DrawerApi, IdeaShown } from "./backend";
import type { ActivityId, CircleId, IdeaId, ProjectId } from "./domain";
import { freshId } from "./fresh-id";
import { IdeasTab } from "./ideas/IdeasTab";
import { ProjectsTab } from "./projects/ProjectsTab";
import { useUndoable } from "./projects/undoable";
import { useProjects } from "./projects/use-projects";

export type Tab = "ideas" | "projects";

/**
 * A Circle's two tabs, Ideas and Projects, opening on Projects (spec §5; Ask comes with AI). Every Project
 * comes from an Idea (Scott, 16 Dec): Make it a project, on the Ideas tab, lands on the new page.
 */
export function CircleTabs({
  api,
  circleId,
  tab,
  onTab,
  onUnsaved,
}: {
  api: DrawerApi;
  circleId: CircleId;
  tab: Tab;
  onTab: (tab: Tab) => void;
  /** Told whenever a tab starts or stops having changes the server hasn't answered, so leaving can warn. */
  onUnsaved: (tab: Tab, unsaved: boolean) => void;
}) {
  const projects = useProjects(api, circleId, (now) => onUnsaved("projects", now));
  const undoable = useUndoable(projects.act, circleId);
  /** Ideas is read only once first opened, then kept: hiding it mustn't drop Ideas still waiting to save. */
  const [ideasOpened, setIdeasOpened] = useState(false);
  /** Each time Ideas is shown again, it's read again. */
  const [ideasShown, setIdeasShown] = useState(0);
  const [open, setOpen] = useState<{ projectId: ProjectId; adding?: true }>();
  /** Each Make it a project made here, so Undo of one goes back to Ideas. */
  const makes = useRef(new Set<ActivityId>());
  /** How far down the list was when a page opened: coming back keeps it (ui check, 16 Dec). */
  const listScroll = useRef(0);
  const { clearProblem, readList } = projects;

  /** Set while the app itself takes the page's step back, which it has already acted on. */
  const steppingBack = useRef(false);

  /** Back on the list, read again. A notice is kept only for an Undo whose answer is still to come. */
  const closed = useCallback(
    (keepNotice: boolean) => {
      setOpen(undefined);
      if (!keepNotice) clearProblem();
      void readList();
    },
    [clearProblem, readList],
  );

  // A page is a step in the browser's history, so its Back goes back to the list (ui check, 16 Dec). Plain History
  // API: one step, no router. A reload opens on the list, so a step left from before it is forgotten.
  useEffect(() => {
    if (history.state?.drawer === "page") history.replaceState(null, "");
    const back = () => (steppingBack.current ? (steppingBack.current = false) : closed(false));
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, [closed]);
  // Braces: Chrome's scrollTo now returns a promise, which React would take for a cleanup.
  useLayoutEffect(() => {
    window.scrollTo(0, open ? 0 : listScroll.current);
  }, [open]);

  function openPage(page: { projectId: ProjectId; adding?: true }) {
    if (open === undefined) listScroll.current = scrollY;
    if (history.state?.drawer !== "page") history.pushState({ drawer: "page" }, "");
    setOpen(page);
  }

  /** Back to the list at once, and the browser's step back with it, if the page took one. */
  function closePage(keepNotice = false) {
    closed(keepNotice);
    if (history.state?.drawer !== "page") return;
    steppingBack.current = true;
    history.back();
  }

  function show(next: Tab) {
    onTab(next);
    if (next === "ideas") {
      // The first time, opening it reads it.
      if (ideasOpened) setIdeasShown((count) => count + 1);
      setIdeasOpened(true);
    }
    // Like coming back to the app: the list is read again (household check, 16 Dec).
    else if (open === undefined) void projects.readList();
  }

  function make(idea: IdeaShown) {
    const projectId = freshId<ProjectId>();
    const id = freshId<ActivityId>();
    makes.current.add(id);
    projects.made(projectId, idea);
    undoable.perform(`Made ${idea.text.trim()} a project.`, [{ type: "makeProject", id, circleId, ideaId: idea.id, projectId }]);
    openPage({ projectId, adding: true });
    onTab("projects");
  }

  /** Undo of a Make it a project, if this phone saw it taken back, goes back to Ideas, where the Idea is again. */
  function undo(ids: readonly ActivityId[]) {
    undoable.undo(ids);
    const unmade = open && projects.held().snapshot.projects.find((project) => project.id === open.projectId)?.removedAt !== undefined;
    if (!unmade || !ids.some((id) => makes.current.has(id))) return;
    closePage(true);
    show("ideas");
  }

  const { notice } = projects;
  // Ideas being made into a Project here: they leave the Ideas list at once, and come back if it's undone.
  const making = new Set<IdeaId>(projects.snapshot.ideas.filter((idea) => idea.state === "promoted").map((idea) => idea.id));
  return (
    <>
      <div className="tabs" role="tablist" aria-label="Drawer">
        {(["ideas", "projects"] as const).map((each) => (
          <button key={each} type="button" role="tab" aria-selected={tab === each} onClick={() => show(each)}>
            {each === "ideas" ? "Ideas" : "Projects"}
          </button>
        ))}
      </div>
      {/* On either tab, unless the page it's on is open, which says it by the line (an Undo of making a Project is
          refused once Sam is back on Ideas). */}
      {notice && notice.projectId !== open?.projectId && <p role={notice.quiet ? undefined : "alert"}>{notice.text}</p>}
      <div hidden={tab !== "projects"}>
        <ProjectsTab projects={projects} undoable={undoable} open={open} onOpen={openPage} onClose={() => closePage()} onUndo={undo} onToIdeas={() => show("ideas")} />
      </div>
      {ideasOpened && (
        <div hidden={tab !== "ideas"}>
          <IdeasTab api={api} circleId={circleId} onUnsaved={(now) => onUnsaved("ideas", now)} making={making} onMake={make} readAgain={ideasShown} settled={projects.idle} />
        </div>
      )}
    </>
  );
}
