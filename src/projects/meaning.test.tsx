// Slice 3a on the phone (docs/rounds/slice-3-proposal.md): dates, Waiting on, For Jo and "2 for you". "Today" is
// Wed 16 Dec 2026 in London unless a test moves it.
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from "vitest";
import type { LineKind, PastedLine } from "../domain";
import { fakeHome, fakeJo, fakeSam, type FakeBackend } from "../fake-backend";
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

/** What the label under the box says, with its taps. */
const said = () => (screen.queryByRole("group", { name: "Saved as" }) ?? screen.getByRole("button", { name: /· make it/u })).textContent;
const rows = () => within(screen.getByRole("list", { name: "Lines" })).getAllByRole("listitem").filter((row) => !row.classList.contains("add-inline")).map((row) => row.textContent);
const typeLine = (words: string) => fireEvent.change(screen.getByLabelText("Add a line"), { target: { value: words } });
const toast = () => within(screen.getByRole("status"));
/** The date field in a dated line's menu. */
const dateField = "Date";

type Seed = [string, LineKind, Partial<Pick<PastedLine, "todo" | "date" | "dateText" | "waitOn">>?];
const dentist: Seed = ["Dentist 12 Jan", "date", { date: "2027-01-12" as never, dateText: "12 Jan" }];
const dan: Seed = ["Dan about the quote", "waitingOn", { waitOn: "Dan" }];

async function addingTo(backend: FakeBackend) {
  await pageBy(backend, "Winter tyres", []);
  await open(backend, "Winter tyres");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
}

