// Test data only: the fictional family in Home. Imported by tests, never by the app.
import { serverTime, type ActivityId, type CircleId, type IdeaId, type InviteHash, type LineId, type PersonId, type ProjectId, type ServerTime } from "./ids";
import { positionBetween, type Position } from "./position";
import type { Circle, CircleSnapshot, IdeaActivity, Idea, IdeaState, Invite, Line, Member, Project } from "./records";

/** 10:00 on Tue 15 Dec 2026, UTC: the server's "now" in every test. */
export const nowMs = Date.UTC(2026, 11, 15, 10, 0, 0);
export const now = serverTime(nowMs);
export const minutes = 60_000;
/** `now` in seconds since 1970, as an Invite's `expiresAt` counts. */
export const nowSeconds = nowMs / 1000;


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

/** A second Circle, for someone invited to two. */
export const runners: Circle = {
  id: uuidv7At<CircleId>(Date.UTC(2026, 0, 2), 0),
  name: "Millbrook Runners",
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

export function homeWith(records: Partial<Omit<CircleSnapshot, "circle" | "members">> = {}): CircleSnapshot {
  return {
    circle: home,
    members: [sam, jo, izzy],
    ideas: records.ideas ?? [],
    projects: records.projects ?? [],
    lines: records.lines ?? [],
    activity: records.activity ?? [],
  };
}

const earlier = nowMs - 30 * minutes;

/** The activity of capturing `idea`, half an hour ago. */
export function captureOf(idea: Idea, n: number): IdeaActivity {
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

/** The activity of its author archiving `idea` from state `before`, half an hour ago. */
export function archiveOf(idea: Idea, before: IdeaState, n: number): IdeaActivity {
  return {
    id: commandId(n, earlier),
    circleId: home.id,
    by: idea.createdBy,
    at: serverTime(earlier),
    verb: "idea.archived",
    ideaId: idea.id,
    before: { state: before },
    after: { state: "archived" },
  };
}

/** A made-up token hash: 64 hex digits, unique by `n`. */
export const tokenHash = (n: number): InviteHash => n.toString(16).padStart(64, "0") as InviteHash;

/** An Invite Sam made to Home for `email`, which expires in a day unless `expiresAt` says otherwise. */
export function inviteFor(email: string, n = 1, expiresAt = nowSeconds + 24 * 60 * 60): Invite {
  return { tokenHash: tokenHash(n), circleId: home.id, email, createdBy: sam.personId, expiresAt };
}

export const projectId = (n: number, ms = nowMs - 60 * minutes): ProjectId => uuidv7At<ProjectId>(ms, 2000 + n);
export const lineId = (n: number, ms = nowMs - 60 * minutes): LineId => uuidv7At<LineId>(ms, 3000 + n);

/** A Project `creator` made an hour ago, never renamed, last touched by the command `commandId(lastActivity)`. */
export function projectBy(creator: Member, n: number, title = `${creator.name}'s project ${n}`, lastActivity = 900 + n): Project {
  return {
    id: projectId(n),
    circleId: home.id,
    createdBy: creator.personId,
    createdAt: serverTime(nowMs - 60 * minutes),
    title,
    earlier: [],
    lastActivity: commandId(lastActivity, nowMs - 45 * minutes),
    lastActivityAt: serverTime(nowMs - 45 * minutes),
  };
}

/** Positions for the first lines of a page, in order. */
export const positions: readonly Position[] = Array.from({ length: 40 }).reduce<Position[]>(
  (made) => [...made, positionBetween(made.at(-1), undefined)],
  [],
);

/** Line `n` of `project`, added by Sam an hour ago at the nth position: Plain, never changed, unless `fields` says otherwise. */
export function lineOn(project: Project, n: number, fields: Partial<Line> = {}): Line {
  return {
    id: lineId(n),
    projectId: project.id,
    circleId: home.id,
    createdBy: sam.personId,
    createdAt: serverTime(nowMs - 60 * minutes),
    kind: "plain",
    words: `Line ${n}`,
    position: positions[n % positions.length] ?? positionBetween(undefined, undefined),
    earlier: [],
    ...fields,
  };
}
