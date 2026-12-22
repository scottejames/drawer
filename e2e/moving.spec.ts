import { expect, test, type Page } from "@playwright/test";

// Moving lines (ADR 0007), in a real browser: a mouse drags the line itself on a laptop; a phone uses Move in the
// line's menu, then ↑ and Done.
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
const row = (page: Page, words: string) => page.getByRole("list", { name: "Lines", exact: true }).locator(":scope > li[data-line]").filter({ hasText: words });

test.describe("on a laptop", () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test("Sam drags a line with the mouse: it lands where he lets go, the toast says where, and Ctrl+Z puts it back", async ({ page }) => {
    const errors = watchErrors(page);
    await partyPage(page);
    await expect(rows(page)).toHaveText(["Pay deposit", "Food", "Cake", "Crisps"]);

    // On hover, a hand and a faint grip say a line can be dragged.
    await row(page, "Crisps").hover();
    const styled = await row(page, "Crisps").evaluate((li) => {
      // Run in the browser, whose types this Node-side file doesn't load.
      const { getComputedStyle } = globalThis as unknown as { getComputedStyle: (element: unknown, pseudo?: string) => { cursor: string; content: string } };
      return [getComputedStyle(li).cursor, getComputedStyle(li, "::before").content];
    });
    expect(styled).toEqual(["grab", '"⋮⋮"']);

    const from = await row(page, "Crisps").boundingBox();
    const to = await row(page, "Pay deposit").boundingBox();
    if (!from || !to) throw new Error("no rows");
    await page.mouse.move(from.x + 40, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + from.height / 2 - 10, { steps: 2 });
    await page.mouse.move(from.x + 40, to.y + 4, { steps: 10 });
    await expect(page.locator("[aria-live]")).toHaveText("Crisps, at the top, 1 of 2");
    await page.mouse.up();

    await expect(rows(page)).toHaveText(["Crisps", "Pay deposit", "Food", "Cake"]);
    await expect(page.getByRole("status")).toHaveText("Moved Crisps to the top.Undo");
    await expect(row(page, "Crisps")).toHaveClass(/landed/);
    // The click the drag ended with opened no menu.
    await expect(page.getByRole("button", { name: "Move" })).toHaveCount(0);

    await page.keyboard.press("Control+z");
    await expect(rows(page)).toHaveText(["Pay deposit", "Food", "Cake", "Crisps"]);

    // A click that doesn't move opens the menu as ever.
    await page.getByRole("button", { name: "Cake" }).click();
    await expect(page.getByRole("button", { name: "Move" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("Sam drops a line by mistake: Ctrl+Z brings it back, as the toast's Undo would (issue #118)", async ({ page }) => {
    const errors = watchErrors(page);
    await partyPage(page);
    await page.getByRole("button", { name: "Cake" }).click();
    await page.getByRole("button", { name: "Drop" }).click();
    await expect(rows(page)).toHaveText(["Pay deposit", "Food", "Crisps"]);
    // The last Add's row may still show beside it.
    await expect(page.getByRole("status")).toContainText("Dropped Cake.Undo");

    await page.keyboard.press("Control+z");
    await expect(rows(page)).toHaveText(["Pay deposit", "Food", "Cake", "Crisps"]);
    await expect(page.getByRole("status")).toContainText("Undone.Redo");
    await expect(page.getByRole("status")).not.toContainText("Dropped Cake.");
    expect(errors).toEqual([]);
  });
});

test.describe("on a laptop, with the add box open under the lines", () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test("dragging a section past the box leaves the page where it was: nothing scrolls under Sam", async ({ page }) => {
    const errors = watchErrors(page);
    await partyPage(page);
    await page.getByRole("button", { name: "+ Add a line" }).click();
    for (const line of ["Gifts:", "Card"]) {
      await page.getByLabel("Add a line").fill(line);
      await page.getByLabel("Add a line").press("Enter");
    }
    // The box keeps itself under the finger, which scrolled Food up out of sight: back to it, the box still on screen.
    await page.getByRole("heading", { name: "Food" }).scrollIntoViewIfNeeded();
    const scrolled = () => page.evaluate(() => (globalThis as unknown as { scrollY: number }).scrollY);
    const before = await scrolled();
    expect(before).toBeGreaterThan(0);
    const food = await page.getByRole("heading", { name: "Food" }).boundingBox();
    const card = await row(page, "Card").boundingBox();
    if (!food || !card) throw new Error("no heading or row");
    await page.mouse.move(food.x + 40, food.y + food.height / 2);
    await page.mouse.down();
    await page.mouse.move(food.x + 40, food.y + food.height / 2 + 10, { steps: 2 });
    expect(await scrolled()).toBe(before);
    await page.mouse.move(food.x + 40, card.y + card.height - 2, { steps: 10 });
    await expect(page.locator("[aria-live]")).toHaveText("Food and its 2 lines, at the end");
    expect(await scrolled()).toBe(before);
    await page.mouse.up();

    await expect(rows(page)).toHaveText(["Pay deposit", "Gifts", "Card", "Food", "Cake", "Crisps"]);
    await expect(page.getByRole("status")).toHaveText("Moved Food and its 2 lines to the end.Undo");
    await page.waitForTimeout(200);
    expect(await scrolled()).toBe(before);
    expect(errors).toEqual([]);
  });
});

test.describe("on a laptop, on a page longer than the screen", () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test("a line held at the screen's foot scrolls the page to its end and no further, and only while it's held there", async ({ page }) => {
    const errors = watchErrors(page);
    await partyPage(page);
    await page.getByRole("button", { name: "+ Add a line" }).click();
    await page.getByLabel("Add a line").evaluate((box, pasted) => {
      // Run in the browser, whose types this Node-side file doesn't load.
      const browser = globalThis as unknown as { DataTransfer: new () => { setData(format: string, data: string): void }; ClipboardEvent: new (type: string, init: object) => Event };
      const clipboardData = new browser.DataTransfer();
      clipboardData.setData("text/plain", pasted);
      box.dispatchEvent(new browser.ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
    }, Array.from({ length: 30 }, (_, n) => `Box ${n + 1}`).join("\n"));
    await page.getByRole("button", { name: "Add 30 lines" }).click();
    await page.getByRole("button", { name: "Close" }).click();
    await page.getByRole("heading", { name: "Food" }).scrollIntoViewIfNeeded();
    const measured = () => page.evaluate(() => {
      const { scrollY, innerHeight, document } = globalThis as unknown as { scrollY: number; innerHeight: number; document: { documentElement: { scrollHeight: number } } };
      return { scrollY, end: document.documentElement.scrollHeight - innerHeight };
    });
    const { end } = await measured();
    const cake = await row(page, "Cake").boundingBox();
    if (!cake) throw new Error("no row");
    // Held by its top edge, so most of the row hangs below the pointer, past the screen's foot.
    await page.mouse.move(cake.x + 40, cake.y + 2);
    await page.mouse.down();
    await page.mouse.move(cake.x + 40, cake.y + 12, { steps: 2 });
    await page.mouse.move(cake.x + 40, 797, { steps: 10 });
    await page.waitForTimeout(2500);
    expect((await measured()).scrollY).toBe(end);
    // The line is at the pointer, in sight.
    const lifted = await page.locator(".line.lifted").boundingBox();
    expect(lifted?.y).toBeCloseTo(797 - 2, 0);

    // Back in the middle of the screen, the page stays still.
    await page.mouse.move(cake.x + 40, 400, { steps: 5 });
    const still = (await measured()).scrollY;
    await page.waitForTimeout(500);
    expect((await measured()).scrollY).toBe(still);

    // Held near the top edge, the page scrolls up, the line staying at the pointer as it goes.
    await page.mouse.move(cake.x + 40, 20, { steps: 5 });
    await page.waitForTimeout(300);
    expect((await measured()).scrollY).toBeLessThan(still);
    expect((await page.locator(".line.lifted").boundingBox())?.y).toBeCloseTo(20 - 2, 0);
    await page.mouse.move(cake.x + 40, 400, { steps: 2 });
    const before = (await measured()).scrollY;
    await page.mouse.up();
    await page.waitForTimeout(300);
    expect((await measured()).scrollY).toBe(before);
    expect(errors).toEqual([]);
  });
});

test("on the phone, Sam moves a line with Move in its menu, ↑ and Done", async ({ page }) => {
  const errors = watchErrors(page);
  await partyPage(page);

  // A finger on a row scrolls; it never starts a move.
  const crisps = await row(page, "Crisps").boundingBox();
  if (!crisps) throw new Error("no row");
  await page.touchscreen.tap(crisps.x + 40, crisps.y + crisps.height / 2);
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
