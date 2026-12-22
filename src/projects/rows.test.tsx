// How each kind of line shows on the page (line-model reset, #95): the text, then a dated line's day; a Waiting on's
// name; who a Tick is for. And the actions on them: "was" and Undo after a Save in the menu, I chased them, Still waiting? No
// (which takes the row off the page: drop.test.tsx), and "2 for you". "Today" is Wed 16 Dec 2026 in London unless a test moves it.
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from "vitest";
import type { LineKind, LocalDate, PastedLine } from "../domain";
import { fakeBackend, fakeHome, fakeJo, fakeSam } from "../fake-backend";
import { freshId } from "../fresh-id";
import { open, pageBy, samAndJo, showTab } from "./test-support";

const at = (day: string) => vi.setSystemTime(new Date(`${day}T12:00:00Z`));

beforeEach(() => {
  // Time moves on, a millisecond at a time: actions made in one millisecond would have no order.
  vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true, advanceTimeDelta: 1 });
  at("2026-12-16");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const rows = () => within(screen.getByRole("list", { name: "Lines" })).getAllByRole("listitem").filter((row) => !row.classList.contains("add-inline")).map((row) => row.textContent);
const toast = () => within(screen.getByRole("status"));
const day = (date: string) => ({ date: date as LocalDate });

type Seed = [string, LineKind, Partial<Pick<PastedLine, "todo" | "date" | "waitOn" | "url">>?];
const dentist: Seed = ["Dentist", "date", day("2027-01-12")];
const dan: Seed = ["about the quote", "waitingOn", { waitOn: "Dan" }];

describe("on the page", () => {
  test("a Date shows its text then its day; a Tick its date and who it's for; a Waiting on is one quiet row", async () => {
    at("2026-12-14");
    const { sam, jo } = samAndJo();
    await pageBy(jo, "Winter tyres", [
      dentist,
      ["Pay by", "date", day("2027-01-12")],
      ["Book a van Theo", "tick", day("2027-01-09")],
      ["Ring the garage", "tick", { todo: fakeJo }],
      ["Sort the bins", "tick", { todo: fakeSam, ...day("2027-01-05") }],
      dan,
      ["", "waitingOn", { waitOn: "the plumber" }],
      ["", "date", day("2028-01-12")],
    ]);
    at("2026-12-16");
    await open(sam, "Winter tyres");
    expect(rows()).toEqual([
      "Dentist · Tue 12 Janadded by Jo, Mon (8 lines)",
      "Pay by · Tue 12 Jan",
      "Book a van Theo · Sat 9 Jan",
      "Ring the garageFor Jo",
      "Sort the bins · Tue 5 JanFor you",
      "Waiting on Dan about the quotesince Mon",
      "Waiting on the plumbersince Mon",
      "Wed 12 Jan 2028",
    ]);
    // The day is the bold part (.day), after the text: the date is never in the words, so never said twice.
    expect([...document.querySelectorAll(".line .day")].map((each) => each.textContent)).toEqual(["Tue 12 Jan", "Tue 12 Jan", "Sat 9 Jan", "Tue 5 Jan", "Wed 12 Jan 2028"]);
    expect(screen.getByRole("button", { name: "Tick Book a van Theo · Sat 9 Jan" })).toBeDefined();
  });

  test("a dated link with no words of its own shows a link named by its site, then the day", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Panto", [["", "date", { ...day("2027-01-09"), url: "https://tickets.example/panto" }]]);
    const page = await open(sam, "Panto");
    expect(page.getByRole("link", { name: /tickets\.example/u })).toBeDefined();
    expect(rows()[0]).toMatch(/^(Title of )?tickets\.example · Sat 9 Jan/u);
  });
});

