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
    /** The Archive that archived it, which Undo from the Archived row takes back; absent otherwise. */
    archivedIn: a.id(),
  }),
  IdeasView: a.customType({ outcome: a.string().required(), reason: a.string(), ideas: a.ref("Idea").array() }),
  Circle: a.customType({ id: a.id().required(), name: a.string().required() }),
  Answer: a.customType({ outcome: a.string().required(), reason: a.string() }),
  /** The Circle only when the link lets you in. */
  JoinCheck: a.customType({ outcome: a.string().required(), circle: a.ref("Circle") }),

  // A Project's page (slice 2). Words are only on the Project and its lines, never on an action.
  Mark: a.customType({ by: a.id().required(), at: a.string().required() }),
  /** A line's earlier words keep its Waiting on name and link with them, so Undo puts back an old name or address. */
  EarlierWords: a.customType({ words: a.string().required(), waitOn: a.string(), link: a.ref("Link"), activityId: a.id().required() }),
  Project: a.customType({
    id: a.id().required(),
    createdBy: a.id().required(),
    createdAt: a.string().required(),
    title: a.string().required(),
    /** Titles a rename replaced; the editor sends the newest one's activity back (`lastChange`). */
    earlier: a.ref("EarlierWords").required().array().required(),
    lastActivity: a.id().required(),
    lastActivityAt: a.string().required(),
    /** Who archived it, and when: it's then in the Archived row, read-only until brought back. */
    archived: a.ref("Mark"),
    /** On the Projects list only: how many of the reader's open Ticks are here. */
    forYou: a.integer(),
  }),
  Line: a.customType({
    id: a.id().required(),
    projectId: a.id().required(),
    createdBy: a.id().required(),
    createdAt: a.string().required(),
    kind: a.string().required(),
    words: a.string().required(),
    position: a.string().required(),
    earlier: a.ref("EarlierWords").required().array().required(),
    listItem: a.boolean(),
    done: a.ref("Mark"),
    dropped: a.ref("Mark"),
    link: a.ref("Link"),
    // MODEL §3: ids and dates as fields; the Waiting on name is text, with the words. No date in the words.
    todo: a.id(),
    date: a.string(),
    waitOn: a.string(),
    since: a.string(),
    chased: a.string(),
    ended: a.ref("Mark"),
  }),
  /** A web address on a line; its words are the name. `title` is fetched by the server (up to 3 tries) for a bare link. */
  Link: a.customType({ url: a.string().required(), title: a.string() }),
  /** An action's before and after: a line's fields, or a Project's (`removedAt`, `archived`). */
  LineFields: a.customType({
    kind: a.string(),
    listItem: a.boolean(),
    done: a.ref("Mark"),
    dropped: a.ref("Mark"),
    removedAt: a.string(),
    archived: a.ref("Mark"),
    todo: a.id(),
    date: a.string(),
    since: a.string(),
    chased: a.string(),
    ended: a.ref("Mark"),
  }),
  IdeaFields: a.customType({ state: a.string().required(), archivedIn: a.id() }),
  /** The Idea an action sorted: sent only to that Idea's author. */
  SortedIdea: a.customType({ id: a.id().required(), before: a.ref("IdeaFields").required(), after: a.ref("IdeaFields").required() }),
  /** Where a move took one line from and to: position keys, never words. */
  Moved: a.customType({ from: a.string().required(), to: a.string().required() }),
  PageActivity: a.customType({
    id: a.id().required(),
    by: a.id().required(),
    at: a.string().required(),
    verb: a.string().required(),
    projectId: a.id().required(),
    lineId: a.id(),
    /** A paste's lines, in place of `lineId`: its Undo takes them all back at once. */
    lineIds: a.id().array(),
    /** A move's keys, one for each of `lineIds`: its Undo puts each line back. */
    moved: a.ref("Moved").required().array(),
    before: a.ref("LineFields"),
    after: a.ref("LineFields").required(),
    reworded: a.boolean(),
    idea: a.ref("SortedIdea"),
    undoes: a.id(),
  }),
  /** Who's who on screen: every Member's name, including ones who've left, whose lines stay theirs. */
  /** `leftAt` set for a former Member, whose name a line typed now doesn't read (slice 3a). */
  MemberName: a.customType({ personId: a.id().required(), name: a.string().required(), leftAt: a.string() }),
  ProjectsView: a.customType({
    outcome: a.string().required(),
    reason: a.string(),
    projects: a.ref("Project").required().array(),
    reader: a.id(),
    names: a.ref("MemberName").required().array(),
    /** The Circle's, whose today a line typed is read against (Europe/London for Home). */
    timeZone: a.string(),
  }),
  PageView: a.customType({
    outcome: a.string().required(),
    reason: a.string(),
    project: a.ref("Project"),
    lines: a.ref("Line").required().array(),
    activity: a.ref("PageActivity").required().array(),
    reader: a.id(),
    names: a.ref("MemberName").required().array(),
    /** The Circle's, whose today a line typed is read against (Europe/London for Home). */
    timeZone: a.string(),
  }),

  ideas: a
    .query()
    .arguments({ circleId: a.id().required() })
    .returns(a.ref("IdeasView"))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(drawerApi)),
  /** Every Project in the Circle you may see, the one with the newest action first. */
  projects: a
    .query()
    .arguments({ circleId: a.id().required() })
    .returns(a.ref("ProjectsView"))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(drawerApi)),
  /** One Project's page: its lines in order and the actions on it. */
  project: a
    .query()
    .arguments({ circleId: a.id().required(), projectId: a.id().required() })
    .returns(a.ref("PageView"))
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
  /**
   * A bare link's title, fetched by the server (up to 3 tries) and stored. The phone asks after the line's add
   * is answered, apart from its save queue. The title, or null.
   */
  linkTitle: a
    .mutation()
    .arguments({ circleId: a.id().required(), projectId: a.id().required(), lineId: a.id().required() })
    .returns(a.string())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(drawerApi)),
  /** The Join step's check of a link, before a name is asked for: works, alreadyMember or doesntWork. */
  checkInvite: a
    .query()
    .arguments({ token: a.string().required() })
    .returns(a.ref("JoinCheck"))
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
