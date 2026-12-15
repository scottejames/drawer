import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { SignIn } from "../backend";
import { fakeBackend, fakeCode } from "../fake-backend";
import { SignInScreen } from "./SignInScreen";

afterEach(cleanup);

function signInWith(changes: Partial<SignIn> = {}) {
  const signIn = { ...fakeBackend().signIn, ...changes };
  const onSignedIn = vi.fn();
  render(<SignInScreen signIn={signIn} onSignedIn={onSignedIn} />);
  return { onSignedIn };
}

async function sendCodeTo(email: string) {
  fireEvent.change(screen.getByLabelText("Your email"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: "Send me a code" }));
}

async function enterCode(code: string) {
  fireEvent.change(await screen.findByLabelText("Code from the email"), { target: { value: code } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

test("email, then the emailed code, signs you in", async () => {
  const { onSignedIn } = signInWith();

  await sendCodeTo(" sam@example.com ");
  expect(await screen.findByText("We've emailed a code to sam@example.com.")).toBeDefined();
  await enterCode(` ${fakeCode} `);

  await vi.waitFor(() => expect(onSignedIn).toHaveBeenCalledOnce());
});

test("an email with no way in says to ask for an invite", async () => {
  signInWith();

  await sendCodeTo("theo@example.com");

  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "We can't sign in that email. Ask someone for an invite.",
  );
  expect(screen.getByLabelText("Your email")).toBeDefined();
});

test("a wrong code says so and lets you type it again", async () => {
  const { onSignedIn } = signInWith();
  await sendCodeTo("sam@example.com");

  await enterCode("11111111");

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "That code isn't right. Check the email and try again.");
  await enterCode(fakeCode);
  await vi.waitFor(() => expect(onSignedIn).toHaveBeenCalledOnce());
});

test("an expired code goes back to the email, still filled in, to send a new one", async () => {
  signInWith({ confirmCode: async () => "expired" });
  await sendCodeTo("sam@example.com");

  await enterCode(fakeCode);

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "That code has expired. Send a new one.");
  expect(screen.getByLabelText("Your email")).toHaveProperty("value", "sam@example.com");
});

test("too many tries, or a failure, gets a plain message", async () => {
  signInWith({ sendCode: async () => "tooManyTries" });
  await sendCodeTo("sam@example.com");
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Too many tries. Wait a few minutes, then try again.");
  cleanup();

  signInWith({ sendCode: async () => "failed" });
  await sendCodeTo("sam@example.com");
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    "Something went wrong. Check your connection and try again.",
  );
});

test("a double tap on Send me a code sends one code", async () => {
  const sendCode = vi.fn(async () => "codeSent" as const);
  signInWith({ sendCode });
  fireEvent.change(screen.getByLabelText("Your email"), { target: { value: "sam@example.com" } });

  // Two submits before React re-renders, which a disabled button alone can't stop.
  const form = screen.getByRole("button", { name: "Send me a code" }).closest("form") as HTMLFormElement;
  fireEvent.submit(form);
  fireEvent.submit(form);

  await screen.findByLabelText("Code from the email");
  expect(sendCode).toHaveBeenCalledOnce();
});

test("a blank email sends nothing", async () => {
  const sendCode = vi.fn(async () => "codeSent" as const);
  signInWith({ sendCode });

  await sendCodeTo("   ");

  expect(sendCode).not.toHaveBeenCalled();
});

test("Use a different email goes back to the email step", async () => {
  signInWith();
  await sendCodeTo("sam@example.com");

  fireEvent.click(await screen.findByRole("button", { name: "Use a different email" }));

  expect(screen.getByLabelText("Your email")).toHaveProperty("value", "sam@example.com");
});
