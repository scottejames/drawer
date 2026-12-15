import { useEffect, useRef, useState } from "react";
import type { DrawerApi, IdeaShown } from "../backend";
import {
  newId,
  withinClockWindow,
  type ActivityId,
  type CircleId,
  type Command,
  type IdeaId,
  type Reason,
} from "../domain";
import { saveWatcher } from "./save-watcher";

/** The list once loaded; until then, why it isn't. */
export type IdeasList = readonly IdeaShown[] | "loading" | "failed" | "notMember";

const refusals: Record<Reason, string> = {
  invalid: "That didn't save. Check your phone's date and time are right, then try again.",
  changedSince: "This has changed since, so nothing was changed.",
  notFound: "That isn't in the Drawer any more.",
  tooManyChanges: "That has been changed too many times to change again.",
};
/** The server refuses a command made more than 10 minutes ago, such as one that waited for Try again. */
const waitedTooLong = "That waited too long to save, so it didn't. Try it again.";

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

/** Made on this device (ADR 0003 §8). The server refuses an id whose time is more than 10 minutes from its own. */
function freshId<I extends ActivityId | IdeaId>(): I {
  return newId<I>(Date.now(), crypto.getRandomValues(new Uint8Array(10)));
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

  useEffect(() => {
    void api.ideas(circleId).then((answer) => setList(listFrom(answer)));
  }, [api, circleId]);

  // Signing out unmounts the tab: nothing more may be sent under whoever is signed in next.
  useEffect(() => {
    watcher.start();
    return () => watcher.stop();
  }, [watcher]);

  /** The list as the server has it, once nothing queued is left to show on top of it. */
  async function reload() {
    await watcher.idle();
    const before = edits.current;
    const answer = await api.ideas(circleId);
    if (edits.current !== before) return reload();
    setList(listFrom(answer));
  }

  const change = (update: (ideas: readonly IdeaShown[]) => readonly IdeaShown[]) => {
    edits.current++;
    setList((now) => (typeof now === "string" ? now : update(now)));
  };

  /** False as soon as the server refuses the command; the list then reloads as the server has it. */
  async function save(command: Command): Promise<boolean> {
    setProblem(undefined);
    const saved = await watcher.save(command);
    // `unchanged` comes only from a tick or untick on a page, never from an Idea command.
    if (saved.outcome !== "refused") return true;
    const stale = saved.reason === "invalid" && !withinClockWindow(command.id, Date.now());
    setProblem(stale ? waitedTooLong : refusals[saved.reason]);
    if (command.type === "captureIdea") change((ideas) => ideas.filter((idea) => idea.id !== command.ideaId));
    // A Delete that didn't happen has nothing for the Deleted row to take back.
    if (command.type === "deleteIdea") change((ideas) => ideas.map((idea) => (idea.deletedIn === command.id ? withoutDelete(idea) : idea)));
    void reload();
    return false;
  }

  return {
    list,
    failing,
    problem,
    tryAgain: watcher.tryAgain,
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
    deleteIdea(ideaId: IdeaId): { deleteId: ActivityId; saved: Promise<boolean> } {
      const deleteId = freshId<ActivityId>();
      change((ideas) => ideas.map((idea) => (idea.id === ideaId ? { ...idea, state: "deleted", deletedIn: deleteId } : idea)));
      return { deleteId, saved: save({ type: "deleteIdea", id: deleteId, circleId, ideaId }) };
    },
    /** Takes back the Delete `deleteId`, under a new command id; slice 1 only deletes unsorted Ideas. */
    undo(ideaId: IdeaId, deleteId: ActivityId) {
      change((ideas) => ideas.map((idea) => (idea.id === ideaId ? { ...idea, state: "unsorted" } : idea)));
      void save({ type: "takeBack", id: freshId(), circleId, activityId: deleteId });
    },
  };
}
