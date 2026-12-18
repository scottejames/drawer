import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { App } from "./App";
import type { CircleId } from "./domain";
import { fakeBackend, fakeCode, fakeHome } from "./fake-backend";
import { pageBy } from "./projects/test-support";

afterEach(cleanup);

async function signInAs(email: string) {
  fireEvent.change(await screen.findByLabelText("Your email"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: "Send me a code" }));
  fireEvent.change(await screen.findByLabelText("Code from the email"), { target: { value: fakeCode } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

/** The Ideas tab: the app opens on Projects. */
async function openIdeas() {
  fireEvent.click(await screen.findByRole("tab", { name: "Ideas" }));
}

test("someone not signed in signs in, then lands on Projects", async () => {
  render(<App backend={fakeBackend()} />);

  await signInAs("sam@example.com");

  expect(await screen.findByRole("heading", { name: "Projects" })).toBeDefined();
  expect(await screen.findByText(/Projects start as Ideas/)).toBeDefined();
});

test("someone already signed in opens on Projects, with two tabs, Ideas and Projects", async () => {
  render(<App backend={fakeBackend({ signedInAs: "sam@example.com" })} />);

  expect(await screen.findByText(/Projects start as Ideas/)).toBeDefined();
  expect(screen.queryByLabelText("Your email")).toBeNull();
  expect(screen.getAllByRole("tab").map((tab) => [tab.textContent, tab.getAttribute("aria-selected")])).toEqual([
    ["Ideas", "false"],
    ["Projects", "true"],
  ]);
  await openIdeas();
  expect(await screen.findByText("No ideas yet.")).toBeDefined();
  expect(screen.getByRole("heading", { name: "Ideas" })).toBeDefined();
});

/** Whether leaving now would ask first: something isn't saved yet. */
const leaving = () => {
  const event = new Event("beforeunload", { cancelable: true });
  dispatchEvent(event);
  return event.defaultPrevented;
};

describe("before a reload or closing the tab would lose changes not yet saved, the browser asks", () => {

  test("an Idea not saved yet", async () => {
    const backend = fakeBackend({ signedInAs: "sam@example.com" });
    render(<App backend={backend} />);
    await openIdeas();
    await screen.findByText("No ideas yet.");
    expect(leaving()).toBe(false);
    backend.failNext(1);
    fireEvent.change(screen.getByLabelText("New idea"), { target: { value: "repeat prescription" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await screen.findByText(/Not saved yet/);

    expect(leaving()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await vi.waitFor(() => expect(backend.stored().ideas).toHaveLength(1));
    await vi.waitFor(() => expect(leaving()).toBe(false));
  });

  test("a Project not saved yet, while the Ideas tab is open", async () => {
    const backend = fakeBackend({ signedInAs: "sam@example.com" });
    await pageBy(backend, "Winter tyres", [["Ring the garage", "tick"]]);
    render(<App backend={backend} />);
    fireEvent.click(await screen.findByRole("button", { name: "Winter tyres" }));
    const tick = await screen.findByRole("button", { name: "Tick Ring the garage" });
    backend.failNext(1);
    fireEvent.click(tick);
    await screen.findByText(/Not saved yet/);
    await openIdeas();

    expect(leaving()).toBe(true);
  });

  test("words typed in the add box and not yet added (Scott: there should be a warning)", async () => {
    const backend = fakeBackend({ signedInAs: "sam@example.com" });
    await pageBy(backend, "Winter tyres", []);
    render(<App backend={backend} />);
    fireEvent.click(await screen.findByRole("button", { name: "Winter tyres" }));
    fireEvent.click(await screen.findByRole("button", { name: "+ Add a line" }));
    const box = screen.getByLabelText("Add a line");
    expect(leaving()).toBe(false);

    fireEvent.change(box, { target: { value: "Ring Smiths Garage" } });
    expect(leaving()).toBe(true);
    fireEvent.change(box, { target: { value: "- " } });
    expect(leaving()).toBe(false);
    fireEvent.change(box, { target: { value: "Ring Smiths Garage" } });
    // Close never asks: the words are kept on this phone for next time (Scott, 16 Dec), so a reload loses nothing.
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(leaving()).toBe(false);
    // Back to the list: the box has gone, its words kept.
    fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
    fireEvent.change(screen.getByLabelText("Add a line"), { target: { value: "Ring Smiths Garage" } });
    fireEvent.click(screen.getByRole("button", { name: "‹ Projects" }));
    expect(leaving()).toBe(false);
  });

  test("new words typed in a line's editor and not yet saved", async () => {
    const backend = fakeBackend({ signedInAs: "sam@example.com" });
    await pageBy(backend, "Winter tyres", [["Ring the garage", "tick"]]);
    render(<App backend={backend} />);
    fireEvent.click(await screen.findByRole("button", { name: "Winter tyres" }));
    fireEvent.click(await screen.findByRole("button", { name: "Ring the garage" }));
    expect(leaving()).toBe(false);

    fireEvent.change(screen.getByLabelText("Words only"), { target: { value: "Ring Smiths Garage" } });
    expect(leaving()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(leaving()).toBe(false);
  });
});

test("someone signed in with no Circle is asked to get an invite, and can sign out", async () => {
  render(<App backend={fakeBackend()} />);

  await signInAs("kit@example.com");

  expect(await screen.findByText("Ask someone for an invite.")).toBeDefined();
  expect(screen.queryByLabelText("New idea")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(await screen.findByLabelText("Your email")).toBeDefined();
});

test("Sign out goes back to the sign-in screen at once, even if signing out fails", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  render(<App backend={{ ...backend, signIn: { ...backend.signIn, signOut: () => new Promise(() => {}) } }} />);

  fireEvent.click(await screen.findByRole("button", { name: "Sign out" }));

  expect(await screen.findByLabelText("Your email")).toBeDefined();
});

test("if the Drawer can't be reached, says so plainly, and Try again carries on", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  backend.failNext(1);
  render(<App backend={backend} />);

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Couldn't reach the Drawer. Check your connection.Try again");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));

  expect(await screen.findByText(/Projects start as Ideas/)).toBeDefined();
});

test("the start-up error is tried once more by itself after 30 s, and only once (ui re-check 5, #4)", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  // A second to answer, as a real network takes: "Loading…" shows in between, so the error is shown anew.
  const answer = backend.api.circles;
  const circles = vi.spyOn(backend.api, "circles").mockImplementation(() => new Promise((wait) => setTimeout(wait, 1000)).then(answer));
  backend.failNext(3);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    render(<App backend={backend} />);
    await act(async () => {});
    await act(async () => void vi.advanceTimersByTime(1000));
    expect(screen.getByText(/Couldn't reach the Drawer/u)).toBeDefined();
    expect(circles).toHaveBeenCalledTimes(1);
    await act(async () => void vi.advanceTimersByTime(30_000));
    expect(circles).toHaveBeenCalledTimes(2);
    await act(async () => void vi.advanceTimersByTime(1000));
    expect(screen.getByText(/Couldn't reach the Drawer/u)).toBeDefined();
    await act(async () => void vi.advanceTimersByTime(120_000));
    expect(circles).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
    circles.mockRestore();
  }
});

test("a Try again by hand is that one more try: none follows by itself (slop 4, #1)", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  const circles = vi.spyOn(backend.api, "circles");
  backend.failNext(2);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    render(<App backend={backend} />);
    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await act(async () => {});
    expect(screen.getByText(/Couldn't reach the Drawer/u)).toBeDefined();
    await act(async () => void vi.advanceTimersByTime(120_000));
    expect(circles).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
    circles.mockRestore();
  }
});

test("after Sam signs out, Kit signing in on the same phone sees nothing of Sam's", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  render(<App backend={backend} />);
  await openIdeas();
  fireEvent.change(await screen.findByLabelText("New idea"), { target: { value: "earrings to go with Jo's bracelet" } });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  await vi.waitFor(() => expect(backend.stored().ideas).toHaveLength(1));
  await vi.waitFor(() => expect(leaving()).toBe(false));

  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await signInAs("kit@example.com");

  expect(await screen.findByText("Ask someone for an invite.")).toBeDefined();
  expect(document.body.textContent).not.toContain("earrings");
});

test("Sign out with a change not yet saved asks first, and staying keeps it", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  render(<App backend={backend} />);
  await openIdeas();
  await screen.findByText("No ideas yet.");
  backend.failNext(1);
  fireEvent.change(screen.getByLabelText("New idea"), { target: { value: "repeat prescription" } });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));
  await screen.findByText(/Not saved yet/);
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);

  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(confirm).toHaveBeenCalledWith("Some changes aren't saved yet, and signing out loses them. Sign out anyway?");
  expect(screen.getByText("repeat prescription")).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(await screen.findByLabelText("Your email")).toBeDefined();
  confirm.mockRestore();
});

test("once signed out, changes still queued are never sent", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  let answerFirst = () => {};
  const sent: string[] = [];
  const api = {
    ...backend.api,
    act: async (command: Parameters<typeof backend.api.act>[0]) => {
      sent.push(command.type);
      if (sent.length === 1) await new Promise<void>((settle) => (answerFirst = settle));
      return backend.api.act(command);
    },
  };
  render(<App backend={{ ...backend, api }} />);
  await openIdeas();
  for (const words of ["repeat prescription", "call the council"]) {
    fireEvent.change(await screen.findByLabelText("New idea"), { target: { value: words } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
  }
  vi.spyOn(window, "confirm").mockReturnValueOnce(true);

  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  answerFirst();

  await new Promise((settle) => setTimeout(settle, 20));
  expect(sent).toEqual(["captureIdea"]);
});

test("a save that lands after Sam signs out doesn't make Kit's Sign out warn about changes Kit never made", async () => {
  const backend = fakeBackend({ signedInAs: "sam@example.com" });
  let answerFirst = () => {};
  let calls = 0;
  const api = {
    ...backend.api,
    act: async (command: Parameters<typeof backend.api.act>[0]) => {
      if (++calls === 1) await new Promise<void>((settle) => (answerFirst = settle));
      return backend.api.act(command);
    },
  };
  render(<App backend={{ ...backend, api }} />);
  await openIdeas();
  for (const words of ["repeat prescription", "call the council"]) {
    fireEvent.change(await screen.findByLabelText("New idea"), { target: { value: words } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
  }
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  answerFirst();
  await signInAs("kit@example.com");
  await screen.findByText("Ask someone for an invite.");
  confirm.mockClear();

  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

  expect(confirm).not.toHaveBeenCalled();
  confirm.mockRestore();
});

describe("inviting and joining", () => {
  afterEach(() => history.replaceState(null, "", "/"));

  /** Sam makes an invite for `email` from the Ideas screen, and gets the link's hash part. */
  async function samInvites(email: string): Promise<string> {
    fireEvent.click(await screen.findByRole("button", { name: "Invite" }));
    fireEvent.change(screen.getByLabelText("Their email"), { target: { value: email } });
    fireEvent.click(screen.getByRole("button", { name: "Make an invite link" }));
    return new URL((await screen.findByLabelText<HTMLInputElement>("Invite link")).value).hash;
  }

  async function opensLink(hash: string) {
    location.hash = hash;
    await vi.waitFor(() => expect(location.hash).toBe(hash));
  }

  test("Sam invites Jo; Jo opens the link, signs in, picks a name and lands on her own empty Ideas", async () => {
    const backend = fakeBackend({ signedInAs: "sam@example.com" });
    render(<App backend={backend} />);
    await openIdeas();
    fireEvent.change(await screen.findByLabelText("New idea"), { target: { value: "Jo's present: the blue scarf" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    const link = await samInvites("jo@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByLabelText("Their email")).toBeNull();
    await vi.waitFor(() => expect(backend.stored().ideas).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await opensLink(link);
    expect(await screen.findByText("Sign in with the email your invite is for.")).toBeDefined();
    await signInAs("jo@example.com");
    expect(await screen.findByRole("heading", { name: "Join Home?" })).toBeDefined();
    // Sam with a zero-width space is still Sam.
    fireEvent.change(await screen.findByLabelText("Your name"), { target: { value: "SAM\u200b" } });
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "That name's taken, pick another.");
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Jo" } });
    fireEvent.click(screen.getByRole("button", { name: "Join" }));

    expect(await screen.findByText(/Projects start as Ideas/)).toBeDefined();
    await openIdeas();
    expect(await screen.findByText("No ideas yet.")).toBeDefined();
    expect(document.body.textContent).not.toContain("blue scarf");
    expect(location.hash).toBe("");
  });

  test("someone signed in with another email gets the one message for every failed invite, and Not now leaves it", async () => {
    const backend = fakeBackend({ signedInAs: "sam@example.com" });
    render(<App backend={backend} />);
    const link = await samInvites("jo@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await opensLink(link);
    await signInAs("kit@example.com");

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "This invite doesn't work. Ask for a new one.");
    expect(screen.queryByLabelText("Your name")).toBeNull();
    expect(document.body.textContent).not.toContain("Home");
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(await screen.findByText("Ask someone for an invite.")).toBeDefined();
    expect(location.hash).toBe("");
  });

  test("a link opened with an Idea not yet saved keeps it: Not now goes back to it, still waiting to save", async () => {
    const backend = fakeBackend({ signedInAs: "sam@example.com" });
    render(<App backend={backend} />);
    await openIdeas();
    await screen.findByText("No ideas yet.");
    backend.failNext(1);
    fireEvent.change(screen.getByLabelText("New idea"), { target: { value: "repeat prescription" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await screen.findByText(/Not saved yet/);

    await opensLink("#invite=someone-elses-token");
    fireEvent.click(await screen.findByRole("button", { name: "Not now" }));
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

    await vi.waitFor(() => expect(backend.stored().ideas.map((idea) => idea.text)).toEqual(["repeat prescription"]));
  });

  test("a link that doesn't work, opened while signed in, says so straight away, before any name", async () => {
    history.replaceState(null, "", "/#invite=not-a-real-token");
    render(<App backend={fakeBackend({ signedInAs: "kit@example.com" })} />);

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "This invite doesn't work. Ask for a new one.");
    expect(screen.getByRole("heading", { name: "Join" })).toBeDefined();
    expect(screen.queryByLabelText("Your name")).toBeNull();
  });

  test("a link checked with no signal says so, and Try again checks it again", async () => {
    const backend = fakeBackend({ signedInAs: "sam@example.com" });
    render(<App backend={backend} />);
    const link = await samInvites("kit@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await opensLink(link);
    vi.spyOn(backend.api, "checkInvite").mockResolvedValueOnce({ outcome: "failed" });
    await signInAs("kit@example.com");

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Something went wrong. Check your connection and try again.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { name: "Join Home?" })).toBeDefined();
  });

  test("Jo opens a link she has already used: she just lands in the app, with no Join form", async () => {
    const backend = fakeBackend({ signedInAs: "sam@example.com" });
    render(<App backend={backend} />);
    const link = await samInvites("jo@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await opensLink(link);
    await signInAs("jo@example.com");
    fireEvent.change(await screen.findByLabelText("Your name"), { target: { value: "Jo" } });
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    await screen.findByText(/Projects start as Ideas/);

    await opensLink(link);

    await vi.waitFor(() => expect(location.hash).toBe(""));
    expect(await screen.findByText(/Projects start as Ideas/)).toBeDefined();
    expect(screen.queryByLabelText("Your name")).toBeNull();
    expect(backend.stored().members.map((m) => m.name)).toEqual(["Sam", "Jo"]);
  });

  test("a blank name sends nothing; a long one gets a plain reason; a lost connection says so", async () => {
    const backend = fakeBackend({ signedInAs: "sam@example.com" });
    const join = vi.spyOn(backend.api, "joinCircle");
    render(<App backend={backend} />);
    const link = await samInvites("kit@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await opensLink(link);
    await signInAs("kit@example.com");

    fireEvent.change(await screen.findByLabelText("Your name"), { target: { value: "  " } });
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    expect(join).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "K".repeat(41) } });
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "A name can be up to 40 characters.");
    expect(join).not.toHaveBeenCalled();

    backend.failNext(1);
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Kit" } });
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    expect(await screen.findByText("Something went wrong. Check your connection and try again.")).toBeDefined();
  });

  describe("with no link: the invite is found by the signed-in email", () => {
    afterEach(() => vi.useRealTimers());

    /** Sam invites Jo and signs out, and Jo never opens the link. */
    async function samInvitesJoAndSignsOut(backend: ReturnType<typeof fakeBackend>) {
      render(<App backend={backend} />);
      const link = await samInvites("jo@example.com");
      fireEvent.click(screen.getByRole("button", { name: "Done" }));
      fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
      return link;
    }

    test("Jo signs in before opening any link: You're invited to Home, Join, a name, and she's in", async () => {
      const backend = fakeBackend({ signedInAs: "sam@example.com" });
      await samInvitesJoAndSignsOut(backend);
      await signInAs("jo@example.com");

      expect(await screen.findByText("You're invited to Home.")).toBeDefined();
      expect(screen.queryByText("Ask someone for an invite.")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Join Home" }));
      expect(await screen.findByRole("heading", { name: "Join Home?" })).toBeDefined();
      fireEvent.change(await screen.findByLabelText("Your name"), { target: { value: "Jo" } });
      fireEvent.click(screen.getByRole("button", { name: "Join" }));

      expect(await screen.findByText(/Projects start as Ideas/)).toBeDefined();
      expect(backend.stored().members.map((m) => m.name)).toEqual(["Sam", "Jo"]);
      expect(backend.stored().invites).toEqual([]);
    });

    test("Jo joins on her phone while her laptop shows the invite: the laptop moves on when she comes back to it (household check, 16 Dec)", async () => {
      const backend = fakeBackend({ signedInAs: "sam@example.com" });
      await samInvitesJoAndSignsOut(backend);
      await signInAs("jo@example.com");
      await screen.findByText("You're invited to Home.");
      // Her phone: the same account, on the same server.
      expect(await backend.api.joinCircle({ circleId: fakeHome.id }, "Jo")).toEqual({ outcome: "accepted" });

      act(() => void document.dispatchEvent(new Event("visibilitychange")));

      expect(await screen.findByText(/Projects start as Ideas/)).toBeDefined();
      expect(screen.queryByText("You're invited to Home.")).toBeNull();
    });

    test("Not now goes back to the invite, still there to join", async () => {
      const backend = fakeBackend({ signedInAs: "sam@example.com" });
      await samInvitesJoAndSignsOut(backend);
      await signInAs("jo@example.com");

      fireEvent.click(await screen.findByRole("button", { name: "Join Home" }));
      fireEvent.click(await screen.findByRole("button", { name: "Not now" }));

      expect(await screen.findByRole("button", { name: "Join Home" })).toBeDefined();
    });

    test("the invite stops working while Jo is choosing a name: after the refusal, Not now doesn't offer it again", async () => {
      const backend = fakeBackend({ signedInAs: "sam@example.com" });
      await samInvitesJoAndSignsOut(backend);
      await signInAs("jo@example.com");
      fireEvent.click(await screen.findByRole("button", { name: "Join Home" }));
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(Date.now() + 7 * 24 * 60 * 60 * 1000);
      fireEvent.change(await screen.findByLabelText("Your name"), { target: { value: "Jo" } });
      fireEvent.click(screen.getByRole("button", { name: "Join" }));
      expect(await screen.findByRole("alert")).toHaveProperty("textContent", "This invite doesn't work. Ask for a new one.");

      fireEvent.click(screen.getByRole("button", { name: "Not now" }));

      expect(await screen.findByText("Ask someone for an invite.")).toBeDefined();
      expect(screen.queryByRole("button", { name: "Join Home" })).toBeNull();
    });

    test("Jo taps Join and signs out without joining: Kit, signing in next on the same phone, isn't on Jo's Join step", async () => {
      const backend = fakeBackend({ signedInAs: "sam@example.com" });
      await samInvitesJoAndSignsOut(backend);
      await signInAs("jo@example.com");
      fireEvent.click(await screen.findByRole("button", { name: "Join Home" }));
      await screen.findByLabelText("Your name");
      fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

      await signInAs("kit@example.com");

      expect(await screen.findByText("Ask someone for an invite.")).toBeDefined();
      expect(screen.queryByLabelText("Your name")).toBeNull();
    });

    test("invited to two Circles: each is offered, and Join names the one tapped", async () => {
      const runners = { id: "01900000-0000-7000-8000-0000000000aa" as CircleId, name: "Millbrook Runners" };
      const backend = fakeBackend({ signedInAs: "kit@example.com" });
      const join = vi.fn(async () => ({ outcome: "refused" as const, reason: "inviteDoesntWork" as const }));
      const api = { ...backend.api, invitedTo: async () => ({ outcome: "found" as const, circles: [runners, fakeHome] }), joinCircle: join };
      render(<App backend={{ ...backend, api }} />);

      const offered = await screen.findAllByRole("listitem");
      expect(offered.map((item) => item.textContent)).toEqual(["You're invited to Millbrook Runners.Join Millbrook Runners", "You're invited to Home.Join Home"]);
      fireEvent.click(within(offered[0] as HTMLElement).getByRole("button", { name: "Join Millbrook Runners" }));
      fireEvent.change(await screen.findByLabelText("Your name"), { target: { value: "Kit" } });
      fireEvent.click(screen.getByRole("button", { name: "Join" }));

      expect(await screen.findByRole("alert")).toHaveProperty("textContent", "This invite doesn't work. Ask for a new one.");
      expect(join).toHaveBeenCalledWith({ circleId: runners.id }, "Kit");
    });

    test("if the invites can't be fetched, says so plainly, and Try again carries on", async () => {
      const backend = fakeBackend({ signedInAs: "sam@example.com" });
      await samInvitesJoAndSignsOut(backend);
      await signInAs("jo@example.com");
      cleanup();
      const failing = { ...backend.api, invitedTo: vi.fn(backend.api.invitedTo).mockResolvedValueOnce({ outcome: "failed" }) };
      render(<App backend={{ ...backend, api: failing }} />);

      fireEvent.click(await screen.findByRole("button", { name: "Try again" }));

      expect(await screen.findByRole("button", { name: "Join Home" })).toBeDefined();
    });
  });
});
