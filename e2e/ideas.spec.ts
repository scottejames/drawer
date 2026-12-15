import { expect, test, type Page } from "@playwright/test";

// Runs against the e2e build's fake backend (src/fake-backend.ts), where Sam is in Home.
const code = "12345678";

async function signIn(page: Page, email: string) {
  await page.goto("/");
  await page.getByLabel("Your email").fill(email);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await page.getByLabel("Code from the email").fill(code);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("Sam captures Ideas, deletes one and takes it back, on the phone", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await signIn(page, "sam@example.com");

  await expect(page.getByText("No ideas yet.")).toBeVisible();
  const box = page.getByLabel("New idea");
  await box.fill("The fence blew down last night, should get it replaced");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(box).toBeFocused();
  await box.fill("repeat prescription");
  await box.press("Enter");

  const ideas = page.getByRole("list", { name: "Your ideas" }).getByRole("listitem");
  await expect(ideas).toHaveText(["repeat prescription", "The fence blew down last night, should get it replaced"]);

  await page.getByRole("button", { name: "The fence blew down" }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(ideas).toHaveText(["repeat prescription"]);
  await page.getByRole("status").getByRole("button", { name: "Undo" }).click();
  await expect(ideas).toHaveText(["repeat prescription", "The fence blew down last night, should get it replaced"]);

  await page.getByRole("button", { name: "repeat prescription" }).click();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Deleted" }).click();
  await expect(page.getByRole("list", { name: "Deleted ideas" }).getByRole("listitem")).toHaveText(["repeat prescriptionUndo"]);

  // Nothing wider than the phone, and every button big enough to tap.
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBeLessThanOrEqual(390);
  for (const button of await page.getByRole("button").all()) {
    expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }

  await page.getByRole("list", { name: "Deleted ideas" }).getByRole("button", { name: "Undo" }).click();
  await expect(ideas).toHaveText(["repeat prescription", "The fence blew down last night, should get it replaced"]);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Your email")).toBeVisible();
  expect(pageErrors).toEqual([]);
});
