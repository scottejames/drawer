import {
  AdminCreateUserCommand,
  AdminGetUserCommand,
  CognitoIdentityProviderClient,
  UserNotFoundException,
  UsernameExistsException,
} from "@aws-sdk/client-cognito-identity-provider";
import { describe, expect, test, vi } from "vitest";
import { cognitoUserPool } from "./user-pool";

const pool = "eu-west-2_Example";
const username = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

/** A Cognito client whose every call is answered by `answer`, so nothing reaches AWS. */
function clientAnswering(answer: (command: unknown) => unknown) {
  const client = new CognitoIdentityProviderClient({ region: "eu-west-2" });
  const send = vi.spyOn(client, "send").mockImplementation(async (command: unknown) => answer(command) as never);
  return { client, send };
}

const withAttributes = (attributes: Record<string, string>) => ({
  Username: username,
  UserAttributes: Object.entries(attributes).map(([Name, Value]) => ({ Name, Value })),
});

describe("the signed-in person's email", () => {
  test("is looked up by their username with AdminGetUser, and returned when Cognito has verified it", async () => {
    const { client, send } = clientAnswering(() => withAttributes({ email: "jo@example.com", email_verified: "true" }));
    expect(await cognitoUserPool(client, pool).verifiedEmail(username)).toBe("jo@example.com");
    const [sent] = send.mock.calls[0] ?? [];
    expect(sent).toBeInstanceOf(AdminGetUserCommand);
    expect((sent as AdminGetUserCommand).input).toEqual({ UserPoolId: pool, Username: username });
  });

  test("is lower-cased, as an Invite's email is, whatever case Cognito holds it in", async () => {
    const { client } = clientAnswering(() => withAttributes({ email: "Jo@Example.com", email_verified: "true" }));
    expect(await cognitoUserPool(client, pool).verifiedEmail(username)).toBe("jo@example.com");
  });

  test.each([
    ["not verified", withAttributes({ email: "jo@example.com", email_verified: "false" })],
    ["with no verified flag", withAttributes({ email: "jo@example.com" })],
    ["with no attributes at all", { Username: username }],
  ])("is none when %s", async (_what, found) => {
    const { client } = clientAnswering(() => found);
    expect(await cognitoUserPool(client, pool).verifiedEmail(username)).toBeUndefined();
  });

  test("a username Cognito doesn't know is thrown, so the join gets the plain error, as for any caller with none", async () => {
    const { client } = clientAnswering(() => {
      throw new UserNotFoundException({ message: "User does not exist.", $metadata: {} });
    });
    await expect(cognitoUserPool(client, pool).verifiedEmail(username)).rejects.toThrow(UserNotFoundException);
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
