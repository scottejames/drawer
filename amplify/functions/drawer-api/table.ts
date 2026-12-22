import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import {
  GetCommand,
  QueryCommand,
  TransactWriteCommand,
  type DynamoDBDocumentClient,
  type TransactWriteCommandInput,
} from "@aws-sdk/lib-dynamodb";
import {
  idFrom,
  ideaStates,
  inviteHashFrom,
  lineKinds,
  localDateFrom,
  pageVerbs,
  positionFrom,
  homeTimeZone,
  timeZoneFrom,
  verbs,
  type Accepted,
  type Activity,
  type ActivityId,
  type Change,
  type Circle,
  type CircleId,
  type EarlierWords,
  type Idea,
  type IdeaFields,
  type IdeaId,
  type Invite,
  type InviteHash,
  type Joining,
  type Line,
  type LineFields,
  type Link,
  type PageFields,
  type LineId,
  type Mark,
  type Member,
  type Moved,
  type PageActivity,
  type PersonId,
  type Project,
  type ProjectId,
  type Reworded,
  type ServerTime,
  nameKey,
  secondsOf,
} from "../../../src/domain";
import type { Repository } from "./api";

export type Item = Record<string, unknown>;

/** A line's item, under its Project's key. */
export const isLine = (item: Item) => `${item["SK"]}`.includes("#LINE#");

/** A Project's own item, not one under it: a later version may keep more there than lines. */
const isProject = (item: Item) => /^PROJECT#[^#]+$/u.test(`${item["SK"]}`);

/** The table's keys (ADR 0003 §7). A Circle is one partition; lookups have their own. */
export const keys = {
  circle: (circleId: CircleId) => ({ PK: `C#${circleId}`, SK: "CIRCLE" }),
  member: (circleId: CircleId, person: PersonId) => ({ PK: `C#${circleId}`, SK: `MEMBER#${person}` }),
  /** Holds a Member's name so it's unique in the Circle, by its `nameKey`. */
  name: (circleId: CircleId, name: string) => ({ PK: `C#${circleId}`, SK: `NAME#${nameKey(name)}` }),
  idea: (circleId: CircleId, ideaId: IdeaId) => ({ PK: `C#${circleId}`, SK: `IDEA#${ideaId}` }),
  activity: (circleId: CircleId, activityId: ActivityId) => ({ PK: `C#${circleId}`, SK: `ACT#${activityId}` }),
  project: (circleId: CircleId, projectId: ProjectId) => ({ PK: `C#${circleId}`, SK: `PROJECT#${projectId}` }),
  /** Under its Project (ADR 0006 D9), so a page is one query and a line is found only on its own page. */
  line: (circleId: CircleId, projectId: ProjectId, lineId: LineId) => ({ PK: `C#${circleId}`, SK: `PROJECT#${projectId}#LINE#${lineId}` }),
  cognito: (sub: string) => ({ PK: `COGNITO#${sub}`, SK: "PERSON" }),
  person: (person: PersonId) => ({ PK: `PERSON#${person}`, SK: "PERSON" }),
  /** One per membership, so a person's Circles are one query. */
  membership: (person: PersonId, circleId: CircleId) => ({ PK: `PERSON#${person}`, SK: `CIRCLE#${circleId}` }),
  invite: (tokenHash: InviteHash) => ({ PK: `INVITE#${tokenHash}`, SK: "INVITE" }),
  /** Finds an email's invites without the link: made and removed with the invite, and TTL removes it too. */
  inviteByEmail: (email: string, tokenHash: InviteHash) => ({ PK: `EMAIL#${email}`, SK: `INVITE#${tokenHash}` }),
};

/** Every item in `pk` whose key starts `prefix`, through every page, strongly consistent. */
export async function queryAll(client: DynamoDBDocumentClient, table: string, pk: string, prefix: string): Promise<Item[]> {
  const items: Item[] = [];
  let from: Item | undefined;
  do {
    const page = await client.send(
      new QueryCommand({
        TableName: table,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
        ExpressionAttributeValues: { ":pk": pk, ":prefix": prefix },
        ConsistentRead: true,
        ExclusiveStartKey: from,
      }),
    );
    items.push(...(page.Items ?? []));
    from = page.LastEvaluatedKey;
  } while (from !== undefined);
  return items;
}

