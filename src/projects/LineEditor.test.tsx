// The line's menu edits a line in its own terms (line-model reset, #95): the text, words only, and that kind's
// fields; one Save, "Saved."; Drop; Close. Today is Wed 16 Dec 2026 in London.
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from "vitest";
import { fakeBackend, fakeHome, fakeJo, fakeSam, type FakeBackend } from "../fake-backend";
import { positionBetween, type ActivityId, type LineId, type LineKind, type LocalDate, type PastedLine, type ProjectId } from "../domain";
import { freshId as id } from "../fresh-id";
import { open, pageBy, samAndJo } from "./test-support";

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true, advanceTimeDelta: 1, now: new Date("2026-12-16T12:00:00Z") }));
afterEach(() => (cleanup(), vi.useRealTimers()));

const words = () => screen.getByLabelText<HTMLInputElement>("Words only");
const field = (name: string) => screen.getByLabelText<HTMLInputElement | HTMLSelectElement>(name);
const change = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));
const close = () => fireEvent.click(screen.getByRole("button", { name: "Close" }));
const toast = () => within(screen.getByRole("status"));
const stored = (backend: FakeBackend) => backend.stored().lines[0];
const rows = () => [...document.querySelectorAll("li[data-line]")].map((row) => row.textContent);

type Seed = [string, LineKind, Partial<Pick<PastedLine, "listItem" | "url" | "todo" | "date" | "waitOn">>?];

/** Sam's page with these lines, open; Jo (or Sam's other phone) can act on it through the API. */
async function samsPage(sam: FakeBackend, ...seeds: Seed[]) {
  const { projectId, added } = await pageBy(sam, "Winter tyres", seeds);
  const page = await open(sam, "Winter tyres");
  return { page, projectId: projectId as ProjectId, lineId: added[0]?.lineId as LineId };
}
const changeLine = (projectId: ProjectId, lineId: LineId, fields: { words: string; date?: LocalDate; waitOn?: string; lastChange?: ActivityId }) =>
  ({ type: "changeLine", id: id<ActivityId>(), circleId: fakeHome.id, projectId, lineId, ...fields }) as const;

