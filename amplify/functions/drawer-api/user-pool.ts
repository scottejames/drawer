import {
  AdminCreateUserCommand,
  ListUsersCommand,
  UsernameExistsException,
  type CognitoIdentityProviderClient,
} from "@aws-sdk/client-cognito-identity-provider";
import type { UserPool } from "./api";

/**
 * The user pool, through Cognito's admin API. The app's token is an access token, which carries no
 * email, so the email is looked up here, server-side, with whether Cognito has verified it.
 */
export function cognitoUserPool(client: CognitoIdentityProviderClient, userPoolId: string): UserPool {
  return {
    verifiedEmail: async (cognitoSub) => {
      // The sub comes from AppSync's verified identity, never from the request's arguments.
      const found = await client.send(new ListUsersCommand({ UserPoolId: userPoolId, Filter: `sub = "${cognitoSub}"`, Limit: 1 }));
      const attributes = found.Users?.[0]?.Attributes ?? [];
      const value = (name: string) => attributes.find((attribute) => attribute.Name === name)?.Value;
      return value("email_verified") === "true" ? value("email") : undefined;
    },
    letSignIn: async (email) => {
      try {
        await client.send(
          new AdminCreateUserCommand({
            UserPoolId: userPoolId,
            Username: email,
            // Verified, so the emailed code can go to it; signing in with that code is what proves it's theirs.
            UserAttributes: [
              { Name: "email", Value: email },
              { Name: "email_verified", Value: "true" },
            ],
            // No welcome email: the inviter sends the link themselves.
            MessageAction: "SUPPRESS",
          }),
        );
      } catch (error) {
        // Already able to sign in (invited before, or in another Circle): nothing to do.
        if (!(error instanceof UsernameExistsException)) throw error;
      }
    },
  };
}