export function tableRepository(client: DynamoDBDocumentClient, table: string): Repository {
  const get = async (key: Item): Promise<Item | undefined> =>
    (await client.send(new GetCommand({ TableName: table, Key: key, ConsistentRead: true }))).Item;

  const query = (pk: string, prefix: string) => queryAll(client, table, pk, prefix);

  const getEach = async (keysOf: Item[]): Promise<Item[]> =>
    (await Promise.all(keysOf.map(get))).flatMap((item) => (item === undefined ? [] : [item]));

  return {
    personFor: async (sub) => {
      const item = await get(keys.cognito(sub));
      return item && field(item, "personId", idFrom<PersonId>);
    },
    circlesOf: async (person) =>
      (await query(`PERSON#${person}`, "CIRCLE#")).map((item) => field(item, "circleId", idFrom<CircleId>)),
    member: async (circleId, person) => {
      const item = await get(keys.member(circleId, person));
      return item && memberFrom(item);
    },
    circle: async (circleId) => {
      const [item, members] = await Promise.all([get(keys.circle(circleId)), query(`C#${circleId}`, "MEMBER#")]);
      return item && { circle: circleFrom(item), members: members.map(memberFrom) };
    },
    circleOnly: async (circleId) => {
      const item = await get(keys.circle(circleId));
      return item && circleFrom(item);
    },
    ideas: async (circleId, ids) =>
      (ids === "all"
        ? await query(`C#${circleId}`, "IDEA#")
        : await getEach(ids.map((id) => keys.idea(circleId, id)))
      ).map(ideaFrom),
    activity: async (circleId, ids) => (await getEach(ids.map((id) => keys.activity(circleId, id)))).filter(isKnownActivity).map(activityFrom),
    projects: async (circleId, ids) => (await getEach(ids.map((id) => keys.project(circleId, id)))).map(projectFrom),
    // "PROJECT#" finds every line too, which "for you" counts. A measured slow list is the first index (MODEL §8).
    projectList: async (circleId) => {
      const items = await query(`C#${circleId}`, "PROJECT#");
      // A line that can't be read is left out of the list and logged, so one bad item can't hide every Project; its
      // page read still refuses it.
      const readable = (item: Item): Line[] => {
        try {
          return [lineFrom(item)];
        } catch (error) {
          console.error(`Skipped ${String(item["SK"])} in the Projects list`, error);
          return [];
        }
      };
      return { projects: items.filter(isProject).map(projectFrom), lines: items.filter(isLine).flatMap(readable) };
    },
    lines: async (circleId, projectId, ids) =>
      (ids === "all"
        ? await query(`C#${circleId}`, `PROJECT#${projectId}#LINE#`)
        : await getEach(ids.map((id) => keys.line(circleId, projectId, id)))
      ).map(lineFrom),
    // No index: every activity in the Circle is read and the page's kept (ADR 0003 §7 names this the first to index).
    activityOn: async (circleId, projectId) =>
      (await query(`C#${circleId}`, "ACT#")).filter((item) => item["projectId"] === projectId && isKnownActivity(item)).map(activityFrom),
    write: (accepted) => transact(transactionFor(table, accepted)),
    // A name typed meanwhile, a title already there, or the page or person gone: nothing is written.
    nameLink: async (by, line, change) => void (await transact(linkNamed(table, by, line, change))),
    invite: async (tokenHash) => {
      const item = await get(keys.invite(tokenHash));
      return item && inviteFrom(item);
    },
    invitesFor: async (email) => {
      const found = await query(`EMAIL#${email}`, "INVITE#");
      const invites = await getEach(found.map((item) => keys.invite(field(item, "tokenHash", inviteHashFrom))));
      return invites.map(inviteFrom);
    },
    joinedWith: async (person, tokenHash) => {
      const joined = (await query(`PERSON#${person}`, "CIRCLE#")).find((item) => item["invite"] === tokenHash);
      return joined && field(joined, "circleId", idFrom<CircleId>);
    },
    nameTaken: async (circleId, name) => (await get(keys.name(circleId, name))) !== undefined,
    join: (joining, cognitoSub) => transact(joinTransaction(table, joining, cognitoSub)),
  };

  async function transact(input: TransactWriteCommandInput): Promise<"written" | "conflict"> {
    try {
      await client.send(new TransactWriteCommand(input));
      return "written";
    } catch (error) {
      if (isConflict(error)) return "conflict";
      throw error;
    }
  }
}

