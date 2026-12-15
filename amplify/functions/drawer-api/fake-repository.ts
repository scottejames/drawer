// Test data only: an in-memory Repository with the same write conditions as the table.
import type { Accepted, Activity, CircleId, CircleSnapshot, Idea, PersonId, ServerTime } from "../../../src/domain";
import type { Repository, Written } from "./api";

type Read = "member" | "circle" | "ideas" | "activity";

export interface FakeRepository extends Repository {
  /** What is stored now in this Circle. */
  stored(circleId: CircleId): CircleSnapshot;
  /** How many transactions were attempted, including ones that failed a condition. */
  writes: number;
  /** Every read of a Circle, in order, with how many records it asked for. */
  reads: [Read, number][];
  /** Runs once, just after the first read of Ideas or activity: another request landing between two reads. */
  afterFirstContentRead?: () => void;
  /** Runs once, just before the next write: another request landing between our load and our write. */
  beforeNextWrite?: () => void;
  /** Writes another request's transaction straight away. */
  land(accepted: Accepted): void;
  /** The person leaves the Circle straight away. */
  leave(circleId: CircleId, person: PersonId, at: ServerTime): void;
}

type Stored = CircleSnapshot & { ideas: Idea[]; activity: Activity[]; members: CircleSnapshot["members"][number][] };

export function fakeRepository(people: Record<string, PersonId>, circles: CircleSnapshot[]): FakeRepository {
  const store = new Map(circles.map((snapshot) => [snapshot.circle.id, structuredClone(snapshot) as Stored]));
  const storedIn = (circleId: CircleId): Stored => {
    const stored = store.get(circleId);
    if (stored === undefined) throw new Error("No such Circle in the fake repository");
    return stored;
  };
  const contentRead = <T>(read: Read, count: number, found: T): T => {
    fake.reads.push([read, count]);
    const racing = fake.afterFirstContentRead;
    fake.afterFirstContentRead = undefined;
    racing?.();
    return structuredClone(found);
  };

  const fake: FakeRepository = {
    writes: 0,
    reads: [],
    stored: (circleId) => structuredClone(storedIn(circleId)),
    land: (accepted) => {
      applied(storedIn(accepted.activity.circleId), accepted);
    },
    leave: (circleId, person, at) => {
      const stored = storedIn(circleId);
      stored.members = stored.members.map((m) => (m.personId === person ? { ...m, leftAt: at } : m));
    },
    personFor: async (sub) => people[sub],
    circlesOf: async (person) =>
      [...store.values()].filter((s) => s.members.some((m) => m.personId === person)).map((s) => s.circle.id),
    member: async (circleId, person) => {
      fake.reads.push(["member", 1]);
      return structuredClone(store.get(circleId)?.members.find((m) => m.personId === person));
    },
    circle: async (circleId) => {
      fake.reads.push(["circle", 1]);
      const stored = store.get(circleId);
      return stored && structuredClone({ circle: stored.circle, members: stored.members });
    },
    ideas: async (circleId, ids) =>
      contentRead(
        "ideas",
        ids === "all" ? -1 : ids.length,
        (store.get(circleId)?.ideas ?? []).filter((idea) => ids === "all" || ids.includes(idea.id)),
      ),
    activity: async (circleId, ids) =>
      contentRead("activity", ids.length, (store.get(circleId)?.activity ?? []).filter((a) => ids.includes(a.id))),
    write: async (accepted) => {
      fake.writes += 1;
      const racing = fake.beforeNextWrite;
      fake.beforeNextWrite = undefined;
      racing?.();
      return applied(storedIn(accepted.activity.circleId), accepted);
    },
  };
  return fake;
}

/** Applies every change and the activity, or nothing if any condition fails, as one transaction does. */
function applied({ ideas, activity, members }: Stored, accepted: Accepted): Written {
  const ideaWith = (id: Idea["id"]) => ideas.find((idea) => idea.id === id);
  const actor = members.find((m) => m.personId === accepted.activity.by);
  const holds = accepted.changes.every((change) =>
    change.kind === "createIdea" ? ideaWith(change.idea.id) === undefined : ideaWith(change.ideaId)?.state === change.before.state,
  );
  const stillMember = actor !== undefined && actor.leftAt === undefined;
  if (!holds || !stillMember || activity.some((done) => done.id === accepted.activity.id)) return "conflict";
  for (const change of accepted.changes) {
    if (change.kind === "createIdea") ideas.push(structuredClone(change.idea));
    else Object.assign(ideaWith(change.ideaId) ?? {}, change.after);
  }
  activity.push(structuredClone(accepted.activity));
  return "written";
}