describe("the label as it's typed reads dates, Waiting on and names (ADR 0005's table)", () => {
  test.each([
    ["Dentist 12 Jan", "Date · Tue 12 Jan · make it a Tick or Plain"],
    ["Dentist 12 Jan 3pm", "Date · Tue 12 Jan · make it a Tick or Plain"],
    ["-- Book a van for Sat 9 Jan", "Tick · Sat 9 Jan · make it Plain"],
    ["-- Paid deposit 12 Dec 2026", "Tick (12 Dec is past, kept as words) · make it Plain"],
    // With no year it's the next one coming, and the label says so before Add (Scott, 17 Dec, #35).
    ["-- Paid deposit 12 Dec", "Tick · Sun 12 Dec 2027 · make it Plain"],
    // A ":" at the end is always a Heading (Scott, 17 Dec, #34).
    ["Sat 9 Jan:", "Heading · make it Plain"],
    ["Dentist Wed 12 Jan", "Plain (12 Jan is a Tuesday, kept as words) · make it a Tick"],
    ["@Jo ring the garage", "Tick · For Jo · make it Plain"],
    ["Sam to sort the bins", "Tick · For you · make it Plain"],
    ["@Izzy ring the garage", "Plain · make it a Tick"],
    ["waiting on Dan about the quote", "Waiting on Dan · make it Plain or a Tick"],
    ["Did Jo say 18 Dec?", "Date · Fri 18 Dec. Asking to agree comes later · make it a plain Date, a Tick or Plain"],
  ])("%s: %s", async (typed, label) => {
    const { sam } = samAndJo();
    await addingTo(sam);
    typeLine(typed);
    expect(said()).toBe(label);
  });

  test("a January date typed in late December is next January's", async () => {
    at("2026-12-20");
    const { sam } = samAndJo();
    await addingTo(sam);
    typeLine("Dentist 12 Jan");
    expect(said()).toBe("Date · Tue 12 Jan · make it a Tick or Plain");
  });

  test("Add saves what the label shows: a Date's day and its words, a Waiting on's name, who a Tick is for", async () => {
    const { sam } = samAndJo();
    await addingTo(sam);
    for (const typed of ["Dentist 12 Jan", "waiting on Dan about the quote", "@Jo ring the garage"]) {
      typeLine(typed);
      fireEvent.click(screen.getByRole("button", { name: "Add" }));
    }
    expect(screen.getByRole("status").textContent).toBe("Added at the end: Tick · For Jo.Undo");
    await vi.waitFor(() => expect(sam.stored().lines).toHaveLength(3));
    const [date, waiting, forJo] = sam.stored().lines;
    expect(date).toMatchObject({ kind: "date", words: "Dentist 12 Jan", date: "2027-01-12", dateText: "12 Jan" });
    expect(waiting).toMatchObject({ kind: "waitingOn", words: "Dan about the quote", waitOn: "Dan", since: "2026-12-16" });
    expect(forJo).toMatchObject({ kind: "tick", todo: fakeJo });
  });

  test.each<[string, string, { kind: string; date?: string }]>([
    ["a Tick", "Tick · Tue 12 Jan · make it Plain", { kind: "tick", date: "2027-01-12" }],
    ["Plain", "Plain · make it a Tick", { kind: "plain" }],
  ])("a tap on a Date's label offers %s, and Add saves that", async (offer, label, saved) => {
    const { sam } = samAndJo();
    await addingTo(sam);
    typeLine("Dentist 12 Jan");
    fireEvent.click(screen.getByRole("button", { name: `make it ${offer}` }));
    expect(said()).toBe(label);
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject(saved));
    expect(sam.stored().lines[0]?.date === undefined).toBe(saved.date === undefined);
  });

  test("a paste reads each line as typing would, and each label's taps change that line before Add", async () => {
    const { sam } = samAndJo();
    await addingTo(sam);
    const pasted = "Dentist 12 Jan\nwaiting on the plumber\n@Jo ring the garage";
    fireEvent.paste(screen.getByLabelText("Add a line"), { clipboardData: { getData: () => pasted } });
    expect(within(screen.getByRole("list", { name: "Pasted lines" })).getAllByRole("listitem").map((line) => line.textContent)).toEqual([
      "Dentist 12 JanDate · Tue 12 Jan · make it a Tick or Plain",
      "Waiting on the plumberWaiting on the plumber · make it Plain or a Tick",
      "@Jo ring the garageTick · For Jo · make it Plain",
    ]);
    // A tap changes only that line, before Add, as typing does.
    fireEvent.click(screen.getAllByRole("button", { name: "make it a Tick" })[0] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: /^Tick · For Jo/u }));
    expect(within(screen.getByRole("list", { name: "Pasted lines" })).getAllByRole("listitem").map((line) => line.textContent)).toEqual([
      "Dentist 12 JanTick · Tue 12 Jan · make it Plain",
      "Waiting on the plumberWaiting on the plumber · make it Plain or a Tick",
      "@Jo ring the garagePlain · make it a Tick",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Add 3 lines" }));
    await vi.waitFor(() => expect(sam.stored().lines.map((line) => [line.kind, line.date, line.todo])).toEqual([["tick", "2027-01-12", undefined], ["waitingOn", undefined, undefined], ["plain", undefined, undefined]]));
  });

  test("the editor reads changed words the same way, and saves the new date with them", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Teeth", [dentist, dan]);
    const page = await open(sam, "Teeth");
    fireEvent.click(page.getByRole("button", { name: /^Waiting on Dan/u }));
    expect(screen.getByLabelText<HTMLInputElement>("Words").value).toBe("waiting on Dan about the quote");
    fireEvent.click(page.getByRole("button", { name: "Cancel" }));
    fireEvent.click(page.getByRole("button", { name: /^Tue 12 Jan ?Dentist/u }));
    fireEvent.change(screen.getByLabelText("Words"), { target: { value: "Dentist 14 Jan" } });
    expect(said()).toBe("Date · Thu 14 Jan · make it a Tick or Plain");
    fireEvent.click(page.getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ words: "Dentist 14 Jan", date: "2027-01-14", dateText: "14 Jan" }));
  });
});

