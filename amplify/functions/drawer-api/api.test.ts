import { describe, expect, test, vi } from "vitest";
import { decide, type Accepted, type CircleId, type Command, type Decision, type PageActivity } from "../../../src/domain";
import {
  captureOf,
  commandId,
  archiveOf,
  home,
  homeWith,
  ideaBy,
  ideaId,
  izzy,
  jo,
  kit,
  lineId,
  now,
  projectBy,
  sam,
  uuidv7At,
} from "../../../src/domain/fixtures";
import { answer, type UserPool } from "./api";
import { fakeRepository } from "./fake-repository";

const people = { "sub-sam": sam.personId, "sub-jo": jo.personId, "sub-izzy": izzy.personId, "sub-kit": kit };
const notFound = { outcome: "refused", reason: "notFound" };
const elsewhere = uuidv7At<CircleId>(Date.UTC(2026, 0, 3), 0);
/** Nothing here invites or joins (invites.test.ts does), so asking Cognito anything is a failure. */
const userPool: UserPool = {
  verifiedEmail: () => Promise.reject(new Error("Cognito was asked for an email")),
  letSignIn: () => Promise.reject(new Error("Cognito was asked to let someone in")),
};

/** An AppSync Lambda payload, as Amplify's generated resolver sends it. */
function request(fieldName: string, sub: string | undefined, args: Record<string, unknown> = {}) {
  return { typeName: "Query", fieldName, arguments: args, identity: sub === undefined ? {} : { sub } };
}

const capture = (n: number, text: string, id = commandId(n)): Command => ({
  type: "captureIdea",
  id,
  circleId: home.id,
  ideaId: ideaId(n),
  text,
});

describe("the ideas query", () => {
  const samsOlder = ideaBy(sam, 1);
  const samsNewer = ideaBy(sam, 2, "archived");
  const josIdea = ideaBy(jo, 3);
  const repository = () => fakeRepository(people, [homeWith({ ideas: [samsOlder, josIdea, samsNewer] })]);

  test("returns only the caller's own Ideas, in every state, newest first", async () => {
    expect(await answer(request("ideas", "sub-sam", { circleId: home.id }), repository(), now, userPool)).toEqual({
      outcome: "found",
      ideas: [samsNewer, samsOlder],
    });
  });

  test("never returns another Member's Idea", async () => {
    expect(await answer(request("ideas", "sub-jo", { circleId: home.id }), repository(), now, userPool)).toEqual({
      outcome: "found",
      ideas: [josIdea],
    });
  });

  test.each([
    ["Kit, who was never a Member", "sub-kit", home.id],
    ["Izzy, who has left", "sub-izzy", home.id],
    ["someone signed in with no Person yet", "sub-nobody", home.id],
    ["a Circle that doesn't exist", "sub-sam", elsewhere],
    ["a Circle id that isn't an id", "sub-sam", "C#home"],
  ])("%s gets the same notFound", async (_who, sub, circleId) => {
    expect(await answer(request("ideas", sub, { circleId }), repository(), now, userPool)).toEqual(notFound);
  });
});

describe("the circles query", () => {
  const repository = () => fakeRepository(people, [homeWith()]);

  test("lists the Circles the caller is a current Member of", async () => {
    expect(await answer(request("circles", "sub-sam"), repository(), now, userPool)).toEqual([home]);
  });

  test.each([
    ["Izzy, who has left", "sub-izzy"],
    ["Kit, who was never a Member, so the app says to ask for an invite", "sub-kit"],
    ["someone signed in with no Person yet", "sub-nobody"],
  ])("is empty for %s", async (_who, sub) => {
    expect(await answer(request("circles", sub), repository(), now, userPool)).toEqual([]);
  });
});

