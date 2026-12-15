// Test support only: an in-memory Backend for component tests and the end-to-end build (`vite build --mode e2e`).
// Commands and joins go through the real domain core, so the fake refuses exactly what drawer-api would.
import type { Backend } from "./backend";
import {
  circlesInvitedTo,
  decide,
  decideJoin,
  workingInviteTo,
  inviteWorks,
  nameKey,
  newId,
  serverTime,
  visibleIdeas,
  type Activity,
  type ActivityId,
  type Circle,
  type CircleId,
  type CircleSnapshot,
  type Idea,
  type IdeaFields,
  type Invite,
  type InviteHash,
  type Member,
  type PersonId,
} from "./domain";
import { inviteHashOf } from "./invites/invite-link";

export const fakeCode = "12345678";
export const fakeHome: Circle = { id: "01900000-0000-7000-8000-000000000001" as CircleId, name: "Home" };

/** As the table writes it: `after`'s fields are set, and Delete's id goes when `after` has none. */
function updated(idea: Idea, after: IdeaFields): Idea {
  const { deletedIn: _, ...rest } = idea;
  return { ...rest, ...after };
}

const freshId = <I extends PersonId | ActivityId>() => newId<I>(Date.now(), crypto.getRandomValues(new Uint8Array(10)));

export interface FakeBackend extends Backend {
  /** The next `calls` API calls fail as a dropped connection would; the commands among them aren't written. */
  failNext(calls: number): void;
  /** What the server holds now. */
  stored(): { ideas: readonly Idea[]; activity: readonly Activity[]; invites: readonly Invite[]; members: readonly Member[] };
}

/**
 * Sam is a Member of Home; Kit can sign in but has no Circle. Anyone else can sign in only once
 * invited, as with Cognito, where an invite creates their sign-in; joining then makes their Person.
 * The email signed in with stands for the one Cognito has verified: a guess until seen live, as is
 * every invite being found by its email (the server's EMAIL# lookup).
 */
export function fakeBackend(start: { signedInAs?: string; ideas?: Idea[]; activity?: Activity[] } = {}): FakeBackend {
  const people: Record<string, PersonId> = {
    "sam@example.com": "01900000-0000-7000-8000-000000000002" as PersonId,
    "kit@example.com": "01900000-0000-7000-8000-000000000003" as PersonId,
  };
  const canSignIn = new Set(Object.keys(people));
  const invites = new Map<InviteHash, Invite>();
  /** Membership items: who joined with which invite. */
  const joins: { person: PersonId; invite: InviteHash }[] = [];
  let signedInAs = start.signedInAs;
  let codeSentTo: string | undefined;
  let failures = 0;
  const home: CircleSnapshot & { ideas: Idea[]; activity: Activity[]; members: Member[] } = {
    circle: fakeHome,
    members: [{ circleId: fakeHome.id, personId: people["sam@example.com"] as PersonId, name: "Sam" }],
    ideas: [...(start.ideas ?? [])],
    projects: [],
    lines: [],
    activity: [...(start.activity ?? [])],
  };
  const dropped = () => {
    if (failures === 0) return false;
    failures--;
    return true;
  };
  const person = () => (signedInAs === undefined ? undefined : people[signedInAs]);
  const member = () => home.members.some((m) => m.personId === person());

  return {
    failNext: (calls) => (failures = calls),
    stored: () => structuredClone({ ideas: home.ideas, activity: home.activity, invites: [...invites.values()], members: home.members }),
    signIn: {
      isSignedIn: async () => signedInAs !== undefined,
      // Like Cognito with user-existence errors on (ENABLED): an unknown email "gets a code" that never works.
      sendCode: async (email) => {
        codeSentTo = email;
        return "codeSent";
      },
      confirmCode: async (code) => {
        if (code !== fakeCode || codeSentTo === undefined || !canSignIn.has(codeSentTo)) return "wrongCode";
        signedInAs = codeSentTo;
        return "signedIn";
      },
      signOut: async () => {
        signedInAs = undefined;
      },
    },
    api: {
      circles: async () => (dropped() ? { outcome: "failed" } : { outcome: "found", circles: member() ? [fakeHome] : [] }),
      invitedTo: async () => {
        if (dropped()) return { outcome: "failed" };
        const memberOf = home.members.some((m) => m.personId === person()) ? [fakeHome.id] : [];
        const invited = circlesInvitedTo([...invites.values()], signedInAs, memberOf, serverTime(Date.now()));
        return { outcome: "found", circles: invited.includes(fakeHome.id) ? [fakeHome] : [] };
      },
      ideas: async (circleId) => {
        if (dropped()) return { outcome: "failed" };
        const reader = person();
        if (reader === undefined || circleId !== fakeHome.id) return { outcome: "refused", reason: "notFound" };
        return structuredClone(visibleIdeas(reader, home));
      },
      act: async (command) => {
        if (dropped()) return { outcome: "failed" };
        const actor = person();
        if (actor === undefined) return { outcome: "refused", reason: "notFound" };
        const decision = decide(command, actor, home, serverTime(Date.now()));
        if (decision.outcome === "refused") return decision;
        // Already as asked (a tick on a done Tick): nothing to write, and nothing to Undo.
        if (decision.outcome === "unchanged") return decision;
        for (const change of decision.changes) {
          if (change.kind === "createIdea") home.ideas.push(change.idea);
          else if (change.kind === "createInvite") invites.set(change.invite.tokenHash, change.invite);
          else if (change.kind === "updateIdea") home.ideas = home.ideas.map((idea) => (idea.id === change.ideaId ? updated(idea, change.after) : idea));
          else throw new Error("The fake writes Projects from slice 2 PR 3");
        }
        if (decision.changes.length > 0) home.activity.push(decision.activity);
        // As drawer-api does: an accepted invite lets that email sign in.
        for (const change of decision.changes) if (change.kind === "createInvite") canSignIn.add(change.invite.email);
        return { outcome: "accepted" };
      },
      // As drawer-api's joinCircle does, in one step: the fake has no races to reload after.
      joinCircle: async (by, name) => {
        if (dropped()) return { outcome: "failed" };
        const now = serverTime(Date.now());
        const joiner = person();
        // As drawer-api reads it: by link, the invite and the Circle joined with it; by Circle, the email's own invites.
        let invite: Invite | undefined;
        let joinedWith: CircleId | undefined;
        if ("token" in by) {
          const tokenHash = await inviteHashOf(by.token);
          invite = invites.get(tokenHash);
          joinedWith = joins.some((join) => join.person === joiner && join.invite === tokenHash) ? fakeHome.id : undefined;
        } else {
          invite = workingInviteTo(by.circleId, [...invites.values()], signedInAs, now);
          joinedWith = joiner && by.circleId;
        }
        const works = inviteWorks(invite, signedInAs, now);
        const decision = decideJoin(
          name,
          {
            invite,
            email: signedInAs,
            person: joiner,
            joinedWith,
            member: works || joinedWith ? home.members.find((m) => m.personId === joiner) : undefined,
            nameTaken: works && home.members.some((m) => nameKey(m.name) === nameKey(name)),
          },
          now,
          { person: freshId(), activity: freshId() },
        );
        if (decision.outcome === "refused") return decision;
        if (decision.outcome === "joined" && signedInAs !== undefined) {
          const { joining } = decision;
          invites.delete(joining.invite.tokenHash);
          people[signedInAs] = joining.member.personId;
          home.members.push(joining.member);
          joins.push({ person: joining.member.personId, invite: joining.invite.tokenHash });
          home.activity.push(joining.activity);
        }
        return { outcome: "accepted" };
      },
    },
  };
}
