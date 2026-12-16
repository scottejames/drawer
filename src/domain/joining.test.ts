import { describe, expect, test } from "vitest";
import { decide, type Command, type Decision } from "./decide";
import {
  commandId,
  home,
  homeWith,
  inviteFor,
  izzy,
  jo,
  kit,
  minutes,
  now,
  nowMs,
  nowSeconds,
  personId,
  runners,
  sam,
  tokenHash,
  uuidv7At,
} from "./fixtures";
import type { ActivityId, CircleId } from "./ids";
import { checkName, joinStep, circlesInvitedTo, cleanName, decideJoin, emailFrom, inviteLifetimeSeconds, workingInviteTo, nameKey, type JoinDecision, type JoinSnapshot } from "./joining";
import type { MemberActivity } from "./records";

const invite = (email: string, hash = tokenHash(1), id = commandId(1)): Command => ({
  type: "invite",
  id,
  circleId: home.id,
  email,
  tokenHash: hash,
});

describe("making an Invite (an act command)", () => {
  test("any Member can invite an email: the Invite holds the Circle, the email and an expiry, and the activity holds no email", () => {
    expect(decide(invite("  Jo@Example.com "), sam.personId, homeWith(), now)).toEqual({
      outcome: "accepted",
      changes: [
        {
          kind: "createInvite",
          invite: {
            tokenHash: tokenHash(1),
            circleId: home.id,
            email: "jo@example.com",
            createdBy: sam.personId,
            expiresAt: nowSeconds + inviteLifetimeSeconds,
          },
        },
      ],
      activity: { id: commandId(1), circleId: home.id, by: sam.personId, at: now, verb: "member.invited", invite: tokenHash(1) },
    });
  });

  test("lasts a week", () => {
    expect(inviteLifetimeSeconds).toBe(7 * 24 * 60 * 60);
  });

  test("Jo can invite too, not only whoever made the Circle", () => {
    expect(decide(invite("kit@example.com"), jo.personId, homeWith(), now).outcome).toBe("accepted");
  });

  test.each([
    ["Izzy, who has left", izzy.personId],
    ["Kit, who was never a Member", kit],
  ])("%s can't invite: notFound", (_who, person) => {
    expect(decide(invite("theo@example.com"), person, homeWith(), now)).toEqual({ outcome: "refused", reason: "notFound" });
  });

  test.each(["", "jo", "jo@", "@example.com", "jo@example", "jo smith@example.com", `${"j".repeat(250)}@example.com`])(
    "%j isn't an email: invalid",
    (email) => {
      expect(decide(invite(email), sam.personId, homeWith(), now)).toEqual({ outcome: "refused", reason: "invalid" });
    },
  );

  test("the same command sent again is accepted with nothing new to write", () => {
    const first = decide(invite("jo@example.com"), sam.personId, homeWith(), now) as Extract<Decision, { outcome: "accepted" }>;
    const again = decide(invite("jo@example.com"), sam.personId, homeWith({ activity: [first.activity] }), now);
    expect(again).toEqual({ outcome: "accepted", changes: [], activity: first.activity });
  });

  test("another Invite under a used id isn't taken for a retry: invalid", () => {
    const first = decide(invite("jo@example.com"), sam.personId, homeWith(), now) as Extract<Decision, { outcome: "accepted" }>;
    const other = invite("jo@example.com", tokenHash(2));
    expect(decide(other, sam.personId, homeWith({ activity: [first.activity] }), now)).toEqual({ outcome: "refused", reason: "invalid" });
  });

  test("an Invite can't be taken back (there's no Undo for it in slice 1): notFound, as for anything you can't see", () => {
    const made: MemberActivity = { id: commandId(1), circleId: home.id, by: sam.personId, at: now, verb: "member.invited", invite: tokenHash(1) };
    const undo: Command = { type: "takeBack", id: commandId(2), circleId: home.id, activityId: made.id };
    expect(decide(undo, sam.personId, homeWith({ activity: [made] }), now)).toEqual({ outcome: "refused", reason: "notFound" });
  });
});

