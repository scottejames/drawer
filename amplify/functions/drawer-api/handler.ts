import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { serverTime } from "../../../src/domain";
import { answer } from "./api";
import { tableRepository } from "./table";

const table = process.env["DRAWER_TABLE"];
if (table === undefined) throw new Error("DRAWER_TABLE is not set; amplify/backend.ts sets it");
const repository = tableRepository(DynamoDBDocumentClient.from(new DynamoDBClient()), table);

/** The drawer-api Lambda: every query and mutation in the schema arrives here (ADR 0003 §4.3). */
export const handler = (request: unknown) => answer(request, repository, serverTime(Date.now()));