describe("the text: words only, never read again (P19)", () => {
  test("a Tick opens with its text, no marker; Save says 'Saved.', and its Undo puts the old words back", async () => {
    const { sam } = samAndJo();
    const { page } = await samsPage(sam, ["Ring the garage", "tick"]);
    fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
    expect(words().value).toBe("Ring the garage");
    // Ready to type (ui check, 16 Dec).
    expect(document.activeElement).toBe(words());
    change("Words only", "Ring Smiths Garage");
    save();

    expect(await page.findByRole("button", { name: "Tick Ring Smiths Garage" })).toBeDefined();
    expect(screen.getByRole("status").textContent).toBe("Saved.Undo");
    fireEvent.click(toast().getByRole("button", { name: "Undo" }));
    await vi.waitFor(() => expect(stored(sam)?.words).toBe("Ring the garage"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("markers typed in the menu are just words: the kind and fields stay as they were, and nothing offers another kind", async () => {
    const { sam } = samAndJo();
    const { page } = await samsPage(sam, ["Ring the garage", "tick"]);
    fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
    expect(screen.queryByRole("button", { name: /Plain|Tick|Heading|List/u })).toBeNull();
    change("Words only", "- Ring @Jo 12 Jan:");
    save();
    await vi.waitFor(() => expect(stored(sam)).toMatchObject({ kind: "tick", words: "- Ring @Jo 12 Jan:" }));
    expect(stored(sam)?.todo).toBeUndefined();
    expect(stored(sam)?.date).toBeUndefined();
  });

  test("Save with nothing changed sends nothing", async () => {
    const { sam } = samAndJo();
    const { page } = await samsPage(sam, ["Ring the garage", "tick", { date: "2027-01-12" as LocalDate }]);
    const sent = vi.spyOn(sam.api, "act");
    fireEvent.click(page.getByRole("button", { name: /^Ring the garage/u }));
    save();
    expect(screen.queryByLabelText("Words only")).toBeNull();
    expect(sent).not.toHaveBeenCalled();
  });

  test("Close forgets what was typed: no kept words for the menu (Q4); the line opens as saved", async () => {
    const { sam } = samAndJo();
    const { page } = await samsPage(sam, ["Milk", "plain"]);
    fireEvent.click(page.getByRole("button", { name: "Milk" }));
    change("Words only", "Milk, semi-skimmed");
    close();
    expect(document.activeElement).toBe(page.getByRole("button", { name: "Milk" }));
    fireEvent.click(page.getByRole("button", { name: "Milk" }));
    expect(words().value).toBe("Milk");
    change("Words only", "Milk, semi-skimmed");
    cleanup();
    await open(sam, "Winter tyres");
    expect(screen.queryByLabelText("Words only")).toBeNull();
  });
});

describe("a kind's own fields, and only those", () => {
  test.each<[string, Seed, string[]]>([
    ["Plain", ["Pressure 32 psi", "plain"], ["Words only"]],
    ["a list item", ["milk", "plain", { listItem: true }], ["Words only"]],
    ["a Heading", ["Garages", "heading"], ["Words only"]],
    ["a Tick", ["Ring the garage", "tick"], ["Words only", "Date", "For"]],
    ["a Date", ["Dentist", "date", { date: "2027-01-12" as LocalDate }], ["Words only", "Date"]],
    ["a Waiting on", ["about the quote", "waitingOn", { waitOn: "Dan" }], ["Words only", "Waiting on"]],
    ["a link", ["Campsite", "plain", { url: "https://pitchup.com/sites/123" }], ["Link name, words only", "Link address"]],
  ])("%s: %j", async (_kind, seed, fields) => {
    const { sam } = samAndJo();
    await samsPage(sam, seed);
    fireEvent.click(document.querySelector("li[data-line] button.words, li[data-line] button[aria-label^='Change']") as HTMLElement);
    const menu = document.querySelector("form.line-editor") as HTMLElement;
    expect([...menu.querySelectorAll("label")].map((label) => label.textContent)).toEqual(fields);
  });

  test("a Tick's date: added, changed, then taken away, each with one Save; the row shows it after the text", async () => {
    const { sam } = samAndJo();
    const { page } = await samsPage(sam, ["Book a van", "tick"]);
    fireEvent.click(page.getByRole("button", { name: "Book a van" }));
    change("Date", "2027-01-09");
    save();
    await vi.waitFor(() => expect(stored(sam)).toMatchObject({ words: "Book a van", date: "2027-01-09" }));
    expect(rows()[0]).toMatch(/^Book a van · Sat 9 Jan/u);

    fireEvent.click(page.getByRole("button", { name: /^Book a van/u }));
    change("Date", "2027-01-10");
    save();
    await vi.waitFor(() => expect(stored(sam)?.date).toBe("2027-01-10"));
    expect(rows()[0]).toMatch(/^Book a van · Sun 10 Janwas Sat 9 Jan/u);

    fireEvent.click(page.getByRole("button", { name: /^Book a van/u }));
    fireEvent.click(screen.getByRole("button", { name: "No date" }));
    expect(field("Date").value).toBe("");
    save();
    await vi.waitFor(() => expect(rows()[0]).toBe("Book a vanwas Sun 10 JanUndo"));
    expect(stored(sam)?.date).toBeUndefined();
  });

  test("who a Tick is for: a Member picked, then no one", async () => {
    const { sam } = samAndJo();
    const { page } = await samsPage(sam, ["Ring the garage", "tick"]);
    fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
    expect([...(field("For") as HTMLSelectElement).options].map((option) => option.textContent)).toEqual(["No one", "You", "Jo"]);
    change("For", fakeJo);
    save();
    await vi.waitFor(() => expect(rows()[0]).toBe("Ring the garageFor JoUndo"));
    expect(stored(sam)?.todo).toBe(fakeJo);

    fireEvent.click(page.getByRole("button", { name: /^Ring the garage/u }));
    expect(field("For").value).toBe(fakeJo);
    change("For", "");
    save();
    await vi.waitFor(() => expect(rows()[0]).toBe("Ring the garagewas for JoUndo"));
    expect(stored(sam)?.todo).toBeUndefined();
  });

  test("a Tick still For Jo after she has left: the menu shows 'Jo (left)', and Sam's new words save with it still hers", async () => {
    const server = new Map<string, string>();
    const storage = { getItem: (key: string) => server.get(key) ?? null, setItem: (key: string, value: string) => void server.set(key, value) };
    const sam = fakeBackend({ signedInAs: "sam@example.com", withJo: true }, storage);
    await pageBy(sam, "Winter tyres", [["Feed the cat", "tick", { todo: fakeJo }]]);
    // Jo leaves Home: there's no leaving on the phone yet, so the server's record says so.
    const state = JSON.parse(server.get("drawer-fake") ?? "{}") as { home: { members: { personId: string; leftAt?: string }[] } };
    state.home.members = state.home.members.map((member) => (member.personId === fakeJo ? { ...member, leftAt: "2026-12-15T09:00:00.000Z" } : member));
    server.set("drawer-fake", JSON.stringify(state));
    const page = await open(sam, "Winter tyres");

    fireEvent.click(page.getByRole("button", { name: /^Feed the cat/u }));
    const options = [...(field("For") as HTMLSelectElement).options];
    expect(options.map((option) => option.textContent)).toEqual(["No one", "You", "Jo (left)"]);
    expect(field("For").value).toBe(fakeJo);
    change("Words only", "Feed the cat at six");
    save();
    await vi.waitFor(() => expect(stored(sam)).toMatchObject({ words: "Feed the cat at six", todo: fakeJo }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("a Date opens with the keyboard down, as it's tapped for its day, and its day can't be taken away", async () => {
    const { sam } = samAndJo();
    const { page } = await samsPage(sam, ["Dentist", "date", { date: "2027-01-12" as LocalDate }]);
    fireEvent.click(page.getByRole("button", { name: /^Dentist/u }));
    expect(document.activeElement).not.toBe(words());
    expect(screen.queryByRole("button", { name: "No date" })).toBeNull();
  });

  test.each<[string, Seed, string, string, string]>([
    ["Plain, its words taken away (Drop is how a line goes)", ["Pressure 32 psi", "plain"], "Words only", "  ", "Type some words, or Drop the line."],
    ["a Date, its day taken away", ["Dentist", "date", { date: "2027-01-12" as LocalDate }], "Date", "", "A Date needs its day."],
    ["a Tick, its date's year half typed", ["Book a van", "tick", { date: "2027-01-09" as LocalDate }], "Date", "0002-01-09", "Type the whole date, year and all."],
    ["a Waiting on, its name taken away", ["about the quote", "waitingOn", { waitOn: "Dan" }], "Waiting on", " ", "Say who it's waiting on."],
    ["a link, an address that isn't one", ["Campsite", "plain", { url: "https://pitchup.com/sites/123" }], "Link address", "northgatefarm", "Type the whole address, starting https://"],
  ])("%s: Save says why, in the menu, sends nothing, and keeps what was typed", async (_what, seed, name, value, message) => {
    const { sam } = samAndJo();
    await samsPage(sam, seed);
    const sent = vi.spyOn(sam.api, "act");
    fireEvent.click(document.querySelector("li[data-line] button.words, li[data-line] button[aria-label^='Change']") as HTMLElement);
    change(name, value);
    save();
    expect(screen.getByRole("alert").textContent).toBe(message);
    expect(sent).not.toHaveBeenCalled();
    expect(field(name).value).toBe(value);
  });

  test("a Waiting on's name is its own field; the text is what's left", async () => {
    const { sam } = samAndJo();
    const { page } = await samsPage(sam, ["about the quote", "waitingOn", { waitOn: "Dan" }]);
    fireEvent.click(page.getByRole("button", { name: /^Waiting on Dan/u }));
    expect(field("Waiting on").value).toBe("Dan");
    expect(words().value).toBe("about the quote");
    change("Waiting on", "Dan Smith");
    save();
    await vi.waitFor(() => expect(stored(sam)).toMatchObject({ waitOn: "Dan Smith", words: "about the quote" }));
    expect(rows()[0]).toMatch(/^Waiting on Dan Smith about the quote/u);
  });

  test("a link's name of only invisible characters is none: the row shows the link's title again", async () => {
    const { sam } = samAndJo();
    const { page } = await samsPage(sam, ["", "plain", { url: "https://www.eastwickfarm.example.com/camping" }]);
    fireEvent.click(await page.findByRole("button", { name: "Change Title of eastwickfarm.example.com" }));
    change("Link name, words only", "Campsite");
    save();
    fireEvent.click(await page.findByRole("button", { name: "Change Campsite" }));
    change("Link name, words only", "\u200b ");
    save();
    expect(await page.findByRole("link", { name: "Title of eastwickfarm.example.com" })).toBeDefined();
    await vi.waitFor(() => expect(stored(sam)?.words).toBe(""));
  });

  test("a link's name and address can both be changed; a new name keeps the address", async () => {
    const { sam } = samAndJo();
    const { page } = await samsPage(sam, ["", "plain", { url: "https://www.eastwickfarm.example.com/camping" }]);
    fireEvent.click(await page.findByRole("button", { name: "Change Title of eastwickfarm.example.com" }));
    // A bare link's name box is empty, and says what the row shows instead.
    expect(field("Link name, words only")).toMatchObject({ value: "", placeholder: "Title of eastwickfarm.example.com" });
    expect(field("Link address").value).toBe("https://www.eastwickfarm.example.com/camping");
    change("Link name, words only", "Eastwick Farm campsite");
    save();
    expect((await page.findByRole("link", { name: "Eastwick Farm campsite" })).getAttribute("href")).toBe("https://www.eastwickfarm.example.com/camping");

    fireEvent.click(page.getByRole("button", { name: "Change Eastwick Farm campsite" }));
    change("Link address", "https://northgatefarm.example.com");
    save();
    await vi.waitFor(() => expect(stored(sam)).toMatchObject({ words: "Eastwick Farm campsite", link: { url: "https://northgatefarm.example.com" } }));
  });
});

describe("Undo and Drop", () => {
  test("a lasting way back: the menu offers Undo of the line's last change, long after the toast, even Jo's", async () => {
    const { sam, jo } = samAndJo();
    const { projectId, added } = await pageBy(sam, "Winter tyres", [["Ring the garage", "tick"]]);
    await jo.api.act(changeLine(projectId, added[0]?.lineId as LineId, { words: "Ring the gargae" }));
    const page = await open(sam, "Winter tyres");
    fireEvent.click(page.getByRole("button", { name: "Ring the gargae" }));

    expect(screen.getByText(/^Changed by Jo, today/u)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Undo that change" }));
    expect(await page.findByRole("button", { name: "Ring the garage" })).toBeDefined();
    await vi.waitFor(() => expect(stored(sam)?.words).toBe("Ring the garage"));
    // Taking back is itself an action: Redo puts Jo's words back, and that can be undone again.
    expect(screen.getByRole("status").textContent).toBe("Undone.Redo");
    fireEvent.click(toast().getByRole("button", { name: "Redo" }));
    await vi.waitFor(() => expect(stored(sam)?.words).toBe("Ring the gargae"));
    expect(screen.getByRole("status").textContent).toBe("Redone.Undo");
  });

  // R4: the kind never changes, so whoever typed it wrong takes their Add back, with no trace; anyone else Drops it.
  test("Sam's own line, as added: the menu offers to undo adding it, which leaves no trace; Jo's menu doesn't", async () => {
    const { sam, jo } = samAndJo();
    const { page } = await samsPage(sam, ["Pressure 32 psi", "tick"], ["Spare wheel", "tick"]);
    fireEvent.click(page.getByRole("button", { name: "Pressure 32 psi" }));
    expect(screen.getByText(/^Added by you, today/u)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Undo adding it" }));
    await vi.waitFor(() => expect(rows()).toEqual(["Spare wheel"]));
    expect(screen.getByRole("status").textContent).toBe("Undone.Redo");
    await vi.waitFor(() => expect(sam.stored().lines[0]?.removedAt).toBeDefined());

    cleanup();
    const hers = await open(jo, "Winter tyres");
    fireEvent.click(hers.getByRole("button", { name: /^Spare wheel/u }));
    expect(screen.queryByRole("button", { name: "Undo adding it" })).toBeNull();
    expect(screen.getByRole("button", { name: "Drop" })).toBeDefined();
  });
});

test("Sam's own paste: each of its lines' menus offers to undo adding all of it, until anything happens to one of them", async () => {
  const { sam, jo } = samAndJo();
  const { projectId } = await pageBy(sam, "Winter tyres", []);
  const first = positionBetween(undefined, undefined);
  const lines = [
    { lineId: id<LineId>(), words: "Pressure 32 psi", kind: "tick" as const, position: first },
    { lineId: id<LineId>(), words: "Spare wheel", kind: "tick" as const, position: positionBetween(first, undefined) },
  ];
  expect(await sam.api.act({ type: "addLines", id: id(), circleId: fakeHome.id, projectId, lines })).toEqual({ outcome: "accepted" });
  const page = await open(sam, "Winter tyres");
  fireEvent.click(page.getByRole("button", { name: "Spare wheel" }));
  fireEvent.click(screen.getByRole("button", { name: "Undo adding these 2 lines" }));
  await vi.waitFor(() => expect(rows()).toEqual([]));
  expect(screen.getByRole("status").textContent).toBe("Undone.Redo");
  fireEvent.click(toast().getByRole("button", { name: "Redo" }));
  await vi.waitFor(() => expect(rows()).toEqual(["Pressure 32 psi", "Spare wheel"]));

  vi.setSystemTime(Date.now() + 60_000);
  await jo.api.act({ type: "tickLine", id: id(), circleId: fakeHome.id, projectId, lineId: lines[1]?.lineId as LineId });
  await jo.api.act({ type: "untickLine", id: id(), circleId: fakeHome.id, projectId, lineId: lines[1]?.lineId as LineId });
  cleanup();
  const again = await open(sam, "Winter tyres");
  fireEvent.click(again.getByRole("button", { name: "Pressure 32 psi" }));
  expect(screen.queryByRole("button", { name: /^Undo adding/u })).toBeNull();
});

describe("two people, one line", () => {
  test("Jo changes the words while Sam has the menu open: Sam's Save says so with Jo's words, and the menu opens again with what he typed; Save again uses it", async () => {
    const { sam, jo } = samAndJo();
    const { page, projectId, lineId } = await samsPage(sam, ["Ring the garage", "tick"]);
    fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
    await jo.api.act(changeLine(projectId, lineId, { words: "Ring the garage before 5" }));

    change("Words only", "Ring Smiths Garage");
    save();

    // Save closes the menu at once; refused, it opens again with his words, held in memory (R5).
    expect(screen.queryByLabelText("Words only")).toBeNull();
    await screen.findByLabelText("Words only");
    const refused = screen.getByRole("alert");
    // Jo's words are on screen before Sam saves again over them (Scott, 18 Dec, G).
    expect(refused.textContent).toBe('Jo has changed this to "Ring the garage before 5" since, so nothing was changed.');
    // Above Save, by the words, so it's on screen on a phone (household live check 4).
    expect(words().closest("form")?.contains(refused)).toBe(true);
    expect(refused.compareDocumentPosition(screen.getByRole("button", { name: "Save" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(words().value).toBe("Ring Smiths Garage");
    save();
    await vi.waitFor(() => expect(stored(sam)?.words).toBe("Ring Smiths Garage"));
  });

  test("Jo changes the date while Sam picks another: refused, Jo's date stays, and Sam's pick is still in the menu", async () => {
    const { sam, jo } = samAndJo();
    const { page, projectId, lineId } = await samsPage(sam, ["Dentist", "date", { date: "2027-01-12" as LocalDate }]);
    fireEvent.click(page.getByRole("button", { name: /^Dentist/u }));
    expect(await jo.api.act(changeLine(projectId, lineId, { words: "Dentist", date: "2027-01-14" as LocalDate }))).toEqual({ outcome: "accepted" });
    change("Date", "2027-01-09");
    save();
    // As the row now shows it: the words and the day.
    expect((await screen.findByRole("alert")).textContent).toBe('Jo has changed this to "Dentist · Thu 14 Jan" since, so nothing was changed.');
    expect(stored(sam)?.date).toBe("2027-01-14");
    expect(field("Date").value).toBe("2027-01-09");
  });

  test("Jo changes who a Waiting on is on: Sam's refused Save says what the row now shows", async () => {
    const { sam, jo } = samAndJo();
    const { page, projectId, lineId } = await samsPage(sam, ["about the quote", "waitingOn", { waitOn: "Dan" }]);
    fireEvent.click(page.getByRole("button", { name: /^Waiting on Dan/u }));
    expect(await jo.api.act(changeLine(projectId, lineId, { words: "about the quote", waitOn: "Dana" }))).toEqual({ outcome: "accepted" });
    change("Words only", "about the new quote");
    save();
    expect((await screen.findByRole("alert")).textContent).toBe('Jo has changed this to "Waiting on Dana about the quote" since, so nothing was changed.');
  });

  test("refused after Sam has left the page: coming back, the menu is open with what he typed", async () => {
    const { sam, jo } = samAndJo();
    const { page, projectId, lineId } = await samsPage(sam, ["Ring the garage", "tick"]);
    let answer = () => {};
    const send = sam.api.act;
    sam.api.act = (command) => (command.type === "changeLine" ? new Promise<void>((answered) => (answer = answered)).then(() => send(command)) : send(command));
    fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
    change("Words only", "Ring Smiths Garage");
    save();
    fireEvent.click(screen.getByRole("button", { name: "‹ Projects" }));
    await jo.api.act(changeLine(projectId, lineId, { words: "Ring the garage before 5" }));
    answer();
    await vi.waitFor(() => expect(screen.queryByText(/Not saved yet/u)).toBeNull());

    fireEvent.click(await screen.findByRole("button", { name: "Winter tyres" }));
    expect((await screen.findByLabelText<HTMLInputElement>("Words only")).value).toBe("Ring Smiths Garage");
  });

  test("Sam's own change on another phone, after Jo's he'd seen: Sam is told it was him", async () => {
    const { sam, jo } = samAndJo();
    const { projectId, added } = await pageBy(sam, "Winter tyres", [["Ring the garage", "tick"]]);
    const lineId = added[0]?.lineId as LineId;
    const josChange = id<ActivityId>();
    await jo.api.act({ ...changeLine(projectId, lineId, { words: "Ring the garage at 9" }), id: josChange });
    const page = await open(sam, "Winter tyres");
    fireEvent.click(page.getByRole("button", { name: "Ring the garage at 9" }));
    // Sam again, on his other phone.
    await sam.api.act(changeLine(projectId, lineId, { words: "Ring the garage at 10", lastChange: josChange }));

    change("Words only", "Ring Smiths Garage");
    save();

    expect((await screen.findByRole("alert")).textContent).toBe('You\'ve changed this to "Ring the garage at 10" since, on another device, so nothing was changed.');
    expect(words().value).toBe("Ring Smiths Garage");
  });

  test("a line Jo added and nobody changed: Sam's own change elsewhere is his, not Jo's (re-check 8, F1)", async () => {
    const { sam, jo } = samAndJo();
    const { projectId, added } = await pageBy(jo, "Race", [["lantern", "tick"]]);
    const lineId = added[0]?.lineId as LineId;
    await jo.api.act({ type: "tickLine", id: id(), circleId: fakeHome.id, projectId, lineId });
    const page = await open(sam, "Race");
    fireEvent.click(page.getByRole("button", { name: /^lantern/u }));
    change("Words only", "lantern A");
    await sam.api.act(changeLine(projectId, lineId, { words: "lantern B" }));
    save();
    expect((await screen.findByRole("alert")).textContent).toBe('You\'ve changed this to "lantern B" since, on another device, so nothing was changed.');
  });

  test("the menu stays as it opened while Jo changes the line; with nothing typed, Save sends nothing and the row shows Jo's change", async () => {
    const { sam, jo } = samAndJo();
    const { page, projectId, lineId } = await samsPage(sam, ["Ring the garage", "tick"]);
    fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
    await jo.api.act(changeLine(projectId, lineId, { words: "Ring the garage before 5" }));
    // Back to the app: the page is read again.
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    // Time for the page to be read again: the old menu took Jo's words in here.
    await act(() => new Promise((settle) => setTimeout(settle, 100)));
    expect(words().value).toBe("Ring the garage");
    const sent = vi.spyOn(sam.api, "act");
    save();
    expect(sent).not.toHaveBeenCalled();
    expect(await page.findByRole("button", { name: "Ring the garage before 5" })).toBeDefined();
  });

  test("Jo drops the line Sam has open: Sam's Save says it was dropped, and his words aren't lost", async () => {
    const { sam, jo } = samAndJo();
    const { page, projectId, lineId } = await samsPage(sam, ["Ring the garage", "tick"]);
    fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
    await jo.api.act({ type: "dropLine", id: id(), circleId: fakeHome.id, projectId, lineId });
    change("Words only", "Ring Smiths Garage");
    save();
    expect((await screen.findByRole("alert")).textContent).toBe("Jo has dropped this line since, so nothing was changed.");
    expect(words().value).toBe("Ring Smiths Garage");
  });

  test("Jo ticks the line while Sam changes its words: Sam's words land and Jo's tick stays", async () => {
    const { sam, jo } = samAndJo();
    const { page, projectId, lineId } = await samsPage(sam, ["Ring the garage", "tick"]);
    fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
    change("Words only", "Ring Smiths Garage");
    await jo.api.act({ type: "tickLine", id: id(), circleId: fakeHome.id, projectId, lineId });
    save();
    await vi.waitFor(() => expect(stored(sam)).toMatchObject({ words: "Ring Smiths Garage", kind: "tick", done: { by: fakeJo } }));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("with no signal", () => {
  test("Save closes the menu at once, the toast says it'll save when back online, and a second Save isn't silent", async () => {
    const { sam } = samAndJo();
    const { page } = await samsPage(sam, ["Ring the garage", "tick"]);
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    onTestFinished(() => online.mockRestore());
    fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
    change("Words only", "Ring Smiths");
    save();
    expect(screen.queryByLabelText("Words only")).toBeNull();
    await screen.findByRole("alert");
    expect(screen.getByRole("status").textContent).toBe("It'll save when you're back online.Undo");
    fireEvent.click(page.getByRole("button", { name: /^Ring Smiths/u }));
    change("Words only", "Ring Smiths Garage");
    save();
    expect(screen.getByRole("status").textContent).toBe("It'll save when you're back online.Undo");
    online.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    await vi.waitFor(() => expect(stored(sam)?.words).toBe("Ring Smiths Garage"));
    await vi.waitFor(() => expect(screen.getByRole("status").textContent).toBe("Saved.Undo"));
  });

  test("a Save still waiting for signal: leaving the page and coming back doesn't open its menu again", async () => {
    const { sam } = samAndJo();
    const { page } = await samsPage(sam, ["Ring the garage", "tick"]);
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    onTestFinished(() => online.mockRestore());
    fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
    change("Words only", "Ring Smiths");
    save();
    await screen.findByRole("alert");
    fireEvent.click(page.getByRole("button", { name: "‹ Projects" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Winter tyres/u }));
    expect(await screen.findByRole("button", { name: /^Ring Smiths/u })).toBeDefined();
    expect(screen.queryByLabelText("Words only")).toBeNull();
  });
});

describe("a Save refused because Jo dropped the line meanwhile keeps Sam's words", () => {
  const dropBy = (jo: FakeBackend, projectId: ProjectId, lineId: LineId) => jo.api.act({ type: "dropLine", id: id(), circleId: fakeHome.id, projectId, lineId });

  test("when the answer comes while Sam is on the Projects list: coming back opens the menu with his words", async () => {
    const { sam, jo } = samAndJo();
    const { page, projectId, lineId } = await samsPage(sam, ["Ring the garage", "tick"], ["Spare wheel", "tick"]);
    await dropBy(jo, projectId, lineId);
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    onTestFinished(() => online.mockRestore());
    fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
    change("Words only", "Ring Smiths Garage");
    save();
    await screen.findByRole("alert");
    fireEvent.click(page.getByRole("button", { name: "‹ Projects" }));
    online.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    await vi.waitFor(() => expect(sam.stored().lines[0]?.dropped).toBeDefined());
    fireEvent.click(await screen.findByRole("button", { name: /^Winter tyres/u }));

    await vi.waitFor(() => expect(words().value).toBe("Ring Smiths Garage"));
    expect(screen.getByRole("alert").textContent).toBe("Jo has dropped this line since, so nothing was changed.");
  });

  test("two lines saved offline, both dropped by Jo: each menu opens in turn with its own words", async () => {
    const { sam, jo } = samAndJo();
    const { page, projectId, added } = await pageAndIds(sam);
    for (const { lineId } of added) await dropBy(jo, projectId, lineId);
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    onTestFinished(() => online.mockRestore());
    fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
    change("Words only", "Ring Smiths Garage");
    save();
    fireEvent.click(page.getByRole("button", { name: "Spare wheel" }));
    change("Words only", "Spare wheel and jack");
    save();
    await screen.findByRole("alert");
    online.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));

    await vi.waitFor(() => expect(words().value).toBe("Ring Smiths Garage"));
    close();
    await vi.waitFor(() => expect(words().value).toBe("Spare wheel and jack"));
    close();
    expect(rows()).toEqual([]);
  });

  async function pageAndIds(sam: FakeBackend) {
    const { projectId, added } = await pageBy(sam, "Winter tyres", [["Ring the garage", "tick"], ["Spare wheel", "tick"]]);
    const page = await open(sam, "Winter tyres");
    return { page, projectId: projectId as ProjectId, added };
  }
});

test("Save and Close give the focus back to the line (ui test 2, N3)", async () => {
  const { sam } = samAndJo();
  const { page } = await samsPage(sam, ["Ring the garage", "tick"], ["Sort the bins", "tick", { todo: fakeSam }]);
  fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
  close();
  expect(document.activeElement).toBe(page.getByRole("button", { name: "Ring the garage" }));
  fireEvent.click(page.getByRole("button", { name: "Ring the garage" }));
  change("Words only", "Ring Smiths Garage");
  save();
  await vi.waitFor(() => expect(document.activeElement).toBe(page.getByRole("button", { name: "Ring Smiths Garage" })));
});

describe("the focus once a line's menu closes is never the page's (#99)", () => {
  const three: Seed[] = [["Milk", "plain"], ["about the quote", "waitingOn", { waitOn: "Dan" }], ["Venue", "plain", { url: "https://example.com/venue" }]];
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
  const focused = () => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent;

  test.each<[string, Seed]>([
    ["a link", ["Venue", "plain", { url: "https://example.com/venue" }]],
    ["a heading that's a link", ["Venue", "heading", { url: "https://example.com/venue" }]],
  ])("Close on %s: back on its Change", async (_what, seed) => {
    const { sam } = samAndJo();
    await samsPage(sam, seed);
    press("Change Venue");
    close();
    expect(focused()).toBe("Change Venue");
  });

  test.each<[string, string | RegExp, string, string | RegExp]>([
    ["Drop: the line that takes its place", "Milk", "Drop", /^Waiting on Dan/u],
    ["Still waiting? No: the line that takes its place", /^Waiting on Dan/u, "Still waiting? No", "Change Venue"],
    ["Drop of the last line: the one before it", "Change Venue", "Drop", /^Waiting on Dan/u],
    ["Undo adding it: the line that takes its place", "Milk", "Undo adding it", /^Waiting on Dan/u],
  ])("%s", async (_what, line, action, next) => {
    const { sam } = samAndJo();
    await samsPage(sam, ...three);
    press(line);
    press(action);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: next }));
    await vi.waitFor(() => expect(rows()).toHaveLength(2));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: next }));
  });

  test.each([["with the add box shut", false], ["with the add box open, whose box would bring up the keyboard", true]])("Drop of the page's only line, %s: the page's title", async (_what, adding) => {
    const { sam } = samAndJo();
    await samsPage(sam, ["Milk", "plain"]);
    if (adding) press("+ Add a line");
    press("Milk");
    press("Drop");
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Winter tyres" }));
  });

  describe("two Saves refused after being offline: Close on the first menu opens the second by itself", () => {
    async function secondMenu(second: Seed, opens: RegExp) {
      const { sam, jo } = samAndJo();
      const { projectId, added } = await pageBy(sam, "Winter tyres", [["Milk", "plain"], second]);
      await open(sam, "Winter tyres");
      const [text, , fields] = second;
      for (const [n, command] of [{ words: "Oat milk" }, { ...fields, words: `${text}, says Jo` }].entries()) expect(await jo.api.act(changeLine(projectId, added[n]?.lineId as LineId, command))).toEqual({ outcome: "accepted" });
      const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
      onTestFinished(() => online.mockRestore());
      for (const name of ["Milk", opens]) {
        press(name);
        change("Words only", "Sam's words");
        save();
      }
      await screen.findByRole("alert");
      online.mockReturnValue(true);
      window.dispatchEvent(new Event("online"));
      // Both answers are in, and the first menu is open.
      await vi.waitFor(() => expect(document.querySelector("li[data-line]:first-child form.line-editor")).not.toBeNull());
      await vi.waitFor(() => expect(rows()[1]).toContain("says Jo"));
      close();
      await vi.waitFor(() => expect(document.querySelector("li[data-line]:last-child form.line-editor")).not.toBeNull());
    }

    test("then Move on the second: the focus is on its Done, not back on the first line", async () => {
      await secondMenu(["Pegs", "plain"], /^Pegs/u);
      press("Move");
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Done" }));
    });

    test.each<[string, Seed, RegExp]>([
      ["a Waiting on", ["about the quote", "waitingOn", { waitOn: "Dan" }], /^Waiting on Dan/u],
      ["a Date", ["Dentist", "date", { date: "2027-01-12" as LocalDate }], /^Dentist/u],
    ])("%s: the focus is on the menu itself, in no box that would bring up the keyboard", async (_what, second, opens) => {
      await secondMenu(second, opens);
      expect(document.activeElement).toBe(document.querySelector("form.line-editor"));
    });
  });

  test("Close on a line Jo dropped meanwhile: the line that takes its place", async () => {
    const { sam, jo } = samAndJo();
    const { projectId, lineId } = await samsPage(sam, ...three);
    press("Milk");
    expect(await jo.api.act({ type: "dropLine", id: id<ActivityId>(), circleId: fakeHome.id, projectId, lineId })).toEqual({ outcome: "accepted" });
    // Sam comes back to the app, and the page is read again: his open menu keeps the line there till it's closed.
    const read = vi.spyOn(sam.api, "project");
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(() => expect(read).toHaveBeenCalled());
    await act(() => read.mock.results[0]?.value as Promise<unknown>);
    expect(rows()).toHaveLength(3);
    close();
    expect(rows()).toHaveLength(2);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /^Waiting on Dan/u }));
  });
});