describe("a name as typed", () => {
  test("is cleaned before it's stored or counted: NFC, no invisible format characters, spaces folded and trimmed", () => {
    expect(cleanName("  Zoe\u0308 \u200b  Smith\u2060 ")).toBe("Zo\u00eb Smith");
    expect(cleanName("Sam\u200b")).toBe("Sam");
  });

  test("is compared by a key that also ignores case, so names that look the same are the same name", () => {
    expect(nameKey("Sam\u200b")).toBe(nameKey(" sam "));
    expect(nameKey("Zo\u00eb")).toBe(nameKey("zoe\u0308"));
    expect(nameKey("Mary  Jo")).toBe(nameKey("mary jo"));
    expect(nameKey("Mary Jo")).not.toBe(nameKey("MaryJo"));
  });

  test("an invisible character between a letter and its accent can't make a second Zoë, and cleaning twice changes nothing", () => {
    expect(nameKey("Zoe\u200b\u0308")).toBe(nameKey("Zo\u00eb"));
    expect(cleanName(cleanName("Zoe\u200b\u0308"))).toBe(cleanName("Zoe\u200b\u0308"));
  });

  test("is blank, too long, or ok, as the app tells the person before sending", () => {
    expect(checkName(" \u200b ")).toBe("blank");
    expect(checkName(" " + "x".repeat(41) + " ")).toBe("tooLong");
    expect(checkName(" " + "x".repeat(40) + " ")).toBe("ok");
    // Counted once cleaned, as the server counts it.
    expect(checkName("x".repeat(40) + "\u200b".repeat(5))).toBe("ok");
  });
});

describe("an email as typed", () => {
  test("is trimmed and lower-cased, so the invited person can type it either way", () => {
    expect(emailFrom(" Jo@Example.COM ")).toBe("jo@example.com");
  });
});