/**
 * Creates only if nothing has the key; updates only if the fields still equal `before` (ADR 0003 §4.3);
 * and all of it only if the actor is still a Member, so someone who leaves mid-request writes nothing.
 */
export function transactionFor(table: string, { changes, activity }: Accepted): TransactWriteCommandInput {
  const put = putNew(table);
  const write = (change: Change): NonNullable<TransactWriteCommandInput["TransactItems"]> => {
    switch (change.kind) {
      case "createIdea":
        return [put({ ...keys.idea(change.idea.circleId, change.idea.id), ...change.idea })];
      case "createInvite": {
        const { tokenHash, email, expiresAt } = change.invite;
        return [put({ ...keys.invite(tokenHash), ...change.invite }), put({ ...keys.inviteByEmail(email, tokenHash), tokenHash, expiresAt })];
      }
      case "updateIdea":
        return [{ Update: { TableName: table, Key: keys.idea(activity.circleId, change.ideaId), ...updateOf(change.before, change.after) } }];
      case "createProject":
        return [put({ ...keys.project(change.project.circleId, change.project.id), ...change.project })];
      case "createLine":
        return [put({ ...keys.line(change.line.circleId, change.line.projectId, change.line.id), ...change.line })];
      case "updateProject": {
        // The one write that keeps a page's writes one at a time: only if no other action got there first.
        const newest = { activity: activity.id, at: activity.at, was: change.lastActivityWas };
        const reworded = change.reworded && { field: "title" as const, to: change.reworded };
        return [{ Update: { TableName: table, Key: keys.project(activity.circleId, change.projectId), ...updateOf(change.before, change.after, { reworded, newest }) } }];
      }
      case "updateLine": {
        const reworded = change.reworded && { field: "words" as const, to: change.reworded };
        return [{ Update: { TableName: table, Key: keys.line(activity.circleId, change.projectId, change.lineId), ...updateOf(change.before, change.after, { reworded }) } }];
      }
    }
  };
  const stillMember = {
    ConditionCheck: {
      TableName: table,
      Key: keys.member(activity.circleId, activity.by),
      ConditionExpression: "attribute_exists(PK) AND attribute_not_exists(leftAt)",
    },
  };
  return {
    TransactItems: [...changes.flatMap(write), put({ ...keys.activity(activity.circleId, activity.id), ...activity }), stillMember],
  };
}

/**
 * Joining, in one transaction (ADR 0003 §4.3): the invite is used up only if it's still there and unexpired
 * now, so it can't be used in the moment it expires; the name, the Member and the membership only if new,
 * so two people can't take one name and nobody joins twice; and the Person and its sign-in lookup only if
 * this join creates them.
 */
export function joinTransaction(table: string, { invite, member, newPerson, activity }: Joining, cognitoSub: string): TransactWriteCommandInput {
  const put = putNew(table);
  const { circleId, personId } = member;
  const useUp = {
    Delete: {
      TableName: table,
      Key: keys.invite(invite.tokenHash),
      // Still the invite the decision read: a hash chosen by the client could be remade meanwhile.
      ConditionExpression: "attribute_exists(PK) AND expiresAt > :now AND circleId = :circle AND email = :email",
      ExpressionAttributeValues: { ":now": secondsOf(activity.at), ":circle": invite.circleId, ":email": invite.email },
    },
  };
  // No condition: an invite made before the email lookup existed has none.
  const lookup = { Delete: { TableName: table, Key: keys.inviteByEmail(invite.email, invite.tokenHash) } };
  const person = [put({ ...keys.person(personId), id: personId, createdAt: activity.at }), put({ ...keys.cognito(cognitoSub), personId })];
  return {
    TransactItems: [
      useUp,
      lookup,
      put({ ...keys.name(circleId, member.name), personId }),
      ...(newPerson ? person : []),
      put({ ...keys.member(circleId, personId), ...member }),
      // The invite it used, so a join sent again after this one finds it once the invite is gone.
      put({ ...keys.membership(personId, circleId), circleId, invite: invite.tokenHash }),
      put({ ...keys.activity(circleId, activity.id), ...activity }),
    ],
  };
}

