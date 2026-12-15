import type { ActAnswer, DrawerApi } from "../backend";
import type { Command } from "../domain";

export type Saved = Exclude<ActAnswer, { outcome: "failed" }>;

export interface SaveWatcher {
  /** Settles when the server has answered; until then a failed send waits for tryAgain. */
  save(command: Command): Promise<Saved>;
  /** Resends the command that failed, under the same id, so a write that did land isn't made twice. */
  tryAgain(): void;
}

/**
 * Every save goes through here (ENGINEERING §5). Commands go one at a time, in the order they were
 * made, so an Undo never reaches the server before its Delete. A failure stops the queue and is
 * surfaced through `onFailing` until the person taps Try again; nothing is retried behind their back.
 */
export function saveWatcher(api: Pick<DrawerApi, "act">, onFailing: (failing: boolean) => void): SaveWatcher {
  const queue: { command: Command; settle: (saved: Saved) => void }[] = [];
  let sending = false;
  let failing = false;

  async function sendQueued() {
    if (sending || failing) return;
    sending = true;
    for (let next = queue[0]; next !== undefined; next = queue[0]) {
      const answer = await api.act(next.command);
      if (answer.outcome === "failed") {
        failing = true;
        onFailing(true);
        break;
      }
      queue.shift();
      next.settle(answer);
    }
    sending = false;
  }

  return {
    save: (command) =>
      new Promise((settle) => {
        queue.push({ command, settle });
        void sendQueued();
      }),
    tryAgain: () => {
      failing = false;
      onFailing(false);
      void sendQueued();
    },
  };
}