describe("joining a Circle with an Invite (ADR 0003 §4.3)", () => {
  const fresh = { person: personId(9), activity: uuidv7At<ActivityId>(nowMs, 9) };
  const forJo = inviteFor("jo@example.com");
  /** Jo, signed in for the first time with the invited email. */
  const jos: JoinSnapshot = { invite: forJo, email: "jo@example.com", nameTaken: false };
  const doesntWork: JoinDecision = { outcome: "refused", reason: "inviteDoesntWork" };

  test("makes a new person a Member under the name they chose, trimmed, and records it without the email", () => {
    expect(decideJoin(" Jo ", jos, now, fresh)).toEqual({
      outcome: "joined",
      joining: {
        invite: forJo,
        newPerson: true,
        member: { circleId: home.id, personId: fresh.person, name: "Jo" },
        activity: { id: fresh.activity, circleId: home.id, by: fresh.person, at: now, verb: "member.joined", invite: forJo.tokenHash },
      },
    });
  });

  test("someone who already has a Person (from another Circle) joins as that same person", () => {
    const decision = decideJoin("Kit", { invite: inviteFor("kit@example.com"), email: "kit@example.com", person: kit, nameTaken: false }, now, fresh);
    expect(decision).toMatchObject({ outcome: "joined", joining: { newPerson: false, member: { personId: kit }, activity: { by: kit } } });
  });

  test("the email matches whatever its case", () => {
    expect(decideJoin("Jo", { ...jos, email: "Jo@Example.com" }, now, fresh).outcome).toBe("joined");
  });

  test("the Circle comes from the Invite", () => {
    const elsewhere = uuidv7At<CircleId>(Date.UTC(2026, 0, 3), 0);
    const decision = decideJoin("Jo", { ...jos, invite: { ...forJo, circleId: elsewhere } }, now, fresh);
    expect(decision).toMatchObject({ joining: { member: { circleId: elsewhere }, activity: { circleId: elsewhere } } });
  });

  // Every one of these also has the name taken, to show the name is only checked once the invite works.
  test.each<[string, JoinSnapshot]>([
    ["a missing (or already used) invite", { email: "jo@example.com", nameTaken: true }],
    ["an invite for someone else's email", { invite: inviteFor("theo@example.com"), email: "jo@example.com", nameTaken: true }],
    ["an email Cognito hasn't verified", { invite: forJo, nameTaken: true }],
    ["an invite that expires this second", { invite: inviteFor("jo@example.com", 1, nowSeconds), email: "jo@example.com", nameTaken: true }],
    ["an invite that expired a minute ago", { invite: inviteFor("jo@example.com", 1, nowSeconds - 60), email: "jo@example.com", nameTaken: true }],
    ["a former Member's invite (rejoining arrives with leaving)", { ...jos, person: izzy.personId, member: izzy, nameTaken: true }],
  ])("%s: the same answer, This invite doesn't work", (_what, snapshot) => {
    expect(decideJoin("Sam", snapshot, now, fresh)).toEqual(doesntWork);
  });

  test("an invite that expires a second from now still works", () => {
    expect(decideJoin("Jo", { ...jos, invite: inviteFor("jo@example.com", 1, nowSeconds + 1) }, now, fresh).outcome).toBe("joined");
  });

  test("a name someone in the Circle has: nameTaken, only once the invite works", () => {
    expect(decideJoin("Sam", { ...jos, nameTaken: true }, now, fresh)).toEqual({ outcome: "refused", reason: "nameTaken" });
  });

  test.each(["", "   ", "​", "x".repeat(41)])("a name of %j: nameInvalid", (name) => {
    expect(decideJoin(name, jos, now, fresh)).toEqual({ outcome: "refused", reason: "nameInvalid" });
  });

  test("a name with an invisible character is stored cleaned", () => {
    expect(decideJoin("Jo\u200b", jos, now, fresh)).toMatchObject({ joining: { member: { name: "Jo" } } });
  });

  test.each(["x".repeat(40) + "\u200b".repeat(5), "👍🏽".repeat(40)])("a name of 40 characters, counted as a person counts them once cleaned, is fine: %j", (name) => {
    expect(decideJoin(name, jos, now, fresh).outcome).toBe("joined");
  });

  describe("someone who is already a Member", () => {
    const joined = { circleId: home.id, personId: fresh.person, name: "Jo" };

    test("sending the join again after it worked (the invite is gone): alreadyMember", () => {
      const retry: JoinSnapshot = { email: "jo@example.com", person: fresh.person, joinedWith: home.id, member: joined, nameTaken: true };
      expect(decideJoin("Jo", retry, now, fresh)).toEqual({ outcome: "alreadyMember" });
    });

    test("using a working invite to a Circle they're already in: alreadyMember, whatever the name", () => {
      expect(decideJoin("Sam", { ...jos, person: fresh.person, member: joined, nameTaken: true }, now, fresh)).toEqual({ outcome: "alreadyMember" });
    });

    test("a join sent again much later still says alreadyMember: the invite's expiry no longer matters", () => {
      const later = new Date(nowMs + 30 * 24 * 60 * minutes).toISOString() as typeof now;
      const retry: JoinSnapshot = { email: "jo@example.com", person: fresh.person, joinedWith: home.id, member: joined, nameTaken: false };
      expect(decideJoin("Jo", retry, later, fresh)).toEqual({ outcome: "alreadyMember" });
    });

    test("having joined with this invite and since left: This invite doesn't work", () => {
      const left = { ...joined, leftAt: now };
      expect(decideJoin("Jo", { email: "jo@example.com", person: fresh.person, joinedWith: home.id, member: left, nameTaken: false }, now, fresh)).toEqual(doesntWork);
    });
  });
});

