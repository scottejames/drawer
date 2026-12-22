import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { amplifyBackend } from "./amplify-backend";
import type { ActivityId, CircleId, Command, IdeaId } from "./domain";

// Only Amplify itself is replaced: these tests check what the app sends and how each answer is read.
const auth = vi.hoisted(() => ({ signIn: vi.fn(), confirmSignIn: vi.fn(), getCurrentUser: vi.fn(), signOut: vi.fn() }));
const graphql = vi.hoisted(() => vi.fn());
vi.mock("aws-amplify", () => ({ Amplify: { configure: vi.fn() } }));
vi.mock("aws-amplify/auth", () => auth);
vi.mock("aws-amplify/api", () => ({ generateClient: () => ({ graphql }) }));

const { signIn, api } = amplifyBackend({});
const cognitoError = (name: string) => Object.assign(new Error("detail that must not reach the screen"), { name });
const step = (signInStep: string) => ({ isSignedIn: signInStep === "DONE", nextStep: { signInStep } });
const circleId = "01900000-0000-7000-8000-000000000001" as CircleId;

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("sign-in by emailed code", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  /** A code typed, answered no sooner than every answer is. */
  const confirm = async (code: string) => {
    const answer = signIn.confirmCode(code);
    await vi.advanceTimersByTimeAsync(800);
    return answer;
  };

  test("asks Cognito for the choice-based flow with an emailed code, never a password", async () => {
    auth.signIn.mockResolvedValue(step("CONFIRM_SIGN_IN_WITH_EMAIL_CODE"));

    expect(await signIn.sendCode("sam@example.com")).toBe("codeSent");
    expect(auth.signIn).toHaveBeenCalledWith({
      username: "sam@example.com",
      options: { authFlowType: "USER_AUTH", preferredChallenge: "EMAIL_OTP" },
    });
  });

  // Checked against the live pool (15 Dec): for an email with no account Cognito offers a choice of
  // sign-in, and choosing EMAIL_OTP is then refused ("The selected challenge is not available").
  test("when Cognito asks to choose how to sign in (its answer for an email with no account), it's answered like a sent code", async () => {
    auth.signIn.mockResolvedValue(step("CONTINUE_SIGN_IN_WITH_FIRST_FACTOR_SELECTION"));

    expect(await signIn.sendCode("kit@example.com")).toBe("codeSent");
    expect(auth.confirmSignIn).not.toHaveBeenCalled();
  });

  // Checked against the live pool (16 Dec): in that state Amplify takes the code as the choice of sign-in and throws
  // InvalidParameterException ("The selected challenge must be one of the supported challenges"), every time, which
  // said "Something went wrong" where a real account's wrong code says "That code isn't right".
  test("a code typed after that is a wrong code, without asking Cognito, and the second has expired: the same as for a real account", async () => {
    auth.signIn.mockResolvedValue(step("CONTINUE_SIGN_IN_WITH_FIRST_FACTOR_SELECTION"));
    auth.confirmSignIn.mockRejectedValue(cognitoError("InvalidParameterException"));
    await signIn.sendCode("nobody@example.com");

    // Review B1, 16 Dec: "wrong code" for ever told the two apart. Live, a real account expires on the 2nd.
    expect(await confirm("12345678")).toBe("wrongCode");
    expect(await confirm("87654321")).toBe("expired");
    expect(auth.confirmSignIn).not.toHaveBeenCalled();

    // A new code for an email with an account is checked as usual.
    auth.signIn.mockResolvedValue(step("CONFIRM_SIGN_IN_WITH_EMAIL_CODE"));
    auth.confirmSignIn.mockResolvedValue(step("DONE"));
    await signIn.sendCode("sam@example.com");
    expect(await confirm("12345678")).toBe("signedIn");
  });

  test("with no account, a code typed once the sign-in session's 3 minutes are up has expired, as for a real account", async () => {
    auth.signIn.mockResolvedValue(step("CONTINUE_SIGN_IN_WITH_FIRST_FACTOR_SELECTION"));
    await signIn.sendCode("nobody@example.com");

    await vi.advanceTimersByTimeAsync(3 * 60_000);

    expect(await confirm("12345678")).toBe("expired");
  });

  // Review B1, 16 Dec: with no account the answer came at once, with a real one after a round trip to Cognito.
  test.each([
    ["no account", "CONTINUE_SIGN_IN_WITH_FIRST_FACTOR_SELECTION"],
    ["an account", "CONFIRM_SIGN_IN_WITH_EMAIL_CODE"],
  ])("with %s, a code is answered no sooner than 800 ms after it's typed", async (_who, signInStep) => {
    auth.signIn.mockResolvedValue(step(signInStep));
    auth.confirmSignIn.mockRejectedValue(cognitoError("CodeMismatchException"));
    await signIn.sendCode("someone@example.com");
    let answered: string | undefined;

    void signIn.confirmCode("12345678").then((answer) => (answered = answer));
    await vi.advanceTimersByTimeAsync(799);
    expect(answered).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(answered).toBe("wrongCode");
  });

  test("any other next step, such as a password, is a failure", async () => {
    auth.signIn.mockResolvedValue(step("CONFIRM_SIGN_IN_WITH_PASSWORD"));

    expect(await signIn.sendCode("sam@example.com")).toBe("failed");
  });

  test.each([
    // Answered like a sent code, so the screen never says whether an email has an account.
    ["UserNotFoundException", "codeSent"],
    ["NotAuthorizedException", "codeSent"],
    ["LimitExceededException", "tooManyTries"],
    ["TooManyRequestsException", "tooManyTries"],
    ["NetworkError", "failed"],
  ])("sending a code that fails with %s answers %s", async (name, answer) => {
    auth.signIn.mockRejectedValue(cognitoError(name));

    expect(await signIn.sendCode("sam@example.com")).toBe(answer);
  });

  test("the right code signs you in", async () => {
    auth.confirmSignIn.mockResolvedValue(step("DONE"));

    expect(await confirm("12345678")).toBe("signedIn");
    expect(auth.confirmSignIn).toHaveBeenCalledWith({ challengeResponse: "12345678" });
  });

  test.each([
    ["CodeMismatchException", "wrongCode"],
    ["ExpiredCodeException", "expired"],
    ["NotAuthorizedException", "expired"],
    ["TooManyRequestsException", "tooManyTries"],
    ["NetworkError", "failed"],
  ])("a code that fails with %s answers %s", async (name, answer) => {
    auth.confirmSignIn.mockRejectedValue(cognitoError(name));

    expect(await confirm("12345678")).toBe(answer);
  });

  test("a sign-out that fails is logged, not thrown: the screen has already gone", async () => {
    auth.signOut.mockRejectedValue(cognitoError("NetworkError"));

    await expect(signIn.signOut()).resolves.toBeUndefined();
  });

  test("signed in is whether Cognito has a current user", async () => {
    auth.getCurrentUser.mockResolvedValue({ userId: "x" });
    expect(await signIn.isSignedIn()).toBe(true);

    auth.getCurrentUser.mockRejectedValue(cognitoError("UserUnAuthenticatedException"));
    expect(await signIn.isSignedIn()).toBe(false);
  });
});

