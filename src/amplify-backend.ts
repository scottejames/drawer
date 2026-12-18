// The real Backend: Amplify Auth for the emailed code and AppSync for drawer-api. Kept thin: every
// rule lives in the domain core or the handler, and every failure becomes `failed` (the detail goes
// to the console, never on screen).
import { Amplify } from "aws-amplify";
import { generateClient, type GraphQLResult } from "aws-amplify/api";
import { confirmSignIn, getCurrentUser, signIn, signOut } from "aws-amplify/auth";
import type { ActAnswer, Backend, CircleNamed, DrawerApi, Failed, IdeaShown, JoinAnswer, JoinCheck, SignIn } from "./backend";
import { idFrom, type ActivityId, type Circle, type JoinRefusal, type PageView, type ProjectsView, type Reason } from "./domain";

/** The Backend for the contents of amplify_outputs.json. */
export function amplifyBackend(outputs: unknown): Backend {
  // Our own generated file, in the shape Amplify.configure reads.
  Amplify.configure(outputs as Parameters<typeof Amplify.configure>[0]);
  return { signIn: cognitoSignIn, api: appSyncApi() };
}

type SendCodeAnswer = Awaited<ReturnType<SignIn["sendCode"]>>;
type ConfirmCodeAnswer = Awaited<ReturnType<SignIn["confirmCode"]>>;

// Cognito's error names, as Amplify passes them on. Anything else is `failed`.
const tooManyTries = { LimitExceededException: "tooManyTries", TooManyRequestsException: "tooManyTries" } as const;
const sendCodeErrors: Record<string, SendCodeAnswer> = {
  ...tooManyTries,
  // Answered like a sent code, so the screen never says whether an email has an account.
  UserNotFoundException: "codeSent",
  NotAuthorizedException: "codeSent",
};
const confirmCodeErrors: Record<string, ConfirmCodeAnswer> = {
  ...tooManyTries,
  CodeMismatchException: "wrongCode",
  ExpiredCodeException: "expired",
  // What Cognito says once the sign-in session has run out or had too many wrong codes: a new code is needed.
  NotAuthorizedException: "expired",
};

function answerFor<A>(error: unknown, known: Record<string, A>): A | "failed" {
  console.error(error);
  const name = error instanceof Error ? error.name : "";
  return known[name] ?? "failed";
}

// An email with no account must look like one with an account on screen (review B1, 16 Dec): its codes are wrong,
// then expire, as a real account's do, and every code's answer takes at least the same time. Seen on the test site
// (household check, 16 Dec, 3 runs): a real account's 2nd wrong code says expired (once, in fast repeats, its 1st).
// The 800 ms floor held on both (800 to 803 ms). The session's lifetime is still a guess: a live check owed.
const expiresOnWrongCode = 2;
const sessionMs = 3 * 60_000;
/** No answer to a code comes sooner, so a quick "wrong" doesn't give away an email with no account. */
const answerFloorMs = 800;

/** Set when the last code was "sent" to an email with no account: when, and the codes typed since. */
let noAccount: { since: number; codes: number } | undefined;

/** What Cognito would answer a real account's wrong code, for an email with no account. Cognito isn't asked. */
function noAccountAnswer(since: number, codes: number): ConfirmCodeAnswer {
  return codes >= expiresOnWrongCode || Date.now() - since >= sessionMs ? "expired" : "wrongCode";
}

async function askCognito(code: string): Promise<ConfirmCodeAnswer> {
  try {
    const { nextStep } = await confirmSignIn({ challengeResponse: code });
    if (nextStep.signInStep === "DONE") return "signedIn";
    return answerFor(new Error(`Sign-in asked for ${nextStep.signInStep} after the code`), confirmCodeErrors);
  } catch (error) {
    return answerFor(error, confirmCodeErrors);
  }
}