describe("the act mutation", () => {
  test("a capture writes the Idea and its activity, and the author then sees it", async () => {
    const repository = fakeRepository(people, [homeWith()]);
    const command = capture(1, " Fix the gate ");

    expect(await answer(request("act", "sub-sam", { command }), repository, now, userPool)).toEqual({ outcome: "accepted" });
    expect(repository.stored(home.id)).toEqual(
      homeWith({
        ideas: [{ ...ideaBy(sam, 1), createdAt: now, text: " Fix the gate " }],
        activity: [{ id: command.id, circleId: home.id, by: sam.personId, at: now, verb: "idea.captured", ideaId: ideaId(1), after: { state: "unsorted" } }],
      }),
    );
  });

  test("Archive, then Undo, restores the Idea", async () => {
    const idea = ideaBy(sam, 1);
    const repository = fakeRepository(people, [homeWith({ ideas: [idea] })]);
    const archiving = { type: "archiveIdea", id: commandId(2), circleId: home.id, ideaId: idea.id };
    const undo = { type: "takeBack", id: commandId(3), circleId: home.id, activityId: archiving.id };

    expect(await answer(request("act", "sub-sam", { command: archiving }), repository, now, userPool)).toEqual({ outcome: "accepted" });
    expect(repository.stored(home.id).ideas).toEqual([{ ...idea, state: "archived", archivedIn: archiving.id }]);
    expect(await answer(request("act", "sub-sam", { command: undo }), repository, now, userPool)).toEqual({ outcome: "accepted" });
    expect(repository.stored(home.id).ideas).toEqual([idea]);
  });

  test("Archive, Undo, Archive again: the first Archive can't be taken back again, and the second still stands", async () => {
    const idea = ideaBy(sam, 1);
    const repository = fakeRepository(people, [homeWith({ ideas: [idea] })]);
    const send = (command: object) => answer(request("act", "sub-sam", { command }), repository, now, userPool);
    const first = { type: "archiveIdea", id: commandId(2), circleId: home.id, ideaId: idea.id };
    const second = { ...first, id: commandId(4) };

    await send(first);
    await send({ type: "takeBack", id: commandId(3), circleId: home.id, activityId: first.id });
    await send(second);

    expect(await send({ type: "takeBack", id: commandId(5), circleId: home.id, activityId: first.id })).toEqual({
      outcome: "refused",
      reason: "changedSince",
    });
    expect(repository.stored(home.id).ideas).toEqual([{ ...idea, state: "archived", archivedIn: second.id }]);
  });

  test("a command sent as a JSON string is read too", async () => {
    const repository = fakeRepository(people, [homeWith()]);
    const command = JSON.stringify(capture(1, "Fix the gate"));
    expect(await answer(request("act", "sub-sam", { command }), repository, now, userPool)).toEqual({ outcome: "accepted" });
  });

  test.each<[string, unknown]>([
    ["no command", undefined],
    ["an unknown type", { ...capture(1, "Fix the gate"), type: "promoteIdea" }],
    ["blank words", capture(1, "  ")],
  ])("%s is invalid and writes nothing", async (_what, command) => {
    const repository = fakeRepository(people, [homeWith()]);
    expect(await answer(request("act", "sub-sam", { command }), repository, now, userPool)).toEqual({
      outcome: "refused",
      reason: "invalid",
    });
    expect(repository.writes).toBe(0);
  });

  describe("another Member's Idea looks exactly like a missing one", () => {
    const samsIdea = ideaBy(sam, 1);
    const samsArchive = archiveOf({ ...samsIdea, state: "archived" }, "unsorted", 10);
    const repository = () =>
      fakeRepository(people, [homeWith({ ideas: [{ ...samsIdea, state: "archived" }], activity: [samsArchive] })]);

    test.each([
      ["archiving Sam's Idea", { type: "archiveIdea", id: commandId(5), circleId: home.id, ideaId: samsIdea.id }],
      ["archiving an Idea that doesn't exist", { type: "archiveIdea", id: commandId(5), circleId: home.id, ideaId: ideaId(99) }],
      ["taking back Sam's Archive", { type: "takeBack", id: commandId(5), circleId: home.id, activityId: samsArchive.id }],
      ["taking back an activity that doesn't exist", { type: "takeBack", id: commandId(5), circleId: home.id, activityId: commandId(99) }],
      ["capturing into a Circle that doesn't exist", { ...capture(2, "Fix the gate"), circleId: elsewhere }],
    ])("Jo %s: notFound, and nothing is written", async (_what, command) => {
      const fake = repository();
      expect(await answer(request("act", "sub-jo", { command }), fake, now, userPool)).toEqual(notFound);
      expect(fake.writes).toBe(0);
    });

    test("Izzy, who has left, can't delete even her own Idea", async () => {
      const izzysIdea = ideaBy(izzy, 2);
      const fake = fakeRepository(people, [homeWith({ ideas: [izzysIdea] })]);
      const command = { type: "archiveIdea", id: commandId(5), circleId: home.id, ideaId: izzysIdea.id };
      expect(await answer(request("act", "sub-izzy", { command }), fake, now, userPool)).toEqual(notFound);
    });
  });

  describe("a retry (the same command sent again)", () => {
    test("is accepted and writes nothing new", async () => {
      const repository = fakeRepository(people, [homeWith()]);
      const command = capture(1, "Fix the gate");

      await answer(request("act", "sub-sam", { command }), repository, now, userPool);
      expect(await answer(request("act", "sub-sam", { command }), repository, now, userPool)).toEqual({ outcome: "accepted" });
      expect(repository.writes).toBe(1);
      expect(repository.stored(home.id).activity).toHaveLength(1);
    });

    test("that raced its first attempt: the write fails its condition, the reload finds the first, and it's accepted", async () => {
      const repository = fakeRepository(people, [homeWith()]);
      const command = capture(1, "Fix the gate");
      // The first attempt lands after this one has loaded, so this one's write finds ACT# taken.
      repository.beforeNextWrite = () => repository.land(accepted(decide(command, sam.personId, homeWith(), now)));

      expect(await answer(request("act", "sub-sam", { command }), repository, now, userPool)).toEqual({ outcome: "accepted" });
      expect(repository.writes).toBe(1);
      expect(repository.stored(home.id).activity).toHaveLength(1);
    });
  });

  test("a real change by someone else in between: the condition fails, the reload decides changedSince, nothing is overwritten", async () => {
    const idea = ideaBy(sam, 1);
    const repository = fakeRepository(people, [homeWith({ ideas: [idea] })]);
    const fromPhone = { type: "archiveIdea", id: commandId(2), circleId: home.id, ideaId: idea.id } as const;
    const fromDesk = { ...fromPhone, id: commandId(3) };
    // The phone's Archive lands after the desk's has loaded the Idea, still unsorted.
    repository.beforeNextWrite = () =>
      repository.land(accepted(decide(fromPhone, sam.personId, homeWith({ ideas: [idea] }), now)));

    expect(await answer(request("act", "sub-sam", { command: fromDesk }), repository, now, userPool)).toEqual({
      outcome: "refused",
      reason: "changedSince",
    });
    expect(repository.stored(home.id).activity.map((activity) => activity.id)).toEqual([fromPhone.id]);
  });

  test("keeps failing its condition: gives up after five attempts with the plain error, since no rule refused it", async () => {
    const repository = fakeRepository(people, [homeWith()]);
    repository.write = async () => {
      repository.writes += 1;
      return "conflict";
    };
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(answer(request("act", "sub-sam", { command: capture(1, "Fix the gate") }), repository, now, userPool)).rejects.toThrow(
      "Something went wrong. Try again.",
    );
    expect(repository.writes).toBe(5);
    log.mockRestore();
  });

  describe("a resend whose first delivery lands between two of its reads", () => {
    // If the resend sees the change the first delivery made, it must also see that delivery's activity.
    test.each<[string, Command, Parameters<typeof homeWith>[0]]>([
      ["a capture", capture(1, "Fix the gate"), {}],
      ["an Archive", { type: "archiveIdea", id: commandId(2), circleId: home.id, ideaId: ideaId(1) }, { ideas: [ideaBy(sam, 1)] }],
    ])("%s is answered as done", async (_what, command, before) => {
      const repository = fakeRepository(people, [homeWith(before)]);
      repository.afterFirstContentRead = () => repository.land(accepted(decide(command, sam.personId, homeWith(before), now)));

      expect(await answer(request("act", "sub-sam", { command }), repository, now, userPool)).toEqual({ outcome: "accepted" });
      expect(repository.stored(home.id).activity.map((activity) => activity.id)).toEqual([command.id]);
    });
  });

  test("Undo of another Member's activity does the same reads as Undo of one that doesn't exist", async () => {
    const samsIdea = ideaBy(sam, 1, "archived");
    const samsArchive = archiveOf(samsIdea, "unsorted", 10);
    const snapshot = homeWith({ ideas: [samsIdea], activity: [samsArchive] });
    const undo = (activityId: typeof samsArchive.id) => ({ type: "takeBack", id: commandId(5), circleId: home.id, activityId });
    const hidden = fakeRepository(people, [snapshot]);
    const missing = fakeRepository(people, [snapshot]);

    expect(await answer(request("act", "sub-jo", { command: undo(samsArchive.id) }), hidden, now, userPool)).toEqual(notFound);
    expect(await answer(request("act", "sub-jo", { command: undo(commandId(99)) }), missing, now, userPool)).toEqual(notFound);
    expect(hidden.reads).toEqual(missing.reads);
  });

  test("Undo of an Add on a hidden page makes the same reads as Undo of one that doesn't exist", async () => {
    // Sam's page, hidden by a take-back: an Undo of an Add on it is notFound, like an Undo naming nothing.
    const samsProject = { ...projectBy(sam, 1, "Christmas"), removedAt: now };
    const samsAdd: PageActivity = { id: commandId(10), circleId: home.id, by: sam.personId, at: now, verb: "line.added", projectId: samsProject.id, lineId: lineId(1), after: { kind: "plain" } };
    const snapshot = homeWith({ projects: [samsProject], activity: [samsAdd] });
    const undo = (activityId: typeof samsAdd.id): Command => ({ type: "takeBack", id: commandId(5), circleId: home.id, activityId });
    const hidden = fakeRepository(people, [snapshot]);
    const missing = fakeRepository(people, [snapshot]);

    expect(await answer(request("act", "sub-jo", { command: undo(samsAdd.id) }), hidden, now, userPool)).toEqual(notFound);
    expect(await answer(request("act", "sub-jo", { command: undo(commandId(99)) }), missing, now, userPool)).toEqual(notFound);
    // The same reads in the same order, the page's actions included. Their count is what Sam's page holds, so it differs.
    const counted = (reads: typeof hidden.reads) => reads.map(([read, count]) => (read === "activityOn" ? [read] : [read, count]));
    expect(counted(hidden.reads)).toEqual(counted(missing.reads));
  });

  test("a command under another Member's recent activity id does the same reads as under an unused id", async () => {
    const samsIdea = ideaBy(sam, 1, "archived");
    const samsArchive = { ...archiveOf(samsIdea, "unsorted", 10), id: commandId(10) };
    const snapshot = homeWith({ ideas: [samsIdea], activity: [samsArchive] });
    const josArchive = (id: typeof samsArchive.id) => ({ type: "archiveIdea", id, circleId: home.id, ideaId: samsIdea.id });
    const reused = fakeRepository(people, [snapshot]);
    const unused = fakeRepository(people, [snapshot]);

    expect(await answer(request("act", "sub-jo", { command: josArchive(samsArchive.id) }), reused, now, userPool)).toEqual(notFound);
    expect(await answer(request("act", "sub-jo", { command: josArchive(commandId(99)) }), unused, now, userPool)).toEqual(notFound);
    expect(reused.reads).toEqual(unused.reads);
  });
});

