// Synthesises the whole backend locally (no AWS account is touched) and checks what would be deployed.
import { CfnElement, Stack } from "aws-cdk-lib";
import type { IFunction } from "aws-cdk-lib/aws-lambda";
import { Match, Template } from "aws-cdk-lib/assertions";
import { beforeAll, describe, expect, test } from "vitest";

// What Amplify passes to the CDK app for a branch deployment, where family data lives. A sandbox differs
// in Amplify forcing every removal policy to Delete (deletion protection still keeps the table), and in
// having no weekly export (backend-sandbox.test.ts). The address is a placeholder on a reserved domain.
process.env["CDK_CONTEXT_JSON"] = JSON.stringify({
  "amplify-backend-namespace": "drawer",
  "amplify-backend-name": "main",
  "amplify-backend-type": "branch",
});
process.env["DRAWER_MAIL_FROM"] = "sign-in@example.org";

let auth: Template;
let data: Template;
let api: Template;
/** The logical ids of the drawer-api and sweeper roles, which share the function stack. */
let apiRole: string;
let sweeperRole: string;
let root: Template;
let everyStack: Template[];
let schemaText: string;

beforeAll(async () => {
  const { backend } = await import("./backend");
  const { schema } = await import("./data/resource");
  auth = Template.fromStack(Stack.of(backend.auth.resources.userPool));
  data = Template.fromStack(Stack.of(backend.data.resources.graphqlApi));
  api = Template.fromStack(Stack.of(backend.drawerApi.resources.lambda));
  const roleOf = (lambda: IFunction) => Stack.of(lambda).getLogicalId(lambda.role?.node.defaultChild as CfnElement);
  apiRole = roleOf(backend.drawerApi.resources.lambda);
  sweeperRole = roleOf(backend.sweeper.resources.lambda);
  root = Template.fromStack(backend.stack);
  // Every stack, nested ones included, so a grant added anywhere later is caught too.
  everyStack = backend.stack.node.findAll().filter(Stack.isStack).map((stack) => Template.fromStack(stack));
  schemaText = schema.transform().schema;
}, 60_000);

function resourcesOf(type: string): Record<string, { Properties?: Record<string, unknown> }>[] {
  return everyStack.map((template) => template.findResources(type));
}

/** Every policy and managed policy in every stack, with what it's attached to. */
function everyPolicy(): unknown[] {
  return ["AWS::IAM::Policy", "AWS::IAM::ManagedPolicy"].flatMap((type) =>
    resourcesOf(type).flatMap((found) => Object.values(found)),
  );
}

type Statement = { Action: string | string[]; Resource: unknown };

/** Every statement in any policy, managed policy or role's inline policy, in every stack. */
function everyStatement(): Statement[] {
  const inline = resourcesOf("AWS::IAM::Role").flatMap((found) =>
    Object.values(found).flatMap((role) => (role.Properties?.["Policies"] ?? []) as unknown[]),
  );
  return [...everyPolicy(), ...inline].flatMap((policy) => {
    const holder = policy as { Properties?: { PolicyDocument?: { Statement?: Statement[] } }; PolicyDocument?: { Statement?: Statement[] } };
    return (holder.Properties?.PolicyDocument ?? holder.PolicyDocument)?.Statement ?? [];
  });
}

/** Every action any statement allows, in every stack. */
function everyAction(): string[] {
  return everyStatement().flatMap((statement) => [statement.Action].flat());
}

/** The schedules, in every stack, whose target names `target`. */
function schedulesTargeting(target: string): Record<string, { Properties?: Record<string, unknown> }>[] {
  return resourcesOf("AWS::Scheduler::Schedule").map((found) =>
    Object.fromEntries(Object.entries(found).filter(([, schedule]) => JSON.stringify(schedule.Properties?.["Target"]).includes(target))),
  );
}

/** Every statement in the drawer-api stack's policies attached to one role. */
function statementsFor(roleId: string): Statement[] {
  return Object.values(api.findResources("AWS::IAM::Policy"))
    .filter((policy) => JSON.stringify(policy.Properties.Roles).includes(`"${roleId}"`))
    .flatMap((policy) => (policy.Properties.PolicyDocument as { Statement: Statement[] }).Statement);
}