describe("invites found by the signed-in email, with no link (slice 1, after the first live try)", () => {
  const day = 24 * 60 * 60;
  const toHome = inviteFor("jo@example.com", 1);
  const toRunners = { ...inviteFor("jo@example.com", 2, nowSeconds + 2 * day), circleId: runners.id };

  test("Jo, signed in with the invited email, is invited to both Circles, the newest invite first", () => {
    expect(circlesInvitedTo([toHome, toRunners], "jo@example.com", [], now)).toEqual([runners.id, home.id]);
  });

  test("the email matches whatever its case, as for a link", () => {
    expect(circlesInvitedTo([toHome], "Jo@Example.com", [], now)).toEqual([home.id]);
  });

  test("two invites to one Circle (Sam made a second link): the Circle once, and a join by it uses the one lasting longest", () => {
    const again = inviteFor("jo@example.com", 3, nowSeconds + 6 * day);
    expect(circlesInvitedTo([toHome, again], "jo@example.com", [], now)).toEqual([home.id]);
    expect(workingInviteTo(home.id, [toHome, again], "jo@example.com", now)).toEqual(again);
  });

  test("two lasting exactly as long: the choice doesn't depend on the order they were read in", () => {
    const twin = { ...toHome, tokenHash: tokenHash(9) };
    expect(workingInviteTo(home.id, [twin, toHome], "jo@example.com", now)).toEqual(workingInviteTo(home.id, [toHome, twin], "jo@example.com", now));
  });

  test.each<[string, Parameters<typeof circlesInvitedTo>]>([
    ["an expired invite", [[inviteFor("jo@example.com", 1, nowSeconds)], "jo@example.com", [], now]],
    ["someone else's invite", [[inviteFor("theo@example.com")], "jo@example.com", [], now]],
    ["an email Cognito hasn't verified", [[toHome], undefined, [], now]],
    ["a Circle Jo is already a Member of", [[toHome], "jo@example.com", [home.id], now]],
    ["a Circle Izzy has left (rejoining arrives with leaving)", [[inviteFor("izzy@example.com")], "izzy@example.com", [home.id], now]],
  ])("%s: not shown", (_what, args) => {
    expect(circlesInvitedTo(...args)).toEqual([]);
  });

  test.each<[string, Parameters<typeof workingInviteTo>]>([
    ["an expired invite", [home.id, [inviteFor("jo@example.com", 1, nowSeconds)], "jo@example.com", now]],
    ["someone else's invite", [home.id, [inviteFor("theo@example.com")], "jo@example.com", now]],
    ["an email Cognito hasn't verified", [home.id, [toHome], undefined, now]],
    ["an invite to another Circle", [runners.id, [toHome], "jo@example.com", now]],
  ])("joining by Circle with %s: no invite, so This invite doesn't work", (_what, args) => {
    const found = workingInviteTo(...args);
    expect(found).toBeUndefined();
    expect(decideJoin("Jo", { invite: found, email: "jo@example.com", nameTaken: false }, now, { person: personId(9), activity: commandId(9) })).toEqual({
      outcome: "refused",
      reason: "inviteDoesntWork",
    });
  });
});

describe("the Join step, before a name is asked for: does the link work, and for which Circle", () => {
  const forJo = inviteFor("jo@example.com");
  const joined = { circleId: home.id, personId: personId(9), name: "Jo" };

  test.each<[string, Omit<JoinSnapshot, "nameTaken">, ReturnType<typeof joinStep>]>([
    ["a working invite for the signed-in email names its Circle", { invite: forJo, email: "jo@example.com" }, { outcome: "works", circleId: home.id }],
    ["a link Jo has already used, opened again: already a Member there", { email: "jo@example.com", person: joined.personId, joinedWith: home.id, member: joined }, { outcome: "alreadyMember", circleId: home.id }],
    ["a used or missing invite", { email: "jo@example.com" }, { outcome: "doesntWork" }],
    ["someone else's invite", { invite: inviteFor("theo@example.com"), email: "jo@example.com" }, { outcome: "doesntWork" }],
    ["an expired invite", { invite: inviteFor("jo@example.com", 1, nowSeconds), email: "jo@example.com" }, { outcome: "doesntWork" }],
    ["a link used, then the Circle left", { email: "jo@example.com", person: joined.personId, joinedWith: home.id, member: { ...joined, leftAt: now } }, { outcome: "doesntWork" }],
  ])("%s", (_what, snapshot, step) => {
    expect(joinStep(snapshot, now)).toEqual(step);
  });
});
