// The handler's invite and join paths (ADR 0003 §4.3, "Joining a Circle"), against the in-memory store.
import { createHash } from "node:crypto";
import { describe, expect, test, vi } from "vitest";
import { decideJoin, type InviteHash, type PersonId } from "../../../src/domain";
import {
  captureOf,
  commandId,
  home,
  homeWith,
  ideaBy,
  ideaId,
  inviteFor,
  kit,
  now,
  nowMs,
  nowSeconds,
  izzy,
  personId,
  runners,
  sam,
  uuidv7At,
} from "../../../src/domain/fixtures";
import { answer, type UserPool } from "./api";
import { fakeRepository } from "./fake-repository";

const people = { "sub-sam": sam.personId, "sub-kit": kit };
/** By Cognito username, which AppSync passes beside the sub. */
const emails: Record<string, string> = { "user-sam": "sam@example.com", "user-kit": "kit@example.com", "user-jo": "Jo@example.com" };
const doesntWork = { outcome: "refused", reason: "inviteDoesntWork" };
const generic = "Something went wrong. Try again.";

/** Cognito, as the handler uses it: verified emails by username (lower-cased, as user-pool.ts returns them), and who has been let sign in. */
function fakeUserPool(verified: Record<string, string> = emails): UserPool & { letIn: string[] } {
  const letIn: string[] = [];
  return { letIn, verifiedEmail: async (username) => verified[username]?.toLowerCase(), letSignIn: async (email) => void letIn.push(email) };
}

function request(fieldName: string, sub: string | undefined, args: Record<string, unknown> = {}) {
  return { typeName: "Mutation", fieldName, arguments: args, identity: sub === undefined ? {} : { sub, username: sub.replace("sub-", "user-") } };
}

const hashOf = (token: string) => createHash("sha256").update(token).digest("hex") as InviteHash;
const token = "a-token-only-the-link-holds";
const samsIdea = ideaBy(sam, 1);
/** Home with only Sam in it, and one of his Ideas. */
const samsHome = () => ({ ...homeWith({ ideas: [samsIdea], activity: [captureOf(samsIdea, 10)] }), members: [sam] });
const join = (sub: string | undefined, name = "Jo", sent: unknown = token) => request("joinCircle", sub, { token: sent, name });
const invited = (email = "jo@example.com", expiresAt?: number) => ({ ...inviteFor(email, 1, expiresAt), tokenHash: hashOf(token) });

describe("making an invite (an act command)", () => {
  const command = { type: "invite", id: commandId(1), circleId: home.id, email: "Jo@Example.com", tokenHash: hashOf(token) };

  test("stores the Invite under the token's hash, and lets that email sign in, without Cognito sending anything", async () => {
    const repository = fakeRepository(people, [samsHome()]);
    const userPool = fakeUserPool();

    expect(await answer(request("act", "sub-sam", { command }), repository, now, userPool)).toEqual({ outcome: "accepted" });
    expect(repository.invites()).toEqual([
      { tokenHash: hashOf(token), circleId: home.id, email: "jo@example.com", createdBy: sam.personId, expiresAt: nowSeconds + 7 * 24 * 3600 },
    ]);
    expect(userPool.letIn).toEqual(["jo@example.com"]);
  });

  test("sent again (say Cognito failed the first time): accepted, nothing new written, and the email is let in again", async () => {
    const repository = fakeRepository(people, [samsHome()]);
    const userPool = fakeUserPool();
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const failing = { ...userPool, letSignIn: async () => Promise.reject(new Error("AccessDenied for arn:aws:cognito-idp:...")) };

    await expect(answer(request("act", "sub-sam", { command }), repository, now, failing)).rejects.toThrow(generic);
    expect(await answer(request("act", "sub-sam", { command }), repository, now, userPool)).toEqual({ outcome: "accepted" });
    expect(repository.writes).toBe(1);
    expect(userPool.letIn).toEqual(["jo@example.com"]);
    log.mockRestore();
  });

  test.each([
    ["Kit, who isn't a Member", "sub-kit", command, { outcome: "refused", reason: "notFound" }],
    ["an email that isn't one", "sub-sam", { ...command, email: "jo" }, { outcome: "refused", reason: "invalid" }],
    ["a hash that isn't one", "sub-sam", { ...command, tokenHash: "abc" }, { outcome: "refused", reason: "invalid" }],
  ])("%s: refused, nothing written and nobody let in", async (_what, sub, sent, refusal) => {
    const repository = fakeRepository(people, [samsHome()]);
    const userPool = fakeUserPool();
    expect(await answer(request("act", sub, { command: sent }), repository, now, userPool)).toEqual(refusal);
    expect(repository.writes).toBe(0);
    expect(userPool.letIn).toEqual([]);
  });
});