const putNew = (table: string) => (item: Item) => ({
  Put: { TableName: table, Item: item, ConditionExpression: "attribute_not_exists(PK)" },
});

/** What an update writes besides the fields: new words (ADR 0006 D2) and what goes with them, and a Project's newest action. */
interface Besides {
  reworded?: { field: "words" | "title"; to: Reworded } | undefined;
  newest?: { activity: ActivityId; at: ServerTime; was: ActivityId };
}

/**
 * An update, conditioned on what `decide` saw. Works from the fields' own keys, so a field added later
 * (Later's date) is conditioned too. A field absent from `after` is removed; one absent from `before` must
 * not exist yet. New words go onto the end of `earlier` only while `earlier` is as `decide` saw it.
 */
function updateOf(was: IdeaFields | LineFields, now: IdeaFields | LineFields, { reworded, newest }: Besides = {}) {
  const before = was as Record<string, unknown>;
  const after = now as Record<string, unknown>;
  const named = Object.keys({ ...after, ...before }).map((name, n) => ({ name, n }));
  const kept = named.filter(({ name }) => after[name] !== undefined);
  const names: Record<string, string> = Object.fromEntries(named.map(({ name, n }) => [`#f${n}`, name]));
  const values: Record<string, unknown> = Object.fromEntries([
    ...kept.map(({ name, n }) => [`:after${n}`, after[name]]),
    ...named.filter(({ name }) => before[name] !== undefined).map(({ name, n }) => [`:before${n}`, before[name]]),
  ]);
  const sets = kept.map(({ n }) => `#f${n} = :after${n}`);
  const removed = named.filter(({ name }) => after[name] === undefined).map(({ n }) => `#f${n}`);
  const conditions = ["attribute_exists(PK)", ...named.map(({ name, n }) => (before[name] === undefined ? `attribute_not_exists(#f${n})` : `#f${n} = :before${n}`))];
  if (reworded) {
    const { field: wordsField, to } = reworded;
    Object.assign(names, { [`#${wordsField}`]: wordsField, "#earlier": "earlier" });
    Object.assign(values, { ":words": to.words, ":replaced": [to.replaced], ":earlierLength": to.earlierLength });
    sets.push(`#${wordsField} = :words`, "#earlier = list_append(#earlier, :replaced)");
    conditions.push("size(#earlier) = :earlierLength");
    // A line's Waiting on name and link go with its words, replaced whole: a line never gains or loses either,
    // and a new address comes with no title, so it's fetched again.
    for (const name of ["waitOn", "link"] as const) {
      if (to[name] === undefined) continue;
      names[`#${name}`] = name;
      values[`:${name}`] = to[name];
      sets.push(`#${name} = :${name}`);
    }
    if (to.lastChange !== undefined) {
      Object.assign(names, { "#activityId": "activityId" });
      Object.assign(values, { ":lastChange": to.lastChange });
      conditions.push(`#earlier[${to.earlierLength - 1}].#activityId = :lastChange`);
    }
  }
  if (newest) {
    Object.assign(names, { "#lastActivity": "lastActivity", "#lastActivityAt": "lastActivityAt" });
    Object.assign(values, { ":activity": newest.activity, ":at": newest.at, ":was": newest.was });
    sets.push("#lastActivity = :activity", "#lastActivityAt = :at");
    conditions.push("#lastActivity = :was");
  }
  return {
    UpdateExpression: [sets.length > 0 ? `SET ${sets.join(", ")}` : "", removed.length > 0 ? `REMOVE ${removed.join(", ")}` : ""].filter(Boolean).join(" "),
    ConditionExpression: conditions.join(" AND "),
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: values,
  };
}