describe("who is calling", () => {
  const idea = ideaBy(sam, 1);
  const repository = () => fakeRepository(people, [homeWith({ ideas: [idea], activity: [captureOf(idea, 10)] })]);
  // Both kinds of caller can choose names, so each here is named as Sam's sub, to catch a handler reading them.
  const iamCaller = {
    accountId: "123456789012",
    userArn: "arn:aws:iam::123456789012:user/sub-sam",
    username: "sub-sam",
    sourceIp: ["203.0.113.7"],
    cognitoIdentityPoolId: null,
    cognitoIdentityId: null,
    cognitoIdentityAuthType: null,
    cognitoIdentityAuthProvider: null,
  };
  const identityPoolCaller = {
    ...iamCaller,
    userArn: "arn:aws:sts::123456789012:assumed-role/authenticatedUserRole/CognitoIdentityCredentials",
    cognitoIdentityPoolId: "eu-west-2:0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
    cognitoIdentityId: "sub-sam",
    cognitoIdentityAuthType: "authenticated",
  };

  test.each([
    ["an IAM caller", iamCaller],
    ["an identity-pool caller", identityPoolCaller],
  ])("%s, with no user-pool sub, is nobody and changes nothing", async (_who, identity) => {
    const fake = repository();
    const as = (fieldName: string, args: Record<string, unknown> = {}) => ({ fieldName, arguments: args, identity });
    expect(await answer(as("ideas", { circleId: home.id }), fake, now, userPool)).toEqual(notFound);
    expect(await answer(as("circles"), fake, now, userPool)).toEqual([]);
    const command = { type: "archiveIdea", id: commandId(2), circleId: home.id, ideaId: idea.id };
    expect(await answer(as("act", { command }), fake, now, userPool)).toEqual(notFound);
    expect(fake.writes).toBe(0);
    expect(fake.reads).toEqual([]);
  });
});

