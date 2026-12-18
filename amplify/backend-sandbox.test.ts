// Synthesises the backend as a per-developer sandbox. Its own file, because Amplify allows one backend per process.
import { Stack } from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { expect, test } from "vitest";

process.env["CDK_CONTEXT_JSON"] = JSON.stringify({
  "amplify-backend-namespace": "drawer",
  "amplify-backend-name": "someone",
  "amplify-backend-type": "sandbox",
});
process.env["DRAWER_MAIL_FROM"] = "sign-in@example.org";

test("a sandbox has no export bucket, schedule or output, and the same table", async () => {
  const { backend } = await import("./backend");
  const stacks = backend.stack.node.findAll().filter(Stack.isStack).map((stack) => Template.fromStack(stack));
  expect(stacks.flatMap((template) => Object.keys(template.findResources("AWS::Scheduler::Schedule")))).toEqual([]);
  expect(JSON.stringify(Template.fromStack(backend.stack).toJSON())).not.toContain("drawerExportBucket");
  // Amplify keeps its own buckets elsewhere; the export bucket would sit beside the table.
  const api = Template.fromStack(Stack.of(backend.drawerApi.resources.lambda));
  api.resourceCountIs("AWS::S3::Bucket", 0);
  api.hasResourceProperties("AWS::DynamoDB::Table", {
    PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true },
    DeletionProtectionEnabled: true,
  });
}, 60_000);
