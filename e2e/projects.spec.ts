import { expect, test, type Page } from "@playwright/test";

// Runs against the e2e build's fake backend (src/fake-backend.ts), kept in the browser's storage: two pages of one
// browser are two phones on one server, each with its own sign-in.
const code = "12345678";

type Fake = { failNext(calls: number): void; stored(): { lines: { words: string; kind: string; removedAt?: string }[] } };

async function signIn(page: Page, email: string) {
  await page.getByLabel("Your email").fill(email);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await page.getByLabel("Code from the email").fill(code);
  await page.getByRole("button", { name: "Sign in" }).click();
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

/** Every Project starts as an Idea: capture it, tap it, and Make it a project. */
async function makeProject(page: Page, title: string) {
  await page.getByRole("tab", { name: "Ideas" }).click();
  await page.getByLabel("New idea").fill(title);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: title }).click();
  await page.getByRole("button", { name: "Make it a project" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
}

/**
 * A paste into the add box, as the phone's clipboard sends it, then Add on the lines it shows. A long page is pasted
 * in parts of 30, one after another, as a paste holds only so many.
 */
async function paste(page: Page, text: string) {
  const lines = text.split("\n");
  for (let start = 0; start < lines.length; start += 30) {
    await pasteOnly(page, lines.slice(start, start + 30).join("\n"));
    await page.getByRole("button", { name: /^Add \d+ lines$/ }).click();
  }
}

async function pasteOnly(page: Page, text: string) {
  await page.getByLabel("Add a line").evaluate((box, pasted) => {
    // Run in the browser, whose types this Node-side file doesn't load.
    const browser = globalThis as unknown as {
      DataTransfer: new () => { setData(format: string, data: string): void };
      ClipboardEvent: new (type: string, init: object) => Event;
    };
    const clipboardData = new browser.DataTransfer();
    clipboardData.setData("text/plain", pasted);
    box.dispatchEvent(new browser.ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  }, text);
}

/**
 * Waits until this phone's copy of the fake server holds `text`. Pages of one browser share storage only
 * eventually, so the fake can't stand in for two writes in the same instant: drawer-api's conditions keep both,
 * which the server's own tests show (amplify/functions/drawer-api/pages.test.ts).
 */
async function serverHas(page: Page, text: string) {
  await expect.poll(() => page.evaluate((wanted) => localStorage.getItem("drawer-fake")?.includes(wanted), text)).toBe(true);
}

const lines = (page: Page) => page.getByRole("list", { name: "Lines", exact: true }).locator(":scope > li:not(.add-inline)");
const storedLines = (page: Page) => page.evaluate(() => (globalThis as unknown as { drawerFake: Fake }).drawerFake.stored().lines.filter((line) => !line.removedAt));

async function tapTargetsAndWidth(page: Page) {
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBeLessThanOrEqual(390);
  for (const button of await page.getByRole("button").all()) {
    if (await button.isVisible()) expect((await button.boundingBox())?.height, await button.textContent() ?? "").toBeGreaterThanOrEqual(44);
  }
}

test("Sam makes a Project, adds lines with a preview of each, ticks, changes, drops and takes back, on the phone", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await expect(page.getByRole("tab", { name: "Projects" })).toHaveAttribute("aria-selected", "true");
  await makeProject(page, "Winter tyres");

  const box = page.getByLabel("Add a line");
  const preview = page.getByRole("group", { name: "Preview" });
  await box.fill("Tyres:");
  await expect(preview).toHaveText("TyresPlain");
  await box.press("Enter");
  await box.fill("-- Ring Smiths Garage");
  await expect(preview).toHaveText("Ring Smiths GaragePlain");
  await box.press("Enter");
  await box.fill("- locking wheel nut");
  await box.press("Enter");
  await expect(box).toHaveValue("");
  await expect(box).toBeFocused();
  await expect(lines(page)).toHaveText(["Tyres", "Ring Smiths Garage", "• locking wheel nut"]);
  await tapTargetsAndWidth(page);
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Tick Ring Smiths Garage" }).click();
  await expect(lines(page).nth(1)).toContainText("done by you, today");
  await page.getByRole("status").getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Tick Ring Smiths Garage" })).toHaveAttribute("aria-pressed", "false");

  await page.getByRole("button", { name: "Ring Smiths Garage", exact: true }).click();
  await expect(page.getByLabel("Words only")).toHaveValue("Ring Smiths Garage");
  await page.getByLabel("Words only").fill("Ring Smiths Garage about the tyres");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.Undo");
  await expect(page.getByRole("button", { name: "Tick Ring Smiths Garage about the tyres" })).toBeVisible();
  await page.getByRole("button", { name: "locking wheel nut" }).click();
  await tapTargetsAndWidth(page);
  // Drop takes it off the page at once, with Undo on the toast for 30 seconds.
  await page.getByRole("button", { name: "Drop" }).click();
  await expect(page.getByRole("button", { name: "locking wheel nut" })).toHaveCount(0);
  // Its own row, under the Save's while that lasts.
  const dropped = page.locator(".toast-row").last();
  await expect(dropped).toHaveText("Dropped locking wheel nut.Undo");
  // Half a second on: sooner, a second press on a toast that has just changed is a double-click's, and ignored.
  await page.waitForTimeout(500);
  await dropped.getByRole("button", { name: "Undo" }).click();
  await expect(lines(page).nth(2)).toHaveText("• locking wheel nut");

  await page.getByRole("button", { name: "‹ Projects" }).click();
  await expect(page.getByRole("list", { name: "Projects" }).getByRole("listitem")).toHaveText(["Winter tyres"]);
  expect(errors).toEqual([]);
});

test("a page of 30 lines, then a paste of 10 under it: every line in order, and the box still in view under the last", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Moving house");
  const thirty = Array.from({ length: 30 }, (_, n) => `Box ${n + 1}`);
  await paste(page, thirty.join("\n"));
  await expect(lines(page)).toHaveCount(30);
  const ten = Array.from({ length: 10 }, (_, n) => `Room ${n + 1}`);

  await pasteOnly(page, ten.join("\r\n"));
  // Shown with their labels before anything is added (ui check, 16 Dec).
  await expect(page.getByRole("list", { name: "Pasted lines" }).getByRole("listitem")).toHaveCount(10);
  await expect(lines(page)).toHaveCount(30);
  await page.getByRole("button", { name: "Add 10 lines" }).click();

  await expect(lines(page)).toHaveText([...thirty, ...ten]);
  await expect(page.getByRole("status")).toHaveText("Added 10 lines at the end.Undo");
  await expect(page.getByLabel("Add a line")).toBeInViewport();
  await expect(page.getByLabel("Add a line")).toBeFocused();
  await expect.poll(async () => (await storedLines(page)).length).toBe(40);
  expect(errors).toEqual([]);
});

