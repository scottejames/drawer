import { defineFunction } from "@aws-amplify/backend";
import { timeoutSeconds } from "./sweep";

/**
 * The nightly clean-up (MODEL §7): erases lines dropped or ended over an hour before, with their history. 02:00 in
 * London, by the clock there in summer and winter, when nobody is likely to be using Drawer. Its table is added in
 * backend.ts.
 */
export const sweeper = defineFunction({
  name: "sweeper",
  entry: "./handler.ts",
  runtime: 24,
  architecture: "arm64",
  timeoutSeconds,
  schedule: { cron: "0 2 * * ?", timezone: "Europe/London" },
});
