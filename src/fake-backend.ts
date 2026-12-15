// Test support only: an in-memory Backend for component tests and the end-to-end build (`vite build --mode e2e`).
// Commands go through the real domain core, so the fake refuses exactly what drawer-api would.
import type { Backend } from "./backend";
import {
  decide,
  serverTime,
  visibleIdeas,
  type Activity,
  type Circle,
  type CircleId,
  type CircleSnapshot,
  type Idea,
  type IdeaFields,
  type PersonId,
} from "./domain";

export const fakeCode = "12345678";
export const fakeHome: Circle = { id: "01900000-0000-7000-8000-000000000001" as CircleId, name: "Home" };

/** Sam is a Member of Home; Kit can sign in but has no Circle. Any other email has no account. */
const people: Record<string, PersonId> = {
  "sam@example.com": "01900000-0000-7000-8000-000000000002" as PersonId,
  "kit@example.com": "01900000-0000-7000-8000-000000000003" as PersonId,
};

/** As the table writes it: `after`'s fields are set, and Delete's id goes when `after` has none. */
function updated(idea: Idea, after: IdeaFields): Idea {
  const { deletedIn: _, ...rest } = idea;
  return { ...rest, ...after };
}

export interface FakeBackend extends Backend {
  /** The next `calls` API calls fail as a dropped connection would; the commands among them aren't written. */
  failNext(calls: number): void;
  /** What the server holds now. */
  stored(): { ideas: readonly Idea[]; activity: readonly Activity[] };
}

export function fakeBackend(start: { signedInAs?: string; ideas?: Idea[]; activity?: Activity[] } = {}): FakeBackend {
  let signedIn = start.signedInAs === undefined ? undefined : people[start.signedInAs];
  let codeSentTo: string | undefined;
  let failures = 0;
  const home: CircleSnapshot & { ideas: Idea[]; activity: Activity[] } = {
    circle: fakeHome,
    members: [{ circleId: fakeHome.id, personId: people["sam@example.com"] as PersonId, name: "Sam" }],
    ideas: [...(start.ideas ?? [])],
    activity: [...(start.activity ?? [])],
  };
  const dropped = () => {
    if (failures === 0) return false;
    failures--;
    return true;
  };
  const member = () => home.members.some((m) => m.personId === signedIn);

  return {
    failNext: (calls) => (failures = calls),
    stored: () => structuredClone({ ideas: home.ideas, activity: home.activity }),
    signIn: {
      isSignedIn: async () => signedIn !== undefined,
      // Like Cognito with user-existence errors on (ENABLED): an unknown email "gets a code" that never works.
      sendCode: async (email) => {
        codeSentTo = email;
        return "codeSent";
      },
      confirmCode: async (code) => {
        const person = codeSentTo === undefined ? undefined : people[codeSentTo];
        if (code !== fakeCode || person === undefined) return "wrongCode";
        signedIn = person;
        return "signedIn";
      },
      signOut: async () => {
        signedIn = undefined;
      },
    },
    api: {
      circles: async () => (dropped() ? { outcome: "failed" } : { outcome: "found", circles: member() ? [fakeHome] : [] }),
      ideas: async (circleId) => {
        if (dropped()) return { outcome: "failed" };
        if (signedIn === undefined || circleId !== fakeHome.id) return { outcome: "refused", reason: "notFound" };
        return structuredClone(visibleIdeas(signedIn, home));
      },
      act: async (command) => {
        if (dropped()) return { outcome: "failed" };
        if (signedIn === undefined) return { outcome: "refused", reason: "notFound" };
        const decision = decide(command, signedIn, home, serverTime(Date.now()));
        if (decision.outcome === "refused") return decision;
        for (const change of decision.changes) {
          if (change.kind === "createIdea") home.ideas.push(change.idea);
          else if (change.kind === "updateIdea") home.ideas = home.ideas.map((idea) => (idea.id === change.ideaId ? updated(idea, change.after) : idea));
        }
        if (decision.changes.length > 0) home.activity.push(decision.activity);
        return { outcome: "accepted" };
      },
    },
  };
}