describe("joinCircle(token, name)", () => {

  test("Jo joins Home as a new person, the invite is used up, and she sees none of Sam's Ideas", async () => {
    const repository = fakeRepository(people, [samsHome()], [invited()]);
    const userPool = fakeUserPool();

    expect(await answer(join("sub-jo", " Jo "), repository, now, userPool)).toEqual({ outcome: "accepted" });
    const jo = repository.people()["sub-jo"] as PersonId;
    expect(jo).not.toBe(undefined);
    expect(repository.stored(home.id).members).toEqual([sam, { circleId: home.id, personId: jo, name: "Jo" }]);
    expect(repository.stored(home.id).activity.at(-1)).toMatchObject({ circleId: home.id, by: jo, at: now, verb: "member.joined", invite: hashOf(token) });
    expect(repository.invites()).toEqual([]);

    expect(await answer(request("circles", "sub-jo"), repository, now, userPool)).toEqual([home]);
    expect(await answer(request("ideas", "sub-jo", { circleId: home.id }), repository, now, userPool)).toEqual({ outcome: "found", ideas: [] });
    // Sam's Idea and one that doesn't exist get the same answer.
    const archiving = (target: typeof samsIdea.id) => ({ type: "archiveIdea", id: uuidv7At(nowMs, 50), circleId: home.id, ideaId: target });
    expect(await answer(request("act", "sub-jo", { command: archiving(samsIdea.id) }), repository, now, userPool)).toEqual(
      await answer(request("act", "sub-jo", { command: archiving(ideaId(99)) }), repository, now, userPool),
    );
  });

  test("sent again after it worked: accepted (already a Member), and nothing more is written", async () => {
    const repository = fakeRepository(people, [samsHome()], [invited()]);
    await answer(join("sub-jo"), repository, now, fakeUserPool());

    expect(await answer(join("sub-jo"), repository, now, fakeUserPool())).toEqual({ outcome: "accepted" });
    expect(repository.writes).toBe(1);
    expect(repository.stored(home.id).members).toHaveLength(2);
  });

  test("someone who already has a Person joins as that person", async () => {
    const repository = fakeRepository(people, [samsHome()], [invited("kit@example.com")]);
    expect(await answer(join("sub-kit", "Kit"), repository, now, fakeUserPool())).toEqual({ outcome: "accepted" });
    expect(repository.stored(home.id).members.at(-1)).toEqual({ circleId: home.id, personId: kit, name: "Kit" });
  });

  describe("every invite failure gives the same answer, after the same reads, and writes nothing", () => {
    const cases: [string, string | undefined, unknown, ReturnType<typeof invited>[], Record<string, string>][] = [
      ["no such invite (or one already used)", "sub-jo", token, [], emails],
      ["an expired invite TTL hasn't removed yet", "sub-jo", token, [invited("jo@example.com", nowSeconds - 1)], emails],
      ["someone else's invite", "sub-jo", token, [invited("theo@example.com")], emails],
      ["an email Cognito hasn't verified", "sub-jo", token, [invited()], {}],
    ];

    test.each(cases)("%s: This invite doesn't work", async (_what, sub, sent, invites, verified) => {
      const repository = fakeRepository(people, [samsHome()], invites);
      expect(await answer(join(sub, "Sam", sent), repository, now, fakeUserPool(verified))).toEqual(doesntWork);
      expect(repository.writes).toBe(0);
      expect(repository.reads).toEqual([["invite", 1]]);
    });

    test.each([
      ["no such invite", []],
      ["an expired one", [invited("kit@example.com", nowSeconds)]],
      ["Jo's", [invited("jo@example.com")]],
    ])("for Kit, who has a Person, %s costs the same reads too", async (_what, invites) => {
      const repository = fakeRepository(people, [samsHome()], invites);
      expect(await answer(join("sub-kit", "Sam"), repository, now, fakeUserPool())).toEqual(doesntWork);
      expect(repository.reads).toEqual([["invite", 1], ["joinedWith", 1]]);
    });

    test.each([
      ["a token that isn't text", "sub-jo", 42],
      ["a caller with no user-pool sub", undefined, token],
    ])("%s: This invite doesn't work, with nothing read", async (_what, sub, sent) => {
      const repository = fakeRepository(people, [samsHome()], [invited()]);
      expect(await answer(join(sub, "Jo", sent), repository, now, fakeUserPool())).toEqual(doesntWork);
      expect(repository.reads).toEqual([]);
    });
  });

  test("a name someone has, in any case: That name's taken, and the invite still works for another", async () => {
    const repository = fakeRepository(people, [samsHome()], [invited()]);
    expect(await answer(join("sub-jo", " sam "), repository, now, fakeUserPool())).toEqual({ outcome: "refused", reason: "nameTaken" });
    expect(repository.writes).toBe(0);
    expect(await answer(join("sub-jo", "Jo"), repository, now, fakeUserPool())).toEqual({ outcome: "accepted" });
  });

  test("a name that only looks different (a zero-width space, another case): That name's taken", async () => {
    const repository = fakeRepository(people, [samsHome()], [invited()]);
    expect(await answer(join("sub-jo", "SAM\u200b"), repository, now, fakeUserPool())).toEqual({ outcome: "refused", reason: "nameTaken" });
  });

  test("an invisible character between a letter and its accent: That name's taken, not a write that keeps failing", async () => {
    const zoe = { ...sam, name: "Zo\u00eb" };
    const repository = fakeRepository(people, [{ ...samsHome(), members: [zoe] }], [invited()]);
    expect(await answer(join("sub-jo", "Zoe\u200b\u0308"), repository, now, fakeUserPool())).toEqual({ outcome: "refused", reason: "nameTaken" });
  });

  test("a blank name: nameInvalid", async () => {
    const repository = fakeRepository(people, [samsHome()], [invited()]);
    expect(await answer(join("sub-jo", " "), repository, now, fakeUserPool())).toEqual({ outcome: "refused", reason: "nameInvalid" });
  });

  test("two people taking the same name at once: the second's write fails, and the reload says nameTaken", async () => {
    const theosToken = hashOf("theo's token");
    const repository = fakeRepository(people, [samsHome()], [invited(), { ...inviteFor("theo@example.com", 2), tokenHash: theosToken }]);
    repository.beforeNextWrite = () => {
      const theo = decideJoin("Jo", { invite: { ...inviteFor("theo@example.com", 2), tokenHash: theosToken }, email: "theo@example.com", nameTaken: false }, now, {
        person: personId(20),
        activity: uuidv7At(nowMs, 20),
      });
      if (theo.outcome === "joined") void repository.join(theo.joining, "sub-theo");
    };

    expect(await answer(join("sub-jo", "jo"), repository, now, fakeUserPool())).toEqual({ outcome: "refused", reason: "nameTaken" });
    expect(repository.stored(home.id).members.map((m) => m.personId)).toEqual([sam.personId, personId(20)]);
  });

  test("the same join from two tabs at once: the second's write fails, and the reload finds it already done", async () => {
    const repository = fakeRepository(people, [samsHome()], [invited()]);
    repository.beforeNextWrite = () => {
      const first = decideJoin("Jo", { invite: invited(), email: "jo@example.com", nameTaken: false }, now, {
        person: personId(21),
        activity: uuidv7At(nowMs, 21),
      });
      if (first.outcome === "joined") void repository.join(first.joining, "sub-jo");
    };

    expect(await answer(join("sub-jo"), repository, now, fakeUserPool())).toEqual({ outcome: "accepted" });
    expect(repository.stored(home.id).members).toEqual([sam, { circleId: home.id, personId: personId(21), name: "Jo" }]);
  });

  test("keeps failing its condition: gives up after three tries with the plain message", async () => {
    const repository = fakeRepository(people, [samsHome()], [invited()]);
    repository.join = async () => {
      repository.writes += 1;
      return "conflict";
    };
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(answer(join("sub-jo"), repository, now, fakeUserPool())).rejects.toThrow(generic);
    expect(repository.writes).toBe(3);
    log.mockRestore();
  });

  test("a failure reaching Cognito gives only the plain message; the detail goes to the log", async () => {
    const repository = fakeRepository(people, [samsHome()], [invited()]);
    const failing = { ...fakeUserPool(), verifiedEmail: async () => Promise.reject(new Error("User pool eu-west-2_AbC does not exist")) };
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const failed = answer(join("sub-jo"), repository, now, failing);
    await expect(failed).rejects.toThrow(generic);
    await expect(failed).rejects.not.toThrow(/eu-west-2/);
    log.mockRestore();
  });

  test("the token is hashed as SHA-256 in lower-case hex, as the app hashes it", async () => {
    const repository = fakeRepository(people, [samsHome()], [
      { ...invited(), tokenHash: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" as InviteHash },
    ]);
    expect(await answer(join("sub-jo", "Jo", "abc"), repository, now, fakeUserPool())).toEqual({ outcome: "accepted" });
  });
});

describe("with no link: invites found by the signed-in email (after the owner's first live try)", () => {
  const day = 24 * 60 * 60;
  const joinBy = (sub: string, circleId: unknown, name = "Jo") => request("joinCircle", sub, { circleId, name });
  const invitedTo = (sub: string | undefined) => request("invitedTo", sub);
  const runnersHome = () => ({ circle: runners, members: [{ ...sam, circleId: runners.id }], ideas: [], activity: [], projects: [], lines: [] });
  const toRunners = () => ({ ...inviteFor("jo@example.com", 2, nowSeconds + 2 * day), circleId: runners.id });

  test("Jo signs in before opening any link: she's invited to Home, shown by name only, and joins it with no token", async () => {
    const repository = fakeRepository(people, [samsHome()], [invited()]);
    const userPool = fakeUserPool();

    expect(await answer(invitedTo("sub-jo"), repository, now, userPool)).toEqual([{ id: home.id, name: "Home" }]);
    // Home's own item only: nothing of its Members reaches someone who isn't one.
    expect(repository.reads).toEqual([["invitesFor", 1], ["circleOnly", 1]]);
    expect(await answer(joinBy("sub-jo", home.id, " Jo "), repository, now, userPool)).toEqual({ outcome: "accepted" });

    const jo = repository.people()["sub-jo"] as PersonId;
    expect(repository.stored(home.id).members).toEqual([sam, { circleId: home.id, personId: jo, name: "Jo" }]);
    expect(repository.invites()).toEqual([]);
    expect(await answer(invitedTo("sub-jo"), repository, now, userPool)).toEqual([]);
    expect(await answer(request("circles", "sub-jo"), repository, now, userPool)).toEqual([home]);
  });

  test.each([
    ["from the list on her phone, then by the link on her laptop", () => joinBy("sub-jo", home.id), () => join("sub-jo")],
    ["by the link on her laptop, then from the Join already on her phone's screen", () => join("sub-jo"), () => joinBy("sub-jo", home.id)],
  ])("Jo joins %s: both accepted, written once, and nothing left to list", async (_what, first, second) => {
    const repository = fakeRepository(people, [samsHome()], [invited()]);
    expect(await answer(first(), repository, now, fakeUserPool())).toEqual({ outcome: "accepted" });
    expect(await answer(second(), repository, now, fakeUserPool())).toEqual({ outcome: "accepted" });
    expect(repository.writes).toBe(1);
    expect(await answer(invitedTo("sub-jo"), repository, now, fakeUserPool())).toEqual([]);
  });

  test("invited to two Circles: joining one leaves the other listed", async () => {
    const repository = fakeRepository(people, [samsHome(), runnersHome()], [invited(), toRunners()]);

    expect(await answer(joinBy("sub-jo", runners.id), repository, now, fakeUserPool())).toEqual({ outcome: "accepted" });
    expect(await answer(invitedTo("sub-jo"), repository, now, fakeUserPool())).toEqual([{ id: home.id, name: home.name }]);
    expect(repository.stored(home.id).members).toEqual([sam]);
  });

  test("Sam made two links for Jo: joining uses up only one, and Home isn't listed after", async () => {
    const again = { ...inviteFor("jo@example.com", 3, nowSeconds + 6 * day) };
    const repository = fakeRepository(people, [samsHome()], [invited(), again]);

    expect(await answer(joinBy("sub-jo", home.id), repository, now, fakeUserPool())).toEqual({ outcome: "accepted" });
    expect(repository.invites()).toEqual([invited()]);
    expect(await answer(invitedTo("sub-jo"), repository, now, fakeUserPool())).toEqual([]);
  });

  test.each([
    ["one invite", [invited()]],
    // The reload finds Sam's second invite still working; being in Home already must answer first.
    ["two invites to Home", [invited(), inviteFor("jo@example.com", 3, nowSeconds + 6 * day)]],
  ])("the same Join from two tabs at once, with %s: the second's write fails, and the reload finds it already done", async (_what, invites) => {
    const repository = fakeRepository(people, [samsHome()], invites);
    repository.beforeNextWrite = () => {
      const first = decideJoin("Jo", { invite: invited(), email: "jo@example.com", nameTaken: false }, now, {
        person: personId(21),
        activity: uuidv7At(nowMs, 21),
      });
      if (first.outcome === "joined") void repository.join(first.joining, "sub-jo");
    };

    expect(await answer(joinBy("sub-jo", home.id), repository, now, fakeUserPool())).toEqual({ outcome: "accepted" });
    expect(repository.stored(home.id).members).toEqual([sam, { circleId: home.id, personId: personId(21), name: "Jo" }]);
  });

  describe("only the caller's own working invites are ever read, so every failure looks the same and writes nothing", () => {
    const peopleWithIzzy = { ...people, "sub-izzy": izzy.personId };
    const verified = { ...emails, "user-izzy": "izzy@example.com" };
    const cases: [string, unknown, ReturnType<typeof invited>[]][] = [
      ["no invite at all", home.id, []],
      ["an expired invite TTL hasn't removed yet", home.id, [invited("jo@example.com", nowSeconds - 1)]],
      ["someone else's invite to that Circle", home.id, [invited("theo@example.com")]],
      ["an invite to another Circle", runners.id, [invited()]],
      ["a Circle that doesn't exist", uuidv7At(nowMs, 77), [invited()]],
    ];

    test.each(cases)("Jo, %s: This invite doesn't work", async (_what, circleId, invites) => {
      const repository = fakeRepository(people, [samsHome()], invites);
      expect(await answer(joinBy("sub-jo", circleId), repository, now, fakeUserPool(verified))).toEqual(doesntWork);
      expect(repository.writes).toBe(0);
      expect(repository.reads).toEqual([["invitesFor", 1]]);
    });

    test.each([
      ["no invite", []],
      ["Jo's invite", [invited()]],
      ["an expired one", [invited("kit@example.com", nowSeconds)]],
    ])("for Kit, who has a Person, %s costs the same reads too", async (_what, invites) => {
      const repository = fakeRepository(people, [samsHome()], invites);
      expect(await answer(joinBy("sub-kit", home.id, "Kit"), repository, now, fakeUserPool())).toEqual(doesntWork);
      expect(repository.reads).toEqual([["invitesFor", 1], ["member", 1]]);
    });

    test("Izzy, who left Home, with a new invite to it: not shown, and This invite doesn't work (rejoining arrives with leaving)", async () => {
      const repository = fakeRepository(peopleWithIzzy, [{ ...samsHome(), members: [sam, izzy] }], [invited("izzy@example.com")]);
      expect(await answer(invitedTo("sub-izzy"), repository, now, fakeUserPool(verified))).toEqual([]);
      expect(await answer(joinBy("sub-izzy", home.id, "Izzy"), repository, now, fakeUserPool(verified))).toEqual(doesntWork);
      expect(repository.writes).toBe(0);
    });

    test("an email Cognito hasn't verified: nothing shown, and This invite doesn't work", async () => {
      const repository = fakeRepository(people, [samsHome()], [invited()]);
      expect(await answer(invitedTo("sub-jo"), repository, now, fakeUserPool({}))).toEqual([]);
      expect(await answer(joinBy("sub-jo", home.id), repository, now, fakeUserPool({}))).toEqual(doesntWork);
      expect(repository.reads).toEqual([]);
    });

    test.each([
      ["both a token and a Circle", { token, circleId: home.id, name: "Jo" }],
      ["neither", { name: "Jo" }],
      ["a Circle id that isn't one", { circleId: "home", name: "Jo" }],
    ])("%s: This invite doesn't work, with nothing read", async (_what, args) => {
      const repository = fakeRepository(people, [samsHome()], [invited()]);
      expect(await answer(request("joinCircle", "sub-jo", args), repository, now, fakeUserPool())).toEqual(doesntWork);
      expect(repository.reads).toEqual([]);
    });
  });
});

describe("checkInvite(token): the Join step checks the link before asking for a name", () => {
  const check = (sub: string | undefined, sent: unknown = token) => request("checkInvite", sub, { token: sent });

  test("a working invite for the signed-in email names its Circle, and only that", async () => {
    const repository = fakeRepository(people, [samsHome()], [invited()]);
    expect(await answer(check("sub-jo"), repository, now, fakeUserPool())).toEqual({ outcome: "works", circle: home });
    expect(repository.invites()).toHaveLength(1);
  });

  test("a link Jo has used, opened again: already a Member of Home", async () => {
    const repository = fakeRepository(people, [samsHome()], [invited()]);
    await answer(join("sub-jo"), repository, now, fakeUserPool());
    expect(await answer(check("sub-jo"), repository, now, fakeUserPool())).toEqual({ outcome: "alreadyMember", circle: home });
  });

  test.each([
    ["no such invite (or one already used)", "sub-jo", [], emails],
    ["an expired one", "sub-jo", [invited("jo@example.com", nowSeconds - 1)], emails],
    ["someone else's", "sub-jo", [invited("theo@example.com")], emails],
    ["an email Cognito hasn't verified", "sub-jo", [invited()], {}],
  ])("%s: the one answer, after the same reads, naming nothing", async (_what, sub, invites, verified) => {
    const repository = fakeRepository(people, [samsHome()], invites);
    expect(await answer(check(sub), repository, now, fakeUserPool(verified))).toEqual({ outcome: "doesntWork" });
    expect(repository.reads).toEqual([["invite", 1]]);
  });

  test.each([
    ["no such invite", []],
    ["an expired one", [invited("kit@example.com", nowSeconds)]],
    ["Jo's", [invited("jo@example.com")]],
  ])("for Kit, who has a Person, %s costs the same reads too", async (_what, invites) => {
    const repository = fakeRepository(people, [samsHome()], invites);
    expect(await answer(check("sub-kit"), repository, now, fakeUserPool())).toEqual({ outcome: "doesntWork" });
    expect(repository.reads).toEqual([["invite", 1], ["joinedWith", 1]]);
  });

  test.each([
    ["a token that isn't text", "sub-jo", 42],
    ["a caller with no user-pool sub", undefined, token],
  ])("%s: doesn't work, with nothing read", async (_what, sub, sent) => {
    const repository = fakeRepository(people, [samsHome()], [invited()]);
    expect(await answer(check(sub, sent), repository, now, fakeUserPool())).toEqual({ outcome: "doesntWork" });
    expect(repository.reads).toEqual([]);
  });
});
