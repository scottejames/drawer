// Test data only: an in-memory Repository with the same write conditions as the table.
// No test here exercises the membership condition (stillMember); it is tested on the real
// transaction in table.test.ts.
import { nameKey, secondsOf, type Accepted, type Activity, type Change, type CircleId, type CircleSnapshot, type Idea, type IdeaFields, type Invite, type InviteHash, type PersonId } from "../../../src/domain";
import type { Repository, Written } from "./api";

type Read = "member" | "circle" | "circleOnly" | "ideas" | "activity" | "invite" | "invitesFor" | "joinedWith" | "name";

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
  /** The Invites still stored. */
  invites(): Invite[];
  /** The person each Cognito sub is, including people created by joining. */
  people(): Record<string, PersonId>;
}

type Stored = CircleSnapshot & { ideas: Idea[]; activity: Activity[]; members: CircleSnapshot["members"][number][] };

export function fakeRepository(
  startPeople: Record<string, PersonId>,
  circles: CircleSnapshot[],
  startInvites: Invite[] = [],
): FakeRepository {
  const store = new Map(circles.map((snapshot) => [snapshot.circle.id, structuredClone(snapshot) as Stored]));
  const people = { ...startPeople };
  const invites = new Map(startInvites.map((invite) => [invite.tokenHash, structuredClone(invite)]));
  /** Membership items written by joining, with the invite each used. */
  const joins: { person: PersonId; circleId: CircleId; invite: InviteHash }[] = [];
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
      applied(storedIn(accepted.activity.circleId), accepted, invites);
    },
    invites: () => structuredClone([...invites.values()]),
    people: () => ({ ...people }),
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
    circleOnly: async (circleId) => {
      fake.reads.push(["circleOnly", 1]);
      return structuredClone(store.get(circleId)?.circle);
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
      return applied(storedIn(accepted.activity.circleId), accepted, invites);
    },
    invite: async (tokenHash) => {
      fake.reads.push(["invite", 1]);
      return structuredClone(invites.get(tokenHash));
    },
    // Counted as one read; the table does one Query and a Get per lookup item. Both depend only on the
    // caller's own email, never on the Circle a request names, which is what the "same reads" tests rely on.
    invitesFor: async (email) => {
      fake.reads.push(["invitesFor", 1]);
      return structuredClone([...invites.values()].filter((invite) => invite.email === email));
    },
    joinedWith: async (person, tokenHash) => {
      fake.reads.push(["joinedWith", 1]);
      return joins.find((join) => join.person === person && join.invite === tokenHash)?.circleId;
    },
    nameTaken: async (circleId, name) => {
      fake.reads.push(["name", 1]);
      return (store.get(circleId)?.members ?? []).some((m) => sameName(m.name, name));
    },
    // As table.ts conditions it: the invite is still there and unexpired, the name, Member and
    // activity are new, and so are the Person and its sign-in lookup if this join creates them.
    join: async ({ invite, member, newPerson, activity }, cognitoSub) => {
      fake.writes += 1;
      const racing = fake.beforeNextWrite;
      fake.beforeNextWrite = undefined;
      racing?.();
      const circle = storedIn(member.circleId);
      const stored = invites.get(invite.tokenHash);
      const holds =
        stored !== undefined &&
        stored.expiresAt > secondsOf(activity.at) &&
        stored.circleId === invite.circleId &&
        stored.email === invite.email &&
        !circle.members.some((m) => sameName(m.name, member.name) || m.personId === member.personId) &&
        !circle.activity.some((done) => done.id === activity.id) &&
        (!newPerson || (people[cognitoSub] === undefined && !Object.values(people).includes(member.personId)));
      if (!holds) return "conflict";
      invites.delete(invite.tokenHash);
      if (newPerson) people[cognitoSub] = member.personId;
      circle.members.push(structuredClone(member));
      joins.push({ person: member.personId, circleId: member.circleId, invite: invite.tokenHash });
      circle.activity.push(structuredClone(activity));
      return "written";
    },
  };
  return fake;
}

const sameName = (a: string, b: string) => nameKey(a) === nameKey(b);

/** Applies every change and the activity, or nothing if any condition fails, as one transaction does. */
function applied({ ideas, activity, members }: Stored, accepted: Accepted, invites: Map<InviteHash, Invite>): Written {
  const ideaWith = (id: Idea["id"]) => ideas.find((idea) => idea.id === id);
  const actor = members.find((m) => m.personId === accepted.activity.by);
  // As table.ts conditions it: every field named in before or after still equals before (absent means absent).
  const fieldsOf = (change: Extract<Change, { kind: "updateIdea" }>) =>
    Object.keys({ ...change.after, ...change.before }) as (keyof IdeaFields)[];
  const holds = accepted.changes.every((change) => {
    if (change.kind === "createIdea") return ideaWith(change.idea.id) === undefined;
    if (change.kind === "createInvite") return !invites.has(change.invite.tokenHash);
    if (change.kind !== "updateIdea") throw new Error("Projects are written from slice 2 PR 2: command.ts doesn't accept page commands yet");
    const idea = ideaWith(change.ideaId);
    return idea !== undefined && fieldsOf(change).every((name) => idea[name] === change.before[name]);
  });
  const stillMember = actor !== undefined && actor.leftAt === undefined;
  if (!holds || !stillMember || activity.some((done) => done.id === accepted.activity.id)) return "conflict";
  for (const change of accepted.changes) {
    if (change.kind === "createIdea") ideas.push(structuredClone(change.idea));
    else if (change.kind === "createInvite") invites.set(change.invite.tokenHash, structuredClone(change.invite));
    else if (change.kind === "updateIdea") {
      const idea = ideaWith(change.ideaId);
      for (const name of fieldsOf(change)) {
        if (idea === undefined) continue;
        if (change.after[name] === undefined) delete idea[name];
        else Object.assign(idea, { [name]: change.after[name] });
      }
    }
  }
  activity.push(structuredClone(accepted.activity));
  return "written";
}