const cognitoSignIn: SignIn = {
  isSignedIn: async () => {
    try {
      await getCurrentUser();
      return true;
    } catch {
      // getCurrentUser throws when nobody is signed in; the sign-in screen is the answer either way.
      return false;
    }
  },
  sendCode: async (email) => {
    noAccount = undefined;
    try {
      const { nextStep } = await signIn({ username: email, options: { authFlowType: "USER_AUTH", preferredChallenge: "EMAIL_OTP" } });
      if (nextStep.signInStep === "CONFIRM_SIGN_IN_WITH_EMAIL_CODE") return "codeSent";
      // Cognito's answer for an email with no account (it then waits for a choice of sign-in, not a code): answered
      // like a sent code, so the screen never says which emails have one.
      if (nextStep.signInStep === "CONTINUE_SIGN_IN_WITH_FIRST_FACTOR_SELECTION") {
        noAccount = { since: Date.now(), codes: 0 };
        return "codeSent";
      }
      return answerFor(new Error(`Sign-in asked for ${nextStep.signInStep}, not an emailed code`), sendCodeErrors);
    } catch (error) {
      return answerFor(error, sendCodeErrors);
    }
  },
  confirmCode: async (code) => {
    const floor = new Promise((settle) => setTimeout(settle, answerFloorMs));
    const answer = noAccount ? noAccountAnswer(noAccount.since, ++noAccount.codes) : await askCognito(code);
    await floor;
    return answer;
  },
  signOut: async () => {
    try {
      await signOut();
    } catch (error) {
      // The app has already left the signed-in screens; the detail is for the console.
      console.error(error);
    }
  },
};

const failed: Failed = { outcome: "failed" };
const reasons: readonly Reason[] = ["notFound", "changedSince", "invalid", "tooManyChanges"];
const isReason = (sent: string | null): sent is Reason => reasons.some((reason) => reason === sent);
const joinRefusals: readonly JoinRefusal[] = ["inviteDoesntWork", "nameTaken", "nameInvalid"];
const isJoinRefusal = (sent: string | null): sent is JoinRefusal => joinRefusals.some((reason) => reason === sent);

const circlesQuery = /* GraphQL */ `query Circles { circles { id name } }`;
const invitedToQuery = /* GraphQL */ `query InvitedTo { invitedTo { id name } }`;
const ideasQuery = /* GraphQL */ `query Ideas($circleId: ID!) {
  ideas(circleId: $circleId) { outcome ideas { id text state archivedIn } }
}`;
const earlier = "earlier { words waitOn link { url title } activityId }";
const mark = "{ by at }";
const projectFields = `id createdBy createdAt title ${earlier} lastActivity lastActivityAt archived ${mark}`;
const names = "reader names { personId name leftAt } timeZone";
const lineFields = `kind listItem done ${mark} dropped ${mark} removedAt archived ${mark} todo date since chased ended ${mark}`;
const projectsQuery = /* GraphQL */ `query Projects($circleId: ID!) {
  projects(circleId: $circleId) { outcome reason projects { ${projectFields} forYou } ${names} }
}`;
const projectQuery = /* GraphQL */ `query Project($circleId: ID!, $projectId: ID!) {
  project(circleId: $circleId, projectId: $projectId) {
    outcome reason project { ${projectFields} }
    lines { id projectId createdBy createdAt kind words position ${earlier} listItem done ${mark} dropped ${mark} link { url title } todo date waitOn since chased ended ${mark} }
    activity { id by at verb projectId lineId lineIds before { ${lineFields} } after { ${lineFields} } reworded idea { id before { state archivedIn } after { state archivedIn } } undoes }
    ${names}
  }
}`;
const checkInviteQuery = /* GraphQL */ `query CheckInvite($token: String!) { checkInvite(token: $token) { outcome circle { id name } } }`;
const actMutation = /* GraphQL */ `mutation Act($command: AWSJSON!) { act(command: $command) { outcome reason } }`;
const linkTitleMutation = /* GraphQL */ `mutation LinkTitle($circleId: ID!, $projectId: ID!, $lineId: ID!) { linkTitle(circleId: $circleId, projectId: $projectId, lineId: $lineId) }`;
const joinMutation = /* GraphQL */ `mutation Join($token: String, $circleId: ID, $name: String!) {
  joinCircle(token: $token, circleId: $circleId, name: $name) { outcome reason }
}`;

/**
 * AppSync sends a field with no value as null, where the app's records leave it out; and the schema leaves out
 * each record's Circle, which the app puts back from the request. drawer-api made these from the same types.
 */
