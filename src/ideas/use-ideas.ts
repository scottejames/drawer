import { useCallback, useEffect, useRef, useState } from "react";
import type { DrawerApi, IdeaShown } from "../backend";
import type { ActivityId, CircleId, Command, IdeaId } from "../domain";
import { freshId } from "../fresh-id";
import { whyRefused } from "../refusals";
import { saveWatcher } from "./save-watcher";

/** The list once loaded; until then, why it isn't. */
export type IdeasList = readonly IdeaShown[] | "loading" | "failed" | "notMember";

function listFrom(answer: Awaited<ReturnType<DrawerApi["ideas"]>>): IdeasList {
  if (answer.outcome === "refused") return "notMember";
  // Unsorted Ideas, and deleted ones for the Deleted row; Later has no row in slice 1.
  return answer.outcome === "found" ? answer.ideas.filter((idea) => idea.state === "unsorted" || idea.state === "deleted") : "failed";
}

function withoutDelete(shown: IdeaShown): IdeaShown {
  const idea = { ...shown };
  delete idea.deletedIn;
  return idea;
}

/**
 * Your Ideas in one Circle. Each change shows at once and is saved through the save-watcher
 * (ENGINEERING §4, §5); if the server refuses it, the list is reloaded as the server has it.
 */
export function useIdeas(api: DrawerApi, circleId: CircleId, onUnsaved: (unsaved: boolean) => void) {
  const [list, setList] = useState<IdeasList>("loading");
  const [failing, setFailing] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [watcher] = useState(() =>
    saveWatcher(api, (state) => {
      setFailing(state.failing);
      onUnsaved(state.unsaved);
    }),
  );
  /** Counts changes made on screen, so a reload that crossed one can tell. */
  const edits = useRef(0);
  /** What every send waits for first: a Delete waits for the Projects tab, whose Undo of a Make changes its Idea. */
  const first = useRef<Promise<unknown>>(undefined);

  useEffect(() => {
    void api.ideas(circleId).then((answer) => setList(listFrom(answer)));
  }, [api, circleId]);

  // Signing out unmounts the tab: nothing more may be sent under whoever is signed in next.
  useEffect(() => {
    watcher.start();
    return () => watcher.stop();
  }, [watcher]);

  /** The list as the server has it, once nothing queued is left to show on top of it. */
  const reload = useCallback(async () => {
    let before, answer;
    // Read again while a change on screen crossed the read.
    do {
      await watcher.idle();
      before = edits.current;
      answer = await api.ideas(circleId);
    } while (edits.current !== before);
    setList(listFrom(answer));
  }, [api, circleId, watcher]);

  const change = (update: (ideas: readonly IdeaShown[]) => readonly IdeaShown[]) => {
    edits.current++;
    setList((now) => (typeof now === "string" ? now : update(now)));
  };

  /** False as soon as the server refuses the command; the list then reloads as the server has it. */
  async function save(command: Command, after?: Promise<unknown>): Promise<boolean> {
    setProblem(undefined);
    // Each waits for the same or a later promise than the send before it, so they stay in order.
    const wait = after ? (first.current = Promise.all([first.current, after])) : first.current;
    if (wait) await wait;
    const saved = await watcher.save(command);
    // `unchanged` comes only from a tick or untick on a page, never from an Idea command.
    if (saved.outcome !== "refused") return true;
    setProblem(whyRefused(command.id, saved.reason));
    if (command.type === "captureIdea") change((ideas) => ideas.filter((idea) => idea.id !== command.ideaId));
    // A Delete that didn't happen has nothing for the Deleted row to take back.
    if (command.type === "deleteIdea") change((ideas) => ideas.map((idea) => (idea.deletedIn === command.id ? withoutDelete(idea) : idea)));
    void reload();
    return false;
  }

  return {
    list,
    reload,
    failing,
    problem,
    tryAgain: watcher.tryAgain,
    /** Settles once every change made here has its answer: a Make waits for its Idea's capture (review A1). */
    async idle() {
      await first.current;
      await watcher.idle();
    },
    retryLoad: () => {
      setList("loading");
      void api.ideas(circleId).then((answer) => setList(listFrom(answer)));
    },
    /** Resolves false if refused, so the words can go back in the box. */
    capture(text: string): Promise<boolean> {
      const ideaId = freshId<IdeaId>();
      change((ideas) => [{ id: ideaId, text, state: "unsorted" }, ...ideas]);
      return save({ type: "captureIdea", id: freshId(), circleId, ideaId, text });
    },
    /** Moves the Idea to the Deleted row. Returns the Delete's id, which Undo names, and whether the server took it. */
    deleteIdea(ideaId: IdeaId, after: Promise<unknown>): { deleteId: ActivityId; saved: Promise<boolean> } {
      const deleteId = freshId<ActivityId>();
      change((ideas) => ideas.map((idea) => (idea.id === ideaId ? { ...idea, state: "deleted", deletedIn: deleteId } : idea)));
      return { deleteId, saved: save({ type: "deleteIdea", id: deleteId, circleId, ideaId }, after) };
    },
    /** Takes back the Delete `deleteId`, under a new command id; slice 1 only deletes unsorted Ideas. */
    undo(ideaId: IdeaId, deleteId: ActivityId) {
      change((ideas) => ideas.map((idea) => (idea.id === ideaId ? { ...idea, state: "unsorted" } : idea)));
      void save({ type: "takeBack", id: freshId(), circleId, activityId: deleteId });
    },
  };
}
