import { expect, test, type Page } from "@playwright/test";

// Moving lines (ADR 0007), in a real browser: a phone uses Move in the line's menu, then ↑ and Done.
const code = "12345678";

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

/** Sam's party page: a loose line, then Food with two lines under it; the add box closed. */
async function partyPage(page: Page) {
  await page.goto("/");
  await page.getByLabel("Your email").fill("sam@example.com");
  await page.getByRole("button", { name: "Send me a code" }).click();
  await page.getByLabel("Code from the email").fill(code);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("tab", { name: "Ideas" }).click();
  await page.getByLabel("New idea").fill("Kit's party");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Kit's party" }).click();
  await page.getByRole("button", { name: "Make it a project" }).click();
  const box = page.getByLabel("Add a line");
  for (const line of ["Pay deposit", "Food:", "Cake", "Crisps"]) {
    await box.fill(line);
    await box.press("Enter");
  }
  await page.getByRole("button", { name: "Close" }).click();
}

const rows = (page: Page) => page.getByRole("list", { name: "Lines", exact: true }).locator(":scope > li[data-line] .words");

test("on the phone, Sam moves a line with Move in its menu, ↑ and Done", async ({ page }) => {
  const errors = watchErrors(page);
  await partyPage(page);

  await page.getByRole("button", { name: "Crisps" }).click();
  await page.getByRole("button", { name: "Move" }).click();
  await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);
  // ↑ and ↓ are a finger's size, and the row still fits the phone's width.
  for (const name of ["Move up", "Move down"]) {
    const step = await page.getByRole("button", { name }).boundingBox();
    expect([step?.width ?? 0, step?.height ?? 0].every((side) => side >= 44)).toBe(true);
  }
  const done = await page.getByRole("button", { name: "Done" }).boundingBox();
  expect((done?.x ?? 0) + (done?.width ?? 0)).toBeLessThanOrEqual(390);
  for (let n = 0; n < 3; n++) await page.getByRole("button", { name: "Move up" }).click();
  await expect(page.locator("[aria-live]")).toHaveText("Crisps, at the top, 1 of 2");
  await expect(page.getByRole("button", { name: "Move up" })).toBeDisabled();
  await page.getByRole("button", { name: "Done" }).click();

  await expect(rows(page)).toHaveText(["Crisps", "Pay deposit", "Food", "Cake"]);
  await expect(page.getByRole("status")).toHaveText("Moved Crisps to the top.Undo");
  await page.getByRole("status").getByRole("button", { name: "Undo" }).click();
  await expect(rows(page)).toHaveText(["Pay deposit", "Food", "Cake", "Crisps"]);

  // A heading takes its section, shown folded while it moves.
  await page.getByRole("button", { name: "Food" }).click();
  await page.getByRole("button", { name: "Move" }).click();
  await expect(rows(page).filter({ visible: true })).toHaveText(["Pay deposit", "Food · 2 lines"]);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(rows(page)).toHaveText(["Pay deposit", "Food", "Cake", "Crisps"]);
  expect(errors).toEqual([]);
});
