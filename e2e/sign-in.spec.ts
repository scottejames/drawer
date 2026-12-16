import { expect, test, type Page } from "@playwright/test";

// Runs against the e2e build's fake backend (src/fake-backend.ts): Sam is in Home, Kit is in no Circle.
const code = "12345678";

async function signIn(page: Page, email: string) {
  await page.goto("/");
  await page.getByLabel("Your email").fill(email);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await page.getByLabel("Code from the email").fill(code);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("Sam signs in, lands on Projects, and signs out", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await signIn(page, "sam@example.com");

  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await expect(page.getByText("Loading…")).toHaveCount(0);
  await expect(page.getByText("Ask someone for an invite.")).toHaveCount(0);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Your email")).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test("Kit, signed in with no Circle, is asked to get an invite", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await signIn(page, "kit@example.com");

  await expect(page.getByText("Ask someone for an invite.")).toBeVisible();
  await expect(page.getByLabel("New idea")).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});
