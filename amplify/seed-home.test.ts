import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { describe, expect, test, vi } from "vitest";
import type { CircleId } from "../src/domain";
import { home, now, personId, uuidv7At } from "../src/domain/fixtures";
import { answer } from "./functions/drawer-api/api";
import { tableRepository } from "./functions/drawer-api/table";
import { seedArguments, seedHome } from "./seed-home";

const table = "DrawerTable";
const sam = personId(1);
const sub = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const seed = { circleId: home.id, personId: sam, sub, name: " Sam ", now };

describe("seeding Home", () => {
  test("writes the Circle, the Person, their Member, name, membership and sign-in link, each only if new", () => {
    const onlyIfNew = "attribute_not_exists(PK)";
    expect(seedHome(table, seed).TransactItems?.map((item) => item.Put)).toEqual([
      { TableName: table, ConditionExpression: onlyIfNew, Item: { PK: "SEED", SK: "HOME", circleId: home.id } },
      { TableName: table, ConditionExpression: onlyIfNew, Item: { PK: `C#${home.id}`, SK: "CIRCLE", id: home.id, name: "Home", timeZone: "Europe/London" } },
      {
        TableName: table,
        ConditionExpression: onlyIfNew,
        Item: { PK: `C#${home.id}`, SK: `MEMBER#${sam}`, circleId: home.id, personId: sam, name: "Sam" },
      },
      { TableName: table, ConditionExpression: onlyIfNew, Item: { PK: `C#${home.id}`, SK: "NAME#sam", personId: sam } },
      { TableName: table, ConditionExpression: onlyIfNew, Item: { PK: `PERSON#${sam}`, SK: "PERSON", id: sam, createdAt: now } },
      { TableName: table, ConditionExpression: onlyIfNew, Item: { PK: `PERSON#${sam}`, SK: `CIRCLE#${home.id}`, circleId: home.id } },
      { TableName: table, ConditionExpression: onlyIfNew, Item: { PK: `COGNITO#${sub}`, SK: "PERSON", personId: sam } },
    ]);
  });

  test("once seeded, the person signing in with that sub sees Home and an empty Ideas list", async () => {
    const items = (seedHome(table, seed).TransactItems ?? []).flatMap(({ Put }) => (Put?.Item ? [Put.Item] : []));
    const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: "eu-west-2" }));
    vi.spyOn(client, "send").mockImplementation(async (command: unknown) => {
      if (command instanceof GetCommand) {
        const { PK, SK } = command.input.Key ?? {};
        return { Item: items.find((item) => item["PK"] === PK && item["SK"] === SK) } as never;
      }
      const values = (command as QueryCommand).input.ExpressionAttributeValues ?? {};
      const found = items.filter((item) => item["PK"] === values[":pk"] && `${item["SK"]}`.startsWith(values[":prefix"]));
      return { Items: found } as never;
    });
    const repository = tableRepository(client, table);
    const signedIn = { identity: { sub } };
    const userPool = { verifiedEmail: () => Promise.reject(new Error("not asked")), letSignIn: () => Promise.reject(new Error("not asked")) };

    expect(await answer({ ...signedIn, fieldName: "circles" }, repository, now, userPool)).toEqual([home]);
    expect(await answer({ ...signedIn, fieldName: "ideas", arguments: { circleId: home.id } }, repository, now, userPool)).toEqual({
      outcome: "found",
      ideas: [],
    });
  });

  test("a second seed, for anyone, is refused: the fixed SEED item already exists", () => {
    const again = seedHome(table, { ...seed, circleId: uuidv7At<CircleId>(Date.UTC(2026, 0, 9), 0), sub: "another-sub" });
    expect(again.TransactItems?.[0]?.Put).toMatchObject({ Item: { PK: "SEED", SK: "HOME" }, ConditionExpression: "attribute_not_exists(PK)" });
  });
});

describe("the seed's arguments", () => {
  const outputs = { custom: { drawerTable: table } };

  test("reads the Cognito sub and the name, and takes the table from amplify_outputs.json", () => {
    expect(seedArguments(["--sub", sub, "--name", "Sam"], outputs)).toEqual({ table, sub, name: "Sam" });
  });

  test.each([
    ["no name", ["--sub", sub]],
    ["a blank name", ["--sub", sub, "--name", "  "]],
    ["a sub that isn't a Cognito sub", ["--sub", "sam@example.org", "--name", "Sam"]],
  ])("refuses %s, saying how to run it", (_what, argv) => {
    expect(() => seedArguments(argv, outputs)).toThrow("Usage: npx tsx amplify/seed-home.ts");
  });

  test.each([
    ["no outputs file", undefined],
    ["outputs with no table", { custom: {} }],
  ])("refuses %s, saying to deploy first", (_what, found) => {
    expect(() => seedArguments(["--sub", sub, "--name", "Sam"], found)).toThrow("deploy first");
  });
});
