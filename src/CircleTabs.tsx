import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { DrawerApi, IdeaShown } from "./backend";
import type { ActivityId, CircleId, IdeaId, ProjectId } from "./domain";
import { freshId } from "./fresh-id";
import { IdeasTab } from "./ideas/IdeasTab";
import { RetryAlert, Toasts, useTapsWatched } from "./notices";
import { useRefresh } from "./projects/refresh";
import { ProjectsTab, type OpenPage } from "./projects/ProjectsTab";
import { untilSaved, useUndoable, type Undoable } from "./projects/undoable";
import { useProjects } from "./projects/use-projects";

export type Tab = "ideas" | "projects";

/**
 * A Circle's two tabs, Ideas and Projects, opening on Projects (spec §5; Ask comes with AI). Every Project
 * comes from an Idea: Make it a project, on the Ideas tab, lands on the new page.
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
  useTapsWatched();
  const projects = useProjects(api, circleId, (now) => onUnsaved("projects", now));
  const undoable = useUndoable(projects.act, circleId);
  /**
   * The times Ideas was shown (or asked to read again). It's made, and read, when first shown, then kept: hiding it
   * mustn't drop Ideas still waiting to save. Each time after, it's read again.
   */
  const [ideasShown, setIdeasShown] = useState(0);
  const [open, setOpen] = useState<OpenPage>();
  /** Words typed anywhere, counted, so a Make that lands late can tell Sam has moved on. */
  const typedCount = useRef(0);
  useEffect(() => {
    const typed = () => typedCount.current++;
    addEventListener("input", typed, true);
    return () => removeEventListener("input", typed, true);
  }, []);
  /** The tab and page shown now, for a Make whose answer comes later. */
  const shownNow = useRef({ tab, open: undefined as OpenPage | undefined });
  /** Ideas being made into a Project, by their words, until the server answers. */
  const [waiting, setWaiting] = useState(new Map<IdeaId, string>());
  /** How far down the list was when a page opened: coming back keeps it. */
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

  // A page is a step in the browser's history, so its Back goes back to the list. Plain History
  // API: one step, no router. A reload opens on the list, so a step left from before it is forgotten.
  useEffect(() => {
    if (history.state?.drawer === "page") history.replaceState(null, "");
    const back = () => (steppingBack.current ? (steppingBack.current = false) : closed(false));
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, [closed]);
  useEffect(() => {
    shownNow.current = { tab, open };
  });
  // Coming back to the app, or a pull down, reads what's shown, Ideas too.
  useRefresh(() => (tab === "ideas" ? setIdeasShown((count) => count + 1) : void (open ? projects.readPage(open.projectId) : readList())));
  // Braces: Chrome's scrollTo now returns a promise, which React would take for a cleanup.
  useLayoutEffect(() => {
    window.scrollTo(0, open ? 0 : listScroll.current);
  }, [open]);

  function openPage(page: OpenPage) {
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
    // On a project page, its own tab goes back to the list, as "‹ Projects" does.
    if (next === "projects" && tab === "projects" && open !== undefined) return closePage();
    onTab(next);
    if (next === "ideas") setIdeasShown((count) => count + 1);
    // Like coming back to the app: the list is read again.
    else if (open === undefined) void projects.readList();
  }

  /**
   * Sent once the Idea's own capture is saved (`ideaSaved`), and the page opens once the server has made it: a
   * refused Make leaves Sam on Ideas, told why, and Ideas is read again.
   */
  async function make(idea: IdeaShown, ideaSaved: Promise<void>) {
    const words = idea.text.trim();
    const typedBefore = typedCount.current;
    setWaiting((now) => new Map(now).set(idea.id, words));
    // The list's reader too, so the Make is decided on this phone and the Idea held.
    await Promise.all([ideaSaved, projects.held().reader ?? projects.readList()]);
    const projectId = freshId<ProjectId>();
    const id = freshId<ActivityId>();
    projects.made(projectId, idea);
    const saved = await projects.act({ type: "makeProject", id, circleId, ideaId: idea.id, projectId });
    setWaiting((now) => (now.delete(idea.id), new Map(now)));
    if (saved.outcome !== "accepted") return setIdeasShown((count) => count + 1);
    // The page opens only if Sam hasn't moved on meanwhile; otherwise the toast offers it, so a slow
    // Make never takes him to Projects mid-word.
    const { tab: tabNow, open: openNow } = shownNow.current;
    const stayed = typedCount.current === typedBefore && tabNow === "ideas" && openNow === undefined;
    undoable.offer({ text: `Made ${words} a project.`, undo: id, made: projectId, ...(!stayed && { open: projectId }) });
    if (stayed) openFromIdeas({ projectId, adding: true });
  }

  function openFromIdeas(page: OpenPage) {
    openPage(page);
    onTab("projects");
  }

  /**
   * Undo of a Make it a project goes back to Ideas, where the Idea is again, once the server has taken it back; its
   * Redo opens the page again, unless Sam has moved on meanwhile, as for a slow Make. Any Undo or Redo may
   * change an Idea (a Redo of a Make sorts it again), so Ideas, once shown, is read again.
   */
  function undo(of: Undoable) {
    const { made, undone: redoing } = of;
    const typedBefore = typedCount.current;
    const before = shownNow.current;
    const answered = undoable.undo(of);
    void answered?.then((saved) => {
      if (saved.outcome !== "accepted") return;
      if (made !== undefined && !redoing) return (closePage(true), show("ideas"));
      setIdeasShown((count) => (count > 0 ? count + 1 : 0));
      if (made === undefined) return;
      const now = shownNow.current;
      if (typedCount.current === typedBefore && now.tab === before.tab && now.open === before.open) openFromIdeas({ projectId: made });
      else undoable.offer((shown) => shown && { ...shown, open: made });
    });
  }

  const { notice } = projects;
  // A move's refusal is said in the toast, where the move happened, however far down the page Sam has scrolled.
  const toldInToast = useEffectEvent((text: string) => undoable.offer({ text, undo: freshId(), withoutUndo: true }));
  useEffect(() => {
    if (notice?.inToast) toldInToast(notice.text);
  }, [notice]);
  const { rows } = undoable;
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
      {notice && !notice.inToast && notice.projectId !== open?.projectId && <p role={notice.quiet ? undefined : "alert"}>{notice.text}</p>}
      {[...waiting].map(([ideaId, words]) => (
        <p key={ideaId} className="quiet">
          Making {words} a project…
        </p>
      ))}
      {/* On either tab: a Make waits here too. */}
      {/* Kept in sight, however far down the page someone has scrolled. */}
      {projects.failing && (
        <RetryAlert onRetry={projects.tryAgain} stays>
          Not saved yet. Check your connection.
        </RetryAlert>
      )}
      <div hidden={tab !== "projects"}>
        <ProjectsTab projects={projects} undoable={undoable} open={open} onOpen={openPage} onClose={() => closePage()} onToIdeas={() => show("ideas")} />
      </div>
      {ideasShown > 0 && (
        <div hidden={tab !== "ideas"}>
          <IdeasTab api={api} circleId={circleId} onUnsaved={(now) => onUnsaved("ideas", now)} making={making} onMake={make} readAgain={ideasShown - 1} settled={projects.idle} />
        </div>
      )}
      {/* On either tab, so a Make that lands once Sam has moved on can offer its page. */}
      {rows.length > 0 && (
        <Toasts
          rows={rows.map((row) => ({
            key: row.undo,
            text: projects.failing && undoable.unsaved(row) ? untilSaved(row.text) : row.text,
            undoLabel: row.undone ? "Redo" : "Undo",
            ...(!row.withoutUndo && { onUndo: () => undo(row) }),
            ...(row.open && { onOpen: () => row.open && openFromIdeas({ projectId: row.open }) }),
          }))}
        />
      )}
    </>
  );
}
