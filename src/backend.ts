// The app's one seam to AWS: screens talk to these two shapes, never to Amplify (ENGINEERING §2).
// amplify-backend.ts is the real one; fake-backend.ts stands in for tests and the end-to-end run.
// Nothing here throws: a network or server failure comes back as `failed`, for the screen to say so plainly.
import type { Circle, Command, Idea, Reason } from "./domain";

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
export type IdeaShown = Pick<Idea, "id" | "text" | "state" | "createdAt">;

export type Failed = { outcome: "failed" };

/** drawer-api's three operations for slice 1 (ADR 0003 §4.3). */
export interface DrawerApi {
  /** The Circles you're a current Member of; none means "Ask someone for an invite". */
  circles(): Promise<{ outcome: "found"; circles: Circle[] } | Failed>;
  /** Your own Ideas in this Circle, in every state, newest first. */
  ideas(circleId: Circle["id"]): Promise<{ outcome: "found"; ideas: readonly IdeaShown[] } | { outcome: "refused"; reason: "notFound" } | Failed>;
  act(command: Command): Promise<ActAnswer>;
}

export type ActAnswer = { outcome: "accepted" } | { outcome: "refused"; reason: Reason } | Failed;