describe("on the page", () => {
  test("a Date shows its day, a Tick its date and who it's for, a Waiting on is one quiet row", async () => {
    at("2026-12-14");
    const { sam, jo } = samAndJo();
    await pageBy(jo, "Winter tyres", [
      dentist,
      ["Book a van for Sat 9 Jan", "tick", { date: "2027-01-09" as never, dateText: "Sat 9 Jan" }],
      ["@Jo ring the garage", "tick", { todo: fakeJo }],
      ["Sam to sort the bins", "tick", { todo: fakeSam }],
      dan,
      ["Dentist 12 Jan 2028", "date", { date: "2028-01-12" as never, dateText: "12 Jan 2028" }],
    ]);
    at("2026-12-16");
    await open(sam, "Winter tyres");
    expect(rows()).toEqual([
      "Tue 12 Jan Dentistadded by Jo, Mon (6 lines)",
      // "for" before the date says something the day can't, so the date stays in the words.
      "Sat 9 Jan Book a van for Sat 9 Jan",
      "@Jo ring the garageFor Jo",
      "Sam to sort the binsFor you",
      "Waiting on Dan about the quotesince Mon",
      "Wed 12 Jan 2028 Dentist",
    ]);
  });

  // Scott, 17 Dec 2026 (#33): the day in bold, then the words without the date the app read; the words stay as typed.
  test("a dated row doesn't say its date twice; the menu shows the words whole, and Plain brings them back", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Van", [
      ["Book a van Sat 9 Jan", "tick", { date: "2027-01-09" as never, dateText: "Sat 9 Jan" }],
      ["Sat 9 Jan", "date", { date: "2027-01-09" as never, dateText: "Sat 9 Jan" }],
      ["Dentist on 12 Jan at 3pm, Oakfield", "date", { date: "2027-01-12" as never, dateText: "12 Jan" }],
    ]);
    const page = await open(sam, "Van");
    expect(rows().map((row) => row?.replace(/added by.*$/u, ""))).toEqual(["Sat 9 Jan Book a van", "Sat 9 Jan ", "Tue 12 Jan Dentist at 3pm, Oakfield"]);
    // The day is the bold part (.day).
    expect([...document.querySelectorAll(".line .day")].map((day) => day.textContent)).toEqual(["Sat 9 Jan ", "Sat 9 Jan ", "Tue 12 Jan "]);
    fireEvent.click(page.getByRole("button", { name: /Dentist at 3pm/u }));
    expect(page.getByLabelText<HTMLInputElement>("Words").value).toBe("Dentist on 12 Jan at 3pm, Oakfield");
    fireEvent.click(screen.getByRole("button", { name: "make it Plain" }));
    fireEvent.click(page.getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(sam.stored().lines[2]).toMatchObject({ kind: "plain", words: "Dentist on 12 Jan at 3pm, Oakfield" }));
    expect(sam.stored().lines[2]?.date).toBeUndefined();
    expect(rows()[2]).toMatch(/^Dentist on 12 Jan at 3pm, Oakfield/u);
  });

  // Consistency re-check, 17 Dec (P19): the menu opens on the line as saved; a Date made Plain stays Plain.
  test("a Date made Plain and saved opens its menu again as Plain, and Save changes nothing", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Zed", [["Zed check on Sun 10 Jan", "date", { date: "2027-01-10" as never, dateText: "Sun 10 Jan" }]]);
    let page = await open(sam, "Zed");
    fireEvent.click(page.getByRole("button", { name: /Zed check/u }));
    fireEvent.click(screen.getByRole("button", { name: "make it Plain" }));
    fireEvent.click(page.getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ kind: "plain", words: "Zed check on Sun 10 Jan" }));
    // Opened again later, as on the test site (a fresh page, nothing kept on the phone).
    cleanup();
    page = await open(sam, "Zed");
    fireEvent.click(page.getByRole("button", { name: /Zed check/u }));
    expect(said()).toBe("Plain · make it a Tick");
    const sent = vi.spyOn(sam.api, "act");
    fireEvent.click(page.getByRole("button", { name: "Save" }));
    expect(sent).not.toHaveBeenCalled();
    expect(sam.stored().lines[0]?.kind).toBe("plain");
  });

  test("a line saved under older rules opens as saved: a Plain with a now-readable date, a Date ending ':'", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Old", [
      ["Paid deposit 12 Dec", "plain"],
      ["Sat 9 Jan:", "date", { date: "2027-01-09" as never, dateText: "Sat 9 Jan" }],
    ]);
    const page = await open(sam, "Old");
    fireEvent.click(page.getByRole("button", { name: /Paid deposit/u }));
    expect(said()).toBe("Plain · make it a Tick");
    fireEvent.click(page.getByRole("button", { name: "Cancel" }));
    fireEvent.click(page.getByRole("button", { name: /^Sat 9 Jan/u }));
    expect(said()).toBe("Date · Sat 9 Jan · make it a Tick or Plain");
  });

  // Review 2, finding 1: a link's name is the words without the date, so with only the date it falls back to its site.
  test("a dated link whose words are only the date shows the day and a link named by its site", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Panto", [["Sat 9 Jan", "date", { date: "2027-01-09" as never, dateText: "Sat 9 Jan", url: "https://tickets.example/panto" }]]);
    const page = await open(sam, "Panto");
    expect(page.getByRole("link", { name: "tickets.example" })).toBeDefined();
    expect(rows()[0]).toMatch(/^Sat 9 Jan tickets\.example/u);
  });
});

