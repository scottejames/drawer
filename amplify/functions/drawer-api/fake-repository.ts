// Test data only: an in-memory Repository with the same write conditions as the table.
// No test here exercises the membership condition (stillMember); it is tested on the real
// transaction in table.test.ts.
//
// Guesses about DynamoDB, each owed a live check on the sandbox (listed in the PR description,
// .sim-output/slice-2/server/report.md):
// - a condition `#done = :before` on a map holds when the stored map has the same values, whatever
//   order its keys are in (here: `sameFields`, which compares a mark's `by` and `at`);
// - REMOVE of a field the condition names, `list_append` onto `earlier`, and `size(#earlier)` and
//   `#earlier[n].#activityId` conditions behave as written here;
// - two transactions on one Project at once: one is cancelled (ConditionalCheckFailed, or
//   TransactionConflict), never both written;
// - a paste's transaction, up to 53 items (50 lines, the Project, the action and the Member check), is written
//   whole or not at all, as one transaction of any size here is, and well inside the function's 10 s (slice 2b).
import { applyAside, nameKey, sameFields, type Aside, secondsOf, type Accepted, type Activity, type Change, type CircleId, type CircleSnapshot, type Idea, type IdeaFields, type Invite, type InviteHash, type Line, type PersonId, type Project, type Reworded } from "../../../src/domain";
import type { Repository, Written } from "./api";

type Read = "member" | "circle" | "circleOnly" | "ideas" | "activity" | "projects" | "lines" | "activityOn" | "asides" | "invite" | "invitesFor" | "joinedWith" | "name";

export interface FakeRepository extends Repository {
  /** What is stored now in this Circle. */
  stored(circleId: CircleId): CircleSnapshot;
  /** How many transactions were attempted, including ones that failed a condition. */
  writes: number;
  /**
   * Every read of a Circle, in order, with how many records it asked for by id, or for an "all" read how many
   * it found: the work, not just the call, so a test sees when a hidden page costs more than a missing one.
   */
  reads: [Read, number][];
  /** Runs once, just after the first read of Ideas or activity: another request landing between two reads. */
  afterFirstContentRead?: () => void;
  /** Runs once, just before the next write: another request landing between our load and our write. */
  beforeNextWrite?: () => void;
  /** Writes another request's transaction straight away. */
  land(accepted: Accepted): void;
  /** Changes what's stored straight away, for what no command here does (a Member leaving). */
  meanwhile(circleId: CircleId, change: (stored: Stored) => void): void;
  /** The Invites still stored. */
  invites(): Invite[];
  /** The person each Cognito sub is, including people created by joining. */
  people(): Record<string, PersonId>;
}

type Stored = CircleSnapshot & { ideas: Idea[]; activity: Activity[]; members: CircleSnapshot["members"][number][]; projects: Project[]; lines: Line[]; asides?: Aside[] };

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
  const contentRead = <T>(read: Read, asked: readonly unknown[] | "all", found: T[]): T[] => {
    fake.reads.push([read, asked === "all" ? found.length : asked.length]);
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
    meanwhile: (circleId, change) => change(storedIn(circleId)),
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
        ids,
        (store.get(circleId)?.ideas ?? []).filter((idea) => ids === "all" || ids.includes(idea.id)),
      ),
    activity: async (circleId, ids) =>
      contentRead("activity", ids, (store.get(circleId)?.activity ?? []).filter((a) => ids.includes(a.id))),
    projects: async (circleId, ids) => contentRead("projects", ids, (store.get(circleId)?.projects ?? []).filter((project) => ids.includes(project.id))),
    projectList: async (circleId) => {
      const stored = store.get(circleId);
      return { projects: contentRead("projects", "all", stored?.projects ?? []), lines: structuredClone(stored?.lines ?? []) };
    },
    asides: async (circleId, person) => contentRead("asides", "all", (store.get(circleId)?.asides ?? []).filter((aside) => aside.personId === person)),
    // As table.ts conditions it: only while its person is still a Member.
    writeAside: async (decision) => {
      fake.writes += 1;
      const racing = fake.beforeNextWrite;
      fake.beforeNextWrite = undefined;
      racing?.();
      const stored = storedIn(decision.aside.circleId);
      if (!stored.members.some((member) => member.personId === decision.aside.personId && member.leftAt === undefined)) return "conflict";
      stored.asides = [...(applyAside(stored, decision).asides ?? [])];
      return "written";
    },
    lines: async (circleId, projectId, ids) =>
      contentRead(
        "lines",
        ids,
        (store.get(circleId)?.lines ?? []).filter((line) => line.projectId === projectId && (ids === "all" || ids.includes(line.id))),
      ),
    // As the table's conditions.
    nameLink: async (by, { circleId, projectId, id, link }, change) => {
      const stored = storedIn(circleId);
      const member = stored.members.some((each) => each.personId === by && each.leftAt === undefined);
      const project = stored.projects.find((each) => each.id === projectId);
      const line = stored.lines.find((each) => each.id === id && each.projectId === projectId);
      const live = project !== undefined && project.archived === undefined && project.removedAt === undefined;
      if (member && live && line?.link !== undefined && line.removedAt === undefined && line.link.url === link?.url && line.words === "" && line.link.title === undefined) Object.assign(line.link, change);
    },
    activityOn: async (circleId, projectId) =>
      contentRead("activityOn", "all", (store.get(circleId)?.activity ?? []).filter((action) => "projectId" in action && action.projectId === projectId)),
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
function applied(circle: Stored, accepted: Accepted, invites: Map<InviteHash, Invite>): Written {
  const { activity, members } = circle;
  const actor = members.find((m) => m.personId === accepted.activity.by);
  const stillMember = actor !== undefined && actor.leftAt === undefined;
  const holds = accepted.changes.every((change) => holdsFor(circle, change, invites));
  if (!holds || !stillMember || activity.some((done) => done.id === accepted.activity.id)) return "conflict";
  for (const change of accepted.changes) write(circle, change, accepted.activity, invites);
  activity.push(structuredClone(accepted.activity));
  return "written";
}

