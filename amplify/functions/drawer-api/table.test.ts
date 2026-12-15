import { DynamoDBClient, TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { describe, expect, test, vi } from "vitest";
import { decide, decideJoin, type Accepted, type Command, type Decision, type Joining } from "../../../src/domain";
import { commandId, deleteOf, home, homeWith, ideaBy, ideaId, inviteFor, kit, now, nowMs, nowSeconds, personId, sam, tokenHash, uuidv7At } from "../../../src/domain/fixtures";
import { joinTransaction, keys, tableRepository, transactionFor } from "./table";

const table = "DrawerTable";
const pk = `C#${home.id}`;

const capture: Command = { type: "captureIdea", id: commandId(1), circleId: home.id, ideaId: ideaId(1), text: "Fix the gate" };
/** The Idea `capture` creates. */
const captured = { ...ideaBy(sam, 1), createdAt: now, text: "Fix the gate" };
const idea = ideaBy(sam, 1, "later");
const deletion: Command = { type: "deleteIdea", id: commandId(2), circleId: home.id, ideaId: idea.id };

function accepted(decision: Decision): Accepted {
  if (decision.outcome !== "accepted") throw new Error("expected the command to be accepted");
  return decision;
}

describe("the transaction for an accepted command", () => {
  test("a capture creates the Idea and the activity, each only if nothing has that key", () => {
    const decision = accepted(decide(capture, sam.personId, homeWith(), now));
    expect(transactionFor(table, decision)).toEqual({
      TransactItems: [
        {
          Put: {
            TableName: table,
            Item: { PK: pk, SK: `IDEA#${ideaId(1)}`, ...captured },
            ConditionExpression: "attribute_not_exists(PK)",
          },
        },
        {
          Put: {
            TableName: table,
            Item: { PK: pk, SK: `ACT#${capture.id}`, ...decision.activity },
            ConditionExpression: "attribute_not_exists(PK)",
          },
        },
        {
          ConditionCheck: {
            TableName: table,
            Key: { PK: pk, SK: `MEMBER#${sam.personId}` },
            ConditionExpression: "attribute_exists(PK) AND attribute_not_exists(leftAt)",
          },
        },
      ],
    });
  });

  test("every transaction holds only while its actor is still a Member", () => {
    const decision = accepted(decide(deletion, sam.personId, homeWith({ ideas: [idea] }), now));
    expect(transactionFor(table, decision).TransactItems?.at(-1)).toEqual({
      ConditionCheck: {
        TableName: table,
        Key: { PK: pk, SK: `MEMBER#${sam.personId}` },
        ConditionExpression: "attribute_exists(PK) AND attribute_not_exists(leftAt)",
      },
    });
  });

  test("a Delete sets the state and its own id only if the state is unchanged and no Delete id is there", () => {
    const decision = accepted(decide(deletion, sam.personId, homeWith({ ideas: [idea] }), now));
    expect(transactionFor(table, decision).TransactItems?.[0]).toEqual({
      Update: {
        TableName: table,
        Key: { PK: pk, SK: `IDEA#${idea.id}` },
        UpdateExpression: "SET #f0 = :after0, #f1 = :after1",
        ConditionExpression: "attribute_exists(PK) AND #f0 = :before0 AND attribute_not_exists(#f1)",
        ExpressionAttributeNames: { "#f0": "state", "#f1": "deletedIn" },
        ExpressionAttributeValues: { ":after0": "deleted", ":after1": deletion.id, ":before0": "later" },
      },
    });
  });

  test("taking the Delete back restores the state and removes the Delete's id, only if both are still as it left them", () => {
    const deleted = { ...idea, state: "deleted" as const, deletedIn: deletion.id };
    const deleting = { ...deleteOf(idea, "later", 2), after: { state: "deleted" as const, deletedIn: deletion.id } };
    const undo: Command = { type: "takeBack", id: commandId(3), circleId: home.id, activityId: deleting.id };
    const decision = accepted(decide(undo, sam.personId, homeWith({ ideas: [deleted], activity: [deleting] }), now));
    expect(transactionFor(table, decision).TransactItems?.[0]).toEqual({
      Update: {
        TableName: table,
        Key: { PK: pk, SK: `IDEA#${idea.id}` },
        UpdateExpression: "SET #f0 = :after0 REMOVE #f1",
        ConditionExpression: "attribute_exists(PK) AND #f0 = :before0 AND #f1 = :before1",
        ExpressionAttributeNames: { "#f0": "state", "#f1": "deletedIn" },
        ExpressionAttributeValues: { ":after0": "later", ":before0": "deleted", ":before1": deletion.id },
      },
    });
  });

  test("the activity holds states and ids, never the words", () => {
    const decision = accepted(decide(capture, sam.personId, homeWith(), now));
    const activityPut = transactionFor(table, decision).TransactItems?.[1]?.Put?.Item;
    expect(JSON.stringify(activityPut)).not.toContain("Fix the gate");
  });
});

/** A document client whose every call is answered by `answer`, so nothing reaches AWS. */
function clientAnswering(answer: (command: unknown) => unknown) {
  const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: "eu-west-2" }));
  const send = vi.spyOn(client, "send").mockImplementation(async (command: unknown) => answer(command) as never);
  return { client, send };
}