/** A condition failed, or another transaction was writing the same item: reload and decide again. */
export function isConflict(error: unknown): boolean {
  return (
    error instanceof TransactionCanceledException &&
    (error.CancellationReasons ?? []).some(
      (reason) => reason.Code === "ConditionalCheckFailed" || reason.Code === "TransactionConflict",
    )
  );
}

// Storage is a boundary (ENGINEERING §3.7): a stored record that doesn't read as one fails the request.
function field<T>(item: Item, name: string, read: (value: unknown) => T | undefined): T {
  const value = read(item[name]);
  if (value === undefined) throw new Error(`Stored ${String(item["SK"])} has no readable ${name}`);
  return value;
}

function optional<T>(item: Item, name: string, read: (value: unknown) => T | undefined): T | undefined {
  return item[name] === undefined ? undefined : field(item, name, read);
}

const text = (value: unknown) => (typeof value === "string" ? value : undefined);
const time = (value: unknown) => text(value) as ServerTime | undefined;
const oneOf =
  <T extends string>(allowed: readonly T[]) =>
  (value: unknown) =>
    allowed.find((one) => one === value);
/** The Archive that archived an Idea; only an archived Idea has one. */
const archivedIn = (item: Item) => optional(item, "archivedIn", idFrom<ActivityId>);
const fields = (value: unknown): IdeaFields | undefined => {
  const stored = value as Item | undefined;
  const state = oneOf(ideaStates)(stored?.["state"]);
  if (state === undefined || stored === undefined) return undefined;
  const archive = archivedIn(stored);
  return archive === undefined ? { state } : { state, archivedIn: archive };
};

/** Home was stored before Circles had a time zone, so one without is Home's: no migration. */
function circleFrom(item: Item): Circle {
  return { id: field(item, "id", idFrom<CircleId>), name: field(item, "name", text), timeZone: optional(item, "timeZone", timeZoneFrom) ?? homeTimeZone };
}

function memberFrom(item: Item): Member {
  const leftAt = optional(item, "leftAt", time);
  const member = {
    circleId: field(item, "circleId", idFrom<CircleId>),
    personId: field(item, "personId", idFrom<PersonId>),
    name: field(item, "name", text),
  };
  return leftAt === undefined ? member : { ...member, leftAt };
}

export function ideaFrom(item: Item): Idea {
  const archive = archivedIn(item);
  const idea: Idea = {
    id: field(item, "id", idFrom<IdeaId>),
    circleId: field(item, "circleId", idFrom<CircleId>),
    createdBy: field(item, "createdBy", idFrom<PersonId>),
    createdAt: field(item, "createdAt", time),
    text: field(item, "text", text),
    state: field(item, "state", oneOf(ideaStates)),
  };
  return archive === undefined ? idea : { ...idea, archivedIn: archive };
}

/**
 * Whether this version knows what an action did. After a rollback, the table can hold a later version's actions:
 * they're left out, rather than failing the read for everyone (ENGINEERING §8a). One on a Note (slice 3b) can have a
 * verb this version knows, `takenBack`, and would pass for one on its Project.
 */
export const isKnownActivity = (item: Item) => oneOf([...verbs, ...pageVerbs])(item["verb"]) !== undefined && item["noteId"] === undefined;

export function activityFrom(item: Item): Activity {
  const recorded = {
    id: field(item, "id", idFrom<ActivityId>),
    circleId: field(item, "circleId", idFrom<CircleId>),
    by: field(item, "by", idFrom<PersonId>),
    at: field(item, "at", time),
  };
  if (item["projectId"] !== undefined) return pageActivityFrom(item, recorded);
  const verb = field(item, "verb", oneOf(verbs));
  if (verb === "member.invited" || verb === "member.joined") return { ...recorded, verb, invite: field(item, "invite", inviteHashFrom) };
  const before = optional(item, "before", fields);
  const undoes = optional(item, "undoes", idFrom<ActivityId>);
  return {
    ...recorded,
    verb,
    ideaId: field(item, "ideaId", idFrom<IdeaId>),
    ...(before === undefined ? {} : { before }),
    after: field(item, "after", fields),
    ...(undoes === undefined ? {} : { undoes }),
  };
}

