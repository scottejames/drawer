// Test data only: the fictional family in Home. Imported by tests, never by the app.
import type { ActivityId, CircleId, IdeaId, PersonId, ServerTime } from "./ids";
import type { Activity, Circle, CircleSnapshot, Idea, IdeaState, Member } from "./records";

/** 10:00 on Tue 15 Dec 2026, UTC: the server's "now" in every test. */
export const nowMs = Date.UTC(2026, 11, 15, 10, 0, 0);
export const now = serverTime(nowMs);
export const minutes = 60_000;

export function serverTime(ms: number): ServerTime {
  return new Date(ms).toISOString() as ServerTime;
}

/** A UUIDv7 whose time is `ms`, made unique by `n`. */
export function uuidv7At<I extends string>(ms: number, n: number): I {
  const time = ms.toString(16).padStart(12, "0");
  const tail = n.toString(16).padStart(12, "0");
  return `${time.slice(0, 8)}-${time.slice(8)}-7000-8000-${tail}` as I;
}

export const commandId = (n: number, ms = nowMs): ActivityId => uuidv7At<ActivityId>(ms, n);
export const ideaId = (n: number, ms = nowMs - 60 * minutes): IdeaId => uuidv7At<IdeaId>(ms, 1000 + n);
export const personId = (n: number): PersonId => uuidv7At<PersonId>(Date.UTC(2026, 0, 1), n);

export const home: Circle = {
  id: uuidv7At<CircleId>(Date.UTC(2026, 0, 1), 0),
  name: "Home",
  timeZone: "Europe/London",
};

function member(name: string, n: number, leftAt?: ServerTime): Member {
  const joined = { circleId: home.id, personId: personId(n), name };
  return leftAt === undefined ? joined : { ...joined, leftAt };
}

export const sam = member("Sam", 1);
export const jo = member("Jo", 2);
/** Izzy was a Member and left yesterday. */
export const izzy = member("Izzy", 3, serverTime(nowMs - 24 * 60 * minutes));
/** Kit has never been a Member of Home. */
export const kit = personId(4);

export function ideaBy(author: Member, n: number, state: IdeaState = "unsorted"): Idea {
  return {
    id: ideaId(n),
    circleId: home.id,
    createdBy: author.personId,
    createdAt: serverTime(nowMs - 60 * minutes),
    text: `${author.name}'s idea ${n}`,
    state,
  };
}

export function homeWith(records: { ideas?: Idea[]; activity?: Activity[] } = {}): CircleSnapshot {
  return {
    circle: home,
    members: [sam, jo, izzy],
    ideas: records.ideas ?? [],
    activity: records.activity ?? [],
  };
}

const earlier = nowMs - 30 * minutes;

/** The activity of capturing `idea`, half an hour ago. */
export function captureOf(idea: Idea, n: number): Activity {
  return {
    id: commandId(n, earlier),
    circleId: home.id,
    by: idea.createdBy,
    at: serverTime(earlier),
    verb: "idea.captured",
    ideaId: idea.id,
    after: { state: "unsorted" },
  };
}

/** The activity of its author deleting `idea` from state `before`, half an hour ago. */
export function deleteOf(idea: Idea, before: IdeaState, n: number): Activity {
  return {
    id: commandId(n, earlier),
    circleId: home.id,
    by: idea.createdBy,
    at: serverTime(earlier),
    verb: "idea.deleted",
    ideaId: idea.id,
    before: { state: before },
    after: { state: "deleted" },
  };
}
