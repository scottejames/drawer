import { withinClockWindow, type ActivityId, type Reason } from "./domain";

const refusals: Record<Reason, string> = {
  invalid: "That didn't save. Check your phone's date and time are right, then try again.",
  changedSince: "This has changed since, so nothing was changed.",
  notFound: "That isn't in the Drawer any more.",
  tooManyChanges: "That has been changed too many times to change again.",
};

/** Why the server refused a command, in words. A command made over 10 minutes ago (it waited for Try again) is too old. */
export function whyRefused(commandId: ActivityId, reason: Reason): string {
  if (reason === "invalid" && !withinClockWindow(commandId, Date.now())) return "That waited too long to save, so it didn't. Try it again.";
  return refusals[reason];
}
