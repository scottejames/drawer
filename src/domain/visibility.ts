import type { PersonId } from "./ids";
import type { CircleSnapshot, Idea } from "./records";

export type IdeasView = { outcome: "found"; ideas: readonly Idea[] } | { outcome: "refused"; reason: "notFound" };

/**
 * The Ideas a person sees in this Circle: only their own, in every state, newest first.
 * Someone who isn't a current Member gets notFound, the same as for a Circle that doesn't exist.
 */
export function visibleIdeas(_person: PersonId, _snapshot: CircleSnapshot): IdeasView {
  throw new Error("visibleIdeas: not implemented");
}
