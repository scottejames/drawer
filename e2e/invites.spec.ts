import { expect, test, type Page } from "@playwright/test";

// Runs against the e2e build's fake backend (src/fake-backend.ts), where Sam is in Home and Jo isn't yet.
const code = "12345678";

/** The fake, as the e2e build leaves it on the page's window (src/main.tsx). */
type Fake = {
  api: {
    act(command: object): Promise<unknown>;
    ideas(circleId: string): Promise<unknown>;
    joinCircle(invite: { token: string }, name: string): Promise<unknown>;
  };
  stored(): { ideas: { id: string; text: string; state: string }[]; activity: { id: string }[]; members: { circleId: string }[] };
};

async function signIn(page: Page, email: string) {
  await page.getByLabel("Your email").fill(email);
  await page.getByRole("button", { name: "Send me a code" }).click();
  await page.getByLabel("Code from the email").fill(code);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("Jo joins by Sam's invite and sees none of Sam's Ideas: not in her list, not by a guessed id, not by any difference in not found", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await page.getByRole("tab", { name: "Ideas" }).click();
  await page.getByLabel("New idea").fill("Jo's present: the blue scarf");
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.getByRole("list", { name: "Your ideas" }).getByRole("listitem")).toHaveText(["Jo's present: the blue scarf"]);

  await page.getByRole("button", { name: "Invite" }).click();
  await page.getByLabel("Their email").fill("jo@example.com");
  await page.getByRole("button", { name: "Make an invite link" }).click();
  const link = await page.getByLabel("Invite link").inputValue();
  await expect(page.getByText("Send this link to jo@example.com. It works once, only for that email, for 7 days.")).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  const sams = await page.evaluate(() => {
    const stored = (globalThis as unknown as { drawerFake: Fake }).drawerFake.stored();
    return { ideaId: stored.ideas[0]?.id, captureId: stored.activity[0]?.id, circleId: stored.members[0]?.circleId };
  });
  await page.getByRole("button", { name: "Sign out" }).click();

  // Jo opens the link on this phone, signs in with the invited email and picks a name.
  await page.goto(link);
  await expect(page.getByText("Sign in with the email your invite is for.")).toBeVisible();
  await signIn(page, "jo@example.com");
  await expect(page.getByRole("heading", { name: "Join Home?" })).toBeVisible();
  await page.getByLabel("Your name").fill("sam");
  await page.getByRole("button", { name: "Join" }).click();
  await expect(page.getByRole("alert")).toHaveText("That name's taken, pick another.");
  for (const button of await page.getByRole("button").all()) {
    expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  await page.getByLabel("Your name").fill("Jo");
  await page.getByRole("button", { name: "Join" }).click();

  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await page.getByRole("tab", { name: "Ideas" }).click();
  await expect(page.getByText("No ideas yet.")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("blue scarf");

  // The same API the app uses, called as a client guessing ids would.
  const tokenInLink = new URL(link).hash.replace("#invite=", "");
  const answers = await page.evaluate(
    async ({ ideaId, captureId, circleId, inviteToken }) => {
      const { api } = (globalThis as unknown as { drawerFake: Fake }).drawerFake;
      const id = (n: number) => {
        const time = Date.now().toString(16).padStart(12, "0");
        return `${time.slice(0, 8)}-${time.slice(8)}-7000-8000-${n.toString(16).padStart(12, "0")}`;
      };
      const missing = "01900000-0000-7000-8000-0000000000ff";
      return {
        list: await api.ideas(circleId ?? ""),
        deleteSams: await api.act({ type: "archiveIdea", id: id(1), circleId, ideaId }),
        deleteMissing: await api.act({ type: "archiveIdea", id: id(2), circleId, ideaId: missing }),
        undoSams: await api.act({ type: "takeBack", id: id(3), circleId, activityId: captureId }),
        undoMissing: await api.act({ type: "takeBack", id: id(4), circleId, activityId: missing }),
        joinAgain: await api.joinCircle({ token: inviteToken }, "Jo"),
      };
    },
    { ...sams, inviteToken: tokenInLink },
  );
  const notFound = { outcome: "refused", reason: "notFound" };
  expect(answers).toEqual({
    list: { outcome: "found", ideas: [] },
    deleteSams: notFound,
    deleteMissing: notFound,
    undoSams: notFound,
    undoMissing: notFound,
    joinAgain: { outcome: "accepted" },
  });
  const samsIdea = await page.evaluate(() => (globalThis as unknown as { drawerFake: Fake }).drawerFake.stored().ideas);
  expect(samsIdea.map(({ text, state }) => ({ text, state }))).toEqual([{ text: "Jo's present: the blue scarf", state: "unsorted" }]);

  // Jo opens the link again, already in: she just lands in the app.
  await page.goto("/");
  await page.goto(link);
  await signIn(page, "jo@example.com");
  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  await expect(page.getByLabel("Your name")).toHaveCount(0);

  // Kit, opening Jo's link, gets the one message every invite failure gives, before any name (that it's used up is tested in invites.test.ts).
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto(link);
  await signIn(page, "kit@example.com");
  await expect(page.getByRole("alert")).toHaveText("This invite doesn't work. Ask for a new one.");
  await expect(page.getByLabel("Your name")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("Home");
  expect(pageErrors).toEqual([]);
});

test("Jo never opens the link: she signs in on her own phone, sees she's invited to Home, and joins", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  await signIn(page, "sam@example.com");
  await page.getByRole("button", { name: "Invite" }).click();
  await page.getByLabel("Their email").fill("jo@example.com");
  await page.getByRole("button", { name: "Make an invite link" }).click();
  await expect(page.getByLabel("Invite link")).not.toHaveValue("");
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();

  // Kit, signed in with another email, is shown nothing of it.
  await signIn(page, "kit@example.com");
  await expect(page.getByText("Ask someone for an invite.")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("Home");
  await page.getByRole("button", { name: "Sign out" }).click();

  await signIn(page, "jo@example.com");
  await expect(page.getByText("You're invited to Home.")).toBeVisible();
  for (const button of await page.getByRole("button").all()) {
    expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  await page.getByRole("button", { name: "Join Home" }).click();
  await page.getByLabel("Your name").fill("Jo");
  await page.getByRole("button", { name: "Join" }).click();

  await expect(page.getByText(/Projects start as Ideas/)).toBeVisible();
  await page.getByRole("tab", { name: "Ideas" }).click();
  await expect(page.getByLabel("New idea")).toBeVisible();
  await page.reload();
  await expect(page.locator("body")).not.toContainText("invited");
  expect(pageErrors).toEqual([]);
});