const lineOf = ({ lines }: Stored, change: { projectId: Project["id"]; lineId: Line["id"] }) =>
  lines.find((line) => line.projectId === change.projectId && line.id === change.lineId);

/** As table.ts conditions each change. */
function holdsFor(circle: Stored, change: Change, invites: Map<InviteHash, Invite>): boolean {
  switch (change.kind) {
    case "createIdea":
      return !circle.ideas.some((idea) => idea.id === change.idea.id);
    case "createInvite":
      return !invites.has(change.invite.tokenHash);
    case "createProject":
      return !circle.projects.some((project) => project.id === change.project.id);
    case "createLine":
      return lineOf(circle, { projectId: change.line.projectId, lineId: change.line.id }) === undefined;
    case "updateIdea": {
      const idea = circle.ideas.find((one) => one.id === change.ideaId);
      // Every field named in before or after still equals before (absent means absent).
      return idea !== undefined && sameFields<IdeaFields>(idea, change.after, change.before);
    }
    case "updateProject": {
      const project = circle.projects.find((one) => one.id === change.projectId);
      return project !== undefined && project.lastActivity === change.lastActivityWas && sameFields(project, change.after, change.before) && earlierHolds(project, change.reworded);
    }
    case "updateLine": {
      const line = lineOf(circle, change);
      return line !== undefined && sameFields(line, change.after, change.before) && earlierHolds(line, change.reworded);
    }
  }
}

/** `size(#earlier) = :earlierLength`, and `#earlier[n-1].#activityId = :lastChange` when there is one. */
function earlierHolds(record: Project | Line, reworded: Reworded | undefined): boolean {
  if (reworded === undefined) return true;
  const { earlierLength, lastChange } = reworded;
  return record.earlier.length === earlierLength && (lastChange === undefined || record.earlier[earlierLength - 1]?.activityId === lastChange);
}

function write(circle: Stored, change: Change, activity: Activity, invites: Map<InviteHash, Invite>) {
  const update = (record: object, before: object, after: object) => {
    for (const name of Object.keys({ ...before, ...after })) {
      const value = (after as Record<string, unknown>)[name];
      if (value === undefined) delete (record as Record<string, unknown>)[name];
      else Object.assign(record, { [name]: structuredClone(value) });
    }
  };
  const reword = (record: Project | Line, field: "words" | "title", reworded: Reworded | undefined) => {
    if (reworded === undefined) return;
    Object.assign(record, { [field]: reworded.words, earlier: [...record.earlier, structuredClone(reworded.replaced)] });
    // As table.ts: a line's date as typed and Waiting on name are set with its words, or removed.
    if (field === "words") update(record, { dateText: "", waitOn: "" }, { dateText: reworded.dateText, waitOn: reworded.waitOn });
  };
  switch (change.kind) {
    case "createIdea":
      return circle.ideas.push(structuredClone(change.idea));
    case "createInvite":
      return invites.set(change.invite.tokenHash, structuredClone(change.invite));
    case "createProject":
      return circle.projects.push(structuredClone(change.project));
    case "createLine":
      return circle.lines.push(structuredClone(change.line));
    case "updateIdea": {
      const idea = circle.ideas.find((one) => one.id === change.ideaId);
      return idea && update(idea, change.before, change.after);
    }
    case "updateProject": {
      const project = circle.projects.find((one) => one.id === change.projectId);
      if (project === undefined) return;
      update(project, change.before, change.after);
      reword(project, "title", change.reworded);
      return Object.assign(project, { lastActivity: activity.id, lastActivityAt: activity.at });
    }
    case "updateLine": {
      const line = lineOf(circle, change);
      if (line === undefined) return;
      update(line, change.before, change.after);
      return reword(line, "words", change.reworded);
    }
  }
}
