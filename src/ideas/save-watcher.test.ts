import { expect, test } from "vitest";
import type { ActAnswer } from "../backend";
import type { ActivityId, CircleId, Command, IdeaId } from "../domain";
import { saveWatcher } from "./save-watcher";

const command = (n: number): Command => ({
  type: "deleteIdea",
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

test("sends one command at a time, in order, so an Undo never overtakes its Delete", async () => {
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