test("with the keyboard up, the box low on the page: typing brings the preview, its reason and Where into sight (live check, 18 Dec)", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Moving house");
  await paste(page, Array.from({ length: 30 }, (_, n) => `Box ${n + 1}`).join("\n"));
  await expect(lines(page)).toHaveCount(30);
  // The keyboard takes the bottom 344 px of the phone's 844.
  await page.setViewportSize({ width: 390, height: 500 });
  const box = page.getByLabel("Add a line");
  const boxAt = (top: number) => box.evaluate((input, wanted) => input.ownerDocument.defaultView?.scrollBy(0, input.getBoundingClientRect().top - wanted), top);

  // High on the page, the preview in sight as it comes: nothing moves.
  await boxAt(80);
  const still = await page.evaluate("scrollY");
  await box.fill("Book the van");
  await expect(page.getByRole("group", { name: "Preview" })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate("scrollY")).toBe(still);

  // Low on the page: the page scrolls up just enough, and the box stays in sight.
  await box.fill("");
  await boxAt(452);
  await box.fill("-- Book the van 9 Jan @Kit");
  await expect(page.getByRole("group", { name: "Preview" })).toBeInViewport({ ratio: 1 });
  await expect(page.getByText("Kit isn't a Member, kept as words")).toBeInViewport({ ratio: 1 });
  await expect(page.getByLabel("Where")).toBeInViewport({ ratio: 1 });
  await expect(box).toBeInViewport({ ratio: 1 });
  await expect(box).toBeFocused();
  expect(errors).toEqual([]);
});

test("fast taps on Add: the box and its Add button stay under the finger, inside their card, clear of the toast", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Moving house");
  await paste(page, Array.from({ length: 12 }, (_, n) => `Box ${n + 1}`).join("\n"));
  const box = page.getByLabel("Add a line");
  const addButton = page.getByRole("button", { name: "Add", exact: true });
  await box.fill("Room 1");
  await box.press("Enter");
  const at = await addButton.boundingBox();

  for (let n = 2; n <= 6; n++) {
    await box.fill(`Room ${n}`);
    // A tap where the Add button was, as a quick finger does, without looking again.
    await page.mouse.click((at?.x ?? 0) + 10, (at?.y ?? 0) + 10);
    await expect(lines(page).last()).toContainText(`Room ${n}`);
    const now = await addButton.boundingBox();
    expect(Math.abs((now?.y ?? 0) - (at?.y ?? 0))).toBeLessThanOrEqual(2);
  }

  const card = await page.getByRole("list", { name: "Lines", exact: true }).boundingBox();
  const button = await addButton.boundingBox();
  expect((button?.x ?? 0) + (button?.width ?? 0)).toBeLessThanOrEqual((card?.x ?? 0) + (card?.width ?? 0));
  // The box is low on the screen, so the toast is at the top, clear of it.
  const toast = await page.getByRole("status").boundingBox();
  expect((toast?.y ?? 0) + (toast?.height ?? 0)).toBeLessThanOrEqual(button?.y ?? 0);
  await expect.poll(async () => (await storedLines(page)).map((line) => line.words).slice(-6)).toEqual(["Room 1", "Room 2", "Room 3", "Room 4", "Room 5", "Room 6"]);
  expect(errors).toEqual([]);
});

test("a link's note (who added it, Not saved yet) sits under its name, as other lines' do, not run on from it (household check 7)", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Camping");
  await page.evaluate(() => (globalThis as unknown as { drawerFake: Fake }).drawerFake.failNext(1));
  await page.getByLabel("Add a line").fill("Pitch https://pitchup.com");
  await page.getByLabel("Add a line").press("Enter");

  const name = await page.getByRole("link", { name: "Pitch" }).boundingBox();
  const note = await lines(page).first().locator(".meta").boundingBox();
  expect(name && note && note.y >= name.y + name.height - 1).toBe(true);
});

test("adding on a train with no signal: the line shows, waits as Not saved yet, and saves once on Try again", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Winter tyres");
  await page.evaluate(() => (globalThis as unknown as { drawerFake: Fake }).drawerFake.failNext(1));

  await page.getByLabel("Add a line").fill("Ring Smiths Garage");
  await page.getByLabel("Add a line").press("Enter");

  await expect(lines(page)).toHaveText(["Ring Smiths GarageNot saved yet"]);
  await expect(page.getByText("Not saved yet. Check your connection.")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Not saved yet. Check your connection.")).toHaveCount(0);
  await expect(lines(page)).toHaveText(["Ring Smiths Garage"]);
  await expect.poll(async () => (await storedLines(page)).map((line) => line.words)).toEqual(["Ring Smiths Garage"]);
});

test("Sam and Jo on one page from two phones: both lines kept, and Sam's Undo after Jo's change says so and overwrites nothing", async ({ page: sam, context }) => {
  const errors = watchErrors(sam);
  await sam.goto("/");
  await signIn(sam, "sam@example.com");
  await sam.getByRole("button", { name: "Invite" }).click();
  await sam.getByLabel("Their email").fill("jo@example.com");
  await sam.getByRole("button", { name: "Make an invite link" }).click();
  const link = await sam.getByLabel("Invite link").inputValue();
  await sam.getByRole("button", { name: "Done" }).click();
  await makeProject(sam, "Winter tyres");

  const jo = await context.newPage();
  errors.push(...watchErrors(jo));
  await jo.goto(link);
  await signIn(jo, "jo@example.com");
  await jo.getByLabel("Your name").fill("Jo");
  await jo.getByRole("button", { name: "Join" }).click();
  await jo.getByRole("button", { name: "Winter tyres" }).click();
  await expect(jo.getByRole("heading", { name: "Winter tyres" })).toBeVisible();

  // Both add at the top, neither having seen the other's line (Sam's box is still open from making it).
  await jo.getByRole("button", { name: "+ Add a line" }).click();
  await sam.getByLabel("Add a line").fill("-- Ring Smiths Garage");
  await jo.getByLabel("Add a line").fill("Check the spare");
  await sam.getByLabel("Add a line").press("Enter");
  await serverHas(jo, "Ring Smiths Garage");
  await jo.getByLabel("Add a line").press("Enter");
  await expect(jo.getByText("Not saved yet")).toHaveCount(0);
  await expect(jo.getByRole("alert")).toHaveCount(0);
  await serverHas(sam, "Check the spare");
  await expect(lines(sam)).toHaveText(["Ring Smiths Garage"]);

  // Sam sees Jo's line once he reads the page again (here, opening it again): nothing moved while he looked.
  await sam.getByRole("button", { name: "‹ Projects" }).click();
  await sam.getByRole("button", { name: "Winter tyres" }).click();
  await expect(lines(sam)).toHaveCount(2);
  await expect(lines(sam).filter({ hasText: "Check the spare" })).toContainText("added by Jo, today");

  await sam.getByRole("button", { name: "Tick Ring Smiths Garage" }).click();
  await serverHas(jo, '"done"');
  await jo.getByRole("button", { name: "‹ Projects" }).click();
  await jo.getByRole("button", { name: "Winter tyres" }).click();
  await jo.getByRole("button", { name: "Untick Ring Smiths Garage" }).click();
  await expect(jo.getByRole("button", { name: "Tick Ring Smiths Garage" })).toBeVisible();
  await expect(jo.getByText("Not saved yet")).toHaveCount(0);
  await serverHas(sam, '"line.unticked"');

  await sam.getByRole("status").getByRole("button", { name: "Undo" }).click();

  await expect(sam.getByRole("alert")).toHaveText("Jo has changed this since, so nothing was changed.");
  await expect(sam.getByRole("button", { name: "Tick Ring Smiths Garage" })).toHaveAttribute("aria-pressed", "false");
  expect(errors).toEqual([]);
});

