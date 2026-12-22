import { expect, test, type Page } from "@playwright/test";

// How a Project's page sits on the screen: compact rows that are still a full tap on a phone, and one wider column
// on a laptop (Scott, 18 Dec: "lists should be compact", "better use the screen estate when we are not on mobile").
const code = "12345678";

const longLine = "Northgate park has a shelter by the pond, a café that opens at nine, and room for twenty on the grass; if it rains we all move to the Millbrook hall";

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
  for (const line of ["Who's coming:", "- Sam and Jo", "- Izzy and Theo", "- Ellie and Kit", "Food:", "-- Buy the cake", longLine]) {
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

/** Adds lines to the open page, then shuts the add box. */
async function addLines(page: Page, lines: string[]) {
  await page.getByRole("button", { name: "+ Add a line" }).click();
  const box = page.getByLabel("Add a line");
  for (const line of lines) {
    await box.fill(line);
    await box.press("Enter");
  }
  await page.getByRole("button", { name: "Close" }).click();
}

type Box = { x: number; y: number; width: number; height: number };
const apart = (one: Box, other: Box) => one.x + one.width <= other.x || other.x + other.width <= one.x || one.y + one.height <= other.y || other.y + other.height <= one.y;

test("on the phone, a link named 'see' is a full 44 px tap, its row no taller, and it covers nothing else on the row (#99)", async ({ page }) => {
  await picnicPage(page);
  await addLines(page, ["-- see https://example.com/tickets 9 Jan 2099", "see https://example.com/map"]);

  const plain = await rowBox(page, "Izzy and Theo");
  for (const see of [row(page, "Fri 9 Jan 2099"), row(page, "see").last()]) {
    const link = await see.getByRole("link", { name: "see" }).boundingBox();
    if (!link) throw new Error("no link see");
    expect(link.width).toBeGreaterThanOrEqual(44);
    expect(link.height).toBeGreaterThanOrEqual(44);
    expect((await see.boundingBox())?.height).toBeLessThanOrEqual(plain.height + 1);
    for (const other of await see.locator("button, .day").all()) {
      const beside = await other.boundingBox();
      if (!beside) throw new Error("nothing beside the link");
      expect(apart(link, beside), await other.textContent() ?? "").toBe(true);
    }
  }
  await page.screenshot({ path: "test-results/short-link.png" });
});

test("on the phone, a Save's Undo fits on a Heading's, a link's and a list item's row, none taller for it, with nothing off the edge (#101)", async ({ page }) => {
  await picnicPage(page);
  await addLines(page, ["Book the hall https://example.com/hall", "Venue https://example.com/venue:"]);

  for (const [opens, name, words] of [
    ["Food", "Words only", "Picnic food"],
    ["Change Book the hall", "Link name, words only", "Book the big hall"],
    ["Sam and Jo", "Words only", "Sam, and Jo"],
  ] as const) {
    const before = await row(page, opens.replace("Change ", "")).boundingBox();
    await page.getByRole("button", { name: opens, exact: opens === "Food" }).click();
    await page.getByLabel(name).fill(words);
    await page.getByRole("button", { name: "Save" }).click();
    await expect(row(page, words).getByRole("button", { name: "Undo" })).toBeVisible();
    expect((await rowBox(page, words)).height).toBeLessThanOrEqual((before?.height ?? 0) + 1);
  }
  // Beside the heading's words, not up in the room above them.
  const heading = await page.getByRole("heading", { name: "Picnic food" }).getByRole("button").boundingBox();
  const undo = await row(page, "Picnic food").getByRole("button", { name: "Undo" }).boundingBox();
  expect(undo?.y).toBeCloseTo(heading?.y ?? 0, 0);
  const venue = await page.getByRole("link", { name: "Venue" }).boundingBox();
  const change = await page.getByRole("button", { name: "Change Venue" }).boundingBox();
  expect(change?.y).toBeCloseTo(venue?.y ?? 0, 0);
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "test-results/save-undo.png" });
});