function pageActivityFrom(item: Item, recorded: Pick<PageActivity, "id" | "circleId" | "by" | "at">): PageActivity {
  const optionals = {
    lineId: optional(item, "lineId", idFrom<LineId>),
    lineIds: optional(item, "lineIds", lineIdsFrom),
    before: optional(item, "before", pageFields),
    reworded: optional(item, "reworded", isTrue),
    idea: optional(item, "idea", sortedIdea),
    undoes: optional(item, "undoes", idFrom<ActivityId>),
    moved: optional(item, "moved", movedFrom),
  };
  return {
    ...recorded,
    verb: field(item, "verb", oneOf([...pageVerbs, "takenBack"] as const)),
    projectId: field(item, "projectId", idFrom<ProjectId>),
    after: field(item, "after", pageFields),
    ...present(optionals),
  };
}

function projectFrom(item: Item): Project {
  const removedAt = optional(item, "removedAt", time);
  const archived = optional(item, "archived", mark);
  return {
    id: field(item, "id", idFrom<ProjectId>),
    circleId: field(item, "circleId", idFrom<CircleId>),
    createdBy: field(item, "createdBy", idFrom<PersonId>),
    createdAt: field(item, "createdAt", time),
    title: field(item, "title", text),
    earlier: field(item, "earlier", earlierWords),
    lastActivity: field(item, "lastActivity", idFrom<ActivityId>),
    lastActivityAt: field(item, "lastActivityAt", time),
    ...present({ removedAt, archived }),
  };
}

export function lineFrom(item: Item): Line {
  return {
    id: field(item, "id", idFrom<LineId>),
    projectId: field(item, "projectId", idFrom<ProjectId>),
    circleId: field(item, "circleId", idFrom<CircleId>),
    createdBy: field(item, "createdBy", idFrom<PersonId>),
    createdAt: field(item, "createdAt", time),
    kind: field(item, "kind", oneOf(lineKinds)),
    words: field(item, "words", text),
    position: field(item, "position", positionFrom),
    earlier: field(item, "earlier", earlierWords),
    ...present({ link: optional(item, "link", linkFrom), waitOn: optional(item, "waitOn", text) }),
    ...lineFields(item),
  };
}

/**
 * A bare link's title, or a try that couldn't reach its site (`nameLink`), with the conditions of any write: the line
 * still there, with the same address, no words and no title; its page live; and `by` still a Member.
 */
export function linkNamed(table: string, by: PersonId, { circleId, projectId, id, link }: Pick<Line, "circleId" | "projectId" | "id" | "link">, change: Omit<Link, "url">): TransactWriteCommandInput {
  const set = Object.entries(change);
  return {
    TransactItems: [
      {
        Update: {
          TableName: table,
          Key: keys.line(circleId, projectId, id),
          UpdateExpression: `SET ${set.map(([name]) => `#link.#${name} = :${name}`).join(", ")}`,
          ConditionExpression: "#link.#url = :url AND #words = :none AND attribute_not_exists(#link.#title) AND attribute_not_exists(removedAt)",
          ExpressionAttributeNames: { ...Object.fromEntries(set.map(([name]) => [`#${name}`, name])), "#link": "link", "#url": "url", "#title": "title", "#words": "words" },
          ExpressionAttributeValues: { ...Object.fromEntries(set.map(([name, value]) => [`:${name}`, value])), ":url": link?.url ?? "", ":none": "" },
        },
      },
      { ConditionCheck: { TableName: table, Key: keys.project(circleId, projectId), ConditionExpression: "attribute_exists(PK) AND attribute_not_exists(archived) AND attribute_not_exists(removedAt)" } },
      { ConditionCheck: { TableName: table, Key: keys.member(circleId, by), ConditionExpression: "attribute_exists(PK) AND attribute_not_exists(leftAt)" } },
    ],
  };
}