test("the Ideas | Projects tabs stay at the top, under the header, on a long page scrolled to the bottom, and nothing sits under them", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Moving house");
  await paste(page, Array.from({ length: 30 }, (_, n) => `Box ${n + 1}`).join("\n"));
  await expect(lines(page)).toHaveCount(30);
  await page.getByRole("button", { name: "Close" }).click();
  await page.evaluate("window.scrollTo(0, document.body.scrollHeight)");

  const tabs = page.getByRole("tablist", { name: "Drawer" });
  const shown = await tabs.boundingBox();
  expect(shown?.y).toBeGreaterThanOrEqual(0);
  expect(shown?.y).toBeLessThan(120);
  await expect(tabs).toBeInViewport();
  const clear = async (what: ReturnType<Page["locator"]>) => {
    const box = await what.boundingBox();
    const bar = await tabs.boundingBox();
    expect(box && bar && box.y >= bar.y + bar.height - 1).toBe(true);
  };

  // The toast (from a tick far down the page) and the add box (opened at the top, scrolled into view) both clear the tabs.
  await page.getByRole("button", { name: "Box 30", exact: true }).click();
  await page.getByRole("button", { name: "Drop" }).click();
  await clear(page.getByRole("status"));
  await page.evaluate("window.scrollTo(0, document.body.scrollHeight)");
  await page.getByRole("button", { name: "+ Add a line" }).click();
  await clear(page.getByLabel("Add a line"));

  await page.getByRole("tab", { name: "Ideas" }).click();
  await expect(page.getByRole("tab", { name: "Ideas" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "Projects" }).click();
  await expect(page.getByRole("tab", { name: "Projects" })).toHaveAttribute("aria-selected", "true");
});

test("Ideas to a Project and back out: capture, make, add and paste, Undo and Redo, archive, Bring back, delete, on the phone", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await signIn(page, "sam@example.com");
  // No Projects yet: the tab says how one starts.
  await expect(page.getByText("Projects start as Ideas. Capture one, then tap it and choose Make it a project.")).toBeVisible();
  await page.getByRole("button", { name: "Go to Ideas" }).click();
  await expect(page.getByRole("tab", { name: "Ideas" })).toHaveAttribute("aria-selected", "true");

  for (const idea of ["Winter tyres", "Fix the gate", "Book the van"]) {
    await page.getByLabel("New idea").fill(idea);
    await page.getByRole("button", { name: "Add", exact: true }).click();
  }
  await page.getByRole("button", { name: "Winter tyres" }).click();
  await expect(page.getByRole("button", { name: "Winter tyres", expanded: true }).locator("xpath=following-sibling::div[1]").getByRole("button")).toHaveText(["Make it a project", "Archive"]);
  await page.getByRole("button", { name: "Make it a project" }).click();

  // The new, empty page, ready to add to; the Idea has left the Ideas list.
  await expect(page.getByRole("heading", { name: "Winter tyres" })).toBeVisible();
  await expect(page.getByLabel("Add a line")).toBeFocused();
  await expect(page.getByRole("status")).toHaveText("Made Winter tyres a project.Undo");
  const box = page.getByLabel("Add a line");
  for (const line of ["Tyres:", "Ring Smiths Garage", "Check the spare", "Pressure 32 psi", "Locking wheel nut"]) {
    await box.fill(line);
    await box.press("Enter");
  }
  // A list carries on: Torch, with no marker of its own, straight after a list item, is one too.
  await pasteOnly(page, "Jack\n- chains\nTorch");
  await expect(page.getByRole("list", { name: "Pasted lines" }).getByRole("listitem")).toHaveText(["Jack", "• chainsPlain", "• TorchPlainAfter a list item"]);
  await page.getByRole("button", { name: "Add 3 lines" }).click();
  await expect(lines(page)).toHaveCount(8);
  await expect(page.getByRole("status")).toHaveText("Added 3 lines under Tyres.Undo");

  await page.getByRole("status").getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("status")).toHaveText("Undone.Redo");
  await expect(lines(page)).toHaveCount(5);
  // Half a second on: sooner, a second press on a toast that has just changed is a double-click's, and ignored.
  await page.waitForTimeout(500);
  await page.getByRole("status").getByRole("button", { name: "Redo" }).click();
  await expect(page.getByRole("status")).toHaveText("Redone.Undo");
  await expect(lines(page)).toHaveCount(8);
  await page.getByRole("button", { name: "Close" }).click();

  // Archive: off the list, into the quiet row at the bottom, read-only, and back.
  await page.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByRole("status")).toHaveText("Archived Winter tyres.Undo");
  await expect(page.getByText(/Projects start as Ideas/)).toBeVisible();
  await page.getByRole("button", { name: "Archived (1)" }).click();
  await page.getByRole("button", { name: /^Winter tyres/ }).click();
  await expect(page.getByText("Archived by you, today. Bring it back to change it.")).toBeVisible();
  await expect(lines(page)).toHaveCount(8);
  await expect(page.getByRole("button", { name: "+ Add a line" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Tick / })).toHaveCount(0);
  // The phone's own Back goes to the list.
  await page.goBack();
  await expect(page.getByRole("button", { name: "Archived (1)" })).toBeVisible();
  await page.getByRole("button", { name: /^Winter tyres/ }).click();
  await page.getByRole("button", { name: "Bring back" }).click();
  await expect(page.getByRole("button", { name: "+ Add a line" })).toBeVisible();
  await page.getByRole("button", { name: "‹ Projects" }).click();
  await expect(page.getByRole("list", { name: "Projects" }).getByRole("listitem")).toHaveText(["Winter tyres"]);

  // Archive an Idea: the inbox empties.
  await page.getByRole("tab", { name: "Ideas" }).click();
  await expect(page.getByRole("list", { name: "Your ideas" }).getByRole("listitem")).toHaveText(["Book the van", "Fix the gate"]);
  await page.getByRole("button", { name: "Fix the gate" }).click();
  await page.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByRole("list", { name: "Your ideas" }).getByRole("listitem")).toHaveText(["Book the van"]);
  await tapTargetsAndWidth(page);
  expect(errors).toEqual([]);
});

