// What the clean-up sends to DynamoDB, checked without AWS: each erasure's conditions, its turns of at most 100
// items, and reading every Circle and every page of one.
import { DynamoDBClient, TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand, ScanCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { describe, expect, test, vi } from "vitest";
import { serverTime, type Erasure } from "../../../src/domain";
import { commandId, home, ideaId, jo, lineId, lineOn, nowMs, projectBy, runners, sam } from "../../../src/domain/fixtures";
import { keys } from "../drawer-api/table";
import { erasureTurns, tableSweepStore } from "./store";

const table = "DrawerTable";
const tyres = projectBy(sam, 1, "Winter tyres");
const dropped = { by: jo.personId, at: serverTime(nowMs - 120 * 60_000) };
const erasure: Erasure = {
  line: { projectId: tyres.id, lineId: lineId(2), dropped },
  unname: [{ activityId: commandId(1), lineId: lineId(2), index: 1 }],
  ideas: [ideaId(7)],
  actions: [commandId(2), commandId(3)],
};

function clientAnswering(answer: (command: unknown) => unknown) {
  const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: "eu-west-2" }));
  const send = vi.spyOn(client, "send").mockImplementation(async (command: unknown) => answer(command) as never);
  return { client, send };
}
const cancelled = (code: string) =>
  new TransactionCanceledException({ message: "Transaction cancelled", $metadata: {}, CancellationReasons: [{ Code: code }] });

describe("an erasure's writes", () => {
  test("the line only while it still has the mark it was read with; the paste only while it names the line there; the Idea only if gone or still hidden; the actions as they are", () => {
    expect(erasureTurns(table, home.id, erasure)).toEqual([
      {
        TransactItems: [
          {
            Delete: {
              TableName: table,
              Key: keys.line(home.id, tyres.id, lineId(2)),
              ConditionExpression: "attribute_exists(PK) AND #dropped.#at = :dropped",
              ExpressionAttributeNames: { "#dropped": "dropped", "#at": "at" },
              ExpressionAttributeValues: { ":dropped": dropped.at },
            },
          },
          {
            Update: {
              TableName: table,
              Key: keys.activity(home.id, commandId(1)),
              UpdateExpression: "REMOVE #lineIds[1]",
              ConditionExpression: "#lineIds[1] = :line",
              ExpressionAttributeNames: { "#lineIds": "lineIds" },
              ExpressionAttributeValues: { ":line": lineId(2) },
            },
          },
          {
            Delete: {
              TableName: table,
              Key: keys.idea(home.id, ideaId(7)),
              ConditionExpression: "attribute_not_exists(PK) OR #state = :added",
              ExpressionAttributeNames: { "#state": "state" },
              ExpressionAttributeValues: { ":added": "added" },
            },
          },
          { Delete: { TableName: table, Key: keys.activity(home.id, commandId(2)) } },
          { Delete: { TableName: table, Key: keys.activity(home.id, commandId(3)) } },
        ],
      },
    ]);
  });

  test("a move losing a line loses its keys at the same place, in the same update", () => {
    const [first] = erasureTurns(table, home.id, { ...erasure, unname: [{ activityId: commandId(1), lineId: lineId(2), index: 1, moved: true }] });
    expect(first?.TransactItems?.[1]?.Update).toMatchObject({
      UpdateExpression: "REMOVE #lineIds[1], #moved[1]",
      ConditionExpression: "#lineIds[1] = :line",
      ExpressionAttributeNames: { "#lineIds": "lineIds", "#moved": "moved" },
    });
  });

  test("an ended Waiting on is held to its end's time, and one both dropped and ended to both", () => {
    const ended = { by: sam.personId, at: serverTime(nowMs - 90 * 60_000) };
    const [first] = erasureTurns(table, home.id, { ...erasure, line: { projectId: tyres.id, lineId: lineId(2), dropped, ended } });
    expect(first?.TransactItems?.[0]?.Delete).toMatchObject({
      ConditionExpression: "attribute_exists(PK) AND #dropped.#at = :dropped AND #ended.#at = :ended",
      ExpressionAttributeValues: { ":dropped": dropped.at, ":ended": ended.at },
    });
  });

  test("a long history goes in turns of 100 items, the line, the pastes and the Ideas first, so the actions that find them go last", () => {
    const long = { ...erasure, actions: Array.from({ length: 250 }, (_, n) => commandId(100 + n)) };
    const turns = erasureTurns(table, home.id, long);
    expect(turns.map((turn) => turn.TransactItems?.length)).toEqual([100, 100, 53]);
    expect(turns[0]?.TransactItems?.slice(0, 3).map((item) => Object.keys(item)[0])).toEqual(["Delete", "Update", "Delete"]);
    expect(turns.flatMap((turn) => turn.TransactItems ?? []).slice(3)).toEqual(long.actions.map((id) => ({ Delete: { TableName: table, Key: keys.activity(home.id, id) } })));
  });

  test("two writes to one item in a turn, which DynamoDB refuses, are never sent: the plan is wrong, and the Circle is skipped", () => {
    const twice = { ...erasure, actions: [commandId(1)] };
    expect(() => erasureTurns(table, home.id, twice)).toThrow("Two writes to one item in a turn of the clean-up");
    const sameIdea = { ...erasure, ideas: [ideaId(7), ideaId(7)] };
    expect(() => erasureTurns(table, home.id, sameIdea)).toThrow("Two writes to one item in a turn of the clean-up");
  });

  test("history left by a run that stopped has no line to erase", () => {
    const [first] = erasureTurns(table, home.id, { unname: [], ideas: [], actions: [commandId(2)] });
    expect(first?.TransactItems).toEqual([{ Delete: { TableName: table, Key: keys.activity(home.id, commandId(2)) } }]);
  });
});

