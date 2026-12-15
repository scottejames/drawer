import { a, defineData, type ClientSchema } from "@aws-amplify/backend";
import { drawerApi } from "../functions/drawer-api/resource";

// Custom types and operations only, every one answered by drawer-api: no a.model() tables (ADR 0003 §4.3, §7).
// The handler checks membership and applies the domain's visibility rules; the schema only requires sign-in.
export const schema = a.schema({
  Idea: a.customType({
    id: a.id().required(),
    text: a.string().required(),
    state: a.string().required(),
    createdAt: a.string().required(),
    /** The Delete that deleted it, which Undo from the Deleted row takes back; absent otherwise. */
    deletedIn: a.id(),
  }),
  IdeasView: a.customType({ outcome: a.string().required(), reason: a.string(), ideas: a.ref("Idea").array() }),
  Circle: a.customType({ id: a.id().required(), name: a.string().required() }),
  Answer: a.customType({ outcome: a.string().required(), reason: a.string() }),

  ideas: a
    .query()
    .arguments({ circleId: a.id().required() })
    .returns(a.ref("IdeasView"))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(drawerApi)),
  circles: a
    .query()
    .returns(a.ref("Circle").array())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(drawerApi)),
  /** The Circles your verified email has a working invite to, by name only: to join without the link. */
  invitedTo: a
    .query()
    .returns(a.ref("Circle").array())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(drawerApi)),
  /** Every command, as JSON with the shared types in src/domain (ADR 0003 question 13). */
  act: a
    .mutation()
    .arguments({ command: a.json().required() })
    .returns(a.ref("Answer"))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(drawerApi)),
  /** By the link's token, or by a Circle from invitedTo: exactly one of the two. */
  joinCircle: a
    .mutation()
    .arguments({ token: a.string(), circleId: a.id(), name: a.string().required() })
    .returns(a.ref("Answer"))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(drawerApi)),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({ schema, authorizationModes: { defaultAuthorizationMode: "userPool" } });