const linkFrom = (value: unknown): Link | undefined => {
  const stored = value as Item | null | undefined;
  const url = text(stored?.["url"]);
  const title = stored?.["title"] === undefined ? undefined : text(stored["title"]);
  const tries = stored?.["tries"];
  if (url === undefined || (stored?.["title"] !== undefined && title === undefined)) return undefined;
  return { url, ...present({ title, tries: typeof tries === "number" ? tries : undefined }) };
};

const lineIdsFrom = (value: unknown): LineId[] | undefined => {
  const read = Array.isArray(value) ? value.map((each: unknown) => idFrom<LineId>(each)) : [];
  return Array.isArray(value) && read.every((id) => id !== undefined) ? read : undefined;
};
/** A move's keys, each a `from` and a `to` that are keys. */
const movedFrom = (value: unknown): Moved[] | undefined => {
  const read = Array.isArray(value) ? value.map((each: unknown) => ({ from: positionFrom((each as Item | null)?.["from"]), to: positionFrom((each as Item | null)?.["to"]) })) : [];
  return Array.isArray(value) && read.every((each): each is Moved => each.from !== undefined && each.to !== undefined) ? read : undefined;
};
const isTrue = (value: unknown) => (value === true ? (true as const) : undefined);
const mark = (value: unknown): Mark | undefined => {
  const stored = value as Item | null | undefined;
  const by = idFrom<PersonId>(stored?.["by"]);
  const at = time(stored?.["at"]);
  return by && at && { by, at };
};
/** A line's fields, from a line or an activity's `before` or `after`: only those it has. */
const lineFields = (value: unknown): LineFields | undefined => {
  const stored = value as Item | null | undefined;
  if (typeof stored !== "object" || stored === null) return undefined;
  return present({
    kind: optional(stored, "kind", oneOf(lineKinds)),
    listItem: optional(stored, "listItem", isTrue),
    done: optional(stored, "done", mark),
    todo: optional(stored, "todo", idFrom<PersonId>),
    date: optional(stored, "date", localDateFrom),
    since: optional(stored, "since", localDateFrom),
    chased: optional(stored, "chased", localDateFrom),
    ended: optional(stored, "ended", mark),
    dropped: optional(stored, "dropped", mark),
    removedAt: optional(stored, "removedAt", time),
  });
};
/** An action's `before` or `after`: a line's fields, or a Project's. */
const pageFields = (value: unknown): PageFields | undefined => {
  const ofLine = lineFields(value);
  return ofLine && { ...ofLine, ...present({ archived: optional(value as Item, "archived", mark) }) };
};
const earlierWords = (value: unknown): EarlierWords[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const read = (value as Item[]).map((entry) => {
    const kept = entry ?? {};
    const besides = { waitOn: text(kept["waitOn"]), link: kept["link"] === undefined ? undefined : linkFrom(kept["link"]) };
    const fits = Object.entries(besides).every(([name, each]) => kept[name] === undefined || each !== undefined);
    return fits ? { words: text(kept["words"]), ...present(besides), activityId: idFrom<ActivityId>(kept["activityId"]) } : { words: undefined };
  });
  return read.every((entry): entry is EarlierWords => entry.words !== undefined && entry.activityId !== undefined) ? read : undefined;
};
const sortedIdea = (value: unknown): PageActivity["idea"] | undefined => {
  const stored = value as Item | null | undefined;
  const id = idFrom<IdeaId>(stored?.["id"]);
  const before = fields(stored?.["before"]);
  const after = fields(stored?.["after"]);
  return id && before && after && { id, before, after };
};

/** Leaves out the absent ones: storage never holds an undefined. */
function present<T extends Record<string, unknown>>(record: T): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)) as { [K in keyof T]?: Exclude<T[K], undefined> };
}

function inviteFrom(item: Item): Invite {
  return {
    tokenHash: field(item, "tokenHash", inviteHashFrom),
    circleId: field(item, "circleId", idFrom<CircleId>),
    email: field(item, "email", text),
    createdBy: field(item, "createdBy", idFrom<PersonId>),
    expiresAt: field(item, "expiresAt", (value) => (typeof value === "number" ? value : undefined)),
  };
}