test("Jo archives the page Sam has open: Sam's next tick says so, and his page turns read-only", async ({ page: sam, context }) => {
  const errors = watchErrors(sam);
  await sam.goto("/");
  await signIn(sam, "sam@example.com");
  await sam.getByRole("button", { name: "Invite" }).click();
  await sam.getByLabel("Their email").fill("jo@example.com");
  await sam.getByRole("button", { name: "Make an invite link" }).click();
  const link = await sam.getByLabel("Invite link").inputValue();
  await sam.getByRole("button", { name: "Done" }).click();
  await makeProject(sam, "Winter tyres");
  await sam.getByLabel("Add a line").fill("-- Ring Smiths Garage");
  await sam.getByLabel("Add a line").press("Enter");
  await sam.getByRole("button", { name: "Close" }).click();
  await serverHas(sam, "Ring Smiths Garage");

  const jo = await context.newPage();
  errors.push(...watchErrors(jo));
  await jo.goto(link);
  await signIn(jo, "jo@example.com");
  await jo.getByLabel("Your name").fill("Jo");
  await jo.getByRole("button", { name: "Join" }).click();
  await jo.getByRole("button", { name: "Winter tyres" }).click();
  await jo.getByRole("button", { name: "Archive" }).click();
  await expect(jo.getByRole("button", { name: "Archived (1)" })).toBeVisible();

  await sam.getByRole("button", { name: "Tick Ring Smiths Garage" }).click();

  await expect(sam.getByRole("alert")).toHaveText("Jo archived this project, so nothing was changed.");
  await expect(sam.getByText("Archived by Jo, today. Bring it back to change it.")).toBeVisible();
  await expect(sam.getByRole("button", { name: /Tick Ring Smiths Garage/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("on a 60-line page the toast covers neither the add box nor a line just ticked at the foot of the screen", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Moving house");
  await paste(page, Array.from({ length: 60 }, (_, n) => `Box ${n + 1}`).join("\n"));
  const overlaps = (a: { y: number; height: number } | null, b: { y: number; height: number } | null) =>
    a !== null && b !== null && a.y < b.y + b.height && b.y < a.y + a.height;

  await page.getByLabel("Add a line").fill("-- Ring the removal firm");
  await page.getByLabel("Add a line").press("Enter");
  await expect(page.getByRole("status")).toBeVisible();
  expect(overlaps(await page.getByRole("status").boundingBox(), await page.locator(".add-box").boundingBox())).toBe(false);

  await page.getByRole("button", { name: "Close" }).click();
  await page.getByLabel("Add a line").waitFor({ state: "detached" });
  const tick = page.getByRole("button", { name: "Tick Ring the removal firm" });
  // Its line at the foot of the screen, as in the ui check (line at y 646-719, toast at 708-768).
  await tick.evaluate((button) => button.scrollIntoView({ block: "end" }));
  await tick.click();
  await expect(page.getByRole("status")).toHaveText("Ticked.Undo");
  const line = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Untick Ring the removal firm" }) });
  expect(overlaps(await page.getByRole("status").boundingBox(), await line.boundingBox())).toBe(false);
  expect(errors).toEqual([]);
});

test("on a 60-line page, a line added from a fresh open lands next to the box, in sight, with no jump-scroll (Scott, 16 Dec)", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Christmas");
  const box = page.getByLabel("Add a line");
  await box.fill("Izzy:");
  await box.press("Enter");
  await paste(page, Array.from({ length: 5 }, (_, n) => `For Izzy ${n + 1}`).join("\n"));
  await box.fill("Jo:");
  await box.press("Enter");
  await paste(page, Array.from({ length: 53 }, (_, n) => `For Jo ${n + 1}`).join("\n"));
  await expect(lines(page)).toHaveCount(60);
  await page.getByRole("button", { name: "‹ Projects" }).click();
  await page.getByRole("button", { name: "Christmas" }).click();
  await expect(lines(page)).toHaveCount(60);

  await page.getByRole("button", { name: "+ Add a line" }).click();
  await expect(page.getByLabel("Where").locator("option:checked")).toHaveText("Under Izzy");
  const boxAt = (await box.boundingBox())?.y;
  await box.fill("Batteries");
  await box.press("Enter");

  const added = lines(page).filter({ hasText: "Batteries" });
  await expect(added).toBeInViewport();
  await expect(lines(page).nth(1)).toContainText("Batteries");
  // No jump: the box stays under the finger (the page moves by the new line only, as it grows above the box).
  expect(Math.abs(((await box.boundingBox())?.y ?? 0) - (boxAt ?? 0))).toBeLessThan(1);
  const lineHeight = (await added.boundingBox())?.height ?? 0;
  expect(await page.evaluate("scrollY")).toBeLessThanOrEqual(lineHeight + 1);

  // A heading goes where the box is too, not to the end of the page (review 4, Q1: the page jumped 2962 px).
  await box.fill("Kit:");
  await box.press("Enter");
  const heading = lines(page).filter({ hasText: /^Kit/ });
  await expect(heading).toBeInViewport();
  await expect(lines(page).nth(2)).toContainText("Kit");
  expect(await page.evaluate("scrollY")).toBeLessThanOrEqual(2 * lineHeight + 20);
  expect(errors).toEqual([]);
});

test("with a long first section (53 lines), + Add a line opens the box in view, right under the first heading (review 4, Q2)", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Christmas");
  const box = page.getByLabel("Add a line");
  await box.fill("Jo:");
  await box.press("Enter");
  await paste(page, Array.from({ length: 53 }, (_, n) => `For Jo ${n + 1}`).join("\n"));
  await box.fill("Izzy:");
  await box.press("Enter");
  await paste(page, Array.from({ length: 5 }, (_, n) => `For Izzy ${n + 1}`).join("\n"));
  await expect(lines(page)).toHaveCount(60);
  await page.getByRole("button", { name: "‹ Projects" }).click();
  await page.getByRole("button", { name: "Christmas" }).click();
  await expect(lines(page)).toHaveCount(60);

  await page.getByRole("button", { name: "+ Add a line" }).click();

  await expect(page.getByLabel("Where").locator("option:checked")).toHaveText("Under Jo");
  await expect(box).toBeInViewport();
  await box.fill("Wrapping paper");
  await box.press("Enter");
  await expect(lines(page).filter({ hasText: "Wrapping paper" })).toBeInViewport();
  await expect(lines(page).nth(1)).toContainText("Wrapping paper");
  expect(errors).toEqual([]);
});

test("Undo of a Make on Ideas shows Undone. with Redo, which works (ui test 2, N1: the toast was in the hidden panel)", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Fix the gate");
  await page.getByRole("status").getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("tab", { name: "Ideas" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Fix the gate" })).toBeVisible();

  const redo = page.getByRole("status").getByRole("button", { name: "Redo" });
  await expect(redo).toBeVisible();
  // Half a second on: sooner, a second press on a toast that has just changed is a double-click's, and ignored.
  await page.waitForTimeout(500);
  await redo.click();

  await expect(page.getByRole("status")).toHaveText("Redone.Undo");
  // The page opens again, as the Make did (live check, 16 Dec).
  await expect(page.getByRole("heading", { name: "Fix the gate" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Projects" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "‹ Projects" }).click();
  await expect(page.getByRole("button", { name: "Fix the gate" })).toBeVisible();
  await page.getByRole("tab", { name: "Ideas" }).click();
  await expect(page.getByRole("button", { name: "Fix the gate" })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("picking At the end in Where takes the page to the box, focused, and the line lands in view (ui test 2, N2)", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Moving house");
  await paste(page, Array.from({ length: 56 }, (_, n) => `Box ${n + 1}`).join("\n"));
  await page.getByRole("button", { name: "‹ Projects" }).click();
  await page.getByRole("button", { name: "Moving house" }).click();
  await page.getByRole("button", { name: "+ Add a line" }).click();
  const box = page.getByLabel("Add a line");

  await page.getByLabel("Where").selectOption({ label: "At the end" });

  await expect(box).toBeInViewport();
  await expect(box).toBeFocused();
  await box.fill("Ring the removal firm");
  await box.press("Enter");
  await expect(lines(page).last()).toContainText("Ring the removal firm");
  await expect(lines(page).last()).toBeInViewport();
  expect(errors).toEqual([]);
});

test("Scott's page: a heading, some lines, a Tick, then two more headings; each saved as its preview showed (16 Dec)", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Write the drawer");
  const box = page.getByLabel("Add a line");
  for (const words of ["What it is:", "A family app for Ideas", "Shared by the family", "-- Write the glossary", "Another heading here:", "These are key features:"]) {
    await box.fill(words);
    await box.press("Enter");
  }

  await expect(lines(page)).toHaveText(["What it is", "A family app for Ideas", "Shared by the family", "Write the glossary", "Another heading here", "These are key features"]);
  expect((await storedLines(page)).map(({ kind, words }) => `${kind} ${words}`)).toEqual([
    "heading What it is",
    "plain A family app for Ideas",
    "plain Shared by the family",
    "tick Write the glossary",
    "heading Another heading here",
    "heading These are key features",
  ]);
});

test("a checklist: '--' on each line makes a Tick; a line without one is Plain, never like the line above (R1)", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Camping");
  const box = page.getByLabel("Add a line");
  for (const words of ["-- Tent", "-- Pegs", "Mallet", "Site opens at 2"]) {
    await box.fill(words);
    await box.press("Enter");
  }
  // Enter on the empty box adds nothing: there's no blank line any more.
  await box.press("Enter");

  await expect(page.getByRole("button", { name: "Tick Pegs" })).toBeVisible();
  await expect.poll(async () => (await storedLines(page)).map(({ kind, words }) => `${kind} ${words}`)).toEqual(["tick Tent", "tick Pegs", "plain Mallet", "plain Site opens at 2"]);
  await tapTargetsAndWidth(page);
});

test("links: one with words, a bare one that gets its title, and a rename; each opens in a new tab and is big enough to tap", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Camping");
  const box = page.getByLabel("Add a line");
  await box.fill("-- Book the campsite https://pitchup.com/sites/123");
  await box.press("Enter");
  await box.fill("https://www.eastwickfarm.example.com/camping");
  await box.press("Enter");

  const named = page.getByRole("link", { name: "Book the campsite" });
  await expect(named).toHaveAttribute("href", "https://pitchup.com/sites/123");
  await expect(named).toHaveAttribute("target", "_blank");
  await expect(named).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page.getByRole("button", { name: "Tick Book the campsite" })).toBeVisible();
  // The fake server's title is made up (a guess): the real one fetches the page once.
  const bare = page.getByRole("link", { name: "Title of eastwickfarm.example.com" });
  await expect(bare).toHaveAttribute("href", "https://www.eastwickfarm.example.com/camping");
  expect((await bare.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await tapTargetsAndWidth(page);
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Change Title of eastwickfarm.example.com" }).click();
  await expect(page.getByLabel("Link address")).toHaveValue("https://www.eastwickfarm.example.com/camping");
  await page.getByLabel("Link name, words only").fill("Eastwick Farm");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("link", { name: "Eastwick Farm" })).toHaveAttribute("href", "https://www.eastwickfarm.example.com/camping");
  expect(errors).toEqual([]);
});

test("a tap on Plain keeps the typing in the box: Enter then adds the line, every word as typed (ui test 2, N3)", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Shopping");
  const box = page.getByLabel("Add a line");
  await box.fill("-- Buy cheese");
  await page.getByRole("group", { name: "Preview" }).getByRole("button", { name: "Plain" }).click();

  await expect(box).toBeFocused();
  await expect(page.getByRole("group", { name: "Preview" })).toHaveText("-- Buy cheesePlain");
  await page.keyboard.press("Enter");

  await expect(page.getByRole("button", { name: "-- Buy cheese" })).toBeVisible();
});

test("the Add button stays put when the first line is added to an empty page (ui test 2, N5), and an empty page has no empty card (N6)", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Shopping");
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.locator("ul.page")).toHaveCount(0);
  await page.getByRole("button", { name: "+ Add a line" }).click();
  const add = page.getByRole("button", { name: "Add", exact: true });
  const before = await add.boundingBox();

  await page.getByLabel("Add a line").fill("Milk");
  await page.getByLabel("Add a line").press("Enter");

  await expect(lines(page)).toHaveCount(1);
  const after = await add.boundingBox();
  expect(Math.abs((after?.x ?? 0) - (before?.x ?? 0))).toBeLessThan(1);
  expect(Math.abs((after?.width ?? 0) - (before?.width ?? 0))).toBeLessThan(1);
});

test("an Idea captured offline says Not saved yet, saves by itself once back online, and a Make waiting on it goes through; nothing is lost on reload (household check, 16 Dec)", async ({ page, context }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await page.getByRole("tab", { name: "Ideas" }).click();

  await context.setOffline(true);
  await page.getByLabel("New idea").fill("Fix the gate");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText(/Not saved yet/)).toBeVisible();
  await page.getByRole("button", { name: "Fix the gate" }).click();
  await page.getByRole("button", { name: "Make it a project" }).click();
  await expect(page.getByText("Making Fix the gate a project…")).toBeVisible();

  await expect(page.getByRole("button", { name: "Try again" }).first()).toBeVisible();
  // Back online, it's sent again by itself (household check, 16 Dec): no tap needed.
  await context.setOffline(false);
  await expect(page.getByRole("heading", { name: "Fix the gate" })).toBeVisible();
  await page.getByRole("tab", { name: "Ideas" }).click();
  await page.getByLabel("New idea").fill("Ring the vet");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText(/Not saved yet/)).toHaveCount(0);

  // The fake keeps who's signed in only until a reload; the server's records stay.
  await page.reload();
  await signIn(page, "sam@example.com");
  await page.getByRole("tab", { name: "Ideas" }).click();
  await expect(page.getByRole("button", { name: "Ring the vet" })).toBeVisible();
  await page.getByRole("tab", { name: "Projects" }).click();
  await expect(page.getByRole("button", { name: "Fix the gate" })).toBeVisible();
  expect(errors).toEqual([]);
});

