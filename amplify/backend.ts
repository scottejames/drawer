import { defineBackend } from "@aws-amplify/backend";
import { RemovalPolicy, Stack } from "aws-cdk-lib";
import { AttributeType, BillingMode, Table, TableEncryption } from "aws-cdk-lib/aws-dynamodb";
import { PolicyStatement } from "aws-cdk-lib/aws-iam";
import { auth, mailFrom } from "./auth/resource";
import { data } from "./data/resource";
import { drawerApi } from "./functions/drawer-api/resource";

export const backend = defineBackend({ auth, data, drawerApi });

// What defineAuth can't express, set on the CloudFormation resources (ADR 0003 §4.3).
const { cfnUserPool, cfnUserPoolClient, cfnIdentityPool } = backend.auth.resources.cfnResources;
// Passwordless sign-in is an Essentials feature.
cfnUserPool.userPoolTier = "ESSENTIALS";
// No self-sign-up: the owner's seed and, later, invites create every person.
cfnUserPool.adminCreateUserConfig = { allowAdminCreateUserOnly: true };
// No password flows for the app, and no forgot-password route to setting one. Cognito still requires PASSWORD
// among the first factors; people are created without one (docs/rounds/backend-deploy-plan.md says what remains).
cfnUserPoolClient.explicitAuthFlows = ["ALLOW_USER_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"];
// Sign-in answers alike for an email with no account, so the screen can't be used to find out who uses Drawer.
cfnUserPoolClient.preventUserExistenceErrors = "ENABLED";
cfnUserPool.accountRecoverySetting = { recoveryMechanisms: [{ name: "admin_only", priority: 1 }] };
// Amplify always makes an identity pool and its outputs refer to it; it hands out no guest credentials and its roles get nothing.
cfnIdentityPool.allowUnauthenticatedIdentities = false;
// SES sends for the whole verified domain, so the From address needn't be verified on its own.
cfnUserPool.addPropertyOverride(
  "EmailConfiguration.SourceArn",
  Stack.of(cfnUserPool).formatArn({ service: "ses", resource: "identity", resourceName: mailFrom.domain }),
);

// The one table, in the function's stack so the data and function stacks don't depend on each other (ADR 0003 §4.3, §7).
const lambda = backend.drawerApi.resources.lambda;
const table = new Table(Stack.of(lambda), "DrawerTable", {
  partitionKey: { name: "PK", type: AttributeType.STRING },
  sortKey: { name: "SK", type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
  deletionProtection: true,
  timeToLiveAttribute: "expiresAt",
  encryption: TableEncryption.DEFAULT,
  removalPolicy: RemovalPolicy.RETAIN,
});
backend.drawerApi.addEnvironment("DRAWER_TABLE", table.tableName);
// For the seed to read from amplify_outputs.json. The name grants nothing: only the Lambda may use the table.
backend.addOutput({ custom: { drawerTable: table.tableName } });
// Exactly what table.ts does, and nothing on any other table.
lambda.addToRolePolicy(
  new PolicyStatement({
    actions: [
      "dynamodb:GetItem",
      "dynamodb:Query",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
      "dynamodb:ConditionCheckItem",
    ],
    resources: [table.tableArn],
  }),
);

// Exactly what user-pool.ts does: read the joiner's verified email, and let an invited email sign in.
const { userPool } = backend.auth.resources;
backend.drawerApi.addEnvironment("DRAWER_USER_POOL", userPool.userPoolId);
lambda.addToRolePolicy(
  new PolicyStatement({ actions: ["cognito-idp:AdminGetUser", "cognito-idp:AdminCreateUser"], resources: [userPool.userPoolArn] }),
);
