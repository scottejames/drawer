import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { tableSweepStore } from "./store";
import { budgetMs, sweep } from "./sweep";

const table = process.env["DRAWER_TABLE"];
if (table === undefined) throw new Error("DRAWER_TABLE is not set; amplify/backend.ts sets it");
const store = tableSweepStore(DynamoDBDocumentClient.from(new DynamoDBClient()), table);

/** The sweeper Lambda, run by its schedule: one night's clean-up, logged as counts. */
export const handler = async () => {
  const tally = await sweep(store, Date.now, Date.now() + budgetMs);
  console.log(JSON.stringify({ cleanUp: tally }));
};