/** The browser's getComputedStyle, whose types this Node-side file doesn't load. */
type Styled = { getComputedStyle(element: unknown): { borderTopWidth: string; borderTopColor: string; lineHeight: string; paddingTop: string; paddingBottom: string } };

/** An outlined button: a visible border, at least 44 px tall, its words on one line. */
async function outlined(page: Page, name: string | RegExp) {
  const control = page.getByRole("button", { name }).first();
  await expect(control).toBeVisible();
  const look = await control.evaluate((element) => {
    const style = (globalThis as unknown as Styled).getComputedStyle(element);
    return { border: parseFloat(style.borderTopWidth), colour: style.borderTopColor, height: element.getBoundingClientRect().height, lineHeight: parseFloat(style.lineHeight) || 20, padding: parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) };
  });
  expect(look.border, `${name} border`).toBeGreaterThan(0);
  // The outlined edge, 3:1 against the card (ui check 6), not the faint line a plain .btn has.
  expect(look.colour, `${name} border colour`).toBe("rgb(130, 140, 132)");
  expect(look.height, `${name} height`).toBeGreaterThanOrEqual(44);
  // One line of words: no taller than one line and its padding, or the 44 px minimum.
  expect(look.height, `${name} on one line`).toBeLessThanOrEqual(Math.max(48, look.lineHeight * 1.5 + look.padding + 4));
}

