import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { ActAnswer } from "../backend";
import type { LineId, LineKind, ProjectId } from "../domain";
import { fakeHome } from "../fake-backend";
import { freshId as id } from "../fresh-id";
import { open, pageBy, samAndJo } from "./test-support";

afterEach(cleanup);

const shown = () => screen.getAllByRole("listitem").map((item) => item.textContent);

test("the lines in order, each kind as it was saved, and who added them said once per run, never for your own", async () => {
  const { sam, jo } = samAndJo();
  await pageBy(jo, "Winter tyres", [
    ["Tyres", "heading"],
    ["Ring Smiths Garage", "tick"],
    ["Locking wheel nut", "plain", { listItem: true }],
    ["Pressure 32 psi", "plain"],
  ]);
  const ours = (await open(sam, "Winter tyres")).getAllByRole("listitem");
  expect(ours.map((item) => item.textContent)).toEqual(["Tyres", "Ring Smiths Garageadded by Jo, today (3 lines)", "• Locking wheel nut", "Pressure 32 psi"]);
  expect(screen.getByRole("heading", { name: "Tyres" })).toBeDefined();
  cleanup();

  await pageBy(sam, "Gate", [["Measure the gap", "tick"]]);
  await open(sam, "Gate");
  expect(shown()).toEqual(["Measure the gap"]);
});

test("a tick is one tap, says who and when, and the toast's Undo takes it back", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Winter tyres", [["Ring Smiths Garage", "tick"]]);
  const page = await open(sam, "Winter tyres");

  fireEvent.click(page.getByRole("button", { name: "Tick Ring Smiths Garage" }));
  expect(page.getByRole("button", { name: "Untick Ring Smiths Garage" }).getAttribute("aria-pressed")).toBe("true");
  expect(shown()[0]).toBe("✓Ring Smiths Garagedone by you, today · Not saved yet");
  await vi.waitFor(() => expect(shown()[0]).toBe("✓Ring Smiths Garagedone by you, today"));
  expect(sam.stored().lines[0]?.done).toBeDefined();

  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));
  expect(page.getByRole("button", { name: "Tick Ring Smiths Garage" })).toBeDefined();
  await vi.waitFor(() => expect(sam.stored().lines[0]?.done).toBeUndefined());

  // Taking back is itself an action: Redo ticks it again (decisions 29 and 31).
  expect(screen.getByRole("status").textContent).toBe("Undone.Redo");
  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Redo" }));
  expect(page.getByRole("button", { name: "Untick Ring Smiths Garage" })).toBeDefined();
  await vi.waitFor(() => expect(sam.stored().lines[0]?.done).toBeDefined());
});

test("each line says Not saved yet until its own answer comes, not until the whole queue is done", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Packing", [["Passports", "tick"], ["Tickets", "tick"]]);
  const answers: (() => void)[] = [];
  const send = sam.api.act;
  sam.api.act = (command) => new Promise<void>((answer) => answers.push(answer)).then(() => send(command));
  const page = await open(sam, "Packing");

  fireEvent.click(page.getByRole("button", { name: "Tick Passports" }));
  fireEvent.click(page.getByRole("button", { name: "Tick Tickets" }));
  expect(shown()).toEqual(["✓Passportsdone by you, today · Not saved yet", "✓Ticketsdone by you, today · Not saved yet"]);
  await vi.waitFor(() => expect(answers).toHaveLength(1));
  answers[0]?.();

  await vi.waitFor(() => expect(shown()).toEqual(["✓Passportsdone by you, today", "✓Ticketsdone by you, today · Not saved yet"]));
  await vi.waitFor(() => expect(answers).toHaveLength(2));
  answers[1]?.();
  await vi.waitFor(() => expect(shown()).toEqual(["✓Passportsdone by you, today", "✓Ticketsdone by you, today"]));
});