describe("the table's sweep store", () => {
  test("writes an erasure's turns in order", async () => {
    const { client, send } = clientAnswering(() => ({}));
    const long = { ...erasure, actions: Array.from({ length: 150 }, (_, n) => commandId(100 + n)) };
    expect(await tableSweepStore(client, table).erase(home.id, long)).toBe("written");
    expect(send.mock.calls.map(([command]) => (command as TransactWriteCommand).input)).toEqual(erasureTurns(table, home.id, long));
  });

  test.each(["ConditionalCheckFailed", "TransactionConflict"])("a turn cancelled (%s) is a conflict, and nothing after it is sent", async (code) => {
    const { client, send } = clientAnswering(() => {
      throw cancelled(code);
    });
    expect(await tableSweepStore(client, table).erase(home.id, erasure)).toBe("conflict");
    expect(send).toHaveBeenCalledTimes(1);
  });

  test("any other failure is thrown, for the sweep to log and skip the Circle", async () => {
    const { client } = clientAnswering(() => {
      throw new Error("Throttled");
    });
    await expect(tableSweepStore(client, table).erase(home.id, erasure)).rejects.toThrow("Throttled");
  });

  test("finds every Circle, through every page of the table", async () => {
    const { client, send } = clientAnswering((command) => {
      const from = (command as ScanCommand).input.ExclusiveStartKey;
      return from === undefined ? { Items: [{ id: home.id }], LastEvaluatedKey: { PK: "x", SK: "y" } } : { Items: [{ id: runners.id }] };
    });
    expect(await tableSweepStore(client, table).circles()).toEqual([home.id, runners.id]);
    const [first] = send.mock.calls.map(([command]) => command as ScanCommand);
    expect(send).toHaveBeenCalledTimes(2);
    expect(first?.input).toMatchObject({
      TableName: table,
      Select: "SPECIFIC_ATTRIBUTES",
      FilterExpression: "SK = :circle",
      ExpressionAttributeValues: { ":circle": "CIRCLE" },
      ProjectionExpression: "id",
      ConsistentRead: true,
    });
  });

  test("reads a Circle's actions first, then its lines and Ideas, every page, consistently; a Project isn't a line", async () => {
    const line = { ...keys.line(home.id, tyres.id, lineId(1)), ...lineOn(tyres, 1) };
    const { client, send } = clientAnswering((command) => {
      const { ExpressionAttributeValues: values, ExclusiveStartKey: from } = (command as QueryCommand).input;
      if (values?.[":prefix"] === "PROJECT#") return from === undefined ? { Items: [{ ...keys.project(home.id, tyres.id), ...tyres }], LastEvaluatedKey: { PK: "x" } } : { Items: [line] };
      return { Items: [] };
    });
    const stored = await tableSweepStore(client, table).read(home.id);
    const queries = send.mock.calls.map(([command]) => (command as QueryCommand).input);
    expect(queries.map((query) => query.ExpressionAttributeValues?.[":prefix"])).toEqual(["ACT#", "PROJECT#", "PROJECT#", "IDEA#"]);
    expect(queries.every((query) => query.ConsistentRead === true && query.ExpressionAttributeValues?.[":pk"] === `C#${home.id}`)).toBe(true);
    expect(stored).toEqual({ activity: [], lines: [lineOn(tyres, 1)], ideas: [] });
  });

  test("after a rollback, a later version's actions are left out, so the Circle is still swept (§8a)", async () => {
    const later = { ...keys.activity(home.id, commandId(1)), id: commandId(1), circleId: home.id, by: sam.personId, at: serverTime(nowMs), verb: "later.added", after: {} };
    const { client } = clientAnswering((command) => ({ Items: (command as QueryCommand).input.ExpressionAttributeValues?.[":prefix"] === "ACT#" ? [later] : [] }));
    expect(await tableSweepStore(client, table).read(home.id)).toEqual({ activity: [], lines: [], ideas: [] });
  });
});