describe("Change date", () => {
  async function changed() {
    const { sam, jo } = samAndJo();
    await pageBy(sam, "Teeth", [dentist]);
    const page = await open(sam, "Teeth");
    fireEvent.click(page.getByRole("button", { name: /^Tue 12 Jan ?Dentist/u }));
    fireEvent.change(page.getByLabelText(dateField), { target: { value: "2027-01-09" } });
    fireEvent.click(page.getByRole("button", { name: "Save" }));
    return { sam, jo, page };
  }

  test("changes the date in the words and on the line, says 'was', and Sam's own Undo is on the line", async () => {
    const { sam, page } = await changed();
    expect(rows()).toEqual(["Sat 9 Jan Dentistwas Tue 12 Jan · Not saved yetUndo"]);
    expect(toast().getByText("Changed the date to Sat 9 Jan.")).toBeDefined();
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ words: "Dentist 9 Jan", date: "2027-01-09", dateText: "9 Jan" }));
    fireEvent.click(page.getByRole("button", { name: "Undo" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ words: "Dentist 12 Jan", date: "2027-01-12", dateText: "12 Jan" }));
    expect(rows()).toEqual(["Tue 12 Jan Dentist"]);
  });

  // #89 (Scott, 17 Dec): a Redo moves the date again, so it says "was" and has the line's Undo, as the change did.
  test("after Undo then Redo, 'was' and the line's Undo are back", async () => {
    const { sam, page } = await changed();
    await vi.waitFor(() => expect(rows()).toEqual(["Sat 9 Jan Dentistwas Tue 12 JanUndo"]));
    fireEvent.click(page.getByRole("button", { name: "Undo" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ date: "2027-01-12" }));
    fireEvent.click(toast().getByRole("button", { name: "Redo" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ words: "Dentist 9 Jan", date: "2027-01-09" }));
    await vi.waitFor(() => expect(rows()).toEqual(["Sat 9 Jan Dentistwas Tue 12 JanUndo"]));
    fireEvent.click(page.getByRole("button", { name: "Undo" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ words: "Dentist 12 Jan", date: "2027-01-12" }));
    await vi.waitFor(() => expect(rows()).toEqual(["Tue 12 Jan Dentist"]));
  });

  // #25, #26, #27 (17 Dec): one Save keeps everything changed in the menu, and every new date says "was".
  async function menu() {
    const { sam } = samAndJo();
    await pageBy(sam, "Teeth", [dentist]);
    const page = await open(sam, "Teeth");
    fireEvent.click(page.getByRole("button", { name: /^Tue 12 Jan ?Dentist/u }));
    return { sam, page };
  }
  const pickDate = (page: ReturnType<typeof within>, date: string) => fireEvent.change(page.getByLabelText(dateField), { target: { value: date } });
  const save = (page: ReturnType<typeof within>) => fireEvent.click(page.getByRole("button", { name: "Save" }));

  test("a date picked then Save changes it, with 'was', as Change date did (#25)", async () => {
    const { sam, page } = await menu();
    pickDate(page, "2027-01-09");
    expect(page.getByLabelText<HTMLInputElement>("Words").value).toBe("Dentist 9 Jan");
    expect(said()).toBe("Date · Sat 9 Jan · make it a Tick or Plain");
    save(page);
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ words: "Dentist 9 Jan", date: "2027-01-09", dateText: "9 Jan" }));
    await vi.waitFor(() => expect(rows()).toEqual(["Sat 9 Jan Dentistwas Tue 12 JanUndo"]));
    expect(toast().getByText("Changed the date to Sat 9 Jan.")).toBeDefined();
  });

  test("new words and a picked date, either order, then Save keeps both, with 'was' (#26, #27)", async () => {
    const { sam, page } = await menu();
    fireEvent.change(page.getByLabelText("Words"), { target: { value: "Dentist check-up 12 Jan" } });
    pickDate(page, "2027-01-09");
    expect(page.getByLabelText<HTMLInputElement>("Words").value).toBe("Dentist check-up 9 Jan");
    save(page);
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ words: "Dentist check-up 9 Jan", date: "2027-01-09" }));
    await vi.waitFor(() => expect(rows()).toEqual(["Sat 9 Jan Dentist check-upwas Tue 12 JanUndo"]));
    fireEvent.click(page.getByRole("button", { name: "Undo" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ words: "Dentist 12 Jan", date: "2027-01-12" }));
  });

  test("a date typed over in the words then Save says 'was' too (#27), and the picker shows the typed date", async () => {
    const { sam, page } = await menu();
    fireEvent.change(page.getByLabelText("Words"), { target: { value: "Dentist check-up 11 Jan" } });
    expect(page.getByLabelText<HTMLInputElement>(dateField).value).toBe("2027-01-11");
    save(page);
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ words: "Dentist check-up 11 Jan", date: "2027-01-11" }));
    await vi.waitFor(() => expect(rows()).toEqual(["Mon 11 Jan Dentist check-upwas Tue 12 JanUndo"]));
  });

  // Review of #25-#28, finding 1: what Chrome fires as "15012028" is typed into the field, in the desk view.
  test("a year typed digit by digit writes only the dates the words can say", async () => {
    const { page } = await menu();
    for (const date of ["2027-01-01", "2027-01-15", "", "2027-01-15", "0002-01-15", "0020-01-15", "0202-01-15", "2028-01-15"]) pickDate(page, date);
    expect(page.getByLabelText<HTMLInputElement>("Words").value).toBe("Dentist 15 Jan 2028");
    expect(said()).toBe("Date · Sat 15 Jan 2028 · make it a Tick or Plain");
  });

  // Finding 2.
  test("a date the label can't use (a wrong weekday) is the one a pick replaces", async () => {
    const { page } = await menu();
    fireEvent.change(page.getByLabelText("Words"), { target: { value: "Dentist Wed 12 Jan" } });
    pickDate(page, "2027-01-13");
    expect(page.getByLabelText<HTMLInputElement>("Words").value).toBe("Dentist Wed 13 Jan");
    expect(said()).toBe("Date · Wed 13 Jan · make it a Tick or Plain");
  });

  // Finding 3: a yearly line saved last year, moved to this year's day, reads the same.
  test("the same day in another year is still saved, with its year written in (#35)", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Birthdays", [["Party 1 Dec", "date", { date: "2025-12-01" as never, dateText: "1 Dec" }]]);
    const page = await open(sam, "Birthdays");
    fireEvent.click(page.getByRole("button", { name: /Party/u }));
    pickDate(page, "2026-12-01");
    expect(page.getByLabelText<HTMLInputElement>("Words").value).toBe("Party 1 Dec 2026");
    save(page);
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ words: "Party 1 Dec 2026", date: "2026-12-01" }));
  });

  // Finding 5: the day picked is kept with the words, so a past one is still the date after a reload.
  test("a past day picked, then the phone reloads before Save: it's still the date, not words", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Birthdays", [["Party 1 Dec", "date", { date: "2026-12-01" as never, dateText: "1 Dec" }]]);
    let page = await open(sam, "Birthdays");
    fireEvent.click(page.getByRole("button", { name: /Party/u }));
    pickDate(page, "2026-12-05");
    expect(said()).toBe("Date · Sat 5 Dec · make it a Tick or Plain");
    cleanup();
    page = await open(sam, "Birthdays");
    expect((await page.findByLabelText<HTMLInputElement>("Words")).value).toBe("Party 5 Dec 2026");
    expect(said()).toBe("Date · Sat 5 Dec · make it a Tick or Plain");
    save(page);
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ kind: "date", words: "Party 5 Dec 2026", date: "2026-12-05" }));
  });

  test("the menu has one Save: no separate Change date button", async () => {
    const { page } = await menu();
    expect(page.queryByRole("button", { name: "Change date" })).toBeNull();
    expect(page.getAllByRole("button", { name: "Save" })).toHaveLength(1);
  });

  test("the same date again changes nothing, and the menu opens with the keyboard down", async () => {
    const { sam } = samAndJo();
    await pageBy(sam, "Teeth", [dentist]);
    const page = await open(sam, "Teeth");
    const sent = vi.spyOn(sam.api, "act");
    fireEvent.click(page.getByRole("button", { name: /^Tue 12 Jan ?Dentist/u }));
    expect(document.activeElement).not.toBe(page.getByLabelText("Words"));
    fireEvent.click(page.getByRole("button", { name: "Save" }));
    expect(sent).not.toHaveBeenCalled();
  });

  test("Jo changes the date while Sam has the menu open: Sam's change says so, and Jo's date stays", async () => {
    const { sam, jo } = samAndJo();
    const { projectId, added } = await pageBy(sam, "Teeth", [dentist]);
    const page = await open(sam, "Teeth");
    fireEvent.click(page.getByRole("button", { name: /^Tue 12 Jan ?Dentist/u }));
    const lineId = added[0]?.lineId;
    if (lineId) expect(await jo.api.act({ type: "changeDate", id: freshId(), circleId: fakeHome.id, projectId, lineId, from: "2027-01-12" as never, date: "2027-01-14" as never, dateText: "14 Jan" })).toEqual({ outcome: "accepted" });
    fireEvent.change(page.getByLabelText(dateField), { target: { value: "2027-01-09" } });
    fireEvent.click(page.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Jo has changed this since, so nothing was changed.")).toBeDefined();
    expect(sam.stored().lines[0]).toMatchObject({ words: "Dentist 14 Jan", date: "2027-01-14" });
    // Review of #25-#28, finding 4: the menu opens again with Sam's date in the words, not lost.
    expect(page.getByLabelText<HTMLInputElement>("Words").value).toBe("Dentist 9 Jan");
    expect(page.getByText("It's now: Dentist 14 Jan")).toBeDefined();
  });

  // Finding 4: one Save, one way, with or without signal.
  test("with no signal, a Save of new words closes the menu at once, as a date's does, and a second Save is never silent", async () => {
    const { sam, page } = await menu();
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    onTestFinished(() => online.mockRestore());
    fireEvent.change(page.getByLabelText("Words"), { target: { value: "Dentist check-up 12 Jan" } });
    save(page);
    expect(page.queryByLabelText("Words")).toBeNull();
    await screen.findByRole("alert");
    expect(toast().getByText("Saved: Date · Tue 12 Jan. It'll save when you're back online.")).toBeDefined();
    fireEvent.click(page.getByRole("button", { name: /Dentist check-up/u }));
    fireEvent.change(page.getByLabelText("Words"), { target: { value: "Dentist check-up 12 Jan, Oakfield" } });
    save(page);
    expect(page.queryByLabelText("Words")).toBeNull();
    expect(toast().getByText("Saved: Date · Tue 12 Jan. It'll save when you're back online.")).toBeDefined();
    online.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    await vi.waitFor(() => expect(sam.stored().lines[0]?.words).toBe("Dentist check-up 12 Jan, Oakfield"));
  });

  test("a Save still waiting for signal: leaving the page and coming back doesn't open its menu again", async () => {
    const { page } = await menu();
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    onTestFinished(() => online.mockRestore());
    fireEvent.change(page.getByLabelText("Words"), { target: { value: "Dentist check-up 12 Jan" } });
    save(page);
    await screen.findByRole("alert");
    fireEvent.click(page.getByRole("button", { name: "‹ Projects" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Teeth/u }));
    expect(await screen.findByRole("button", { name: /Dentist check-up/u })).toBeDefined();
    expect(screen.queryByLabelText("Words")).toBeNull();
  });

  test("Jo sees 'was' but no Undo on the line; the line's menu has it, for anyone", async () => {
    const { sam, jo } = await changed();
    await vi.waitFor(() => expect(sam.stored().lines[0]?.date).toBe("2027-01-09"));
    cleanup();
    const page = await open(jo, "Teeth");
    expect(rows()).toEqual(["Sat 9 Jan Dentistwas Tue 12 Jan · added by Sam, today"]);
    fireEvent.click(page.getByRole("button", { name: /^Sat 9 Jan ?Dentist/u }));
    expect(page.getByText(/^Date changed by Sam, today/u)).toBeDefined();
    fireEvent.click(page.getByRole("button", { name: "Undo that change" }));
    await vi.waitFor(() => expect(jo.stored().lines[0]).toMatchObject({ words: "Dentist 12 Jan", date: "2027-01-12" }));
  });

  test.each([
    ["2026-12-17", "Sat 9 Jan Dentistwas Tue 12 Jan"],
    ["2026-12-18", "Sat 9 Jan Dentist"],
  ])("'was' and the Undo on the line last until the end of the next day: on %s, %s", async (day, row) => {
    const { sam } = await changed();
    await vi.waitFor(() => expect(sam.stored().lines[0]?.date).toBe("2027-01-09"));
    cleanup();
    at(day);
    await open(sam, "Teeth");
    expect(rows()).toEqual([day === "2026-12-17" ? `${row}Undo` : row]);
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
    await vi.waitFor(() => expect(jo.stored().lines[0]?.["chased" as never]).toBeUndefined());
  });

  test("Sam chases, then says Still waiting? No and undoes that: Jo can still undo his chase from the line's menu (household check, 16 Dec)", async () => {
    const { sam, jo, page } = await waiting();
    fireEvent.click(page.getByRole("button", { name: "I chased them" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]).toMatchObject({ chased: "2026-12-16" }));
    fireEvent.click(await page.findByRole("button", { name: /^Waiting on Dan/u }));
    fireEvent.click(page.getByRole("button", { name: "Still waiting? No" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]?.ended).toBeDefined());
    fireEvent.click(toast().getByRole("button", { name: "Undo" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]?.ended).toBeUndefined());
    expect(sam.stored().activity.map((action) => action.verb).slice(-3)).toEqual(["line.chased", "line.waitEnded", "takenBack"]);
    cleanup();
    const hers = await open(jo, "Kitchen");
    fireEvent.click(hers.getByRole("button", { name: /^Waiting on Dan/u }));
    expect(hers.getByText(/^Chased by Sam, today/u)).toBeDefined();
    fireEvent.click(hers.getByRole("button", { name: "Undo that change" }));
    await vi.waitFor(() => expect(jo.stored().lines[0]?.chased).toBeUndefined());
  });

  test("Jo can bring back the Waiting on Sam ended: Bring back is on the row for anyone", async () => {
    const { sam, jo, page } = await waiting();
    fireEvent.click(page.getByRole("button", { name: "Still waiting? No" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]?.ended).toBeDefined());
    cleanup();
    const hers = await open(jo, "Kitchen");
    fireEvent.click(hers.getByRole("button", { name: "Bring back" }));
    await vi.waitFor(() => expect(jo.stored().lines[0]?.ended).toBeUndefined());
  });

  test("Still waiting? No leaves it struck through, 'No longer waiting on Dan', with Bring back", async () => {
    const { sam, page } = await waiting();
    fireEvent.click(page.getByRole("button", { name: "Still waiting? No" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]?.["ended" as never]).toBeDefined());
    await vi.waitFor(() => expect(rows()).toEqual(["No longer waiting on Dan about the quoteBring back"]));
    expect(page.getByText("No longer waiting on Dan about the quote").tagName).toBe("S");
    fireEvent.click(page.getByRole("button", { name: "Bring back" }));
    await vi.waitFor(() => expect(sam.stored().lines[0]?.["ended" as never]).toBeUndefined());
    await vi.waitFor(() => expect(rows()).toEqual(["Waiting on Dan about the quotesince Mon"]));
  });
});

