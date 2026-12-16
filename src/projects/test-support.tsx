// Test support only (imported by tests, so never in the build): Sam's and Jo's phones on one fake server.
import { render } from "@testing-library/react";
import { fakeBackend, fakeHome, type FakeBackend } from "../fake-backend";
import { ProjectsTab } from "./ProjectsTab";

/** Two phones on one server: Sam's on screen, and Jo's, acting through the API. */
export function samAndJo(): { sam: FakeBackend; jo: FakeBackend } {
  const server = new Map<string, string>();
  const storage = { getItem: (key: string) => server.get(key) ?? null, setItem: (key: string, value: string) => void server.set(key, value) };
  return { sam: fakeBackend({ signedInAs: "sam@example.com", withJo: true }, storage), jo: fakeBackend({ signedInAs: "jo@example.com", withJo: true }, storage) };
}

export function showTab(backend: FakeBackend) {
  return render(<ProjectsTab api={backend.api} circleId={fakeHome.id} onUnsaved={() => {}} />);
}
