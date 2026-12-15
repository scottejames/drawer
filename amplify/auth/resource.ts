import { defineAuth } from "@aws-amplify/backend";

/**
 * The address sign-in codes come from, set when deploying (docs/rounds/backend-deploy-plan.md).
 * The repo is public, so no real domain is written here.
 */
export const mailFrom = mailFromEnvironment(process.env["DRAWER_MAIL_FROM"]);

// Cognito's passwordless email code, sent through SES (ADR 0003 §4.3, question 3). backend.ts
// adds what Amplify can't express: the Essentials plan, no self-sign-up, and no password flows.
export const auth = defineAuth({
  loginWith: { email: { otpLogin: true } },
  passwordlessOptions: { preferredChallenge: "EMAIL_OTP" },
  senders: { email: { fromEmail: mailFrom.address, fromName: "Drawer" } },
});

function mailFromEnvironment(address: string | undefined): { address: string; domain: string } {
  const domain = address?.match(/^[^@\s]+@([^@\s]+\.[^@\s]+)$/)?.[1];
  if (address === undefined || domain === undefined) {
    throw new Error("Set DRAWER_MAIL_FROM to the address sign-in codes come from (docs/rounds/backend-deploy-plan.md)");
  }
  return { address, domain };
}