describe("reading the table", () => {
  test("every read is strongly consistent, so a reload sees the write that beat ours", async () => {
    const { client, send } = clientAnswering(() => ({ Items: [] }));
    const repository = tableRepository(client, table);
    await repository.personFor("sub-sam");
    await repository.circlesOf(sam.personId);
    await repository.member(home.id, sam.personId);
    await repository.circle(home.id);
    await repository.circleOnly(home.id);
    await repository.ideas(home.id, "all");
    await repository.ideas(home.id, [idea.id]);
    await repository.activity(home.id, [commandId(1)]);
    await repository.invite(tokenHash(1));
    await repository.invitesFor("jo@example.com");
    await repository.joinedWith(sam.personId, tokenHash(1));
    await repository.nameTaken(home.id, "Jo");
    const reads = send.mock.calls.map(([command]) => command as GetCommand | QueryCommand);
    expect(reads.length).toBeGreaterThan(8);
    expect(reads.every((command) => command.input.ConsistentRead === true)).toBe(true);
  });

  test("reads every page of a long list of Ideas", async () => {
    const second = ideaBy(sam, 2);
    const { client } = clientAnswering((command) => {
      const { ExclusiveStartKey } = (command as QueryCommand).input;
      return ExclusiveStartKey === undefined
        ? { Items: [{ PK: pk, SK: `IDEA#${idea.id}`, ...idea }], LastEvaluatedKey: { PK: pk, SK: `IDEA#${idea.id}` } }
        : { Items: [{ PK: pk, SK: `IDEA#${second.id}`, ...second }] };
    });
    expect(await tableRepository(client, table).ideas(home.id, "all")).toEqual([idea, second]);
  });

  test("what a transaction writes reads back as the same records", async () => {
    const capturing = accepted(decide(capture, sam.personId, homeWith(), now));
    const items = new Map(
      transactionFor(table, capturing).TransactItems?.flatMap(({ Put }) => (Put ? [[`${Put.Item?.["SK"]}`, Put.Item]] : [])) ?? [],
    );
    const { client } = clientAnswering((command) => ({ Item: items.get(`${(command as GetCommand).input.Key?.["SK"]}`) }));
    const repository = tableRepository(client, table);
    expect(await repository.ideas(home.id, [ideaId(1)])).toEqual([captured]);
    expect(await repository.activity(home.id, [capture.id, commandId(99)])).toEqual([capturing.activity]);
  });

  test("a deleted Idea and its Delete's activity read back with the Delete's id; an Idea that isn't deleted reads without one", async () => {
    const deletedIdea = { ...idea, state: "deleted" as const, deletedIn: deletion.id };
    const deleting = { ...deleteOf(idea, "later", 2), after: { state: "deleted" as const, deletedIn: deletion.id } };
    const older = ideaBy(sam, 2);
    const stored: Record<string, object> = {
      [`IDEA#${idea.id}`]: deletedIdea,
      [`IDEA#${older.id}`]: older,
      [`ACT#${deleting.id}`]: deleting,
    };
    const { client } = clientAnswering((command) => ({ Item: stored[`${(command as GetCommand).input.Key?.["SK"]}`] }));
    const repository = tableRepository(client, table);

    expect(await repository.ideas(home.id, [idea.id, older.id])).toEqual([deletedIdea, older]);
    expect(await repository.activity(home.id, [deleting.id])).toEqual([deleting]);
  });

  test("a take-back's activity reads back with its before and undoes", async () => {
    const undo = { ...deleteOf(idea, "unsorted", 3), verb: "takenBack" as const, undoes: commandId(2) };
    const { client } = clientAnswering(() => ({ Item: { PK: pk, SK: `ACT#${undo.id}`, ...undo } }));
    expect(await tableRepository(client, table).activity(home.id, [undo.id])).toEqual([undo]);
  });

  test.each([
    ["an Idea with a state the core doesn't know", { ...idea, state: "archived" }],
    ["an Idea whose author isn't an id", { ...idea, createdBy: "Sam" }],
    ["an Idea with no words", { ...idea, text: undefined }],
  ])("refuses %s rather than trusting it", async (_what, stored) => {
    const { client } = clientAnswering(() => ({ Item: { PK: pk, SK: `IDEA#${idea.id}`, ...stored } }));
    await expect(tableRepository(client, table).ideas(home.id, [idea.id])).rejects.toThrow(/Stored IDEA#/);
  });

  test("reads the Circle with its Members, including one who has left", async () => {
    const left = { ...sam, leftAt: now };
    const { client } = clientAnswering((command) =>
      command instanceof GetCommand
        ? { Item: { PK: pk, SK: "CIRCLE", ...home } }
        : { Items: [{ PK: pk, SK: `MEMBER#${left.personId}`, ...left }] },
    );
    expect(await tableRepository(client, table).circle(home.id)).toEqual({ circle: home, members: [left] });
  });

  test("reads one person's Member item by its key, and nothing for someone who has none", async () => {
    const { client, send } = clientAnswering((command) =>
      (command as GetCommand).input.Key?.["SK"] === `MEMBER#${sam.personId}`
        ? { Item: { PK: pk, SK: `MEMBER#${sam.personId}`, ...sam } }
        : {},
    );
    const repository = tableRepository(client, table);
    expect(await repository.member(home.id, sam.personId)).toEqual(sam);
    expect(await repository.member(home.id, kit)).toBeUndefined();
    expect(send).toHaveBeenCalledTimes(2);
  });

  test("reads a Circle's own item alone, without its Members, and nothing for one that isn't there", async () => {
    const { client, send } = clientAnswering((command) => ((command as GetCommand).input.Key?.["PK"] === pk ? { Item: { PK: pk, SK: "CIRCLE", ...home } } : {}));
    const repository = tableRepository(client, table);
    expect(await repository.circleOnly(home.id)).toEqual(home);
    expect(send.mock.calls.map(([command]) => (command as GetCommand).input.Key)).toEqual([{ PK: pk, SK: "CIRCLE" }]);
    expect(await repository.circleOnly(uuidv7At(nowMs, 77))).toBeUndefined();
  });

  test("a Circle with no CIRCLE item is not there", async () => {
    const { client } = clientAnswering(() => ({ Items: [] }));
    expect(await tableRepository(client, table).circle(home.id)).toBeUndefined();
  });
});

describe("writing to the table", () => {
  const decision = accepted(decide(capture, sam.personId, homeWith(), now));

  test("sends the whole command as one transaction", async () => {
    const { client, send } = clientAnswering(() => ({}));
    expect(await tableRepository(client, table).write(decision)).toBe("written");
    expect(send).toHaveBeenCalledTimes(1);
    const [sent] = send.mock.calls[0] ?? [];
    expect(sent).toBeInstanceOf(TransactWriteCommand);
    expect((sent as TransactWriteCommand).input).toEqual(transactionFor(table, decision));
  });

  test.each(["ConditionalCheckFailed", "TransactionConflict"])("a cancelled transaction (%s) is a conflict", async (code) => {
    const { client } = clientAnswering(() => {
      throw new TransactionCanceledException({
        message: "Transaction cancelled",
        $metadata: {},
        CancellationReasons: [{ Code: "None" }, { Code: code }],
      });
    });
    expect(await tableRepository(client, table).write(decision)).toBe("conflict");
  });

  test("a transaction cancelled for another reason (a bad item) is thrown, not retried", async () => {
    const { client } = clientAnswering(() => {
      throw new TransactionCanceledException({
        message: "Transaction cancelled",
        $metadata: {},
        CancellationReasons: [{ Code: "ValidationError" }, { Code: "None" }],
      });
    });
    await expect(tableRepository(client, table).write(decision)).rejects.toThrow("Transaction cancelled");
  });

  test("any other failure is thrown, so the app shows an error", async () => {
    const { client } = clientAnswering(() => {
      throw new Error("Throttled");
    });
    await expect(tableRepository(client, table).write(decision)).rejects.toThrow("Throttled");
  });
});

describe("invites and joining in the table", () => {
  const making: Command = { type: "invite", id: commandId(4), circleId: home.id, email: "jo@example.com", tokenHash: tokenHash(1) };
  const invite = inviteFor("jo@example.com");
  const theo = personId(9);
  const joiningAs = (person: typeof theo | undefined): Joining => {
    const decision = decideJoin("Jo", { invite, email: "jo@example.com", person, nameTaken: false }, now, {
      person: theo,
      activity: uuidv7At(nowMs, 9),
    });
    if (decision.outcome !== "joined") throw new Error("expected the join to work");
    return decision.joining;
  };
  const put = (Item: Record<string, unknown>) => ({ Put: { TableName: table, Item, ConditionExpression: "attribute_not_exists(PK)" } });

  test("making an invite stores it under its hash, and a lookup under its email, each only if new, with expiresAt in seconds for TTL", () => {
    const decision = accepted(decide(making, sam.personId, homeWith(), now));
    const expiresAt = nowSeconds + 7 * 24 * 3600;
    expect(transactionFor(table, decision).TransactItems?.slice(0, 2)).toEqual([
      put({ PK: `INVITE#${tokenHash(1)}`, SK: "INVITE", ...invite, expiresAt }),
      put({ PK: "EMAIL#jo@example.com", SK: `INVITE#${tokenHash(1)}`, tokenHash: tokenHash(1), expiresAt }),
    ]);
  });

  test("joining as a new person: one transaction that uses up the unexpired invite and creates the name, Person, sign-in lookup, Member, membership and activity, each only if new", () => {
    const joining = joiningAs(undefined);
    expect(joinTransaction(table, joining, "sub-jo")).toEqual({
      TransactItems: [
        {
          Delete: {
            TableName: table,
            Key: { PK: `INVITE#${tokenHash(1)}`, SK: "INVITE" },
            ConditionExpression: "attribute_exists(PK) AND expiresAt > :now AND circleId = :circle AND email = :email",
            ExpressionAttributeValues: { ":now": nowSeconds, ":circle": home.id, ":email": "jo@example.com" },
          },
        },
        { Delete: { TableName: table, Key: { PK: "EMAIL#jo@example.com", SK: `INVITE#${tokenHash(1)}` } } },
        put({ PK: pk, SK: "NAME#jo", personId: theo }),
        put({ PK: `PERSON#${theo}`, SK: "PERSON", id: theo, createdAt: now }),
        put({ PK: "COGNITO#sub-jo", SK: "PERSON", personId: theo }),
        put({ PK: pk, SK: `MEMBER#${theo}`, circleId: home.id, personId: theo, name: "Jo" }),
        put({ PK: `PERSON#${theo}`, SK: `CIRCLE#${home.id}`, circleId: home.id, invite: tokenHash(1) }),
        put({ PK: pk, SK: `ACT#${joining.activity.id}`, ...joining.activity }),
      ],
    });
  });

  test("a name's key ignores invisible characters, case, extra spaces and how an accent is encoded", () => {
    expect(keys.name(home.id, " Zoe\u0308\u200b  Smith ")).toEqual({ PK: pk, SK: "NAME#zo\u00eb smith" });
  });

  test("the invite is used up only if it's still the one the decision read: same Circle, same email", () => {
    const useUp = joinTransaction(table, joiningAs(undefined), "sub-jo").TransactItems?.[0]?.Delete;
    expect(useUp?.ConditionExpression).toBe("attribute_exists(PK) AND expiresAt > :now AND circleId = :circle AND email = :email");
    expect(useUp?.ExpressionAttributeValues).toEqual({ ":now": nowSeconds, ":circle": home.id, ":email": "jo@example.com" });
  });

  test("joining as someone who already has a Person creates no second Person or lookup", () => {
    const items = joinTransaction(table, joiningAs(kit), "sub-kit").TransactItems ?? [];
    const keyOf = (item: (typeof items)[number]) => item.Put?.Item ?? item.Delete?.Key;
    expect(items.map((item) => `${keyOf(item)?.["PK"]} ${keyOf(item)?.["SK"]}`)).toEqual([
      `INVITE#${tokenHash(1)} INVITE`,
      `EMAIL#jo@example.com INVITE#${tokenHash(1)}`,
      `C#${home.id} NAME#jo`,
      `C#${home.id} MEMBER#${kit}`,
      `PERSON#${kit} CIRCLE#${home.id}`,
      `C#${home.id} ACT#${uuidv7At(nowMs, 9)}`,
    ]);
  });

  /** A table in memory that applies transactions without their conditions: enough to read back what was written. */
  function inMemoryTable(start: Record<string, unknown>[] = []) {
    const keyOf = (key: Record<string, unknown> | undefined) => `${key?.["PK"]} ${key?.["SK"]}`;
    const items = new Map(start.map((item) => [keyOf(item), item]));
    const { client } = clientAnswering((command) => {
      if (command instanceof TransactWriteCommand) {
        for (const item of command.input.TransactItems ?? []) {
          if (item.Delete) items.delete(keyOf(item.Delete.Key));
          if (item.Put?.Item) items.set(keyOf(item.Put.Item), item.Put.Item);
        }
        return {};
      }
      if (command instanceof QueryCommand) {
        const { ":pk": partition, ":prefix": prefix } = command.input.ExpressionAttributeValues ?? {};
        return { Items: [...items.values()].filter((item) => item["PK"] === partition && `${item["SK"]}`.startsWith(`${prefix}`)) };
      }
      return { Item: items.get(keyOf((command as GetCommand).input.Key)) };
    });
    return { items, repository: tableRepository(client, table) };
  }

  test("an invite is found by its email until it's used", async () => {
    const { repository } = inMemoryTable();
    expect(await repository.write(accepted(decide(making, sam.personId, homeWith(), now)))).toBe("written");
    const made = { ...invite, expiresAt: nowSeconds + 7 * 24 * 3600 };

    expect(await repository.invitesFor("jo@example.com")).toEqual([made]);
    expect(await repository.invitesFor("theo@example.com")).toEqual([]);
    const decision = decideJoin("Jo", { invite: made, email: "jo@example.com", nameTaken: false }, now, { person: theo, activity: uuidv7At(nowMs, 9) });
    if (decision.outcome !== "joined") throw new Error("expected the join to work");
    expect(await repository.join(decision.joining, "sub-jo")).toBe("written");
    expect(await repository.invitesFor("jo@example.com")).toEqual([]);
  });

  test("a lookup whose invite TTL has already removed finds nothing", async () => {
    const { repository } = inMemoryTable([{ PK: "EMAIL#jo@example.com", SK: `INVITE#${tokenHash(1)}`, tokenHash: tokenHash(1), expiresAt: nowSeconds }]);
    expect(await repository.invitesFor("jo@example.com")).toEqual([]);
  });

  test("what joining writes reads back: the invite is gone, the name is taken, and the membership names its invite", async () => {
    const { repository } = inMemoryTable([{ PK: `INVITE#${tokenHash(1)}`, SK: "INVITE", ...invite }]);
    expect(await repository.invite(tokenHash(1))).toEqual(invite);

    const joining = joiningAs(undefined);
    expect(await repository.join(joining, "sub-jo")).toBe("written");

    expect(await repository.invite(tokenHash(1))).toBeUndefined();
    expect(await repository.nameTaken(home.id, " JO ")).toBe(true);
    expect(await repository.nameTaken(home.id, "Theo")).toBe(false);
    expect(await repository.personFor("sub-jo")).toBe(theo);
    expect(await repository.joinedWith(theo, tokenHash(1))).toBe(home.id);
    expect(await repository.joinedWith(theo, tokenHash(2))).toBeUndefined();
    expect(await repository.circlesOf(theo)).toEqual([home.id]);
    expect(await repository.activity(home.id, [joining.activity.id])).toEqual([joining.activity]);
  });

  test("a membership the seed wrote, with no invite, was joined with none", async () => {
    const { client } = clientAnswering(() => ({ Items: [{ PK: `PERSON#${sam.personId}`, SK: `CIRCLE#${home.id}`, circleId: home.id }] }));
    expect(await tableRepository(client, table).joinedWith(sam.personId, tokenHash(1))).toBeUndefined();
  });

  test("an invite's activity reads back", async () => {
    const made = accepted(decide(making, sam.personId, homeWith(), now)).activity;
    const { client } = clientAnswering(() => ({ Item: { PK: pk, SK: `ACT#${made.id}`, ...made } }));
    expect(await tableRepository(client, table).activity(home.id, [made.id])).toEqual([made]);
  });

  test.each([
    ["an invite whose expiry isn't a number", { ...invite, expiresAt: "soon" }],
    ["an invite whose hash isn't one", { ...invite, tokenHash: "abc" }],
  ])("refuses %s rather than trusting it", async (_what, stored) => {
    const { client } = clientAnswering(() => ({ Item: { PK: "INVITE#x", SK: "INVITE", ...stored } }));
    await expect(tableRepository(client, table).invite(tokenHash(1))).rejects.toThrow(/Stored INVITE/);
  });

  test("a join whose condition fails is a conflict, so it's reloaded and decided again", async () => {
    const { client } = clientAnswering(() => {
      throw new TransactionCanceledException({ message: "Transaction cancelled", $metadata: {}, CancellationReasons: [{ Code: "ConditionalCheckFailed" }] });
    });
    expect(await tableRepository(client, table).join(joiningAs(undefined), "sub-jo")).toBe("conflict");
  });
});
