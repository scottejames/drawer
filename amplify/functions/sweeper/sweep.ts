// The nightly clean-up (MODEL §7): every Circle in turn, its plan from the domain core (sweeping.ts) written one
// erasure at a time. Nobody calls it, so nothing here is a person's: each write carries its own conditions instead.
import { erasuresFor, serverTime, type CircleId, type Erasure, type Stored } from "../../../src/domain";

/** The Lambda's timeout (resource.ts). */
export const timeoutSeconds = 300;
/** It starts nothing new after this long, leaving a minute for what's under way: the rest waits for the next night. */
export const budgetMs = (timeoutSeconds - 60) * 1000;
/** A Circle where someone keeps acting as the sweep writes is left till the next night after this many reads. */
const triesPerCircle = 3;

export interface SweepStore {
  /** Every Circle's id. */
  circles(): Promise<CircleId[]>;
  /** The Circle's actions, then its lines and Ideas (`erasuresFor` says why in that order). */
  read(circleId: CircleId): Promise<Stored>;
  /** Writes the erasure, in one or more turns; "conflict" if a condition failed, which writes nothing more. */
  erase(circleId: CircleId, erasure: Erasure): Promise<"written" | "conflict">;
}

/** What a run did, logged as counts only: never an id of a line, never words. */
interface Tally {
  /** Circles finished, or left after `triesPerCircle` conflicts (each also logged as failed). */
  circles: number;
  lines: number;
  actions: number;
  /** Pastes that lost a line and kept the rest. */
  unnamed: number;
  ideas: number;
  conflicts: number;
  /** Circles that couldn't be read or written: each is logged by id and skipped. */
  failed: number;
  /** It ran out of time and stopped between erasures. */
  stopped: boolean;
}

export async function sweep(store: SweepStore, clock: () => number, deadline: number): Promise<Tally> {
  const tally: Tally = { circles: 0, lines: 0, actions: 0, unnamed: 0, ideas: 0, conflicts: 0, failed: 0, stopped: false };
  let circleIds: CircleId[];
  try {
    circleIds = await store.circles();
  } catch (error) {
    console.error(`clean-up failed: could not list Circles (${nameOf(error)})`);
    return tally;
  }
  for (const circleId of circleIds) {
    try {
      if (clock() >= deadline || (await circle(circleId)) === "stopped") return { ...tally, stopped: true };
      tally.circles += 1;
    } catch (error) {
      tally.failed += 1;
      failed(circleId, nameOf(error));
    }
  }
  return tally;

  async function circle(circleId: CircleId): Promise<"done" | "stopped"> {
    for (let tries = 0; tries < triesPerCircle; tries += 1) {
      const plan = erasuresFor(await store.read(circleId), serverTime(clock()));
      const outcome = await eraseInTurn(circleId, plan);
      if (outcome !== "conflict") return outcome;
      tally.conflicts += 1;
    }
    failed(circleId, `still changing after ${triesPerCircle} tries`);
    return "done";
  }

  async function eraseInTurn(circleId: CircleId, plan: readonly Erasure[]): Promise<"done" | "stopped" | "conflict"> {
    for (const erasure of plan) {
      if (clock() >= deadline) return "stopped";
      if ((await store.erase(circleId, erasure)) === "conflict") return "conflict";
      tally.lines += erasure.line === undefined ? 0 : 1;
      tally.actions += erasure.actions.length;
      tally.unnamed += erasure.unname.length;
      tally.ideas += erasure.ideas.length;
    }
    return "done";
  }
}

/** Only the error's name: its message can name a stored key, the table or the role. */
function nameOf(error: unknown): string {
  return error instanceof Error ? error.name : "unknown error";
}

/**
 * One error line per Circle left undone, starting with the same words every time so a log alarm can match it. Only
 * the Circle's id and the error's name: an error's message can name a stored key.
 */
function failed(circleId: CircleId, why: string) {
  console.error(`clean-up failed for a Circle: ${circleId} (${why})`);
}
