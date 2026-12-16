import { newId, type ActivityId, type IdeaId, type LineId, type PersonId, type ProjectId } from "./domain";

/** Made on this device (ADR 0003 §8). The server refuses an id whose time is more than 10 minutes from its own. */
export function freshId<I extends ActivityId | IdeaId | ProjectId | LineId | PersonId>(): I {
  return newId<I>(Date.now(), crypto.getRandomValues(new Uint8Array(10)));
}