test("on the phone, a Drop moves the focus to the next line with no scroll, and into no box that would bring up the keyboard (#99)", async ({ page }) => {
  await picnicPage(page);
  // Chrome keeps what's below in place as the menu goes, by scrolling; Safari has no such anchoring, so nothing should.
  await page.addStyleTag({ content: "html { overflow-anchor: none; }" });
  // So short a screen that the menu's top, where the next line will be, is above it: a scrolling focus would show.
  await page.setViewportSize({ width: 390, height: 180 });
  await page.getByRole("button", { name: "Izzy and Theo" }).click();
  await page.getByRole("button", { name: "Drop" }).evaluate((drop) => drop.scrollIntoView({ block: "center" }));
  const scrolled = () => page.locator("html").evaluate((html) => html.scrollTop);
  const before = await scrolled();
  expect(before).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Drop" }).click();
  await expect(page.getByRole("button", { name: "Ellie and Kit" })).toBeFocused();
  // The page got shorter as the menu went, which can only bring its end up: nothing scrolls it to the focus.
  const longest = await page.locator("html").evaluate((html) => html.scrollHeight - html.clientHeight);
  expect(await scrolled()).toBe(Math.min(before, longest));
});

test("on the phone, the page fills the screen's width as before, with nothing off its edge", async ({ page }) => {
  await picnicPage(page);

  expect((await page.locator("main").boundingBox())?.width).toBe(390);
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBeLessThanOrEqual(390);
});

test.describe("on a laptop", () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

  test("the page is one column 760 px wide, and the toast follows it", async ({ page }) => {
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
    // A long line still wraps, its row growing past one tap (32 px) to hold two lines of text (2 × 25.5 px).
    expect((await rowBox(page, longLine)).height).toBeGreaterThanOrEqual(51);
  });
});

test.describe("on a laptop with a touch screen", () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: true });

  test("list items are still a full 44 px tap", async ({ page }) => {
    await picnicPage(page);

    const { pitches, taps } = await listItems(page);
    for (const pitch of pitches) expect(pitch).toBeGreaterThanOrEqual(44);
    for (const tap of taps) expect(tap).toBeGreaterThanOrEqual(44);
  });

  // A touch screen laptop's main pointer is its trackpad, (pointer: fine), with a touch screen beside it,
  // (any-pointer: coarse). Chrome can't emulate that mix (hasTouch makes the main pointer coarse too, and CDP ignores
  // pointer features), so this reads which of the sheet's rules set --row-tap for such a laptop, last one winning.
  test("a laptop with a mouse and a touch screen gets the 44 px rows", async ({ page }) => {
    await page.goto("/");
    const touchLaptop: Record<string, boolean> = { "(pointer: fine)": true, "(any-pointer: coarse)": true };
    const rules = await page.evaluate(() => {
      // Run in the browser, whose types this Node-side file doesn't load.
      type Rule = { conditionText?: string; cssRules?: Rule[]; style?: { getPropertyValue(name: string): string } };
      const sheets = (globalThis as unknown as { document: { styleSheets: Iterable<{ cssRules: Iterable<Rule> }> } }).document.styleSheets;
      return [...sheets].flatMap((sheet) =>
        [...sheet.cssRules].flatMap((rule) =>
          rule.conditionText === undefined
            ? []
            : [...(rule.cssRules ?? [])].flatMap((inner) => {
                const tap = inner.style?.getPropertyValue("--row-tap").trim() ?? "";
                return tap ? [{ when: rule.conditionText ?? "", tap }] : [];
              }),
        ),
      );
    });
    const applies = rules.filter(({ when }) => {
      if (!(when in touchLaptop)) throw new Error(`no answer for ${when} on a touch screen laptop`);
      return touchLaptop[when];
    });
    expect(applies.at(-1)?.tap).toBe("44px");
  });
});
