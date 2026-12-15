import { expect, test } from "@playwright/test";

test("the built app opens on the phone with its three tabs and no page errors", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");

  const tabs = page.getByRole("tablist", { name: "Drawer" }).getByRole("tab");
  await expect(tabs).toHaveText(["Ideas", "Projects", "Ask"]);
  await expect(page.getByRole("tab", { name: "Projects", selected: true })).toBeVisible();
  expect(pageErrors).toEqual([]);
});
