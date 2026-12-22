// Test support only (imported by tests, so never in the build): Sam's and Jo's phones on one fake server, and
// pages made through the API.
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, vi } from "vitest";
import { positionBetween, type ActivityId, type Command, type IdeaId, type LineId, type LineKind, type PastedLine, type Position, type ProjectId } from "../domain";
import { fakeBackend, fakeHome, type FakeBackend } from "../fake-backend";
import { freshId } from "../fresh-id";
import { useState } from "react";
import { CircleTabs, type Tab } from "../CircleTabs";

/** Two phones on one server: Sam's on screen, and Jo's, acting through the API. */
export function samAndJo(): { sam: FakeBackend; jo: FakeBackend } {
  const server = new Map<string, string>();
  const storage = { getItem: (key: string) => server.get(key) ?? null, setItem: (key: string, value: string) => void server.set(key, value) };
  return { sam: fakeBackend({ signedInAs: "sam@example.com", withJo: true }, storage), jo: fakeBackend({ signedInAs: "jo@example.com", withJo: true }, storage) };
}

/** A page someone made through the API from an Idea, as every Project is, with its lines in order. Returns each line's id and add's id. */
export async function pageBy(backend: FakeBackend, title: string, lines: [string, LineKind, Partial<Pick<PastedLine, "listItem" | "url" | "todo" | "date" | "waitOn">>?][]) {
  const projectId = freshId<ProjectId>();
  const madeId = freshId<ActivityId>();
  const sent = async (command: Command) => expect(await backend.api.act(command)).toEqual({ outcome: "accepted" });
  const ideaId = freshId<IdeaId>();
  await sent({ type: "captureIdea", id: freshId<ActivityId>(), circleId: fakeHome.id, ideaId, text: title });
  await sent({ type: "makeProject", id: madeId, circleId: fakeHome.id, projectId, ideaId });
  let position: Position | undefined;
  const added: { lineId: LineId; addId: ActivityId }[] = [];
  for (const [words, kind, more] of lines) {
    position = positionBetween(position, undefined);
    const lineId = freshId<LineId>();
    const addId = freshId<ActivityId>();
    await sent({ type: "addLine", id: addId, circleId: fakeHome.id, projectId, lineId, words, kind, position, ...more });
    added.push({ lineId, addId });
  }
  return { projectId, madeId, added };
}

/** The Circle's tabs as the app shows them, opening on Projects. */
function Tabs({ backend, onUnsaved }: { backend: FakeBackend; onUnsaved: (tab: Tab, unsaved: boolean) => void }) {
  const [tab, setTab] = useState<Tab>("projects");
  return <CircleTabs api={backend.api} circleId={fakeHome.id} tab={tab} onTab={setTab} onUnsaved={onUnsaved} />;
}

export function showTab(backend: FakeBackend, onUnsaved: (tab: Tab, unsaved: boolean) => void = () => {}) {
  return render(<Tabs backend={backend} onUnsaved={onUnsaved} />);
}

export async function open(backend: FakeBackend, title: string) {
  showTab(backend);
  // A row's name is its title, then "2 for you" if it has any.
  fireEvent.click(await screen.findByRole("button", { name: (name) => name.replace(/ \d+ for you$/u, "") === title }));
  // The page, once read (an empty page has no list of lines).
  await screen.findByRole("heading", { name: title });
  await vi.waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
  return within(screen.getByRole("region", { name: title }));
}

/** Half a second on: a second press on the toast is a press of its own, not a double-click's second (notices.tsx). */
export const halfASecond = () => new Promise((resolve) => setTimeout(resolve, 510));
