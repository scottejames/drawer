import { expect, test, vi } from "vitest";
import type { ActAnswer } from "../backend";
import type { ActivityId, CircleId, Command, IdeaId } from "../domain";
import { saveWatcher } from "./save-watcher";

const command = (n: number): Command => ({
  type: "archiveIdea",
  id: `0193c5a0-0000-7000-8000-00000000000${n}` as ActivityId,
  circleId: "0193c5a0-0000-7000-8000-000000000000" as CircleId,
  ideaId: "0193c5a0-0000-7000-8000-0000000000aa" as IdeaId,
});

/** An API whose answers are given one at a time by the test, recording what was sent. */
function scriptedApi() {
  const sent: Command[] = [];
  const waiting: ((answer: ActAnswer) => void)[] = [];
  return {
    sent,
    act: (sentCommand: Command) =>
      new Promise<ActAnswer>((resolve) => {
        sent.push(sentCommand);
        waiting.push(resolve);
      }),
    answer: async (answer: ActAnswer) => {
      waiting.shift()?.(answer);
      await new Promise((resolve) => setTimeout(resolve));
    },
  };
}

test("sends one command at a time, in order, so an Undo never overtakes its Archive", async () => {
  const api = scriptedApi();
  const watcher = saveWatcher(api, () => {});

  const first = watcher.save(command(1));
  const second = watcher.save(command(2));
  await Promise.resolve();
  expect(api.sent).toEqual([command(1)]);

  await api.answer({ outcome: "accepted" });
  expect(api.sent).toEqual([command(1), command(2)]);
  await api.answer({ outcome: "refused", reason: "changedSince" });

  await expect(first).resolves.toEqual({ outcome: "accepted" });
  await expect(second).resolves.toEqual({ outcome: "refused", reason: "changedSince" });
});

test("a failure stops the queue and says so; Try again resends the same command, then the rest", async () => {
  const api = scriptedApi();
  const failing: boolean[] = [];
  const watcher = saveWatcher(api, (now) => failing.push(now.failing));
  let firstSettled = false;
  void watcher.save(command(1)).then(() => (firstSettled = true));
  void watcher.save(command(2));
  await Promise.resolve();

  await api.answer({ outcome: "failed" });
  expect(failing.at(-1)).toBe(true);
  expect(api.sent).toEqual([command(1)]);
  expect(firstSettled).toBe(false);

  watcher.tryAgain();
  await Promise.resolve();
  expect(failing.at(-1)).toBe(false);
  expect(api.sent).toEqual([command(1), command(1)]);
  await api.answer({ outcome: "accepted" });
  expect(firstSettled).toBe(true);
  expect(api.sent).toEqual([command(1), command(1), command(2)]);
});

test("says whether anything is unsaved, and idle settles once everything has been answered", async () => {
  const api = scriptedApi();
  const unsaved: boolean[] = [];
  const watcher = saveWatcher(api, (now) => unsaved.push(now.unsaved));
  let idle = false;

  void watcher.save(command(1));
  void watcher.idle().then(() => (idle = true));
  await Promise.resolve();
  expect(unsaved.at(-1)).toBe(true);

  await api.answer({ outcome: "accepted" });
  expect(unsaved.at(-1)).toBe(false);
  expect(idle).toBe(true);
});

test("once stopped, nothing more is sent until started again", async () => {
  const api = scriptedApi();
  const watcher = saveWatcher(api, () => {});
  void watcher.save(command(1));
  void watcher.save(command(2));
  await Promise.resolve();

  watcher.stop();
  await api.answer({ outcome: "accepted" });
  expect(api.sent).toEqual([command(1)]);

  watcher.start();
  await Promise.resolve();
  expect(api.sent).toEqual([command(1), command(2)]);
});

test("once stopped, an answer still in flight reports nothing, so the next person isn't told of unsaved changes", async () => {
  const api = scriptedApi();
  const unsaved: boolean[] = [];
  const watcher = saveWatcher(api, (now) => unsaved.push(now.unsaved));
  void watcher.save(command(1));
  void watcher.save(command(2));
  await Promise.resolve();
  const reportsBeforeStop = unsaved.length;

  watcher.stop();
  await api.answer({ outcome: "accepted" });

  expect(unsaved).toHaveLength(reportsBeforeStop);
});

// Household live check, 16 Dec: offline, a captured Idea showed no "Not saved yet", the queue stuck for good, and
// later Ideas were never sent, so a reload lost them all.
test("a send that throws is a failed send: Not saved yet, and Try again sends it and everything after", async () => {
  const sent: Command[] = [];
  let down = true;
  const api = {
    act: async (sentCommand: Command): Promise<ActAnswer> => {
      sent.push(sentCommand);
      if (down) throw new Error("GraphQLError: Network error");
      return { outcome: "accepted" };
    },
  };
  const states: boolean[] = [];
  const watcher = saveWatcher(api, (state) => states.push(state.failing));

  const first = watcher.save(command(1));
  const second = watcher.save(command(2));
  await vi.waitFor(() => expect(states.at(-1)).toBe(true));
  down = false;
  watcher.tryAgain();

  expect(await first).toEqual({ outcome: "accepted" });
  expect(await second).toEqual({ outcome: "accepted" });
  expect(sent).toEqual([command(1), command(1), command(2)]);
});

test("a send with no answer in 10 seconds is a failed send, and the queue moves on after Try again", async () => {
  vi.useFakeTimers();
  try {
    const api = scriptedApi();
    const states: boolean[] = [];
    const watcher = saveWatcher(api, (state) => states.push(state.failing));
    const first = watcher.save(command(1));

    await vi.advanceTimersByTimeAsync(9_999);
    expect(states.at(-1)).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(states.at(-1)).toBe(true);

    watcher.tryAgain();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.sent).toEqual([command(1), command(1)]);
    // The second send is answered; the first, late, changes nothing.
    void api.answer({ outcome: "accepted" });
    void api.answer({ outcome: "accepted" });
    await vi.advanceTimersByTimeAsync(1);
    expect(await first).toEqual({ outcome: "accepted" });
  } finally {
    vi.useRealTimers();
  }
});

test("with the phone offline, nothing is sent: Not saved yet at once", async () => {
  const api = scriptedApi();
  const states: boolean[] = [];
  const watcher = saveWatcher(api, (state) => states.push(state.failing));
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);

  void watcher.save(command(1));
  await vi.waitFor(() => expect(states.at(-1)).toBe(true));
  expect(api.sent).toEqual([]);
  online.mockRestore();
});

test("back online, or back to the app, a failed save is sent again by itself, under the same id, and the queue goes on (household check, 16 Dec)", async () => {
  const api = scriptedApi();
  const states: boolean[] = [];
  const watcher = saveWatcher(api, (state) => states.push(state.failing));
  watcher.start();
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const chase = watcher.save(command(1));
  const added = watcher.save(command(2));
  await vi.waitFor(() => expect(states.at(-1)).toBe(true));
  expect(api.sent).toEqual([]);

  online.mockReturnValue(true);
  dispatchEvent(new Event("online"));
  await vi.waitFor(() => expect(api.sent).toEqual([command(1)]));
  expect(states.at(-1)).toBe(false);
  void api.answer({ outcome: "accepted" });
  await vi.waitFor(() => expect(api.sent).toEqual([command(1), command(2)]));
  void api.answer({ outcome: "accepted" });
  expect(await chase).toEqual({ outcome: "accepted" });
  expect(await added).toEqual({ outcome: "accepted" });
  online.mockRestore();
});
