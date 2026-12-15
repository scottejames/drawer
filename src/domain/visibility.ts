import type { IdeaId, PersonId } from "./ids";
import type { CircleSnapshot, Idea } from "./records";

export type IdeasView = { outcome: "found"; ideas: readonly Idea[] } | { outcome: "refused"; reason: "notFound" };

/**
 * The Ideas a person sees in this Circle: only their own, in every state, newest first.
 * Someone who isn't a current Member gets notFound, the same as for a Circle that doesn't exist.
 */
export function visibleIdeas(person: PersonId, snapshot: Pick<CircleSnapshot, "members" | "ideas">): IdeasView {
  if (!isCurrentMember(person, snapshot)) return { outcome: "refused", reason: "notFound" };
  const own = snapshot.ideas.filter((idea) => idea.createdBy === person);
  return { outcome: "found", ideas: own.toSorted(newestFirst) };
}

/** The Ideas list's order. UUIDv7 ids sort by the time they were made, so the newest has the largest id. */
export function newestFirst(a: Pick<Idea, "id">, b: Pick<Idea, "id">): number {
  return a.id === b.id ? 0 : a.id < b.id ? 1 : -1;
}

/** A Member of this Circle who hasn't left. Checked before anything else is read or changed. */
export function isCurrentMember(person: PersonId, snapshot: Pick<CircleSnapshot, "members">): boolean {
  return snapshot.members.some((member) => member.personId === person && member.leftAt === undefined);
}

/** The Idea, if this person can see it: an Idea is visible only to its author, in every state. */
export function ideaSeenBy(person: PersonId, ideaId: IdeaId, snapshot: CircleSnapshot): Idea | undefined {
  return snapshot.ideas.find((idea) => idea.id === ideaId && idea.createdBy === person);
}
