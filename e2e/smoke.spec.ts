import { expect, test } from "@playwright/test";

test("the built app opens on the phone at the sign-in screen, with no page errors or failed requests", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const failedRequests: string[] = [];
  page.on("response", (response) => {
    if (response.status() >= 400) failedRequests.push(`${response.status()} ${response.url()}`);
  });

  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Family Drawer" })).toBeVisible();
  await expect(page.getByLabel("Your email")).toBeVisible();
  expect(pageErrors).toEqual([]);
  expect(failedRequests).toEqual([]);
});

test("the page names a tab icon that loads, so the browser's own request for one doesn't fail", async ({ page }) => {
  await page.goto("/");

  const icon = await page.locator('link[rel="icon"]').getAttribute("href");
  expect(icon).not.toBeNull();
  expect((await page.request.get(icon ?? "")).ok()).toBe(true);
});