describe("sign-in", () => {
  test("nobody can change their own email to one they haven't verified, since a verified email is what lets them join by Circle", () => {
    auth.hasResourceProperties("AWS::Cognito::UserPool", {
      UserAttributeUpdateSettings: { AttributesRequireVerificationBeforeUpdate: Match.arrayWith(["email"]) },
    });
  });

  test("is by an emailed one-time code, on the Essentials plan passwordless sign-in needs", () => {
    auth.hasResourceProperties("AWS::Cognito::UserPool", {
      UserPoolTier: "ESSENTIALS",
      Policies: Match.objectLike({ SignInPolicy: { AllowedFirstAuthFactors: Match.arrayWith(["EMAIL_OTP"]) } }),
    });
  });

  test("has no self-sign-up: only the seed or an invite creates a person", () => {
    auth.hasResourceProperties("AWS::Cognito::UserPool", { AdminCreateUserConfig: { AllowAdminCreateUserOnly: true } });
  });

  test("there is no forgot-password route to setting a password: only an administrator can recover an account", () => {
    auth.hasResourceProperties("AWS::Cognito::UserPool", {
      AccountRecoverySetting: { RecoveryMechanisms: [{ Name: "admin_only", Priority: 1 }] },
    });
  });

  test("the app can only start the choice-based flow (which offers the code) and refresh: no password or custom flows", () => {
    auth.hasResourceProperties("AWS::Cognito::UserPoolClient", {
      ExplicitAuthFlows: ["ALLOW_USER_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"],
    });
  });

  test("sign-in answers alike whether or not an email has an account, so nobody can find out who uses Drawer", () => {
    auth.hasResourceProperties("AWS::Cognito::UserPoolClient", { PreventUserExistenceErrors: "ENABLED" });
  });

  test("codes are sent through SES from the address set at deploy time, on its verified domain", () => {
    auth.hasResourceProperties("AWS::Cognito::UserPool", {
      EmailConfiguration: {
        EmailSendingAccount: "DEVELOPER",
        From: "Drawer <sign-in@example.org>",
        SourceArn: Match.objectLike({ "Fn::Join": ["", Match.arrayWith([":identity/example.org"])] }),
      },
    });
  });
});

describe("nothing but a signed-in person reaches the data", () => {
  test("the identity pool hands out no guest credentials", () => {
    auth.hasResourceProperties("AWS::Cognito::IdentityPool", { AllowUnauthenticatedIdentities: false });
  });

  test("neither identity-pool role is granted anything", () => {
    const roles = Object.fromEntries(
      Object.entries(auth.findResources("AWS::IAM::Role")).filter(([, role]) =>
        JSON.stringify(role.Properties.AssumeRolePolicyDocument).includes("cognito-identity.amazonaws.com"),
      ),
    );
    expect(Object.keys(roles)).toHaveLength(2);
    for (const role of Object.values(roles)) {
      expect(role.Properties.Policies ?? []).toEqual([]);
      expect(role.Properties.ManagedPolicyArns ?? []).toEqual([]);
    }
    // Other stacks name the roles through parameters with their own hashes, so match the role name, not its id.
    expect(JSON.stringify(everyPolicy())).not.toMatch(/authenticatedUserRole/i);
  });

  test("the API takes user-pool tokens, and has no API key", () => {
    data.hasResourceProperties("AWS::AppSync::GraphQLApi", { AuthenticationType: "AMAZON_COGNITO_USER_POOLS" });
    expect(JSON.stringify(everyStack.map((template) => template.toJSON()))).not.toContain("API_KEY");
    expect(resourcesOf("AWS::AppSync::ApiKey").flatMap((found) => Object.keys(found))).toEqual([]);
  });

  test("Amplify's IAM mode is the only other one, and no role here may call the API with it", () => {
    data.hasResourceProperties("AWS::AppSync::GraphQLApi", {
      AdditionalAuthenticationProviders: [{ AuthenticationType: "AWS_IAM" }],
    });
    expect(everyAction()).toContain("dynamodb:GetItem");
    expect(everyAction().filter((action) => /^(appsync:(GraphQL|\*)|\*)$/.test(action))).toEqual([]);
  });

  test("every operation is for signed-in people only, and there are no a.model() tables", () => {
    for (const operation of ["ideas(", "circles", "invitedTo", "act(", "projects(", "project(", "checkInvite(", "joinCircle(", "linkTitle("]) {
      expect(schemaText).toMatch(new RegExp(`${operation.replace("(", "\\(")}[^\\n]*@auth\\(rules: \\[\\{allow: private\\}\\]\\)`));
    }
    expect(schemaText).not.toContain("@model");
    expect(resourcesOf("AWS::DynamoDB::Table").flatMap((found) => Object.keys(found))).toHaveLength(1);
  });
});

