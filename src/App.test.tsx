import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "./App";
import { fakeBackend, fakeCode } from "./fake-backend";

afterEach(cleanup);

async function signInAs(email: string) {
  fireEvent.change(await screen.findByLabelText("Your email"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: "Send me a code" }));
  fireEvent.change(await screen.findByLabelText("Code from the email"), { target: { value: fakeCode } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

test("someone not signed in signs in, then lands on their Ideas", async () => {
  render(<App backend={fakeBackend()} />);

  await signInAs("sam@example.com");

  expect(await screen.findByRole("heading", { name: "Ideas" })).toBeDefined();
  await vi.waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
  expect(screen.queryByText("Ask someone for an invite.")).toBeNull();
});

test("someone already signed in goes straight to their Ideas, with only what slice 1 has", async () => {
  render(<App backend={fakeBackend({ signedInAs: "sam@example.com" })} />);

  await vi.waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
  expect(screen.getByRole("button", { name: "Sign out" })).toBeDefined();
  expect(screen.queryByLabelText("Your email")).toBeNull();
  expect(screen.queryByRole("tab")).toBeNull();
});

test("someone signed in with no Circle is asked to get an invite, and can sign out", async () => {
  render(<App backend={fakeBackend()} />);

  await signInAs("kit@example.com");

  expect(await screen.findByText("Ask someone for an invite.")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(await screen.findByLabelText("Your email")).toBeDefined();
});

test("Sign out goes back to the sign-in screen at once, even if signing out fails", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  render(<App backend={{ ...backend, signIn: { ...backend.signIn, signOut: () => new Promise(() => {}) } }} />);

  fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));

  expect(await screen.findByLabelText("Your email")).toBeDefined();
});

test("if the Drawer can't be reached, says so plainly, and Try again carries on", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  backend.failNext(1);
  render(<App backend={backend} />);

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Couldn't reach the Drawer. Check your connection.Try again");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  await vi.waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
  expect(screen.queryByRole("alert")).toBeNull();
});
