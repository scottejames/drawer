// The clean-up's reads and writes on the one table (ADR 0003 §7), with its parsers and keys from drawer-api.
import { ScanCommand, TransactWriteCommand, type DynamoDBDocumentClient, type TransactWriteCommandInput } from "@aws-sdk/lib-dynamodb";
import { idFrom, type CircleId, type Erasure, type Stored } from "../../../src/domain";
import { activityFrom, ideaFrom, isConflict, isKnownActivity, isLine, keys, lineFrom, queryAll, type Item } from "../drawer-api/table";
import type { SweepStore } from "./sweep";

/** The most items DynamoDB takes in one transaction. */
const turnItems = 100;

type TransactItem = NonNullable<TransactWriteCommandInput["TransactItems"]>[number];

/**
 * An erasure's writes, in turns of at most 100 items. The line comes first, with what holds it there: the marks it
 * was read with. Then each paste or move losing it (a move its keys too), held to naming it at that place, and each
 * hidden Idea, held to being gone or still hidden. Then the actions, with no condition, so writing a turn again is harmless. A turn is all or nothing;
 * if one after the first fails, what's left names a line no longer stored, and the next run's orphan pass finishes it.
 * The Ideas go before the actions, as an Idea is found only through its action.
 */
export function erasureTurns(table: string, circleId: CircleId, { line, unname, ideas, actions }: Erasure): TransactWriteCommandInput[] {
  const items: TransactItem[] = [
    ...(line === undefined ? [] : [lineDelete(table, circleId, line)]),
    ...unname.map(({ activityId, lineId, index, moved }) => ({
      Update: {
        TableName: table,
        Key: keys.activity(circleId, activityId),
        UpdateExpression: moved ? `REMOVE #lineIds[${index}], #moved[${index}]` : `REMOVE #lineIds[${index}]`,
        ConditionExpression: `#lineIds[${index}] = :line`,
        ExpressionAttributeNames: { "#lineIds": "lineIds", ...(moved && { "#moved": "moved" }) },
        ExpressionAttributeValues: { ":line": lineId },
      },
    })),
    ...ideas.map((ideaId) => ({
      Delete: {
        TableName: table,
        Key: keys.idea(circleId, ideaId),
        ConditionExpression: "attribute_not_exists(PK) OR #state = :added",
        ExpressionAttributeNames: { "#state": "state" },
        ExpressionAttributeValues: { ":added": "added" },
      },
    })),
    ...actions.map((activityId) => ({ Delete: { TableName: table, Key: keys.activity(circleId, activityId) } })),
  ];
  const turns = Array.from({ length: Math.ceil(items.length / turnItems) }, (_, n) => items.slice(n * turnItems, (n + 1) * turnItems));
  // DynamoDB refuses a transaction that writes one item twice; a plan that asks for it is wrong, so nothing is sent.
  for (const turn of turns) {
    const written = turn.map((item) => JSON.stringify((item.Delete ?? item.Update)?.Key));
    if (new Set(written).size < written.length) throw new Error("Two writes to one item in a turn of the clean-up");
  }
  return turns.map((turn) => ({ TransactItems: turn }));
}

function lineDelete(table: string, circleId: CircleId, line: NonNullable<Erasure["line"]>): TransactItem {
  const marks = (["dropped", "ended"] as const).flatMap((mark) => {
    const at = line[mark]?.at;
    return at === undefined ? [] : [{ mark, at }];
  });
  return {
    Delete: {
      TableName: table,
      Key: keys.line(circleId, line.projectId, line.lineId),
      ConditionExpression: ["attribute_exists(PK)", ...marks.map(({ mark }) => `#${mark}.#at = :${mark}`)].join(" AND "),
      ExpressionAttributeNames: { ...Object.fromEntries(marks.map(({ mark }) => [`#${mark}`, mark])), "#at": "at" },
      ExpressionAttributeValues: Object.fromEntries(marks.map(({ mark, at }) => [`:${mark}`, at])),
    },
  };
}

export function tableSweepStore(client: DynamoDBDocumentClient, table: string): SweepStore {
  return {
    // No index lists the Circles: each night reads the whole table once, which at a family's size is cheap.
    circles: async () => {
      const found: Item[] = [];
      let from: Item | undefined;
      do {
        const page = await client.send(
          new ScanCommand({
            TableName: table,
            FilterExpression: "SK = :circle",
            ExpressionAttributeValues: { ":circle": "CIRCLE" },
            // The role may read only these attributes (backend.ts).
            Select: "SPECIFIC_ATTRIBUTES",
            ProjectionExpression: "id",
            ConsistentRead: true,
            ExclusiveStartKey: from,
          }),
        );
        found.push(...(page.Items ?? []));
        from = page.LastEvaluatedKey;
      } while (from !== undefined);
      return found.flatMap((item) => {
        const id = idFrom<CircleId>(item["id"]);
        return id === undefined ? [] : [id];
      });
    },
    read: async (circleId): Promise<Stored> => {
      const pk = `C#${circleId}`;
      const activity = (await queryAll(client, table, pk, "ACT#")).filter(isKnownActivity).map(activityFrom);
      const lines = (await queryAll(client, table, pk, "PROJECT#")).filter(isLine).map(lineFrom);
      const ideas = (await queryAll(client, table, pk, "IDEA#")).map(ideaFrom);
      return { activity, lines, ideas };
    },
    erase: async (circleId, erasure) => {
      for (const turn of erasureTurns(table, circleId, erasure)) {
        try {
          await client.send(new TransactWriteCommand(turn));
        } catch (error) {
          if (isConflict(error)) return "conflict";
          throw error;
        }
      }
      return "written";
    },
  };
}