test("an action on a page in the API carries ids and fields, never words", () => {
  const pageActivity = /type PageActivity\b[^{]*\{([^}]*)\}/.exec(schemaText)?.[1] ?? "";
  expect(pageActivity).toContain("after: LineFields!");
  expect(pageActivity).not.toMatch(/\b(words|title|text)\b/);
});

test("a paste's action in the API names every line it added, for its Undo and Redo (Scott, 16 Dec)", () => {
  expect(schemaText).toMatch(/type PageActivity\b[^{]*\{[^}]*\blineIds: \[ID\]\n/);
});

test("a move's action in the API holds each line's keys, so the app can offer its Undo and say where it went", () => {
  expect(schemaText).toMatch(/type PageActivity\b[^{]*\{[^}]*\bmoved: \[Moved!\]\n/);
  expect(schemaText).toMatch(/type Moved\b[^{]*\{\s*from: String!\n\s*to: String!\n/);
});

test("the Projects list and a page name their reader and every Member, for who added or did what", () => {
  for (const view of ["ProjectsView", "PageView"]) {
    expect(schemaText).toMatch(new RegExp(`type ${view}\\b[^{]*\\{[^}]*\\breader: ID\\n[^}]*\\bnames: \\[MemberName!\\]\\n`));
  }
  expect(schemaText).toMatch(/type MemberName\b[^{]*\{\s*personId: ID!\n\s*name: String!\n/);
});

test("the Join step's check of a link answers with an outcome and, only when it lets you in, the Circle", () => {
  expect(schemaText).toMatch(/checkInvite\(token: String!\): JoinCheck/);
  expect(schemaText).toMatch(/type JoinCheck\b[^{]*\{\s*outcome: String!\n\s*circle: Circle\n\s*\}/);
});

test("an Idea in the API carries the id of the Archive that archived it, for Undo from the Archived row", () => {
  expect(schemaText).toMatch(/type Idea\b[^{]*\{[^}]*\barchivedIn: ID\n/);
});

test("a line in the API carries its link, an address and the title fetched once (Scott, 16 Dec)", () => {
  expect(schemaText).toMatch(/type Line\b[^{]*\{[^}]*\blink: Link\n/);
  expect(schemaText).toMatch(/type Link\b[^{]*\{\s*url: String!\n\s*title: String\n/);
});

test("a line's earlier words keep its Waiting on name and link, and nothing in the API holds a date as typed (#95)", () => {
  expect(schemaText).toMatch(/type EarlierWords\b[^{]*\{[^}]*\bwaitOn: String\n[^}]*\blink: Link\n/);
  expect(schemaText).not.toContain("dateText");
});

describe("the table (ADR 0003 §7)", () => {
  test("is in the drawer-api function's stack, keyed PK and SK, with no indexes", () => {
    api.resourceCountIs("AWS::DynamoDB::Table", 1);
    const [table] = Object.values(api.findResources("AWS::DynamoDB::Table"));
    expect(table?.Properties.KeySchema).toEqual([
      { AttributeName: "PK", KeyType: "HASH" },
      { AttributeName: "SK", KeyType: "RANGE" },
    ]);
    expect(table?.Properties.GlobalSecondaryIndexes).toBeUndefined();
    expect(table?.Properties.LocalSecondaryIndexes).toBeUndefined();
  });

  test("is on-demand, with point-in-time recovery, deletion protection and TTL on expiresAt", () => {
    api.hasResourceProperties("AWS::DynamoDB::Table", {
      BillingMode: "PAY_PER_REQUEST",
      PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true },
      DeletionProtectionEnabled: true,
      TimeToLiveSpecification: { AttributeName: "expiresAt", Enabled: true },
    });
  });

  test("its name is in amplify_outputs.json, for the seed", () => {
    root.hasOutput("customOutputs", {
      Value: { "Fn::Join": ["", Match.arrayWith([Match.stringLikeRegexp('"drawerTable":"$'), Match.objectLike({ "Fn::GetAtt": Match.arrayWith([Match.stringLikeRegexp("DrawerTable")]) })])] },
    });
  });

  test("is kept if the stack is deleted, so family data is never removed by a deploy", () => {
    api.hasResource("AWS::DynamoDB::Table", { DeletionPolicy: "Retain", UpdateReplacePolicy: "Retain" });
  });
});

describe("the drawer-api Lambda", () => {
  test("runs on Node 24, arm64, and is told the table's name", () => {
    const [table] = Object.keys(api.findResources("AWS::DynamoDB::Table"));
    api.hasResourceProperties("AWS::Lambda::Function", {
      Runtime: "nodejs24.x",
      Architectures: ["arm64"],
      Environment: { Variables: Match.objectLike({ DRAWER_TABLE: { Ref: table } }) },
    });
  });

  test("may only get, query, put, update, delete and condition-check items in the one table (joining deletes the invite)", () => {
    const [table] = Object.keys(api.findResources("AWS::DynamoDB::Table"));
    const statements = statementsFor(apiRole);
    const onData = statements.filter((statement) => JSON.stringify(statement.Action).includes("dynamodb:"));
    expect(onData).toEqual([
      {
        Effect: "Allow",
        Action: [
          "dynamodb:GetItem",
          "dynamodb:Query",
          "dynamodb:PutItem",
          "dynamodb:UpdateItem",
          "dynamodb:DeleteItem",
          "dynamodb:ConditionCheckItem",
        ],
        Resource: { "Fn::GetAtt": [table, "Arn"] },
      },
    ]);
  });

  test("may only read one person's email and create an invited person, in the one user pool, and is told its id", () => {
    const statements = statementsFor(apiRole);
    const onCognito = statements.filter((statement) => JSON.stringify(statement.Action).includes("cognito-idp:"));
    expect(onCognito).toEqual([
      { Effect: "Allow", Action: ["cognito-idp:AdminGetUser", "cognito-idp:AdminCreateUser"], Resource: expect.anything() },
    ]);
    expect(JSON.stringify(onCognito[0]?.Resource)).toMatch(/UserPool/);
    api.hasResourceProperties("AWS::Lambda::Function", {
      Environment: { Variables: Match.objectLike({ DRAWER_USER_POOL: Match.objectLike({ Ref: Match.stringLikeRegexp("UserPool") }) }) },
    });
    expect(everyAction().filter((action) => action.startsWith("cognito-idp:"))).toEqual(["cognito-idp:AdminGetUser", "cognito-idp:AdminCreateUser"]);
  });

  test("no other role anywhere is granted anything on DynamoDB but the weekly export and the nightly clean-up", () => {
    expect(everyAction().filter((action) => action.startsWith("dynamodb:")).toSorted()).toEqual(
      [
        "dynamodb:GetItem",
        "dynamodb:Query",
        "dynamodb:PutItem",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem",
        "dynamodb:ConditionCheckItem",
        "dynamodb:ExportTableToPointInTime",
        // The nightly clean-up's (below).
        "dynamodb:Scan",
        "dynamodb:Query",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem",
      ].toSorted(),
    );
  });
});

describe("the weekly export to S3, production's second copy", () => {
  function only<T>(found: Record<string, T>[]): [string, T] {
    const entries = found.flatMap((resources) => Object.entries(resources));
    expect(entries).toHaveLength(1);
    return entries[0] as [string, T];
  }

  test("goes into a private, SSL-only, S3-encrypted, versioned bucket, kept if the stack goes, each file gone about 91 days after it's written", () => {
    api.hasResource("AWS::S3::Bucket", { DeletionPolicy: "Retain", UpdateReplacePolicy: "Retain" });
    api.hasResourceProperties("AWS::S3::Bucket", {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
      BucketEncryption: { ServerSideEncryptionConfiguration: [{ ServerSideEncryptionByDefault: { SSEAlgorithm: "AES256" } }] },
      VersioningConfiguration: { Status: "Enabled" },
      LifecycleConfiguration: {
        Rules: [Match.objectLike({ Status: "Enabled", ExpirationInDays: 90, NoncurrentVersionExpiration: { NoncurrentDays: 1 } })],
      },
    });
    api.hasResourceProperties("AWS::S3::BucketPolicy", {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({ Effect: "Deny", Condition: { Bool: { "aws:SecureTransport": "false" } } }),
        ]),
      },
    });
    api.resourceCountIs("AWS::S3::Bucket", 1);
  });

  test("runs every Sunday at 3am London time, exporting the one table into that bucket as DynamoDB JSON, with no Lambda", () => {
    const [table] = Object.keys(api.findResources("AWS::DynamoDB::Table"));
    const [bucket] = Object.keys(api.findResources("AWS::S3::Bucket"));
    const [, schedule] = only(schedulesTargeting("aws-sdk:dynamodb:exportTableToPointInTime"));
    expect(schedule.Properties).toMatchObject({
      ScheduleExpression: "cron(0 3 ? * SUN *)",
      ScheduleExpressionTimezone: "Europe/London",
      FlexibleTimeWindow: { Mode: "OFF" },
      Target: { Arn: "arn:aws:scheduler:::aws-sdk:dynamodb:exportTableToPointInTime" },
    });
    const target = schedule.Properties?.["Target"] as { Input: unknown } | undefined;
    const input = JSON.stringify(target?.Input);
    expect(input).toContain(`"Fn::GetAtt":["${table}","Arn"]`);
    expect(input).toContain(`{"Ref":"${bucket}"}`);
    expect(input).toContain('\\"ExportFormat\\":\\"DYNAMODB_JSON\\"');
    // The two Lambdas are drawer-api and the nightly clean-up's sweeper.
    api.resourceCountIs("AWS::Lambda::Function", 2);
  });

  test("its role may only be taken on by Scheduler for this account, and may only export the one table and write into that bucket", () => {
    const [table] = Object.keys(api.findResources("AWS::DynamoDB::Table"));
    const [bucket] = Object.keys(api.findResources("AWS::S3::Bucket"));
    const [roleId, role] = only(
      resourcesOf("AWS::IAM::Role").map((found) =>
        // The sweeper's schedule has a Scheduler role of its own, Amplify's, which may only run the sweeper.
        Object.fromEntries(Object.entries(found).filter(([id, each]) => id.startsWith("ExportRole") && JSON.stringify(each).includes("scheduler.amazonaws.com"))),
      ),
    );
    expect(role.Properties?.["AssumeRolePolicyDocument"]).toMatchObject({
      Statement: [
        {
          Effect: "Allow",
          Action: "sts:AssumeRole",
          Principal: { Service: "scheduler.amazonaws.com" },
          Condition: { StringEquals: { "aws:SourceAccount": { Ref: "AWS::AccountId" } } },
        },
      ],
    });
    expect(role.Properties?.["ManagedPolicyArns"]).toBeUndefined();
    expect(statementsFor(roleId)).toEqual([
      { Effect: "Allow", Action: "dynamodb:ExportTableToPointInTime", Resource: { "Fn::GetAtt": [table, "Arn"] } },
      {
        Effect: "Allow",
        Action: ["s3:PutObject", "s3:AbortMultipartUpload", "s3:PutObjectAcl"],
        Resource: { "Fn::Join": ["", [{ "Fn::GetAtt": [bucket, "Arn"] }, "/*"]] },
      },
    ]);
  });

  test("nothing else may touch the bucket's files, and nothing anywhere may read every bucket", () => {
    const [bucket] = Object.keys(api.findResources("AWS::S3::Bucket"));
    const naming = everyPolicy().filter((policy) => JSON.stringify(policy).includes("ExportBucket"));
    expect(naming).toHaveLength(1);
    expect(JSON.stringify(naming)).toContain('"ExportRole');
    expect(JSON.stringify(naming)).not.toMatch(/"s3:(Get|List|Delete)/);
    expect(bucket).toMatch(/^ExportBucket/);
    const readsEverything = everyStatement().filter(
      (statement) =>
        statement.Resource === "*" && [statement.Action].flat().some((action) => /^(s3:(Get|\*)|\*$)/.test(action)),
    );
    expect(readsEverything).toEqual([]);
  });

  test("the bucket's name is a stack output for the restore drill, and isn't in amplify_outputs.json", () => {
    root.hasOutput("DrawerExportBucket", { Value: Match.objectLike({ "Fn::GetAtt": Match.arrayWith([Match.stringLikeRegexp("ExportBucket")]) }) });
    expect(JSON.stringify(root.findOutputs("customOutputs"))).not.toMatch(/ExportBucket/);
  });
});

describe("the nightly clean-up (MODEL §7)", () => {
  test("runs at 02:00 London time every night, summer and winter, on the sweeper Lambda", () => {
    const [lambda] = Object.entries(api.findResources("AWS::Lambda::Function")).filter(([, found]) => JSON.stringify(found.Properties.Role).includes(sweeperRole));
    expect(lambda).toBeDefined();
    const schedules = schedulesTargeting(lambda?.[0] ?? "no sweeper").flatMap((found) => Object.values(found));
    expect(schedules).toHaveLength(1);
    expect(schedules[0]?.Properties).toMatchObject({ ScheduleExpression: "cron(0 2 * * ? *)", ScheduleExpressionTimezone: "Europe/London", State: "ENABLED" });
  });

  test("runs on Node 24, arm64, for at most 5 minutes, and is told the table's name", () => {
    const [table] = Object.keys(api.findResources("AWS::DynamoDB::Table"));
    api.hasResourceProperties("AWS::Lambda::Function", {
      Role: Match.objectLike({ "Fn::GetAtt": [sweeperRole, "Arn"] }),
      Runtime: "nodejs24.x",
      Architectures: ["arm64"],
      Timeout: 300,
      Environment: { Variables: Match.objectLike({ DRAWER_TABLE: { Ref: table } }) },
    });
  });

  test("may only scan the one table for Circles' ids, and query, update and delete only inside a Circle: no put, no other table, no Cognito", () => {
    const [table] = Object.keys(api.findResources("AWS::DynamoDB::Table"));
    expect(statementsFor(sweeperRole).filter((statement) => JSON.stringify(statement.Action).match(/dynamodb:|cognito|\*/))).toEqual([
      {
        Effect: "Allow",
        Action: "dynamodb:Scan",
        Resource: { "Fn::GetAtt": [table, "Arn"] },
        // Only the attributes store.ts's Scan names: the projected id, and the SK its filter reads. DynamoDB counts the
        // table's keys as read too, so PK must be listed or every Scan is refused (seen on the sandbox).
        Condition: {
          StringEquals: { "dynamodb:Select": "SPECIFIC_ATTRIBUTES" },
          "ForAllValues:StringEquals": { "dynamodb:Attributes": ["id", "PK", "SK"] },
        },
      },
      {
        Effect: "Allow",
        Action: ["dynamodb:Query", "dynamodb:UpdateItem", "dynamodb:DeleteItem"],
        Resource: { "Fn::GetAtt": [table, "Arn"] },
        // A Circle's partition (store.ts keys): never a person's, a sign-in's or an invite's.
        Condition: { "ForAllValues:StringLike": { "dynamodb:LeadingKeys": ["C#*"] } },
      },
    ]);
  });
});