/** Getting out, or going somewhere, is a word: no border. */
async function word(page: Page, name: string) {
  const control = page.getByRole("button", { name, exact: true });
  expect(await control.evaluate((element) => parseFloat((globalThis as unknown as Styled).getComputedStyle(element).borderTopWidth)), `${name} is a word`).toBe(0);
}

test("anything that changes something is an outlined button; getting out stays a word (Scott, 16 Dec)", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await signIn(page, "sam@example.com");
  const long = "Ring the council about the broken fence at the end of the garden before the weekend";
  await page.getByRole("tab", { name: "Projects" }).click();
  await word(page, "Go to Ideas");
  await makeProject(page, long);
  const box = page.getByLabel("Add a line");
  await word(page, "Close");
  await box.fill("Gate https://www.eastwickfarm.example.com/camping");
  await box.press("Enter");
  await box.fill("-- Hinges");
  await outlined(page, "Plain");
  await box.fill("Hinges");
  await box.press("Enter");
  await page.getByRole("button", { name: "Close" }).click();
  await outlined(page, "+ Add a line");
  await outlined(page, /^Change /);
  await page.getByRole("button", { name: "Hinges" }).click();
  await page.getByLabel("Words only").fill("Hinges and screws");
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Hinges and screws" }).click();
  await outlined(page, "Undo that change");
  await outlined(page, "Drop");
  await word(page, "Close");
  await page.getByRole("button", { name: "Drop" }).click();
  await outlined(page, "Archive");
  await page.getByRole("button", { name: "Archive" }).click();
  await page.getByRole("button", { name: "Archived (1)" }).click();
  await outlined(page, `Bring back ${long}`);
  await page.getByRole("button", { name: new RegExp(`^${long}`) }).click();
  await outlined(page, "Bring back");
  await word(page, "‹ Projects");
  expect(errors).toEqual([]);
});

test("an archived Idea's Bring back is an outlined button, on one row (Scott, 16 Dec)", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await page.getByRole("tab", { name: "Ideas" }).click();
  const long = "Find out whether the library in Northgate still lends out the carpet cleaner";
  await page.getByLabel("New idea").fill(long);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: long }).click();
  await page.getByRole("button", { name: "Archive" }).click();
  await page.getByRole("button", { name: /^Archived \(/ }).click();
  await outlined(page, "Bring back");
  expect(await page.locator("html").evaluate((html) => html.scrollWidth)).toBeLessThanOrEqual(390);
  // One row: the long words wrap beside the button, which keeps its own line.
  const row = await page.getByRole("list", { name: "Archived ideas" }).getByRole("listitem").first().boundingBox();
  const button = await page.getByRole("button", { name: "Bring back" }).boundingBox();
  expect(row && button && button.x + button.width <= row.x + row.width + 1).toBe(true);
});