describe("drawer-api through AppSync", () => {
  const command: Command = {
    type: "archiveIdea",
    id: "01900000-0000-7000-8000-0000000000a1" as ActivityId,
    circleId,
    ideaId: "01900000-0000-7000-8000-0000000000b1" as IdeaId,
  };

  test("linkTitle names the line, and reads the title, or none for null or a failure", async () => {
    const ids = ["01900000-0000-7000-8000-0000000000c1", "01900000-0000-7000-8000-0000000000d1"] as const as [never, never];
    graphql.mockResolvedValueOnce({ data: { linkTitle: "Eastwick Farm" } });
    expect(await api.linkTitle(circleId, ids[0], ids[1])).toBe("Eastwick Farm");
    expect(graphql.mock.calls[0]?.[0].variables).toEqual({ circleId, projectId: ids[0], lineId: ids[1] });
    graphql.mockResolvedValueOnce({ data: { linkTitle: null } });
    expect(await api.linkTitle(circleId, ids[0], ids[1])).toBeUndefined();
    graphql.mockRejectedValueOnce(new Error("Network error"));
    expect(await api.linkTitle(circleId, ids[0], ids[1])).toBeUndefined();
  });

  test("act sends the command as JSON text, and reads accepted and refused answers", async () => {
    graphql.mockResolvedValueOnce({ data: { act: { outcome: "accepted", reason: null } } });
    expect(await api.act(command)).toEqual({ outcome: "accepted" });
    expect(graphql.mock.calls[0]?.[0].variables).toEqual({ command: JSON.stringify(command) });

    // A tick on a line someone has just ticked: success with nothing written, so the app offers no Undo.
    graphql.mockResolvedValueOnce({ data: { act: { outcome: "unchanged", reason: null } } });
    expect(await api.act(command)).toEqual({ outcome: "unchanged" });

    graphql.mockResolvedValueOnce({ data: { act: { outcome: "refused", reason: "changedSince" } } });
    expect(await api.act(command)).toEqual({ outcome: "refused", reason: "changedSince" });

    graphql.mockResolvedValueOnce({ data: { act: { outcome: "refused", reason: "tooManyChanges" } } });
    expect(await api.act(command)).toEqual({ outcome: "refused", reason: "tooManyChanges" });

    // A reason this app doesn't know would have no message to show.
    graphql.mockResolvedValueOnce({ data: { act: { outcome: "refused", reason: "somethingNew" } } });
    expect(await api.act(command)).toEqual({ outcome: "failed" });
  });

  test("a server error, resolved or rejected, is failed and carries no detail", async () => {
    graphql.mockResolvedValueOnce({ data: null, errors: [{ message: "Something went wrong. Try again." }] });
    expect(await api.act(command)).toEqual({ outcome: "failed" });

    // AppSync's answer when drawer-api throws: the field is null and the reason is in errors.
    graphql.mockResolvedValueOnce({ data: { act: null }, errors: [{ message: "Something went wrong. Try again." }] });
    expect(await api.act(command)).toEqual({ outcome: "failed" });

    graphql.mockRejectedValueOnce({ data: null, errors: [{ message: "Network error" }] });
    expect(await api.ideas(circleId)).toEqual({ outcome: "failed" });

    graphql.mockResolvedValueOnce({ data: null, errors: [{ message: "Unauthorized" }] });
    expect(await api.circles()).toEqual({ outcome: "failed" });
  });

  test("ideas reads the list, or not found", async () => {
    const idea = { id: command.ideaId, text: "repeat prescription", state: "unsorted" };
    const archived = { id: command.ideaId, text: "fence blew down", state: "archived", archivedIn: command.id };
    // AppSync sends a field with no value as null; the app reads that as absent.
    graphql.mockResolvedValueOnce({ data: { ideas: { outcome: "found", ideas: [{ ...idea, archivedIn: null }, archived] } } });
    expect(await api.ideas(circleId)).toStrictEqual({ outcome: "found", ideas: [idea, archived] });
    expect(graphql.mock.calls[0]?.[0].query).toContain("archivedIn");
    expect(graphql.mock.calls[0]?.[0].variables).toEqual({ circleId });

    graphql.mockResolvedValueOnce({ data: { ideas: { outcome: "refused", ideas: null } } });
    expect(await api.ideas(circleId)).toEqual({ outcome: "refused", reason: "notFound" });
  });

  test("joinCircle sends the token and name, and reads success and each refusal", async () => {
    graphql.mockResolvedValueOnce({ data: { joinCircle: { outcome: "accepted", reason: null } } });
    expect(await api.joinCircle({ token: "a-token" }, "Jo")).toEqual({ outcome: "accepted" });
    expect(graphql.mock.calls[0]?.[0].variables).toEqual({ token: "a-token", name: "Jo" });

    for (const reason of ["inviteDoesntWork", "nameTaken", "nameInvalid"]) {
      graphql.mockResolvedValueOnce({ data: { joinCircle: { outcome: "refused", reason } } });
      expect(await api.joinCircle({ token: "a-token" }, "Jo")).toEqual({ outcome: "refused", reason });
    }
    graphql.mockResolvedValueOnce({ data: { joinCircle: { outcome: "refused", reason: "notFound" } } });
    expect(await api.joinCircle({ token: "a-token" }, "Jo")).toEqual({ outcome: "failed" });
    graphql.mockResolvedValueOnce({ data: { joinCircle: null }, errors: [{ message: "Something went wrong. Try again." }] });
    expect(await api.joinCircle({ token: "a-token" }, "Jo")).toEqual({ outcome: "failed" });
  });

  test("joinCircle by an invite found by email sends the Circle and no token", async () => {
    graphql.mockResolvedValueOnce({ data: { joinCircle: { outcome: "accepted", reason: null } } });
    expect(await api.joinCircle({ circleId }, "Jo")).toEqual({ outcome: "accepted" });
    expect(graphql.mock.calls[0]?.[0].variables).toEqual({ circleId, name: "Jo" });
  });

  test("checkInvite sends the token, and reads the Circle a link lets you into, or that it doesn't work", async () => {
    graphql.mockResolvedValueOnce({ data: { checkInvite: { outcome: "works", circle: { id: circleId, name: "Home" } } } });
    expect(await api.checkInvite("a-token")).toEqual({ outcome: "works", circle: { id: circleId, name: "Home" } });
    expect(graphql.mock.calls[0]?.[0].variables).toEqual({ token: "a-token" });
    graphql.mockResolvedValueOnce({ data: { checkInvite: { outcome: "alreadyMember", circle: { id: circleId, name: "Home" } } } });
    expect(await api.checkInvite("a-token")).toEqual({ outcome: "alreadyMember", circle: { id: circleId, name: "Home" } });
    graphql.mockResolvedValueOnce({ data: { checkInvite: { outcome: "doesntWork", circle: null } } });
    expect(await api.checkInvite("a-token")).toEqual({ outcome: "doesntWork" });
    graphql.mockResolvedValueOnce({ data: { checkInvite: { outcome: "somethingNew", circle: null } } });
    expect(await api.checkInvite("a-token")).toEqual({ outcome: "failed" });
  });

  test("invitedTo reads the Circles your email is invited to, and a failure is failed", async () => {
    graphql.mockResolvedValueOnce({ data: { invitedTo: [{ id: circleId, name: "Home" }] } });
    expect(await api.invitedTo()).toEqual({ outcome: "found", circles: [{ id: circleId, name: "Home" }] });
    graphql.mockResolvedValueOnce({ data: null, errors: [{ message: "Something went wrong. Try again." }] });
    expect(await api.invitedTo()).toEqual({ outcome: "failed" });
  });

  test("circles reads your Circles", async () => {
    graphql.mockResolvedValueOnce({ data: { circles: [{ id: circleId, name: "Home" }] } });

    expect(await api.circles()).toEqual({ outcome: "found", circles: [{ id: circleId, name: "Home" }] });
  });

  describe("Projects and pages", () => {
    const sam = "01900000-0000-7000-8000-000000000002";
    const project = { id: "01900000-0000-7000-8000-0000000000c1", createdBy: sam, createdAt: "2026-12-15T09:00:00.000Z", title: "Winter tyres", earlier: [], lastActivity: command.id, lastActivityAt: "2026-12-15T09:00:00.000Z" };
    const names = [{ personId: sam, name: "Sam" }];
    const line = { id: "01900000-0000-7000-8000-0000000000d1", projectId: project.id, createdBy: sam, createdAt: project.createdAt, kind: "tick", words: "Ring the garage", position: "i", earlier: [] };
    const ticking = { id: command.id, by: sam, at: project.createdAt, verb: "line.ticked", projectId: project.id, lineId: line.id, before: { kind: null, listItem: null, done: null, dropped: null, removedAt: null }, after: { kind: null, listItem: null, done: { by: sam, at: project.createdAt }, dropped: null, removedAt: null }, reworded: null, idea: null, undoes: null };

    test("projects reads the list in the server's order, with who's who; every record gets its Circle", async () => {
      graphql.mockResolvedValueOnce({ data: { projects: { outcome: "found", reason: null, projects: [project], reader: sam, names } } });
      expect(await api.projects(circleId)).toStrictEqual({ outcome: "found", projects: [{ ...project, circleId }], reader: sam, names });
      expect(graphql.mock.calls[0]?.[0].variables).toEqual({ circleId });
      // An archived Project goes in the Archived row, which names who archived it.
      expect(graphql.mock.calls[0]?.[0].query).toContain("archived { by at }");
      // Slice 3a: "2 for you", and what a line typed is read against.
      expect(graphql.mock.calls[0]?.[0].query).toContain("forYou } reader names { personId name leftAt } timeZone");

      graphql.mockResolvedValueOnce({ data: { projects: { outcome: "refused", reason: "notFound", projects: null, reader: null, names: null } } });
      expect(await api.projects(circleId)).toEqual({ outcome: "refused", reason: "notFound" });
    });

    test("project reads a page; AppSync's nulls for fields with no value are read as absent", async () => {
      const sent = { ...line, listItem: null, done: { by: sam, at: project.createdAt }, dropped: null };
      graphql.mockResolvedValueOnce({ data: { project: { outcome: "found", reason: null, project, lines: [sent], activity: [ticking], reader: sam, names } } });
      expect(await api.project(circleId, project.id as never)).toStrictEqual({
        outcome: "found",
        project: { ...project, circleId },
        lines: [{ ...line, circleId, done: { by: sam, at: project.createdAt } }],
        activity: [{ id: command.id, circleId, by: sam, at: project.createdAt, verb: "line.ticked", projectId: project.id, lineId: line.id, before: {}, after: { done: { by: sam, at: project.createdAt } } }],
        reader: sam,
        names,
      });
      expect(graphql.mock.calls[0]?.[0].variables).toEqual({ circleId, projectId: project.id });
      for (const field of ["listItem", "dropped", "reworded", "undoes", "lineIds", "moved { from to }", "position", "earlier { words waitOn link { url title } activityId }", "link { url title }", "todo date waitOn since chased ended { by at }", "todo date since chased ended { by at }", "names { personId name leftAt } timeZone"]) expect(graphql.mock.calls[0]?.[0].query).toContain(field);
      // A date is only a field (#95): the schema has no date as typed, and asking for one would fail every page.
      expect(graphql.mock.calls[0]?.[0].query).not.toContain("dateText");
      // On the Project, and in an archive's before and after, so its Undo can be offered.
      expect(graphql.mock.calls[0]?.[0].query.match(/archived \{ by at \}/g)).toHaveLength(3);

      graphql.mockResolvedValueOnce({ data: { project: { outcome: "refused", reason: "notFound", project: null, lines: null, activity: null, reader: null, names: null } } });
      expect(await api.project(circleId, project.id as never)).toEqual({ outcome: "refused", reason: "notFound" });
      graphql.mockResolvedValueOnce({ data: null, errors: [{ message: "Something went wrong. Try again." }] });
      expect(await api.project(circleId, project.id as never)).toEqual({ outcome: "failed" });
    });
  });
});