describe("a change of date", () => {
  async function changed() {
    const { sam, jo } = samAndJo();
    await pageBy(sam, "Teeth", [dentist]);
    const page = await open(sam, "Teeth");
    fireEvent.click(page.getByRole("button", { name: /^Dentist/u }));
    fireEvent.change(page.getByLabelText("Date"), { target: { value: "2027-01-09" } });
    fireEvent.click(page.getByRole("button", { name: "Save" }));
    return { sam, jo, page };
  }

  test("says 'was', the text untouched, and Sam's own Undo is on the line", async () => {
    const { sam, page } = await changed();
    expect(rows()).toEqual(["Dentist · Sat 9 Janwas Tue 12 Jan · Not saved yetUndo"]);
    expect(toast().getByText("Saved.")).toBeDefined();
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ words: "Dentist", date: "2027-01-09" }));
    fireEvent.click(page.getByRole("button", { name: "Undo" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ words: "Dentist", date: "2027-01-12" }));
    expect(rows()).toEqual(["Dentist · Tue 12 Jan"]);
  });

  // #89 (Scott, 17 Dec): a Redo moves the date again, so it says "was" and has the line's Undo, as the change did.
  test("after Undo then Redo, 'was' and the line's Undo are back", async () => {
    const { sam, page } = await changed();
    await vi.waitFor(() => expect(rows()).toEqual(["Dentist · Sat 9 Janwas Tue 12 JanUndo"]));
    fireEvent.click(page.getByRole("button", { name: "Undo" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ date: "2027-01-12" }));
    fireEvent.click(toast().getByRole("button", { name: "Redo" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ date: "2027-01-09" }));
    await vi.waitFor(() => expect(rows()).toEqual(["Dentist · Sat 9 Janwas Tue 12 JanUndo"]));
  });

  test("Jo sees 'was' but no Undo on the line; the line's menu has it, for anyone", async () => {
    const { sam, jo } = await changed();
    await vi.waitFor(() => expect(sam.stored().lines[0]?.date).toBe("2027-01-09"));
    cleanup();
    const page = await open(jo, "Teeth");
    expect(rows()).toEqual(["Dentist · Sat 9 Janwas Tue 12 Jan · added by Sam, today"]);
    fireEvent.click(page.getByRole("button", { name: /^Dentist/u }));
    expect(page.getByText(/^Changed by Sam, today/u)).toBeDefined();
    fireEvent.click(page.getByRole("button", { name: "Undo that change" }));
    await vi.waitFor(() => expect(jo.stored().lines[0]).toMatchObject({ words: "Dentist", date: "2027-01-12" }));
  });

  test.each([
    ["2026-12-17", "Dentist · Sat 9 Janwas Tue 12 JanUndo"],
    ["2026-12-18", "Dentist · Sat 9 Jan"],
  ])("'was' and the Undo on the line last until the end of the next day: on %s, %s", async (today, row) => {
    const { sam } = await changed();
    await vi.waitFor(() => expect(sam.stored().lines[0]?.date).toBe("2027-01-09"));
    cleanup();
    at(today);
    await open(sam, "Teeth");
    expect(rows()).toEqual([row]);
  });
});