describe("For you", () => {
  async function tyres() {
    const { sam, jo } = samAndJo();
    const { projectId, added } = await pageBy(jo, "Winter tyres", [
      ["Sam to sort the bins", "tick", { todo: fakeSam }],
      ["@Sam ring the garage", "tick", { todo: fakeSam }],
      ["@Jo book the van", "tick", { todo: fakeJo }],
      ["Sam to check the oil", "tick", { todo: fakeSam }],
      ["Ring Smiths", "tick"],
      dentist,
    ]);
    await pageBy(jo, "Gate", [["Measure the gap", "tick"]]);
    // One of Sam's is done: it doesn't count.
    const oil = added[3]?.lineId;
    if (oil) expect(await sam.api.act({ type: "tickLine", id: freshId(), circleId: fakeHome.id, projectId, lineId: oil })).toEqual({ outcome: "accepted" });
    return { sam, jo };
  }

  test("the Projects list says '2 for you': your open Ticks there, never Dates, never others'", async () => {
    const { sam, jo } = await tyres();
    showTab(sam);
    expect(await screen.findByRole("button", { name: "Winter tyres 2 for you" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Gate" })).toBeDefined();
    cleanup();
    showTab(jo);
    expect(await screen.findByRole("button", { name: "Winter tyres 1 for you" })).toBeDefined();
  });

  test("Sam types '@Jo …' and 'Jo to …': on Jo's phone they're For you, and counted (household check, 16 Dec)", async () => {
    const { sam, jo } = samAndJo();
    await addingTo(sam);
    for (const words of ["@Jo ring the garage", "Jo to ring the landlord"]) {
      typeLine(words);
      fireEvent.click(screen.getByRole("button", { name: "Add" }));
    }
    await vi.waitFor(() => expect(sam.stored().lines.map((line) => line.todo)).toEqual([fakeJo, fakeJo]));
    cleanup();
    showTab(jo);
    expect(await screen.findByRole("button", { name: "Winter tyres 2 for you" })).toBeDefined();
    cleanup();
    await open(jo, "Winter tyres");
    expect(rows().map((row) => row?.split(" · ")[0])).toEqual(["@Jo ring the garageFor you", "Jo to ring the landlordFor you"]);
  });
});

describe("each new action with no signal", () => {
  const actions: [string, Seed, RegExp, (page: ReturnType<typeof within>) => void][] = [
    ["Change date", dentist, /Dentist/u, (page) => (fireEvent.change(page.getByLabelText(dateField), { target: { value: "2027-01-09" } }), fireEvent.click(page.getByRole("button", { name: "Save" })))],
    ["I chased them", dan, /^Waiting on/u, (page) => fireEvent.click(page.getByRole("button", { name: "I chased them" }))],
    ["Still waiting? No", dan, /^Waiting on/u, (page) => fireEvent.click(page.getByRole("button", { name: "Still waiting? No" }))],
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
    fireEvent.click(page.getByRole("button", { name: line }));
    act(page);
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Not saved yet. Check your connection.Try again");
    fireEvent.click(page.getByRole("button", { name: "+ Add a line" }));
    typeLine("Ring Theo");
    fireEvent.click(page.getByRole("button", { name: "Add" }));
    expect(rows().filter((row) => row?.includes("Not saved yet"))).toHaveLength(2);

    online.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    await vi.waitFor(() => expect(sam.stored().lines.map((each) => each.words)).toContain("Ring Theo"));
    expect(stored()).not.toEqual(before);
    await vi.waitFor(() => expect(rows().filter((row) => row?.includes("Not saved yet"))).toEqual([]));
    expect(screen.queryByRole("alert")).toBeNull();
    online.mockRestore();
  });

  // #28 (re-check 16 Dec, household check 17 Dec): "Chased." beside "Not saved yet" claimed it was done.
  const offlineToasts: Record<string, string> = {
    "Change date": "Changed the date to Sat 9 Jan. It'll save when you're back online.",
    "I chased them": "Chased. It'll save when you're back online.",
    "Still waiting? No": "No longer waiting. It'll save when you're back online.",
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
    expect(screen.getByRole("status").textContent).toBe(`${offlineToasts[name]}Undo`);
    online.mockReturnValue(true);
    window.dispatchEvent(new Event("online"));
    await vi.waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(screen.getByRole("status").textContent).toBe(`${offlineToasts[name]?.replace(" It'll save when you're back online.", "")}Undo`);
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
    typeLine("Ring Theo");
    fireEvent.click(page.getByRole("button", { name: "Add" }));
    expect(screen.getByRole("status").textContent).toMatch(/^Added[^.]*: Plain\. It'll save when you're back online\.Undo$/u);
  });

  test.each(actions)("%s: a send that never answers leaves Not saved yet, and the server as it was", async (_name, seed, line, act) => {
    const { sam } = samAndJo();
    await pageBy(sam, "Kitchen", [seed]);
    const page = await open(sam, "Kitchen");
    const stored = () => sam.stored().lines;
    const before = stored();
    sam.api.act = () => new Promise<never>(() => {});
    fireEvent.click(page.getByRole("button", { name: line }));
    act(page);
    expect(rows()[0]).toContain("Not saved yet");
    await new Promise((settle) => setTimeout(settle, 50));
    expect(rows()[0]).toContain("Not saved yet");
    expect(stored()).toEqual(before);
  });
});
