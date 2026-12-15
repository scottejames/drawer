import { describe, expect, test } from "vitest";
import { inviteHashFrom } from "../domain";
import { inviteHashOf, inviteLink, inviteTokenIn, newInviteToken } from "./invite-link";

describe("an invite link", () => {
  test("carries a new random token after #invite=, so the token never reaches a server's logs", () => {
    const token = newInviteToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newInviteToken()).not.toBe(token);
    expect(inviteLink(token, { origin: "https://drawer.example.org", pathname: "/" })).toBe(`https://drawer.example.org/#invite=${token}`);
  });

  test("gives its token back when opened", () => {
    expect(inviteTokenIn("#invite=abc_DEF-123")).toBe("abc_DEF-123");
    expect(inviteTokenIn("")).toBeUndefined();
    expect(inviteTokenIn("#something-else")).toBeUndefined();
    expect(inviteTokenIn("#invite=")).toBeUndefined();
  });

  test("is stored by its SHA-256 in lower-case hex, as drawer-api hashes it", async () => {
    const hash = await inviteHashOf("abc");
    expect(hash).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(inviteHashFrom(hash)).toBe(hash);
  });
});
