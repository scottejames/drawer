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
  verbs,
  type Accepted,
  type Activity,
  type ActivityId,
  type Change,
  type Circle,
  type CircleId,
  type Idea,
  type IdeaFields,
  type IdeaId,
  type Member,
  type PersonId,
  type ServerTime,
} from "../../../src/domain";
import type { Repository } from "./api";

type Item = Record<string, unknown>;

/** The table's keys (ADR 0003 §7). A Circle is one partition; lookups have their own. */
export const keys = {
  circle: (circleId: CircleId) => ({ PK: `C#${circleId}`, SK: "CIRCLE" }),
  member: (circleId: CircleId, person: PersonId) => ({ PK: `C#${circleId}`, SK: `MEMBER#${person}` }),
  /** Holds a Member's name so it's unique in the Circle; trimmed and lower-cased. */
  name: (circleId: CircleId, name: string) => ({ PK: `C#${circleId}`, SK: `NAME#${name.trim().toLowerCase()}` }),
  idea: (circleId: CircleId, ideaId: IdeaId) => ({ PK: `C#${circleId}`, SK: `IDEA#${ideaId}` }),
  activity: (circleId: CircleId, activityId: ActivityId) => ({ PK: `C#${circleId}`, SK: `ACT#${activityId}` }),
  cognito: (sub: string) => ({ PK: `COGNITO#${sub}`, SK: "PERSON" }),
  person: (person: PersonId) => ({ PK: `PERSON#${person}`, SK: "PERSON" }),
  /** One per membership, so a person's Circles are one query. */
  membership: (person: PersonId, circleId: CircleId) => ({ PK: `PERSON#${person}`, SK: `CIRCLE#${circleId}` }),
};

export function tableRepository(client: DynamoDBDocumentClient, table: string): Repository {
  const get = async (key: Item): Promise<Item | undefined> =>
    (await client.send(new GetCommand({ TableName: table, Key: key, ConsistentRead: true }))).Item;

  const query = async (pk: string, prefix: string): Promise<Item[]> => {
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
  };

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
    ideas: async (circleId, ids) =>
      (ids === "all"
        ? await query(`C#${circleId}`, "IDEA#")
        : await getEach(ids.map((id) => keys.idea(circleId, id)))
      ).map(ideaFrom),
    activity: async (circleId, ids) => (await getEach(ids.map((id) => keys.activity(circleId, id)))).map(activityFrom),
    write: async (accepted) => {
      try {
        await client.send(new TransactWriteCommand(transactionFor(table, accepted)));
        return "written";
      } catch (error) {
        if (isConflict(error)) return "conflict";
        throw error;
      }
    },
  };
}

/**
 * Creates only if nothing has the key; updates only if the fields still equal `before` (ADR 0003 §4.3);
 * and all of it only if the actor is still a Member, so someone who leaves mid-request writes nothing.
 */
export function transactionFor(table: string, { changes, activity }: Accepted): TransactWriteCommandInput {
  const put = (item: Item) => ({ Put: { TableName: table, Item: item, ConditionExpression: "attribute_not_exists(PK)" } });
  const write = (change: Change) =>
    change.kind === "createIdea"
      ? put({ ...keys.idea(change.idea.circleId, change.idea.id), ...change.idea })
      : { Update: { TableName: table, Key: keys.idea(activity.circleId, change.ideaId), ...updateOf(change.before, change.after) } };
  const stillMember = {
    ConditionCheck: {
      TableName: table,
      Key: keys.member(activity.circleId, activity.by),
      ConditionExpression: "attribute_exists(PK) AND attribute_not_exists(leftAt)",
    },
  };
  return {
    TransactItems: [...changes.map(write), put({ ...keys.activity(activity.circleId, activity.id), ...activity }), stillMember],
  };
}

// Works from the fields' own keys, so a field added to IdeaFields (Later's date) is conditioned too.
// A field absent from `after` is removed; one absent from `before` must not exist yet.
function updateOf(before: IdeaFields, after: IdeaFields) {
  const names = Object.keys({ ...after, ...before }) as (keyof IdeaFields)[];
  const named = names.map((name, n) => ({ name, n }));
  const set = named.filter(({ name }) => after[name] !== undefined);
  const removed = named.filter(({ name }) => after[name] === undefined);
  return {
    UpdateExpression: [
      `SET ${set.map(({ n }) => `#f${n} = :after${n}`).join(", ")}`,
      ...(removed.length > 0 ? [`REMOVE ${removed.map(({ n }) => `#f${n}`).join(", ")}`] : []),
    ].join(" "),
    ConditionExpression: [
      "attribute_exists(PK)",
      ...named.map(({ name, n }) => (before[name] === undefined ? `attribute_not_exists(#f${n})` : `#f${n} = :before${n}`)),
    ].join(" AND "),
    ExpressionAttributeNames: Object.fromEntries(named.map(({ name, n }) => [`#f${n}`, name])),
    ExpressionAttributeValues: Object.fromEntries([
      ...set.map(({ name, n }) => [`:after${n}`, after[name]]),
      ...named.filter(({ name }) => before[name] !== undefined).map(({ name, n }) => [`:before${n}`, before[name]]),
    ]),
  };
}

/** A condition failed, or another transaction was writing the same item: reload and decide again. */
function isConflict(error: unknown): boolean {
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
const fields = (value: unknown): IdeaFields | undefined => {
  const stored = value as Item | undefined;
  const state = oneOf(ideaStates)(stored?.["state"]);
  if (state === undefined || stored === undefined) return undefined;
  const deletedIn = optional(stored, "deletedIn", idFrom<ActivityId>);
  return deletedIn === undefined ? { state } : { state, deletedIn };
};

function circleFrom(item: Item): Circle {
  return { id: field(item, "id", idFrom<CircleId>), name: field(item, "name", text) };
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

function ideaFrom(item: Item): Idea {
  // Ideas stored before Deletes kept their id have none.
  const deletedIn = optional(item, "deletedIn", idFrom<ActivityId>);
  const idea: Idea = {
    id: field(item, "id", idFrom<IdeaId>),
    circleId: field(item, "circleId", idFrom<CircleId>),
    createdBy: field(item, "createdBy", idFrom<PersonId>),
    createdAt: field(item, "createdAt", time),
    text: field(item, "text", text),
    state: field(item, "state", oneOf(ideaStates)),
  };
  return deletedIn === undefined ? idea : { ...idea, deletedIn };
}

function activityFrom(item: Item): Activity {
  const before = optional(item, "before", fields);
  const undoes = optional(item, "undoes", idFrom<ActivityId>);
  return {
    id: field(item, "id", idFrom<ActivityId>),
    circleId: field(item, "circleId", idFrom<CircleId>),
    by: field(item, "by", idFrom<PersonId>),
    at: field(item, "at", time),
    verb: field(item, "verb", oneOf(verbs)),
    ideaId: field(item, "ideaId", idFrom<IdeaId>),
    ...(before === undefined ? {} : { before }),
    after: field(item, "after", fields),
    ...(undoes === undefined ? {} : { undoes }),
  };
}