describe("every Save in the menu (#101)", () => {
  const change = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
  const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));
  const openMenu = () => fireEvent.click(document.querySelector("li[data-line] button.words, li[data-line] button[aria-label^='Change']") as HTMLElement);
  const van: Seed = ["Book a van", "tick", { todo: fakeJo, ...day("2027-01-09") }];

  test.each<[string, Seed, string, string, string]>([
    ["words", van, "Words only", "Book the van", "Book the van · Sat 9 JanFor JoUndo"],
    ["a Tick's date removed", van, "Date", "", "Book a vanFor Jo · was Sat 9 JanUndo"],
    ["For removed", van, "For", "", "Book a van · Sat 9 Janwas for JoUndo"],
    ["For changed", van, "For", fakeSam, "Book a van · Sat 9 JanFor you · was for JoUndo"],
    ["a Waiting on's name", dan, "Waiting on", "Dan Smith", "Waiting on Dan Smith about the quotesince todayUndo"],
    ["a link's address", ["Venue", "plain", { url: "https://example.com/venue" }], "Link address", "https://example.com/hall", "VenueChangeUndo"],
    ["a heading's words", ["Food", "heading"], "Words only", "Picnic", "PicnicUndo"],
  ])("%s: Sam's own Undo is on the line, and puts it back", async (_what, seed, name, value, row) => {
    const { sam } = samAndJo();
    await pageBy(sam, "Party", [seed]);
    const page = await open(sam, "Party");
    const [before] = rows();
    openMenu();
    change(name, value);
    save();
    await vi.waitFor(() => expect(rows()).toEqual([row]));
    const undo = page.getByRole("button", { name: "Undo" });
    undo.focus();
    fireEvent.click(undo);
    await vi.waitFor(() => expect(rows()).toEqual([before]));
    expect(screen.queryByRole("alert")).toBeNull();
    // Its button has gone, so the focus goes to the line.
    expect(document.activeElement?.closest("li[data-line]")).not.toBeNull();
  });

  test("Jo sees what it was, and that it was for her, with no Undo on the line and nothing of the old words", async () => {
    const { sam, jo } = samAndJo();
    await pageBy(sam, "Party", [van]);
    await open(sam, "Party");
    openMenu();
    change("Words only", "Fetch it");
    change("Date", "");
    change("For", "");
    save();
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ words: "Fetch it" }));
    cleanup();
    await open(jo, "Party");
    expect(rows()).toEqual(["Fetch itwas for you · was Sat 9 Jan · added by Sam, today"]);
  });

  test("For removed from someone who has left: it says who, with no Undo on the line, as an Undo would be refused", async () => {
    const server = new Map<string, string>();
    const sam = fakeBackend({ signedInAs: "sam@example.com", withJo: true }, { getItem: (key) => server.get(key) ?? null, setItem: (key, value) => void server.set(key, value) });
    await pageBy(sam, "Party", [["Feed the cat", "tick", { todo: fakeJo }]]);
    // There's no leaving on the phone yet, so the server's record says so.
    const state = JSON.parse(server.get("drawer-fake") ?? "{}") as { home: { members: { personId: string; leftAt?: string }[] } };
    state.home.members = state.home.members.map((member) => (member.personId === fakeJo ? { ...member, leftAt: "2026-12-15T09:00:00.000Z" } : member));
    server.set("drawer-fake", JSON.stringify(state));
    await open(sam, "Party");
    openMenu();
    change("For", "");
    save();
    await vi.waitFor(() => expect(rows()).toEqual(["Feed the catwas for Jo"]));
  });
});

describe("Waiting on", () => {
  async function waiting() {
    at("2026-12-14");
    const { sam, jo } = samAndJo();
    await pageBy(sam, "Kitchen", [dan]);
    at("2026-12-16");
    const page = await open(sam, "Kitchen");
    fireEvent.click(page.getByRole("button", { name: /^Waiting on Dan/u }));
    return { sam, jo, page };
  }

  test("a tap offers I chased them: the row says when, and Sam's Undo is on it; Jo's is in the line's menu", async () => {
    const { sam, jo, page } = await waiting();
    expect(page.getByText("Still waiting?")).toBeDefined();
    fireEvent.click(page.getByRole("button", { name: "I chased them" }));
    expect(rows()).toEqual(["Waiting on Dan about the quotesince Mon · chased today · Not saved yetUndo"]);
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ chased: "2026-12-16" }));
    cleanup();
    const hers = await open(jo, "Kitchen");
    expect(rows()).toEqual(["Waiting on Dan about the quotesince Mon · chased today · added by Sam, Mon"]);
    fireEvent.click(hers.getByRole("button", { name: /^Waiting on Dan/u }));
    expect(hers.getByText(/^Chased by Sam, today/u)).toBeDefined();
    fireEvent.click(hers.getByRole("button", { name: "Undo that change" }));
    await vi.waitFor(() => expect(jo.stored().lines[0]?.chased).toBeUndefined());
  });

  test("Sam chases, then says Still waiting? No and undoes that: Jo can still undo his chase from the line's menu (household check, 16 Dec)", async () => {
    const { sam, jo, page } = await waiting();
    fireEvent.click(page.getByRole("button", { name: "I chased them" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ chased: "2026-12-16" }));
    fireEvent.click(await page.findByRole("button", { name: /^Waiting on Dan/u }));
    fireEvent.click(page.getByRole("button", { name: "Still waiting? No" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]?.ended).toBeDefined());
    // Its own row, below the chase's.
    fireEvent.click(toast().getAllByRole("button", { name: "Undo" }).at(-1) as HTMLElement);
    await vi.waitFor(() => expect(sam.stored().lines[0]?.ended).toBeUndefined());
    cleanup();
    const hers = await open(jo, "Kitchen");
    fireEvent.click(hers.getByRole("button", { name: /^Waiting on Dan/u }));
    expect(hers.getByText(/^Chased by Sam, today/u)).toBeDefined();
    fireEvent.click(hers.getByRole("button", { name: "Undo that change" }));
    await vi.waitFor(() => expect(jo.stored().lines[0]?.chased).toBeUndefined());
  });
});

