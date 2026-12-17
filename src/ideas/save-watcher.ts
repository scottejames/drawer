import type { ActAnswer, DrawerApi } from "../backend";
import type { Command } from "../domain";

export type Saved = Exclude<ActAnswer, { outcome: "failed" }>;

/** Longer than any answer seen on the real table (0.4 s a write; 3.6 s for 10 in a row), so only a dead signal waits this long. */
const sendLimitMs = 10_000;

/**
 * The answer to one send, or `failed`: offline (nothing is sent), a send that throws, or no answer in time. Live,
 * offline, the API gave no answer the app could see for 40 s and more (household check, 16 Dec), so the queue stuck
 * with no "Not saved yet". A send that answers after its time changes nothing: Try again sends it again under the
 * same id, which the server answers as the first time.
 */
async function answerTo(api: Pick<DrawerApi, "act">, command: Command): Promise<ActAnswer> {
  if (!navigator.onLine) return { outcome: "failed" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<ActAnswer>((settle) => (timer = setTimeout(() => settle({ outcome: "failed" }), sendLimitMs)));
  try {
    return await Promise.race([api.act(command), late]);
  } catch (error) {
    console.error(error);
    return { outcome: "failed" };
  } finally {
    clearTimeout(timer);
  }
}

/** `failing`: a send failed and waits for Try again. `unsaved`: something hasn't been answered yet. */
export interface WatcherState {
  failing: boolean;
  unsaved: boolean;
}

export interface SaveWatcher {
  /** Settles when the server has answered; until then a failed send waits for tryAgain. */
  save(command: Command): Promise<Saved>;
  /** Resends the command that failed, under the same id, so a write that did land isn't made twice. */
  tryAgain(): void;
  /** Settles once every command so far has been answered. */
  idle(): Promise<void>;
  /** Sends nothing more (the screen has gone, perhaps because the person signed out) until start. */
  stop(): void;
  start(): void;
}

/**
 * Every save goes through here (ENGINEERING §5). Commands go one at a time, in the order they were
 * made, so an Undo never reaches the server before its Archive. A failure stops the queue and is
 * surfaced through `onState` until the person taps Try again, or the phone comes back online or back to the app:
 * then it's sent again by itself, under the same id, as a load is (household check, 16 Dec: Jo, scrolled down the
 * page, never saw Try again, and her chase and the line she added next were never saved).
 */
export function saveWatcher(api: Pick<DrawerApi, "act">, onState: (state: WatcherState) => void): SaveWatcher {
  const queue: { command: Command; settle: (saved: Saved) => void }[] = [];
  let idleWaiters: (() => void)[] = [];
  let sending = false;
  let failing = false;
  let stopped = false;

  function report() {
    // Once stopped, the screen that listened has gone: an answer still in flight tells nobody.
    if (!stopped) onState({ failing, unsaved: queue.length > 0 });
    if (queue.length > 0) return;
    idleWaiters.forEach((settle) => settle());
    idleWaiters = [];
  }

  async function sendQueued() {
    if (sending || failing || stopped) return;
    sending = true;
    for (;;) {
      const next = queue[0];
      if (next === undefined || stopped) break;
      const answer = await answerTo(api, next.command);
      if (answer.outcome === "failed") {
        failing = true;
        break;
      }
      queue.shift();
      next.settle(answer);
      report();
    }
    sending = false;
    report();
  }

  const tryAgain = () => {
    failing = false;
    report();
    void sendQueued();
  };
  const back = () => failing && document.visibilityState === "visible" && tryAgain();

  return {
    save: (command) =>
      new Promise((settle) => {
        queue.push({ command, settle });
        report();
        void sendQueued();
      }),
    tryAgain,
    idle: () => (queue.length === 0 ? Promise.resolve() : new Promise((settle) => idleWaiters.push(settle))),
    stop: () => {
      stopped = true;
      removeEventListener("online", back);
      removeEventListener("focus", back);
      document.removeEventListener("visibilitychange", back);
    },
    start: () => {
      stopped = false;
      addEventListener("online", back);
      addEventListener("focus", back);
      document.addEventListener("visibilitychange", back);
      void sendQueued();
    },
  };
}