function asSent<T>(value: unknown, circleId: Circle["id"]): T {
  const tidy = (sent: unknown): unknown => {
    if (Array.isArray(sent)) return sent.map(tidy);
    if (typeof sent !== "object" || sent === null) return sent;
    const kept = Object.entries(sent).filter(([, field]) => field !== null);
    return Object.fromEntries(kept.map(([key, field]) => [key, tidy(field)]));
  };
  const withCircle = (record: object) => ({ ...record, circleId });
  const view = tidy(value) as { outcome: string; project?: object; projects?: object[]; lines?: object[]; activity?: object[] };
  if (view.outcome !== "found") return { outcome: "refused", reason: "notFound" } as T;
  return {
    ...view,
    ...(view.project && { project: withCircle(view.project) }),
    ...(view.projects && { projects: view.projects.map(withCircle) }),
    ...(view.lines && { lines: view.lines.map(withCircle) }),
    ...(view.activity && { activity: view.activity.map(withCircle) }),
  } as T;
}

function appSyncApi(): DrawerApi {
  const client = generateClient();

  /** The operation's data, or undefined after logging why not. */
  async function call<T>(query: string, variables: Record<string, unknown> = {}): Promise<T | undefined> {
    try {
      // Queries and mutations answer once (only subscriptions stream), with the shape the query asks for.
      const result = (await client.graphql<unknown>({ query, variables })) as GraphQLResult<T>;
      if (!result.errors?.length && result.data) return result.data;
      console.error(result.errors);
    } catch (error) {
      // Amplify rejects on some failures and resolves with `errors` on others; both are `failed`.
      console.error(error);
    }
    return undefined;
  }

  return {
    circles: async () => {
      const data = await call<{ circles: CircleNamed[] }>(circlesQuery);
      return data ? { outcome: "found", circles: data.circles } : failed;
    },
    invitedTo: async () => {
      const data = await call<{ invitedTo: CircleNamed[] }>(invitedToQuery);
      return data ? { outcome: "found", circles: data.invitedTo } : failed;
    },
    ideas: async (circleId) => {
      type Sent = Omit<IdeaShown, "archivedIn"> & { archivedIn?: string | null };
      const data = await call<{ ideas: { outcome: string; ideas: Sent[] | null } }>(ideasQuery, { circleId });
      if (data === undefined) return failed;
      if (data.ideas.outcome !== "found") return { outcome: "refused", reason: "notFound" };
      // AppSync sends a field with no value as null: here that means absent.
      const ideas = (data.ideas.ideas ?? []).map(({ archivedIn, ...idea }) => {
        const id = idFrom<ActivityId>(archivedIn);
        return id === undefined ? idea : { ...idea, archivedIn: id };
      });
      return { outcome: "found", ideas };
    },
    projects: async (circleId) => {
      const data = await call<{ projects: unknown }>(projectsQuery, { circleId });
      return data ? asSent<ProjectsView>(data.projects, circleId) : failed;
    },
    project: async (circleId, projectId) => {
      const data = await call<{ project: unknown }>(projectQuery, { circleId, projectId });
      return data ? asSent<PageView>(data.project, circleId) : failed;
    },
    checkInvite: async (token): Promise<JoinCheck> => {
      const data = await call<{ checkInvite: { outcome: string; circle: CircleNamed | null } }>(checkInviteQuery, { token });
      if (data === undefined) return failed;
      const { outcome, circle } = data.checkInvite;
      if (outcome === "doesntWork") return { outcome };
      return (outcome === "works" || outcome === "alreadyMember") && circle ? { outcome, circle } : failed;
    },
    act: async (command): Promise<ActAnswer> => {
      // AWSJSON arguments travel as a string; drawer-api reads it with commandFrom.
      const data = await call<{ act: { outcome: string; reason: string | null } }>(actMutation, { command: JSON.stringify(command) });
      if (data === undefined) return failed;
      const { outcome, reason } = data.act;
      if (outcome === "accepted" || outcome === "unchanged") return { outcome };
      return isReason(reason) ? { outcome: "refused", reason } : failed;
    },
    linkTitle: async (circleId, projectId, lineId) => {
      const data = await call<{ linkTitle: string | null }>(linkTitleMutation, { circleId, projectId, lineId });
      return data?.linkTitle ?? undefined;
    },
    joinCircle: async (invite, name): Promise<JoinAnswer> => {
      const data = await call<{ joinCircle: { outcome: string; reason: string | null } }>(joinMutation, { ...invite, name });
      if (data === undefined) return failed;
      const { outcome, reason } = data.joinCircle;
      if (outcome === "accepted") return { outcome };
      return isJoinRefusal(reason) ? { outcome: "refused", reason } : failed;
    },
  };
}
