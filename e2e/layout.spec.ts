import { expect, test, type Page } from "@playwright/test";

// How a Project's page sits on the screen: compact rows that are still a full tap on a phone, and one wider column
// on a laptop (Scott, 18 Dec: "lists should be compact", "better use the screen estate when we are not on mobile").
const code = "12345678";

async function picnicPage(page: Page) {
  await page.goto("/");
  await page.getByLabel("Your email").fill("sam@example.com");
  await page.getByRole("button", { name: "Send me a code" }).click();
  await page.getByLabel("Code from the email").fill(code);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("tab", { name: "Ideas" }).click();
  await page.getByLabel("New idea").fill("Kit's picnic");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Kit's picnic" }).click();
  await page.getByRole("button", { name: "Make it a project" }).click();
  const box = page.getByLabel("Add a line");
  for (const line of ["Who's coming:", "- Sam and Jo", "- Izzy and Theo", "- Ellie and Kit", "Food:", "-- Buy the cake"]) {
    await box.fill(line);
    await box.press("Enter");
  }
  await page.getByRole("button", { name: "Close" }).click();
}

const row = (page: Page, words: string) => page.getByRole("list", { name: "Lines", exact: true }).locator(":scope > li").filter({ hasText: words });

async function rowBox(page: Page, words: string) {
  const found = await row(page, words).boundingBox();
  if (!found) throw new Error(`no row "${words}"`);
  return found;
}

/** The pitch from one list item to the next, and the height of the button that opens each. */
async function listItems(page: Page) {
  const items = ["Sam and Jo", "Izzy and Theo", "Ellie and Kit"];
  const tops = await Promise.all(items.map(async (words) => (await rowBox(page, words)).y));
  const taps = await Promise.all(items.map(async (words) => (await page.getByRole("button", { name: words }).boundingBox())?.height ?? 0));
  return { pitches: tops.slice(1).map((top, at) => top - (tops[at] ?? 0)), taps };
}

/** Room above a heading (from the row before it) and below it (to the row after). */
async function headingRoom(page: Page) {
  const before = await rowBox(page, "Ellie and Kit");
  const heading = await page.getByRole("heading", { name: "Food" }).getByRole("button").boundingBox();
  const after = await rowBox(page, "Buy the cake");
  if (!heading) throw new Error("no heading Food");
  return { above: heading.y - (before.y + before.height), below: after.y - (heading.y + heading.height) };
}

test("on the phone, list items sit one tap apart: each a full 44 px tap, with no gap between them", async ({ page }) => {
  await picnicPage(page);

  const { pitches, taps } = await listItems(page);
  for (const pitch of pitches) expect(pitch).toBeLessThanOrEqual(45);
  for (const tap of taps) expect(tap).toBeGreaterThanOrEqual(44);
  const tick = await page.getByRole("button", { name: "Tick Buy the cake" }).boundingBox();
  expect(tick?.height).toBeGreaterThanOrEqual(44);
  const room = await headingRoom(page);
  expect(room.above).toBeGreaterThan(room.below);
});

test("on the phone, the page fills the screen's width as before, with nothing off its edge", async ({ page }) => {
  await picnicPage(page);

  expect((await page.locator("main").boundingBox())?.width).toBe(390);
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBeLessThanOrEqual(390);
});

test.describe("on a laptop", () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test("the page is one column about 760 px wide, and the toast follows it", async ({ page }) => {
    await picnicPage(page);

    expect((await page.locator("main").boundingBox())?.width).toBe(760);
    await page.getByRole("button", { name: "Tick Buy the cake" }).click();
    const toast = await page.getByRole("status").boundingBox();
    expect(toast?.width).toBe(728);
  });

  test("with a mouse, list items read as a compact list, about 32 px apart, and the heading has room above it", async ({ page }) => {
    await picnicPage(page);

    const { pitches, taps } = await listItems(page);
    for (const pitch of pitches) expect(pitch).toBeLessThanOrEqual(33);
    for (const tap of taps) expect(tap).toBeGreaterThanOrEqual(32);
    const room = await headingRoom(page);
    expect(room.above).toBeGreaterThan(room.below);
  });
});