describe("For you", () => {
  test("the Projects list says '2 for you': your open Ticks there, never Dates, never others'", async () => {
    const { sam, jo } = samAndJo();
    const { projectId, added } = await pageBy(jo, "Winter tyres", [
      ["Sort the bins", "tick", { todo: fakeSam }],
      ["Ring the garage", "tick", { todo: fakeSam }],
      ["Book the van", "tick", { todo: fakeJo }],
      ["Check the oil", "tick", { todo: fakeSam }],
      ["Ring Smiths", "tick"],
      dentist,
    ]);
    await pageBy(jo, "Gate", [["Measure the gap", "tick"]]);
    // One of Sam's is done: it doesn't count.
    expect(await sam.api.act({ type: "tickLine", id: freshId(), circleId: fakeHome.id, projectId, lineId: added[3]?.lineId as never })).toEqual({ outcome: "accepted" });
    showTab(sam);
    expect(await screen.findByRole("button", { name: "Winter tyres 2 for you" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Gate" })).toBeDefined();
    cleanup();
    showTab(jo);
    expect(await screen.findByRole("button", { name: "Winter tyres 1 for you" })).toBeDefined();
  });

  test("Sam types '@Jo' at the start or in the middle: on Jo's phone it's For you, and counted (R3)", async () => {
    const { sam, jo } = samAndJo();
    await pageBy(sam, "Winter tyres", []);
    await open(sam, "Winter tyres");
    fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
    for (const words of ["@Jo ring the garage", "Ask @Jo for the key"]) {
      fireEvent.change(screen.getByLabelText("Add a line"), { target: { value: words } });
      fireEvent.click(screen.getByRole("button", { name: "Add" }));
    }
    await vi.waitFor(() => expect(sam.stored().lines.map((line) => line.todo)).toEqual([fakeJo, fakeJo]));
    cleanup();
    showTab(jo);
    expect(await screen.findByRole("button", { name: "Winter tyres 2 for you" })).toBeDefined();
    cleanup();
    await open(jo, "Winter tyres");
    expect(rows().map((row) => row?.split(" · ")[0])).toEqual(["Jo ring the garageFor you", "Ask Jo for the keyFor you"]);
  });
});

describe("each new action with no signal", () => {
  const actions: [string, Seed, RegExp, (page: ReturnType<typeof within>) => void][] = [
    ["Change of date", dentist, /^Dentist/u, (page) => (fireEvent.change(page.getByLabelText("Date"), { target: { value: "2027-01-09" } }), fireEvent.click(page.getByRole("button", { name: "Save" })))],
    ["I chased them", dan, /^Waiting on/u, (page) => fireEvent.click(page.getByRole("button", { name: "I chased them" }))],
  ];

  test.each(actions)("%s: Not saved yet on the line, and Try again saves it once", async (_name, seed, line, act) => {
    const { sam } = samAndJo();
    await pageBy(sam, "Kitchen", [seed]);
    const page = await open(sam, "Kitchen");
    const sent = sam.api.act;
    let calls = 0;
    sam.api.act = (command) => (calls++, sent(command));
    fireEvent.click(page.getByRole("button", { name: line }));
    sam.failNext(1);
    act(page);
    expect(rows()[0]).toContain("Not saved yet");
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await vi.waitFor(() => expect(rows()[0]).not.toContain("Not saved yet"));
    expect(calls).toBe(2);
  });

  test.each(actions)("%s offline: Not saved yet with Try again; back online it's saved by itself, and so is a line added after it", async (_name, seed, line, act) => {
    const { sam } = samAndJo();
    await pageBy(sam, "Kitchen", [seed]);
    const page = await open(sam, "Kitchen");
    const stored = () => sam.stored().lines.map(({ chased, ended, date }) => ({ chased, ended, date }));
    const before = stored();
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    onTestFinished(() => online.mockRestore());
    fireEvent.click(page.getByRole("button", { name: line }));
    act(page);
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Not saved yet. Check your connection.Try again");
    fireEvent.click(page.getByRole("button", { name: "+ Add a line" }));
    fireEvent.change(screen.getByLabelText("Add a line"), { target: { value: "Ring Theo" } });
    fireEvent.click(page.getByRole("button", { name: "Add" }));
    expect(rows().filter((row) => row?.includes("Not saved yet"))).toHaveLength(2);

    online.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    await vi.waitFor(() => expect(sam.stored().lines.map((each) => each.words)).toContain("Ring Theo"));
    expect(stored()).not.toEqual(before);
    await vi.waitFor(() => expect(rows().filter((row) => row?.includes("Not saved yet"))).toEqual([]));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  // #28 (re-check 16 Dec, household check 17 Dec): "Chased." beside "Not saved yet" claimed it was done.
  const offlineToasts: Record<string, [string, string]> = {
    "Change of date": ["It'll save when you're back online.", "Saved."],
    "I chased them": ["Chased. It'll save when you're back online.", "Chased."],
  };
  test.each(actions)("%s offline: the toast says it'll save when you're back online, then once saved, what it did", async (name, seed, line, act) => {
    const { sam } = samAndJo();
    await pageBy(sam, "Kitchen", [seed]);
    const page = await open(sam, "Kitchen");
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    onTestFinished(() => online.mockRestore());
    fireEvent.click(page.getByRole("button", { name: line }));
    act(page);
    await screen.findByRole("alert");
    const [offline, saved] = offlineToasts[name] ?? [];
    expect(screen.getByRole("status").textContent).toBe(`${offline}Undo`);
    online.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    await vi.waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(screen.getByRole("status").textContent).toBe(`${saved}Undo`);
  });

  test("a tick and an added line offline say the same", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Kitchen", [["Ring the garage", "tick"]]);
    const page = await open(sam, "Kitchen");
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    onTestFinished(() => online.mockRestore());
    fireEvent.click(page.getByRole("button", { name: "Tick Ring the garage" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("status").textContent).toBe("Ticked. It'll save when you're back online.Undo");
    fireEvent.click(page.getByRole("button", { name: "+ Add a line" }));
    fireEvent.change(screen.getByLabelText("Add a line"), { target: { value: "Ring Theo" } });
    fireEvent.click(page.getByRole("button", { name: "Add" }));
    expect(screen.getByRole("status").textContent).toMatch(/^Added[^.]*\. It'll save when you're back online\.Undo$/u);
  });

  test.each(actions)("%s: a send that never answers leaves Not saved yet, and the server as it was", async (_name, seed, line, act) => {
    const { sam } = samAndJo();
    await pageBy(sam, "Kitchen", [seed]);
    const page = await open(sam, "Kitchen");
    const before = sam.stored().lines;
    sam.api.act = () => new Promise<never>(() => {});
    fireEvent.click(page.getByRole("button", { name: line }));
    act(page);
    expect(rows()[0]).toContain("Not saved yet");
    await new Promise((settle) => setTimeout(settle, 50));
    expect(rows()[0]).toContain("Not saved yet");
    expect(sam.stored().lines).toEqual(before);
  });
});
