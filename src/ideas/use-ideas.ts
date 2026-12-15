import { useEffect, useState } from "react";
import type { DrawerApi, IdeaShown } from "../backend";
import { newId, newestFirst, serverTime, type ActivityId, type CircleId, type Command, type IdeaId, type Reason } from "../domain";
import { saveWatcher } from "./save-watcher";

/** The list once loaded; until then, why it isn't. */
export type IdeasList = readonly IdeaShown[] | "loading" | "failed" | "notMember";

const refusals: Record<Reason, string> = {
  invalid: "That didn't save. Check your phone's date and time are right, then try again.",
  changedSince: "This has changed since, so nothing was changed.",
  notFound: "That isn't in the Drawer any more.",
};

function listFrom(answer: Awaited<ReturnType<DrawerApi["ideas"]>>): IdeasList {
  if (answer.outcome === "refused") return "notMember";
  // Only unsorted Ideas are listed; Later and Deleted have no rows in slice 1.
  return answer.outcome === "found" ? answer.ideas.filter((idea) => idea.state === "unsorted") : "failed";
}

/** Made on this device (ADR 0003 §8). The server refuses an id whose time is more than 10 minutes from its own. */
function freshId<I extends ActivityId | IdeaId>(): I {
  return newId<I>(Date.now(), crypto.getRandomValues(new Uint8Array(10)));
}

/**
 * Your Ideas in one Circle. Each change shows at once and is saved through the save-watcher
 * (ENGINEERING §4, §5); if the server refuses it, the list is reloaded as the server has it.
 */
export function useIdeas(api: DrawerApi, circleId: CircleId) {
  const [list, setList] = useState<IdeasList>("loading");
  const [failing, setFailing] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [watcher] = useState(() => saveWatcher(api, setFailing));

  useEffect(() => {
    void api.ideas(circleId).then((answer) => setList(listFrom(answer)));
  }, [api, circleId]);

  const load = async () => setList(listFrom(await api.ideas(circleId)));

  const change = (update: (ideas: readonly IdeaShown[]) => readonly IdeaShown[]) =>
    setList((now) => (typeof now === "string" ? now : update(now)));

  /** False if the server refused the command. */
  async function save(command: Command): Promise<boolean> {
    setProblem(undefined);
    const saved = await watcher.save(command);
    if (saved.outcome === "accepted") return true;
    setProblem(refusals[saved.reason]);
    await load();
    return false;
  }

  return {
    list,
    failing,
    problem,
    tryAgain: watcher.tryAgain,
    reload: () => {
      setList("loading");
      void load();
    },
    /** Resolves false if refused, so the words can go back in the box. */
    capture(text: string): Promise<boolean> {
      const ideaId = freshId<IdeaId>();
      change((ideas) => [{ id: ideaId, text, state: "unsorted", createdAt: serverTime(Date.now()) }, ...ideas]);
      return save({ type: "captureIdea", id: freshId(), circleId, ideaId, text });
    },
    /** Returns the Delete's id, which Undo names. */
    remove(idea: IdeaShown): ActivityId {
      const id = freshId<ActivityId>();
      change((ideas) => ideas.filter((shown) => shown.id !== idea.id));
      void save({ type: "deleteIdea", id, circleId, ideaId: idea.id });
      return id;
    },
    undo(idea: IdeaShown, deleteId: ActivityId) {
      change((ideas) => [idea, ...ideas].toSorted(newestFirst));
      void save({ type: "takeBack", id: freshId(), circleId, activityId: deleteId });
    },
  };
}
