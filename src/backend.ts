// The app's one seam to AWS: screens talk to these two shapes, never to Amplify (ENGINEERING §2).
// amplify-backend.ts is the real one; fake-backend.ts stands in for tests and the end-to-end run.
// Nothing here throws: a network or server failure comes back as `failed`, for the screen to say so plainly.
import type { Circle, Command, Idea, JoinRefusal, LineId, PageView, ProjectId, ProjectsView, Reason } from "./domain";

export interface Backend {
  signIn: SignIn;
  api: DrawerApi;
}

/** Cognito's emailed one-time code (ADR 0003 §4.3): no passwords anywhere. */
export interface SignIn {
  isSignedIn(): Promise<boolean>;
  /** `codeSent` whether or not the email has an account: nothing here may tell them apart. */
  sendCode(email: string): Promise<"codeSent" | "tooManyTries" | "failed">;
  /** The code from the email just sent by sendCode. */
  confirmCode(code: string): Promise<"signedIn" | "wrongCode" | "expired" | "tooManyTries" | "failed">;
  /** Never fails: a failure is logged, and the app has already left the signed-in screens. */
  signOut(): Promise<void>;
}

/** What the API sends of an Idea (amplify/data/resource.ts). */
export type IdeaShown = Pick<Idea, "id" | "text" | "state" | "archivedIn">;

export type Failed = { outcome: "failed" };

/** A Circle as these reads name it: by name only. */
export type CircleNamed = Pick<Circle, "id" | "name">;

/** A join names its invite by the link's token, or by a Circle from `invitedTo`. */
export type JoinBy = { token: string } | { circleId: Circle["id"] };

/** drawer-api's operations (ADR 0003 §4.3). */
export interface DrawerApi {
  /** The Circles you're a current Member of; none means "Ask someone for an invite". */
  circles(): Promise<{ outcome: "found"; circles: CircleNamed[] } | Failed>;
  /** Your own Ideas in this Circle, in every state, newest first. */
  ideas(circleId: Circle["id"]): Promise<{ outcome: "found"; ideas: readonly IdeaShown[] } | { outcome: "refused"; reason: "notFound" } | Failed>;
  /** The Circle's Projects, the one with the newest action first, and who's who. */
  projects(circleId: Circle["id"]): Promise<ProjectsView | Failed>;
  /** One Project's page: its lines in order and the actions on them, newest first. */
  project(circleId: Circle["id"], projectId: ProjectId): Promise<PageView | Failed>;
  /** The Circles your verified email has a working invite to, by name only. */
  invitedTo(): Promise<{ outcome: "found"; circles: CircleNamed[] } | Failed>;
  /** The Join step's check of an invite link, before a name is asked for. */
  checkInvite(token: string): Promise<JoinCheck>;
  act(command: Command): Promise<ActAnswer>;
  /** A bare link's title, fetched by the server (up to 3 tries), or none (none found, a name typed, or a failure). */
  linkTitle(circleId: Circle["id"], projectId: ProjectId, lineId: LineId): Promise<string | undefined>;
  /** Joins the Circle the invite is for, under this name. Accepted too if you're already in it. */
  joinCircle(invite: JoinBy, name: string): Promise<JoinAnswer>;
}

/** `unchanged`: already as asked (a tick on a line someone has just ticked). Nothing was written, so there's nothing to Undo. */
export type ActAnswer = { outcome: "accepted" } | { outcome: "unchanged" } | { outcome: "refused"; reason: Reason } | Failed;
/** `alreadyMember`: a link you've used, opened again. Only a link that lets you in names its Circle. */
export type JoinCheck = { outcome: "works" | "alreadyMember"; circle: CircleNamed } | { outcome: "doesntWork" } | Failed;
export type JoinAnswer = { outcome: "accepted" } | { outcome: "refused"; reason: JoinRefusal } | Failed;
