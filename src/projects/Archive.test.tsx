import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { fakeHome } from "../fake-backend";
import { freshId } from "../fresh-id";
import { open, pageBy, samAndJo, showTab } from "./test-support";

afterEach(cleanup);

const listed = () => within(screen.getByRole("list", { name: "Projects" })).getAllByRole("listitem").map((row) => row.textContent);
const toastButton = (name: string) => within(screen.getByRole("status")).getByRole("button", { name });

test("Archive, from the page: back to the list without it, in a quiet Archived row that says who; Undo puts it back", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Gate", []);
  await pageBy(sam, "Winter tyres", [["Ring Smiths Garage", "tick"]]);
  await open(sam, "Winter tyres");

  fireEvent.click(screen.getByRole("button", { name: "Archive" }));

  expect(screen.getByRole("status").textContent).toBe("Archived Winter tyres.Undo");
  expect(listed()).toEqual(["Gate"]);
  fireEvent.click(screen.getByRole("button", { name: "Archived (1)" }));
  expect(within(screen.getByRole("list", { name: "Archived projects" })).getByRole("listitem").textContent).toBe("Winter tyresarchived by you, todayBring back");
  await vi.waitFor(() => expect(sam.stored().projects.find((project) => project.title === "Winter tyres")?.archived).toBeDefined());

  fireEvent.click(toastButton("Undo"));
  expect(listed()).toEqual(["Winter tyres", "Gate"]);
  expect(screen.queryByRole("button", { name: /Archived/ })).toBeNull();
  await vi.waitFor(() => expect(sam.stored().projects.find((project) => project.title === "Winter tyres")?.archived).toBeUndefined());
});

test("Bring back on the Archived row, as Ideas have it, with Undo (ui test 4, #8)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Gate", []);
  await open(sam, "Gate");
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  await vi.waitFor(() => expect(sam.stored().projects[0]?.archived).toBeDefined());
  fireEvent.click(screen.getByRole("button", { name: "Archived (1)" }));

  fireEvent.click(within(screen.getByRole("list", { name: "Archived projects" })).getByRole("button", { name: "Bring back Gate" }));
  expect(screen.getByRole("status").textContent).toBe("Brought back Gate.Undo");
  expect(listed()).toEqual(["Gate"]);
  await vi.waitFor(() => expect(sam.stored().projects[0]?.archived).toBeUndefined());
  fireEvent.click(toastButton("Undo"));
  await vi.waitFor(() => expect(sam.stored().projects[0]?.archived).toBeDefined());
});

test("an archived page is read-only: its lines and who did what, and one button, Bring back; nothing is lost", async () => {
  const { sam, jo } = samAndJo();
  const { projectId, added } = await pageBy(jo, "Winter tyres", [
    ["Tyres", "heading"],
    ["Ring Smiths Garage", "tick"],
  ]);
  const line = added[1];
  await jo.api.act({ type: "tickLine", id: freshId(), circleId: fakeHome.id, projectId, lineId: line?.lineId as never });
  await jo.api.act({ type: "archiveProject", id: freshId(), circleId: fakeHome.id, projectId });
  showTab(sam);
  fireEvent.click(await screen.findByRole("button", { name: "Archived (1)" }));
  expect(screen.getByText("archived by Jo, today")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: /^Winter tyres/ }));
  const page = within(await screen.findByRole("list", { name: "Lines" }));

  expect(page.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Tyres", "✓Ring Smiths Garagedone by Jo, today · added by Jo, today"]);
  expect(screen.getByText("Archived by Jo, today. Bring it back to change it.")).toBeDefined();
  const region = within(screen.getByRole("region", { name: "Winter tyres" }));
  expect(region.getAllByRole("button").map((button) => button.textContent)).toEqual(["‹ Projects", "Bring back"]);

  fireEvent.click(region.getByRole("button", { name: "Bring back" }));
  expect(await screen.findByRole("button", { name: "+ Add a line" })).toBeDefined();
  expect(screen.getByRole("status").textContent).toBe("Brought back Winter tyres.Undo");
  await vi.waitFor(() => expect(sam.stored().projects[0]?.archived).toBeUndefined());
});

test("Jo archives while Sam has the page open: Sam's tick says so, and the page turns read-only", async () => {
  const { sam, jo } = samAndJo();
  const { projectId } = await pageBy(sam, "Winter tyres", [["Ring Smiths Garage", "tick"]]);
  const page = await open(sam, "Winter tyres");
  await jo.api.act({ type: "archiveProject", id: freshId(), circleId: fakeHome.id, projectId });

  fireEvent.click(page.getByRole("button", { name: "Tick Ring Smiths Garage" }));

  expect(await screen.findByText("Jo archived this project, so nothing was changed.")).toBeDefined();
  expect(screen.getByText("Archived by Jo, today. Bring it back to change it.")).toBeDefined();
  expect(screen.queryByRole("button", { name: /Tick Ring Smiths Garage/ })).toBeNull();
  expect(sam.stored().lines[0]?.done).toBeUndefined();
});

test("Archive with words typed and not added asks first, as leaving does (review nit)", async () => {
  const { sam } = samAndJo();
  await pageBy(sam, "Winter tyres", []);
  await open(sam, "Winter tyres");
  fireEvent.click(screen.getByRole("button", { name: "+ Add a line" }));
  fireEvent.change(screen.getByLabelText("Add a line"), { target: { value: "Ring Smiths Garage" } });
  const asked = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);

  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  expect(asked).toHaveBeenCalledWith("The words you've typed aren't added yet, and archiving loses them. Archive anyway?");
  expect(screen.getByLabelText<HTMLInputElement>("Add a line").value).toBe("Ring Smiths Garage");
  expect(screen.queryByRole("status")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  expect(screen.getByRole("status").textContent).toBe("Archived Winter tyres.Undo");
  asked.mockRestore();
});

test("both bring back the same Project at once: the second is told it's back already, not that it changed (household check 7)", async () => {
  const { sam, jo } = samAndJo();
  const { projectId } = await pageBy(sam, "Gate", []);
  await sam.api.act({ type: "archiveProject", id: freshId(), circleId: fakeHome.id, projectId });
  showTab(sam);
  fireEvent.click(await screen.findByRole("button", { name: "Archived (1)" }));
  await jo.api.act({ type: "bringBackProject", id: freshId(), circleId: fakeHome.id, projectId });

  fireEvent.click(screen.getByRole("button", { name: "Bring back Gate" }));

  expect(await screen.findByText("Jo brought this back already.")).toBeDefined();
  expect(screen.queryByText(/changed this since/u)).toBeNull();
  expect(listed()).toEqual(["Gate"]);
});

test("both archive the same Project at once: the second is told it's archived already", async () => {
  const { sam, jo } = samAndJo();
  const { projectId } = await pageBy(sam, "Gate", []);
  await open(sam, "Gate");
  await jo.api.act({ type: "archiveProject", id: freshId(), circleId: fakeHome.id, projectId });

  fireEvent.click(screen.getByRole("button", { name: "Archive" }));

  expect(await screen.findByText("Jo archived this already.")).toBeDefined();
});
