import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { Command } from "../domain";
import { fakeBackend, fakeHome } from "../fake-backend";
import { inviteHashOf, inviteTokenIn } from "./invite-link";
import { InvitePanel } from "./InvitePanel";

afterEach(cleanup);

function makeInvite(email: string) {
  fireEvent.change(screen.getByLabelText("Their email"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: "Make an invite link" }));
}

test("makes a link for that email to send yourself; the server keeps only the token's hash", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  render(<InvitePanel api={backend.api} circleId={fakeHome.id} onClose={() => {}} />);
  expect(screen.getByText("Drawer doesn't email them: you send them the link.")).toBeDefined();

  makeInvite(" Jo@Example.com ");

  const link = (await screen.findByLabelText<HTMLInputElement>("Invite link")).value;
  expect(link.startsWith(`${location.origin}${location.pathname}#invite=`)).toBe(true);
  expect(screen.getByText("Send this link to jo@example.com. It works once, only for that email, for 7 days.")).toBeDefined();
  const token = inviteTokenIn(new URL(link).hash) ?? "";
  expect(backend.stored().invites).toEqual([expect.objectContaining({ email: "jo@example.com", tokenHash: await inviteHashOf(token) })]);
  expect(JSON.stringify(backend.stored())).not.toContain(token);
});

test("Copy link copies it, and says so", async () => {
  const writeText = vi.fn(async () => {});
  Object.assign(navigator, { clipboard: { writeText } });
  render(<InvitePanel api={fakeBackend({ signedInAs: "sam@example.com" }).api} circleId={fakeHome.id} onClose={() => {}} />);
  makeInvite("jo@example.com");
  const link = (await screen.findByLabelText<HTMLInputElement>("Invite link")).value;

  fireEvent.click(screen.getByRole("button", { name: "Copy link" }));

  expect(await screen.findByRole("status")).toHaveProperty("textContent", "Copied.");
  expect(writeText).toHaveBeenCalledWith(link);
});

test("if copying isn't allowed, says how to copy it by hand", async () => {
  Object.assign(navigator, { clipboard: { writeText: () => Promise.reject(new Error("NotAllowedError")) } });
  render(<InvitePanel api={fakeBackend({ signedInAs: "sam@example.com" }).api} circleId={fakeHome.id} onClose={() => {}} />);
  makeInvite("jo@example.com");
  fireEvent.click(await screen.findByRole("button", { name: "Copy link" }));

  expect(await screen.findByRole("status")).toHaveProperty("textContent", "Couldn't copy it. Press and hold the link to copy it.");
});

test("something that isn't an email isn't sent", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  const act = vi.spyOn(backend.api, "act");
  render(<InvitePanel api={backend.api} circleId={fakeHome.id} onClose={() => {}} />);

  makeInvite("jo at home");

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "That doesn't look like an email address.");
  expect(act).not.toHaveBeenCalled();
});

test("if it can't reach the Drawer, says so, and trying again resends the same invite, so only one link exists", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  const sent: Command[] = [];
  const api = { ...backend.api, act: (command: Command) => (sent.push(command), backend.api.act(command)) };
  render(<InvitePanel api={api} circleId={fakeHome.id} onClose={() => {}} />);
  backend.failNext(1);

  makeInvite("jo@example.com");
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Couldn't make the invite. Check your connection and try again.");
  fireEvent.click(screen.getByRole("button", { name: "Make an invite link" }));

  await screen.findByLabelText("Invite link");
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
  expect(backend.stored().invites).toHaveLength(1);
});

test("a second tap while it's making the link sends nothing more", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  const act = vi.spyOn(backend.api, "act");
  render(<InvitePanel api={backend.api} circleId={fakeHome.id} onClose={() => {}} />);

  makeInvite("jo@example.com");
  fireEvent.click(screen.getByRole("button", { name: "Make an invite link" }));

  await screen.findByLabelText("Invite link");
  expect(act).toHaveBeenCalledTimes(1);
});

test("Invite someone else starts again, with a new link", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  render(<InvitePanel api={backend.api} circleId={fakeHome.id} onClose={() => {}} />);
  makeInvite("jo@example.com");
  const first = (await screen.findByLabelText<HTMLInputElement>("Invite link")).value;

  fireEvent.click(screen.getByRole("button", { name: "Invite someone else" }));
  makeInvite("theo@example.com");

  expect((await screen.findByLabelText<HTMLInputElement>("Invite link")).value).not.toBe(first);
  expect(backend.stored().invites.map((invite) => invite.email)).toEqual(["jo@example.com", "theo@example.com"]);
});

test("Done closes it", () => {
  const onClose = vi.fn();
  render(<InvitePanel api={fakeBackend({ signedInAs: "sam@example.com" }).api} circleId={fakeHome.id} onClose={onClose} />);
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  expect(onClose).toHaveBeenCalled();
});

test("trying again more than 10 minutes after a failure makes a fresh invite, so the server's clock check doesn't refuse it", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    const backend = fakeBackend({ signedInAs: "sam@example.com" });
    render(<InvitePanel api={backend.api} circleId={fakeHome.id} onClose={() => {}} />);
    backend.failNext(1);
    makeInvite("jo@example.com");
    await screen.findByText("Couldn't make the invite. Check your connection and try again.");

    vi.setSystemTime(Date.now() + 11 * 60_000);
    fireEvent.click(screen.getByRole("button", { name: "Make an invite link" }));

    await screen.findByLabelText("Invite link");
    expect(backend.stored().invites).toHaveLength(1);
  } finally {
    vi.useRealTimers();
  }
});

test("a refusal that isn't about the clock doesn't blame the phone's clock", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  const api = { ...backend.api, act: async () => ({ outcome: "refused", reason: "notFound" }) as const };
  render(<InvitePanel api={api} circleId={fakeHome.id} onClose={() => {}} />);

  makeInvite("jo@example.com");

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Couldn't make the invite. You may not be a Member here any more.");
});
