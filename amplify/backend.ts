import { defineBackend } from "@aws-amplify/backend";
import { CfnOutput, Duration, RemovalPolicy, Stack } from "aws-cdk-lib";
import { AttributeType, BillingMode, Table, TableEncryption } from "aws-cdk-lib/aws-dynamodb";
import { PolicyStatement, Role, ServicePrincipal } from "aws-cdk-lib/aws-iam";
import { BlockPublicAccess, Bucket, BucketEncryption } from "aws-cdk-lib/aws-s3";
import { CfnSchedule } from "aws-cdk-lib/aws-scheduler";
import { auth, mailFrom } from "./auth/resource";
import { data } from "./data/resource";
import { drawerApi } from "./functions/drawer-api/resource";
import { sweeper } from "./functions/sweeper/resource";

export const backend = defineBackend({ auth, data, drawerApi, sweeper });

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

// Exactly what the nightly clean-up's store.ts does: find the Circles, read one, and erase (MODEL §7). No put.
backend.sweeper.addEnvironment("DRAWER_TABLE", table.tableName);
// The Scan sees only the attributes it names; everything else stays inside a Circle's partition (`C#…`). DynamoDB
// counts the table's keys among a request's attributes, so both PK and SK must be listed (ENGINEERING §5).
const sweeperLambda = backend.sweeper.resources.lambda;
sweeperLambda.addToRolePolicy(
  new PolicyStatement({
    actions: ["dynamodb:Scan"],
    resources: [table.tableArn],
    conditions: {
      StringEquals: { "dynamodb:Select": "SPECIFIC_ATTRIBUTES" },
      "ForAllValues:StringEquals": { "dynamodb:Attributes": ["id", "PK", "SK"] },
    },
  }),
);
sweeperLambda.addToRolePolicy(
  new PolicyStatement({
    actions: ["dynamodb:Query", "dynamodb:UpdateItem", "dynamodb:DeleteItem"],
    resources: [table.tableArn],
    conditions: { "ForAllValues:StringLike": { "dynamodb:LeadingKeys": ["C#*"] } },
  }),
);

// Exactly what user-pool.ts does: read the joiner's verified email, and let an invited email sign in.
const { userPool } = backend.auth.resources;
backend.drawerApi.addEnvironment("DRAWER_USER_POOL", userPool.userPoolId);
lambda.addToRolePolicy(
  new PolicyStatement({ actions: ["cognito-idp:AdminGetUser", "cognito-idp:AdminCreateUser"], resources: [userPool.userPoolArn] }),
);

// The weekly export to S3, a second copy beside point-in-time recovery (which the export needs).
// Only a branch deployment holds family data: `ampx pipeline-deploy` sets this context to "branch",
// `ampx sandbox` to "sandbox", and Amplify itself reads it to name the stacks.
if (backend.stack.node.getContext("amplify-backend-type") === "branch") {
  const tableStack = Stack.of(table);
  const exportBucket = new Bucket(tableStack, "ExportBucket", {
    blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
    enforceSSL: true,
    encryption: BucketEncryption.S3_MANAGED,
    versioned: true,
    lifecycleRules: [
      {
        expiration: Duration.days(90),
        // Versioning keeps a file a day after it expires or is deleted, then it's gone.
        noncurrentVersionExpiration: Duration.days(1),
        abortIncompleteMultipartUploadAfter: Duration.days(7),
      },
    ],
    removalPolicy: RemovalPolicy.RETAIN,
  });
  const exportRole = new Role(tableStack, "ExportRole", {
    assumedBy: new ServicePrincipal("scheduler.amazonaws.com", { conditions: { StringEquals: { "aws:SourceAccount": tableStack.account } } }),
  });
  // What ExportTableToPointInTime needs of its caller: DynamoDB writes the files with the caller's permissions.
  exportRole.addToPolicy(new PolicyStatement({ actions: ["dynamodb:ExportTableToPointInTime"], resources: [table.tableArn] }));
  exportRole.addToPolicy(
    new PolicyStatement({
      actions: ["s3:PutObject", "s3:AbortMultipartUpload", "s3:PutObjectAcl"],
      resources: [exportBucket.arnForObjects("*")],
    }),
  );
  // Scheduler calls the DynamoDB API itself, so there is no code of ours to run.
  void new CfnSchedule(tableStack, "WeeklyExport", {
    scheduleExpression: "cron(0 3 ? * SUN *)",
    scheduleExpressionTimezone: "Europe/London",
    flexibleTimeWindow: { mode: "OFF" },
    target: {
      arn: "arn:aws:scheduler:::aws-sdk:dynamodb:exportTableToPointInTime",
      roleArn: exportRole.roleArn,
      input: tableStack.toJsonString({ TableArn: table.tableArn, S3Bucket: exportBucket.bucketName, ExportFormat: "DYNAMODB_JSON" }),
    },
  });
  // A stack output, not in amplify_outputs.json, so the web app never carries it.
  void new CfnOutput(backend.stack, "DrawerExportBucket", { value: exportBucket.bucketName });
}
