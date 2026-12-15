import { defineFunction } from "@aws-amplify/backend";

/** Every query and mutation in the schema (ADR 0003 §4.3). Its table is added in backend.ts. */
export const drawerApi = defineFunction({
  name: "drawer-api",
  entry: "./handler.ts",
  runtime: 24,
  architecture: "arm64",
  timeoutSeconds: 10,
});