/** The contrast between two "rgb(…)" colours, as WCAG works it out. */
function contrast(one: string, two: string): number {
  const light = (colour: string) => {
    const [r, g, b] = (colour.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map((part) => {
      const c = Number(part) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
  };
  const [high, low] = [light(one), light(two)].sort((a, b) => b - a);
  return ((high ?? 0) + 0.05) / ((low ?? 0) + 0.05);
}

const box = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).first().boundingBox();

test("the outlined buttons sit calmly: a border that shows, rows that don't grow, room round them (ui check 6)", async ({ page }) => {
  await page.goto("/");
  await signIn(page, "sam@example.com");
  const long = "Ring the council about the broken fence at the end of the garden before the weekend, and the gate";
  await makeProject(page, long);
  const add = page.getByLabel("Add a line");
  for (const words of ["Docs: https://example.com/docs", "Hinges", "Old gate"]) {
    await add.fill(words);
    await add.press("Enter");
  }
  await page.getByRole("button", { name: "Close" }).click();

  // 1: the border reaches 3:1 against the card.
  const colours = await page.getByRole("button", { name: "+ Add a line" }).evaluate((element) => {
    const style = (globalThis as unknown as { getComputedStyle(e: unknown): { borderTopColor: string; backgroundColor: string } }).getComputedStyle(element);
    return [style.borderTopColor, style.backgroundColor] as const;
  });
  expect(contrast(...colours)).toBeGreaterThanOrEqual(3);
  // 6: a gap between "+ Add a line" and the lines' card.
  const addLine = await box(page, "+ Add a line");
  const card = await page.getByRole("list", { name: "Lines" }).boundingBox();
  expect(addLine && card && card.y - (addLine.y + addLine.height)).toBeGreaterThanOrEqual(8);
  // 3: a link line is no taller than a plain one.
  const linkRow = await page.locator("li.line", { has: page.getByRole("link", { name: "Docs:" }) }).boundingBox();
  const plainRow = await page.locator("li.line", { has: page.getByRole("button", { name: "Hinges" }) }).boundingBox();
  expect(linkRow && plainRow && linkRow.height).toBeLessThanOrEqual((plainRow?.height ?? 0) + 2);
  // 2: an archived row keeps room for its title, and 12 px between the button and the card's edge.
  await page.getByRole("button", { name: "Archive" }).click();
  await page.getByRole("button", { name: "Archived (1)" }).click();
  const row = await page.getByRole("list", { name: "Archived projects" }).getByRole("listitem").first().boundingBox();
  const rowButton = await box(page, /^Bring back /);
  expect(row && rowButton && row.x + row.width - (rowButton.x + rowButton.width)).toBeGreaterThanOrEqual(12);
  // Narrow by its style, not by a pixel width: glyph widths differ between machines' fonts (CI measured 108 px where Fedora gave 100).
  const narrow = await page.getByRole("button", { name: /^Bring back / }).first().evaluate((element) => {
    const style = (globalThis as unknown as { getComputedStyle(e: unknown): { paddingLeft: string; paddingRight: string; fontSize: string; whiteSpace: string } }).getComputedStyle(element);
    return { padding: parseFloat(style.paddingLeft) + parseFloat(style.paddingRight), fontSize: parseFloat(style.fontSize), whiteSpace: style.whiteSpace };
  });
  expect(narrow).toEqual({ padding: 16, fontSize: 15, whiteSpace: "nowrap" });
  expect(rowButton?.width).toBeLessThan((row?.width ?? 0) / 2.5);

  // 4: Try again stands apart from the end of the error.
  // A page not read since the app opened, so its load fails.
  await page.reload();
  await signIn(page, "sam@example.com");
  await page.getByRole("button", { name: "Archived (1)" }).click();
  await page.evaluate(() => (globalThis as unknown as { drawerFake: Fake }).drawerFake.failNext(1));
  await page.getByRole("button", { name: new RegExp(`^${long}`) }).click();
  await expect(page.getByText(/Couldn't load this project/)).toBeVisible();
  const gap = await page.getByRole("button", { name: "Try again" }).evaluate((element) => {
    const sentence = (element as unknown as { previousSibling: unknown }).previousSibling;
    type Rect = { left: number; right: number; top: number; bottom: number };
    const document = (globalThis as unknown as { document: { createRange(): { selectNodeContents(node: unknown): void; getClientRects(): Rect[] } } }).document;
    const range = document.createRange();
    range.selectNodeContents(sentence);
    // The sentence's last line: Try again either starts a line of its own or stands apart from it.
    const last = [...range.getClientRects()].at(-1);
    const button = (element as unknown as { getBoundingClientRect(): Rect }).getBoundingClientRect();
    return last === undefined || button.top >= last.bottom - 2 ? Infinity : button.left - last.right;
  });
  expect(gap).toBeGreaterThanOrEqual(8);
});

test("dates, Waiting on and For you on the phone: the preview before Add, the rows after, a change of date in the menu, I chased them, Still waiting? No and '2 for you' (#95)", async ({ page }) => {
  const errors = watchErrors(page);
  // Wed 16 Dec 2026, midday in London, with time moving on: actions made in one millisecond would have no order.
  await page.clock.install({ time: new Date("2026-12-16T12:00:00Z") });
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Winter tyres");
  const addBox = page.getByLabel("Add a line");
  const preview = page.getByRole("group", { name: "Preview" });
  // Each previewed as the row will look, then added (P19).
  for (const [typed, shown] of [
    ["Dentist 12 Jan", "Dentist · Tue 12 JanPlain"],
    ["-- Book a van 9 Jan", "Book a van · Sat 9 JanPlain"],
    ["waiting on Dan about the quote", "Waiting on Dan about the quotePlain"],
    ["-- Sort the bins @Sam", "Sort the binsFor youPlain"],
    ["Ring the garage @Sam", "Ring the garageFor youPlain"],
  ]) {
    await addBox.fill(typed ?? "");
    await expect(preview).toHaveText(shown ?? "");
    await addBox.press("Enter");
  }
  // Not added: a ":" at the end is always a Heading, date and all (#34); a wrong weekday says why it isn't read.
  await addBox.fill("Sat 9 Jan:");
  await expect(preview).toHaveText("Sat 9 JanPlain");
  await addBox.fill("Dentist Wed 12 Jan");
  await expect(preview).toHaveText("Dentist Wed 12 Jan12 Jan is a Tuesday, kept as words");
  await tapTargetsAndWidth(page);
  await page.screenshot({ path: "test-results/reset-preview.png" });
  await page.getByRole("button", { name: "Close" }).click();
  await expect(lines(page)).toHaveText([
    "Dentist · Tue 12 Jan",
    "Book a van · Sat 9 Jan",
    "Waiting on Dan about the quotesince today",
    "Sort the binsFor you",
    "Ring the garageFor you",
  ]);

  // The menu changes the date only; the text is never touched (#95).
  await page.getByRole("button", { name: /^Dentist/ }).click();
  await page.getByLabel("Date", { exact: true }).fill("2027-01-09");
  await expect(page.getByLabel("Words only")).toHaveValue("Dentist");
  await tapTargetsAndWidth(page);
  await page.screenshot({ path: "test-results/reset-change-date.png" });
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.Undo");
  await expect(lines(page).first()).toHaveText("Dentist · Sat 9 Janwas Tue 12 JanUndo");
  await serverHas(page, "2027-01-09");

  await page.getByRole("button", { name: /^Waiting on Dan/ }).click();
  await tapTargetsAndWidth(page);
  await page.getByRole("button", { name: "I chased them" }).click();
  await expect(lines(page).nth(2)).toHaveText("Waiting on Dan about the quotesince today · chased todayUndo");
  // No signal: Still waiting? No takes the row off at once, the toast says it'll save, and Try again saves it. Its
  // Undo, like a Drop's, then puts the row back as it was.
  await page.evaluate(() => (globalThis as unknown as { drawerFake: Fake }).drawerFake.failNext(1));
  await page.getByRole("button", { name: /^Waiting on Dan/ }).click();
  await page.getByRole("button", { name: "Still waiting? No" }).click();
  await expect(page.getByRole("button", { name: /^Waiting on Dan/ })).toHaveCount(0);
  const ended = page.locator(".toast-row").last();
  await expect(ended).toHaveText("No longer waiting on Dan. It'll save when you're back online.Undo");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(ended).toHaveText("No longer waiting on Dan.Undo");
  await ended.getByRole("button", { name: "Undo" }).click();
  // The chase's own Undo has gone: it's no longer the line's newest action (the menu still has it).
  await expect(lines(page).nth(2)).toHaveText("Waiting on Dan about the quotesince today · chased today");

  // Offline, scrolled down the page (household check, 16 Dec): Try again is still in sight, and once back online the
  // change is saved by itself.
  await page.setViewportSize({ width: 390, height: 360 });
  const garage = page.getByRole("button", { name: "Tick Ring the garage" });
  await garage.scrollIntoViewIfNeeded();
  await page.context().setOffline(true);
  await garage.click();
  await expect(page.getByRole("alert")).toContainText("Not saved yet. Check your connection.");
  await expect(page.getByRole("button", { name: "Try again" })).toBeInViewport();
  // The toast goes under it, not over it.
  const alertBox = await page.getByRole("alert").boundingBox();
  const toastBox = await page.getByRole("status").boundingBox();
  expect(toastBox && alertBox && toastBox.y >= alertBox.y + alertBox.height).toBe(true);
  await page.context().setOffline(false);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(lines(page).nth(4)).toHaveText("✓Ring the garageFor you · done by you, today");
  await page.getByRole("button", { name: "Untick Ring the garage" }).click();
  await expect(lines(page).nth(4)).toHaveText("Ring the garageFor you");
  await page.setViewportSize({ width: 390, height: 844 });

  await page.getByRole("button", { name: "‹ Projects" }).click();
  await expect(page.getByRole("button", { name: "Winter tyres 2 for you" })).toBeVisible();
  // A Tick ticked is no longer counted for you.
  await page.getByRole("button", { name: "Winter tyres 2 for you" }).click();
  await page.getByRole("button", { name: "Tick Sort the bins" }).click();
  await expect(lines(page).nth(3)).toHaveText("✓Sort the binsFor you · done by you, today");
  await page.getByRole("button", { name: "‹ Projects" }).click();
  await expect(page.getByRole("button", { name: "Winter tyres 1 for you" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a real paste of one line, its line break and all, is the box's own typing: previewed, rubbed out, typed over and undone like it (#50)", async ({ page }) => {
  const errors = watchErrors(page);
  await page.clock.install({ time: new Date("2026-12-16T12:00:00Z") });
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Winter tyres");
  const addBox = page.getByLabel("Add a line");
  const preview = page.getByRole("group", { name: "Preview" });
  const addButton = page.getByRole("button", { name: "Add", exact: true });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const pasteReal = async (copied: string) => {
    await page.evaluate((text) => (globalThis as unknown as { navigator: { clipboard: { writeText(text: string): Promise<void> } } }).navigator.clipboard.writeText(text), copied);
    await addBox.press("ControlOrMeta+v");
  };
  const rubOut = async () => {
    await addBox.press("ControlOrMeta+a");
    await addBox.press("Delete");
    await expect(addBox).toHaveValue("");
    await expect(preview).toHaveCount(0);
    await expect(addButton).toBeDisabled();
  };

  await pasteReal("Pay by 12 Jan\n");
  await expect(addBox).toHaveValue("Pay by 12 Jan");
  await expect(preview).toHaveText("Pay · Tue 12 JanPlain");
  await rubOut();

  await addBox.pressSequentially("ab");
  await pasteReal("X\n");
  await expect(preview).toHaveText("abX");
  await addBox.press("Backspace");
  await expect(addBox).toHaveValue("ab");
  await expect(preview).toHaveText("ab");
  await rubOut();

  await addBox.pressSequentially("Buy milk");
  await addBox.press("Shift+ControlOrMeta+ArrowLeft");
  await pasteReal("oats\n");
  await expect(addBox).toHaveValue("Buy oats");
  await expect(preview).toHaveText("Buy oats");
  await addBox.press("ControlOrMeta+z");
  await expect(addBox).toHaveValue("Buy milk");
  await expect(preview).toHaveText("Buy milk");
  await addBox.press("Enter");
  await expect(lines(page)).toHaveText(["Buy milk"]);
  expect(errors).toEqual([]);
});

test("a line typed as the wrong kind: Sam undoes adding it from its menu, and types it again; a paste is undone whole the same way", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await makeProject(page, "Shopping");
  const addBox = page.getByLabel("Add a line");
  await addBox.fill("-- milk");
  await addBox.press("Enter");
  await page.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "milk", exact: true }).click();
  await expect(page.getByText(/^Added by you, today/u)).toBeVisible();
  await page.getByRole("button", { name: "Undo adding it" }).click();
  await expect(page.getByRole("status")).toHaveText("Undone.Redo");
  await expect(page.getByRole("list", { name: "Lines", exact: true })).toHaveCount(0);
  await expect.poll(async () => (await storedLines(page)).length).toBe(0);

  await page.getByRole("button", { name: "+ Add a line" }).click();
  await addBox.fill("- milk");
  await addBox.press("Enter");
  await pasteOnly(page, "- eggs\n- bread");
  await page.getByRole("button", { name: "Add 2 lines" }).click();
  await expect(lines(page)).toHaveText(["• milk", "• eggs", "• bread"]);
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "bread" }).click();
  await page.getByRole("button", { name: "Undo adding these 2 lines" }).click();
  await expect(lines(page)).toHaveText(["• milk"]);
  await expect.poll(async () => (await storedLines(page)).map(({ kind, words }) => `${kind} ${words}`)).toEqual(["plain milk"]);
  expect(errors).toEqual([]);
});
