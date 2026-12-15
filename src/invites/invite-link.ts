// The link an inviter sends. Its token is made here and travels only in the link; drawer-api stores
// its SHA-256 (ADR 0003 §2), and hashes the token it's given on joining the same way (amplify/functions/drawer-api/api.ts).
import type { InviteHash } from "../domain";

/** 32 random bytes as base64url: far too many to guess. */
export function newInviteToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export async function inviteHashOf(token: string): Promise<InviteHash> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("") as InviteHash;
}

/** This app's address with the token after the #, which browsers never send to a server. */
export function inviteLink(token: string, here: Pick<Location, "origin" | "pathname"> = location): string {
  return `${here.origin}${here.pathname}#invite=${token}`;
}

/** The token in an address's # part, if it's an invite link. */
export function inviteTokenIn(hash: string): string | undefined {
  return /^#invite=([A-Za-z0-9_-]+)$/.exec(hash)?.[1];
}
