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
  type Invite,
  type InviteHash,
  type Joining,
  type Member,
  type PersonId,
  type ServerTime,
  nameKey,
  secondsOf,
} from "../../../src/domain";
import type { Repository } from "./api";

type Item = Record<string, unknown>;

/** The table's keys (ADR 0003 §7). A Circle is one partition; lookups have their own. */
export const keys = {
  circle: (circleId: CircleId) => ({ PK: `C#${circleId}`, SK: "CIRCLE" }),
  member: (circleId: CircleId, person: PersonId) => ({ PK: `C#${circleId}`, SK: `MEMBER#${person}` }),
  /** Holds a Member's name so it's unique in the Circle, by its `nameKey`. */
  name: (circleId: CircleId, name: string) => ({ PK: `C#${circleId}`, SK: `NAME#${nameKey(name)}` }),
  idea: (circleId: CircleId, ideaId: IdeaId) => ({ PK: `C#${circleId}`, SK: `IDEA#${ideaId}` }),
  activity: (circleId: CircleId, activityId: ActivityId) => ({ PK: `C#${circleId}`, SK: `ACT#${activityId}` }),
  cognito: (sub: string) => ({ PK: `COGNITO#${sub}`, SK: "PERSON" }),
  person: (person: PersonId) => ({ PK: `PERSON#${person}`, SK: "PERSON" }),
  /** One per membership, so a person's Circles are one query. */
  membership: (person: PersonId, circleId: CircleId) => ({ PK: `PERSON#${person}`, SK: `CIRCLE#${circleId}` }),
  invite: (tokenHash: InviteHash) => ({ PK: `INVITE#${tokenHash}`, SK: "INVITE" }),
  /** Finds an email's invites without the link: made and removed with the invite, and TTL removes it too. */
  inviteByEmail: (email: string, tokenHash: InviteHash) => ({ PK: `EMAIL#${email}`, SK: `INVITE#${tokenHash}` }),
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
    circleOnly: async (circleId) => {
      const item = await get(keys.circle(circleId));
      return item && circleFrom(item);
    },
    ideas: async (circleId, ids) =>
      (ids === "all"
        ? await query(`C#${circleId}`, "IDEA#")
        : await getEach(ids.map((id) => keys.idea(circleId, id)))
      ).map(ideaFrom),
    activity: async (circleId, ids) => (await getEach(ids.map((id) => keys.activity(circleId, id)))).map(activityFrom),
    write: (accepted) => transact(transactionFor(table, accepted)),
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
      default:
        throw new Error("Projects are written from slice 2 PR 2: command.ts doesn't accept page commands yet");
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
  // Only a deleted Idea has one.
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
  const recorded = {
    id: field(item, "id", idFrom<ActivityId>),
    circleId: field(item, "circleId", idFrom<CircleId>),
    by: field(item, "by", idFrom<PersonId>),
    at: field(item, "at", time),
  };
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

function inviteFrom(item: Item): Invite {
  return {
    tokenHash: field(item, "tokenHash", inviteHashFrom),
    circleId: field(item, "circleId", idFrom<CircleId>),
    email: field(item, "email", text),
    createdBy: field(item, "createdBy", idFrom<PersonId>),
    expiresAt: field(item, "expiresAt", (value) => (typeof value === "number" ? value : undefined)),
  };
}
