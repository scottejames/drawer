import { expect, test } from "@playwright/test";

test("the built app opens on the phone at the sign-in screen, with no page errors", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Family Drawer" })).toBeVisible();
  await expect(page.getByLabel("Your email")).toBeVisible();
  expect(pageErrors).toEqual([]);
});
