import {
  AdminCreateUserCommand,
  CognitoIdentityProviderClient,
  ListUsersCommand,
  UsernameExistsException,
} from "@aws-sdk/client-cognito-identity-provider";
import { describe, expect, test, vi } from "vitest";
import { cognitoUserPool } from "./user-pool";

const pool = "eu-west-2_Example";
const sub = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

/** A Cognito client whose every call is answered by `answer`, so nothing reaches AWS. */
function clientAnswering(answer: (command: unknown) => unknown) {
  const client = new CognitoIdentityProviderClient({ region: "eu-west-2" });
  const send = vi.spyOn(client, "send").mockImplementation(async (command: unknown) => answer(command) as never);
  return { client, send };
}

const withAttributes = (attributes: Record<string, string>) => ({
  Users: [{ Attributes: Object.entries(attributes).map(([Name, Value]) => ({ Name, Value })) }],
});

describe("the signed-in person's email", () => {
  test("is looked up by their sub, and returned when Cognito has verified it", async () => {
    const { client, send } = clientAnswering(() => withAttributes({ sub, email: "jo@example.com", email_verified: "true" }));
    expect(await cognitoUserPool(client, pool).verifiedEmail(sub)).toBe("jo@example.com");
    const [sent] = send.mock.calls[0] ?? [];
    expect(sent).toBeInstanceOf(ListUsersCommand);
    expect((sent as ListUsersCommand).input).toEqual({ UserPoolId: pool, Filter: `sub = "${sub}"`, Limit: 1 });
  });

  test.each([
    ["not verified", withAttributes({ sub, email: "jo@example.com", email_verified: "false" })],
    ["with no verified flag", withAttributes({ sub, email: "jo@example.com" })],
    ["for a sub Cognito doesn't have", { Users: [] }],
  ])("is none when %s", async (_what, found) => {
    const { client } = clientAnswering(() => found);
    expect(await cognitoUserPool(client, pool).verifiedEmail(sub)).toBeUndefined();
  });
});

describe("letting an invited email sign in", () => {
  test("creates the person in Cognito, verified, with no message: the inviter sends the link", async () => {
    const { client, send } = clientAnswering(() => ({}));
    await cognitoUserPool(client, pool).letSignIn("jo@example.com");
    const [sent] = send.mock.calls[0] ?? [];
    expect(sent).toBeInstanceOf(AdminCreateUserCommand);
    expect((sent as AdminCreateUserCommand).input).toEqual({
      UserPoolId: pool,
      Username: "jo@example.com",
      UserAttributes: [
        { Name: "email", Value: "jo@example.com" },
        { Name: "email_verified", Value: "true" },
      ],
      MessageAction: "SUPPRESS",
    });
  });

  test("is done already for an email that can sign in", async () => {
    const { client } = clientAnswering(() => {
      throw new UsernameExistsException({ message: "An account with the given email already exists.", $metadata: {} });
    });
    await expect(cognitoUserPool(client, pool).letSignIn("sam@example.com")).resolves.toBeUndefined();
  });

  test("any other failure is thrown, so the inviter sees an error and can try again", async () => {
    const { client } = clientAnswering(() => {
      throw new Error("Throttled");
    });
    await expect(cognitoUserPool(client, pool).letSignIn("jo@example.com")).rejects.toThrow("Throttled");
  });
});
