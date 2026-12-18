// The one-off seed (ADR 0003 §4.3, "Joining a Circle"): creates Home and its first Member, the
// person whose Cognito user the owner has just made. Run only by the owner; see the backend deploy plan.
import { DynamoDBClient, TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { existsSync, readFileSync } from "node:fs";
import { DynamoDBDocumentClient, TransactWriteCommand, type TransactWriteCommandInput } from "@aws-sdk/lib-dynamodb";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { cleanName, homeTimeZone, newId, serverTime, type CircleId, type PersonId, type ServerTime } from "../src/domain";
import { keys } from "./functions/drawer-api/table";

interface Seed {
  circleId: CircleId;
  personId: PersonId;
  sub: string;
  name: string;
  now: ServerTime;
}

/**
 * Every item in one transaction, each only if new. The fixed SEED item means a second run, for
 * anyone, is refused as a whole: there's only ever one seeded Home.
 */
export function seedHome(table: string, { circleId, personId, sub, name, now }: Seed): TransactWriteCommandInput {
  const put = (item: Record<string, unknown>) => ({
    Put: { TableName: table, Item: item, ConditionExpression: "attribute_not_exists(PK)" },
  });
  return {
    TransactItems: [
      put({ PK: "SEED", SK: "HOME", circleId }),
      put({ ...keys.circle(circleId), id: circleId, name: "Home", timeZone: homeTimeZone }),
      put({ ...keys.member(circleId, personId), circleId, personId, name: cleanName(name) }),
      put({ ...keys.name(circleId, name), personId }),
      put({ ...keys.person(personId), id: personId, createdAt: now }),
      put({ ...keys.membership(personId, circleId), circleId }),
      put({ ...keys.cognito(sub), personId }),
    ],
  };
}

const usage = "Usage: npx tsx amplify/seed-home.ts --sub <Cognito sub> --name <your name in Home>";
const cognitoSub = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The arguments, and the table from `amplify_outputs.json`, which the deploy writes. */
export function seedArguments(argv: string[], outputs: unknown): { table: string; sub: string; name: string } {
  const { sub, name } = parseArgs({ args: argv, options: { sub: { type: "string" }, name: { type: "string" } } }).values;
  if (!sub || !cognitoSub.test(sub) || !name?.trim()) throw new Error(usage);
  const table = (outputs as { custom?: { drawerTable?: unknown } } | undefined)?.custom?.drawerTable;
  if (typeof table !== "string") throw new Error("No table in amplify_outputs.json: deploy first, from the repo root");
  return { table, sub, name };
}

async function main(): Promise<void> {
  const outputs = existsSync("amplify_outputs.json") ? JSON.parse(readFileSync("amplify_outputs.json", "utf8")) : undefined;
  const { table, sub, name } = seedArguments(process.argv.slice(2), outputs);
  const random = () => crypto.getRandomValues(new Uint8Array(10));
  const seed = { circleId: newId<CircleId>(Date.now(), random()), personId: newId<PersonId>(Date.now(), random()) };
  const client = DynamoDBDocumentClient.from(new DynamoDBClient());
  try {
    await client.send(new TransactWriteCommand(seedHome(table, { ...seed, sub, name, now: serverTime(Date.now()) })));
  } catch (error) {
    if (!(error instanceof TransactionCanceledException)) throw error;
    console.error("Home is already seeded, or this sign-in already has a Person. Nothing was written.");
    process.exit(1);
  }
  console.log(`Home is ready: Circle ${seed.circleId}, ${cleanName(name)} is Person ${seed.personId}.`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
