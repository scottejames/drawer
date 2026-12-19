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

test("a sandbox makes no weekly export (no bucket, schedule or bucket output) and keeps the table's protections; it has the nightly clean-up, to test", async () => {
  const { backend } = await import("./backend");
  const stacks = backend.stack.node.findAll().filter(Stack.isStack).map((stack) => Template.fromStack(stack));
  const schedules = stacks.flatMap((template) => Object.entries(template.findResources("AWS::Scheduler::Schedule")));
  expect(schedules.map(([id]) => id)).toEqual([expect.stringMatching(/^sweeper/)]);
  expect(JSON.stringify(schedules)).not.toContain("exportTableToPointInTime");
  expect(Object.keys(Template.fromStack(backend.stack).findOutputs("DrawerExportBucket"))).toEqual([]);
  // Amplify keeps its own buckets elsewhere; the export bucket would sit beside the table.
  const api = Template.fromStack(Stack.of(backend.drawerApi.resources.lambda));
  api.resourceCountIs("AWS::S3::Bucket", 0);
  api.hasResourceProperties("AWS::DynamoDB::Table", {
    PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true },
    DeletionProtectionEnabled: true,
  });
}, 60_000);
