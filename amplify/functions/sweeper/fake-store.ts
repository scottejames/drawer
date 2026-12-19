// Test data only: the clean-up's store over the in-memory repository, with the same conditions as store.ts.
//
// Guesses about DynamoDB, each owed a live check on the sandbox (listed in the PR description):
// - a condition `#dropped.#at = :dropped` on a nested map field holds while the stored mark has that time;
// - `REMOVE #lineIds[1]` takes the item out of the list, and `#lineIds[1] = :line` reads it first;
// - a Delete with no condition, of an item already gone, succeeds inside a transaction;
// - an erasure of over 100 items goes in turns (store.ts); here each is written whole, as one turn of any size.
import type { CircleId, Erasure, Stored } from "../../../src/domain";
import type { FakeRepository } from "../drawer-api/fake-repository";
import type { SweepStore } from "./sweep";

export interface FakeSweepStore extends SweepStore {
  /** Runs once, just before the next erase: someone acting between the sweep's read and its write. */
  beforeNextErase?: () => Promise<void>;
}

export function fakeSweepStore(repository: FakeRepository, circleIds: readonly CircleId[]): FakeSweepStore {
  const store: FakeSweepStore = {
    circles: async () => [...circleIds],
    read: async (circleId): Promise<Stored> => {
      const { activity, lines, ideas } = repository.stored(circleId);
      return { activity, lines, ideas };
    },
    erase: async (circleId, erasure) => {
      const racing = store.beforeNextErase;
      store.beforeNextErase = undefined;
      await racing?.();
      if (!holds(repository.stored(circleId), erasure)) return "conflict";
      repository.meanwhile(circleId, (stored) => {
        const { line, unname, ideas, actions } = erasure;
        if (line !== undefined) stored.lines = stored.lines.filter((each) => each.id !== line.lineId || each.projectId !== line.projectId);
        stored.activity = stored.activity.map((action) => {
          const out = unname.find((each) => each.activityId === action.id);
          if (out === undefined || !("lineIds" in action)) return action;
          return { ...action, lineIds: (action.lineIds ?? []).toSpliced(out.index, 1), ...(action.moved && { moved: action.moved.toSpliced(out.index, 1) }) };
        });
        stored.ideas = stored.ideas.filter((idea) => !ideas.includes(idea.id));
        stored.activity = stored.activity.filter((action) => !actions.includes(action.id));
      });
      return "written";
    },
  };
  return store;
}

/** store.ts's conditions: the line still there with the marks it was read with; each paste still naming it there; each Idea gone or still hidden. */
function holds(stored: Stored, { line, unname, ideas }: Erasure): boolean {
  const found = line && stored.lines.find((each) => each.id === line.lineId && each.projectId === line.projectId);
  const marked = line === undefined || (found !== undefined && (["dropped", "ended"] as const).every((mark) => line[mark] === undefined || found[mark]?.at === line[mark].at));
  const named = unname.every(({ activityId, lineId, index }) => {
    const action = stored.activity.find((each) => each.id === activityId);
    return action !== undefined && "lineIds" in action && action.lineIds?.[index] === lineId;
  });
  const hidden = ideas.every((id) => {
    const state = stored.ideas.find((idea) => idea.id === id)?.state;
    return state === undefined || state === "added";
  });
  return marked && named && hidden;
}