test("five quick ticks go to the server one at a time, in order, and all save", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Packing", [1, 2, 3, 4, 5].map((n): [string, LineKind] => [`Item ${n}`, "tick"]));
  let inFlight = 0;
  const sent: string[] = [];
  const act = sam.api.act;
  sam.api.act = async (command): Promise<ActAnswer> => {
    expect(++inFlight).toBe(1);
    sent.push("lineId" in command ? command.lineId : command.type);
    await new Promise((settle) => setTimeout(settle, 5));
    inFlight--;
    return act(command);
  };
  const page = await open(sam, "Packing");

  for (const n of [1, 2, 3, 4, 5]) fireEvent.click(page.getByRole("button", { name: `Tick Item ${n}` }));

  await vi.waitFor(() => expect(sam.stored().lines.filter((line) => line.done)).toHaveLength(5));
  expect(sent).toEqual(sam.stored().lines.map((line) => line.id));
});

test("a tick Jo got to first: no toast, nothing to Undo, and a quiet note by the line says it was Jo", async () => {
  const { sam, jo } = samAndJo();
  const { projectId, added } = await pageBy(sam, "Winter tyres", [["Ring Smiths Garage", "tick"]]);
  const page = await open(sam, "Winter tyres");
  const lineId = added[0]?.lineId as LineId;
  await jo.api.act({ type: "tickLine", id: id(), circleId: fakeHome.id, projectId, lineId });

  fireEvent.click(page.getByRole("button", { name: "Tick Ring Smiths Garage" }));

  await vi.waitFor(() => expect(shown()[0]).toBe("✓Ring Smiths Garagedone by Jo, todayAlready done by Jo."));
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("Undo after Jo changed the line since: 'Jo has changed this since', and nothing of hers is overwritten", async () => {
  const { sam, jo } = samAndJo();
  const { projectId, added } = await pageBy(sam, "Winter tyres", [["Ring the garage", "tick"]]);
  const page = await open(sam, "Winter tyres");
  const lineId = added[0]?.lineId as LineId;
  fireEvent.click(page.getByRole("button", { name: "Tick Ring the garage" }));
  await vi.waitFor(() => expect(sam.stored().lines[0]?.done).toBeDefined());
  await jo.api.act({ type: "untickLine", id: id(), circleId: fakeHome.id, projectId, lineId });

  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));

  const refused = await screen.findByRole("alert");
  expect(refused.textContent).toBe("Jo has changed this since, so nothing was changed.");
  expect(page.getByRole("button", { name: "Tick Ring the garage" }).closest("li")?.contains(refused)).toBe(true);
  expect(jo.stored().activity.at(-1)?.verb).toBe("line.unticked");
  expect(page.getByRole("button", { name: "Tick Ring the garage" })).toBeDefined();
});

test("Undo refused when only Sam has changed it since, on his other phone, says so", async () => {
  const { sam } = samAndJo();
  const { added } = await pageBy(sam, "Winter tyres", [["Ring the garage", "tick"]]);
  const page = await open(sam, "Winter tyres");
  fireEvent.click(page.getByRole("button", { name: "Tick Ring the garage" }));
  await vi.waitFor(() => expect(sam.stored().lines[0]?.done).toBeDefined());
  // Sam's other phone unticks it, through the same server.
  await sam.api.act({ type: "untickLine", id: id(), circleId: fakeHome.id, projectId: sam.stored().projects[0]?.id as ProjectId, lineId: added[0]?.lineId as LineId });

  fireEvent.click(within(screen.getByRole("status")).getByRole("button", { name: "Undo" }));

  expect((await screen.findByRole("alert")).textContent).toBe("You've changed this since, on another device, so nothing was changed.");
});

test("a dropped line stays as a trace, with Bring back", async () => {
  const { sam, jo } = samAndJo();
  const { projectId, added } = await pageBy(jo, "Winter tyres", [["Ring the garage", "tick"]]);
  await jo.api.act({ type: "dropLine", id: id(), circleId: fakeHome.id, projectId, lineId: added[0]?.lineId as LineId });
  const page = await open(sam, "Winter tyres");
  expect(shown()).toEqual(["Ring the garage DroppedBring back"]);

  fireEvent.click(page.getByRole("button", { name: "Bring back" }));

  expect(page.getByRole("button", { name: "Tick Ring the garage" })).toBeDefined();
  await vi.waitFor(() => expect(sam.stored().lines[0]?.dropped).toBeUndefined());
});
