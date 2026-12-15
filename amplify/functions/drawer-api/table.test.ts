import { DynamoDBClient, TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { describe, expect, test, vi } from "vitest";
import { decide, type Accepted, type Command, type Decision } from "../../../src/domain";
import { commandId, deleteOf, home, homeWith, ideaBy, ideaId, kit, now, sam } from "../../../src/domain/fixtures";
import { tableRepository, transactionFor } from "./table";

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
    await repository.ideas(home.id, "all");
    await repository.ideas(home.id, [idea.id]);
    await repository.activity(home.id, [commandId(1)]);
    const reads = send.mock.calls.map(([command]) => command as GetCommand | QueryCommand);
    expect(reads.length).toBeGreaterThan(5);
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

  test("an Idea and a Delete's activity read back with the Delete's id; items stored before it existed read without one", async () => {
    const deletedIdea = { ...idea, state: "deleted" as const, deletedIn: deletion.id };
    const deleting = { ...deleteOf(idea, "later", 2), after: { state: "deleted" as const, deletedIn: deletion.id } };
    const older = ideaBy(sam, 2, "deleted");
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
