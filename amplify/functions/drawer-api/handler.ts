import { CognitoIdentityProviderClient } from "@aws-sdk/client-cognito-identity-provider";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { serverTime } from "../../../src/domain";
import { answer } from "./api";
import { tableRepository } from "./table";
import { cognitoUserPool } from "./user-pool";

const table = process.env["DRAWER_TABLE"];
if (table === undefined) throw new Error("DRAWER_TABLE is not set; amplify/backend.ts sets it");
const repository = tableRepository(DynamoDBDocumentClient.from(new DynamoDBClient()), table);
const pool = process.env["DRAWER_USER_POOL"];
if (pool === undefined) throw new Error("DRAWER_USER_POOL is not set; amplify/backend.ts sets it");
const userPool = cognitoUserPool(new CognitoIdentityProviderClient(), pool);

/** The drawer-api Lambda: every query and mutation in the schema arrives here (ADR 0003 §4.3). */
export const handler = (request: unknown) => answer(request, repository, serverTime(Date.now()), userPool);