describe("membership is checked first: the caller's Member item is read before anything else", () => {
  const samsIdea = ideaBy(sam, 1);
  const samsCapture = captureOf(samsIdea, 10);
  const repository = () => fakeRepository(people, [homeWith({ ideas: [samsIdea], activity: [samsCapture] })]);
  const archiving = { type: "archiveIdea", id: commandId(2), circleId: home.id, ideaId: samsIdea.id };
  const undo = { type: "takeBack", id: commandId(3), circleId: home.id, activityId: samsCapture.id };

  test.each([
    ["Izzy, who has left", "sub-izzy", home.id],
    ["Kit, who was never a Member", "sub-kit", home.id],
    ["a Circle that doesn't exist", "sub-sam", elsewhere],
  ])("%s: Ideas, Archive and Undo answer notFound after reading only that Member item", async (_who, sub, circleId) => {
    const fake = repository();
    expect(await answer(request("ideas", sub, { circleId }), fake, now, userPool)).toEqual(notFound);
    expect(await answer(request("act", sub, { command: { ...archiving, circleId } }), fake, now, userPool)).toEqual(notFound);
    expect(await answer(request("act", sub, { command: { ...undo, circleId } }), fake, now, userPool)).toEqual(notFound);
    expect(fake.reads).toEqual([
      ["member", 1],
      ["member", 1],
      ["member", 1],
    ]);
  });

  test("the circles query reads nothing more of a Circle its caller has left", async () => {
    const fake = repository();
    expect(await answer(request("circles", "sub-izzy"), fake, now, userPool)).toEqual([]);
    expect(fake.reads).toEqual([["member", 1]]);
  });
});

describe("when something goes wrong", () => {
  const generic = "Something went wrong. Try again.";

  test("the caller gets one plain message, never the detail, which goes to the log", async () => {
    const fake = fakeRepository(people, [homeWith()]);
    fake.ideas = async () => {
      throw new Error(`Stored IDEA#${ideaId(1)} has no readable text in arn:aws:dynamodb:eu-west-2:123456789012:table/T`);
    };
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const failed = answer(request("ideas", "sub-sam", { circleId: home.id }), fake, now, userPool);
    await expect(failed).rejects.toThrow(generic);
    await expect(failed).rejects.not.toThrow(/IDEA#|arn:/);
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining("no readable text") }));
    log.mockRestore();
  });

  test("an operation the schema doesn't have gets the same plain message", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(answer(request("things", "sub-sam"), fakeRepository(people, [homeWith()]), now, userPool)).rejects.toThrow(generic);
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ message: "No operation things" }));
    log.mockRestore();
  });
});

function accepted(decision: Decision): Accepted {
  if (decision.outcome !== "accepted") throw new Error("The racing command should have been accepted");
  return decision;
}
