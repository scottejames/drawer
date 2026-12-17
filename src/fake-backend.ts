// Test support only: an in-memory Backend for component tests and the end-to-end build (`vite build --mode e2e`).
// Commands and joins go through the real domain core, so the fake refuses exactly what drawer-api would.
import type { Backend, JoinBy } from "./backend";
import {
  applyAccepted,
  applyAside,
  circlesInvitedTo,
  decide,
  decideJoin,
  workingInviteTo,
  inviteWorks,
  joinStep,
  nameKey,
  needsTitle,
  projectPage,
  siteName,
  serverTime,
  visibleIdeas,
  visibleProjects,
  type Activity,
  type Circle,
  type CircleId,
  type CircleSnapshot,
  type Idea,
  type Invite,
  type InviteHash,
  type Line,
  type Member,
  type PersonId,
  type Project,
  type ServerTime,
} from "./domain";
import { freshId } from "./fresh-id";
import { inviteHashOf } from "./invites/invite-link";

export const fakeCode = "12345678";
export const fakeHome: Circle = { id: "01900000-0000-7000-8000-000000000001" as CircleId, name: "Home", timeZone: "Europe/London" };
export const fakeSam = "01900000-0000-7000-8000-000000000002" as PersonId;
/** Jo is in Home only when a test starts her there (`withJo`). */
export const fakeJo = "01900000-0000-7000-8000-000000000004" as PersonId;


export interface FakeBackend extends Backend {
  /** The next `calls` API calls fail as a dropped connection would; the commands among them aren't written. */
  failNext(calls: number): void;
  /** What the server holds now. */
  stored(): Pick<CircleSnapshot, "ideas" | "activity" | "members" | "projects" | "lines" | "asides"> & { invites: readonly Invite[] };
}

/** What the "server" holds: kept in `storage` when given, so two pages of one browser are two phones on one server. */
interface ServerState {
  people: Record<string, PersonId>;
  canSignIn: string[];
  invites: Invite[];
  /** Membership items: who joined with which invite. */
  joins: { person: PersonId; invite: InviteHash }[];
  home: CircleSnapshot;
}

/**
 * Sam is a Member of Home (Jo too, with `withJo`); Kit can sign in but has no Circle. Anyone else can sign in
 * only once invited, as with Cognito, where an invite creates their sign-in; joining then makes their Person.
 * The email signed in with stands for the one Cognito has verified: a guess until seen live, as is every
 * invite being found by its email (the server's EMAIL# lookup).
 */
export function fakeBackend(
  start: { signedInAs?: string; withJo?: boolean; ideas?: Idea[]; activity?: Activity[]; projects?: Project[]; lines?: Line[] } = {},
  storage?: Pick<Storage, "getItem" | "setItem">,
): FakeBackend {
  const sam: Member = { circleId: fakeHome.id, personId: fakeSam, name: "Sam" };
  const jo: Member = { circleId: fakeHome.id, personId: fakeJo, name: "Jo" };
  const people: Record<string, PersonId> = {
    "sam@example.com": fakeSam,
    "kit@example.com": "01900000-0000-7000-8000-000000000003" as PersonId,
    ...(start.withJo && { "jo@example.com": fakeJo }),
  };
  let held: ServerState = {
    people,
    canSignIn: Object.keys(people),
    invites: [],
    joins: [],
    home: {
      circle: fakeHome,
      members: start.withJo ? [sam, jo] : [sam],
      ideas: start.ideas ?? [],
      projects: start.projects ?? [],
      lines: start.lines ?? [],
      activity: start.activity ?? [],
    },
  };
  const key = "drawer-fake";
  const now = (): ServerState => {
    const saved = storage?.getItem(key);
    return saved ? (JSON.parse(saved) as ServerState) : held;
  };
  const keep = (next: ServerState) => {
    held = next;
    storage?.setItem(key, JSON.stringify(next));
  };
  if (storage && !storage.getItem(key)) keep(held);

  let signedInAs = start.signedInAs;
  let codeSentTo: string | undefined;
  let failures = 0;
  const dropped = () => {
    if (failures === 0) return false;
    failures--;
    return true;
  };
  /** As drawer-api reads a link: the invite under the token's hash, and the Circle the signed-in person joined with it. */
  const byLink = async (server: ServerState, token: string) => {
    const tokenHash = await inviteHashOf(token);
    const joined = server.joins.some((join) => join.person === person() && join.invite === tokenHash);
    return { invite: server.invites.find((one) => one.tokenHash === tokenHash), joinedWith: joined ? fakeHome.id : undefined };
  };
  const person = () => (signedInAs === undefined ? undefined : now().people[signedInAs]);
  /**
   * What drawer-api reads for a join, or for its check: by link, the invite and the Circle joined with it; by
   * Circle, the email's own invites; then the person's Member item there.
   */
  const joinRead = async (server: ServerState, by: JoinBy, at: ServerTime) => {
    const joiner = person();
    const { invite, joinedWith } = "token" in by ? await byLink(server, by.token) : { invite: workingInviteTo(by.circleId, server.invites, signedInAs, at), joinedWith: joiner && by.circleId };
    const works = inviteWorks(invite, signedInAs, at);
    const member = works || joinedWith ? server.home.members.find((m) => m.personId === joiner) : undefined;
    return { works, snapshot: { invite, email: signedInAs, person: joiner, joinedWith, member } };
  };
  const member = () => now().home.members.some((m) => m.personId === person());

  return {
    failNext: (calls) => (failures = calls),
    stored: () => {
      const { home, invites } = structuredClone(now());
      return { ...home, invites };
    },
    signIn: {
      isSignedIn: async () => signedInAs !== undefined,
      // Like Cognito with user-existence errors on (ENABLED): an unknown email "gets a code" that never works.
      sendCode: async (email) => {
        codeSentTo = email;
        return "codeSent";
      },
      confirmCode: async (code) => {
        if (code !== fakeCode || codeSentTo === undefined || !now().canSignIn.includes(codeSentTo)) return "wrongCode";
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
        const memberOf = member() ? [fakeHome.id] : [];
        const invited = circlesInvitedTo(now().invites, signedInAs, memberOf, serverTime(Date.now()));
        return { outcome: "found", circles: invited.includes(fakeHome.id) ? [fakeHome] : [] };
      },
      ideas: async (circleId) => {
        if (dropped()) return { outcome: "failed" };
        const reader = person();
        if (reader === undefined || circleId !== fakeHome.id) return { outcome: "refused", reason: "notFound" };
        return structuredClone(visibleIdeas(reader, now().home));
      },
      projects: async (circleId) => {
        if (dropped()) return { outcome: "failed" };
        const reader = person();
        if (reader === undefined || circleId !== fakeHome.id) return { outcome: "refused", reason: "notFound" };
        return structuredClone(visibleProjects(reader, now().home, serverTime(Date.now())));
      },
      project: async (circleId, projectId) => {
        if (dropped()) return { outcome: "failed" };
        const reader = person();
        if (reader === undefined || circleId !== fakeHome.id) return { outcome: "refused", reason: "notFound" };
        return structuredClone(projectPage(reader, projectId, now().home));
      },
      act: async (command) => {
        // Copied from the live site (household check, 16 Dec, the browser set offline): a write sent offline got no
        // answer the app could see, for 40 s and more, even once back online. A real phone in a dead spot is a guess:
        // a live check owed. `failNext` stays the clean "failed" answer.
        if (!navigator.onLine) return new Promise<never>(() => {});
        if (dropped()) return { outcome: "failed" };
        const actor = person();
        if (actor === undefined) return { outcome: "refused", reason: "notFound" };
        const server = now();
        const decision = decide(command, actor, server.home, serverTime(Date.now()));
        // Hide till tomorrow, or its Undo: kept with everyone's, as the table keeps them, and answered as drawer-api does.
        if (decision.outcome === "setAside" || decision.outcome === "putBack") {
          keep({ ...server, home: applyAside(server.home, decision) });
          return { outcome: "accepted" };
        }
        if (decision.outcome !== "accepted") return decision;
        const made = decision.changes.flatMap((change) => (change.kind === "createInvite" ? [change.invite] : []));
        keep({
          ...server,
          home: applyAccepted(server.home, decision),
          invites: [...server.invites, ...made],
          // As drawer-api does: an accepted invite lets that email sign in.
          canSignIn: [...server.canSignIn, ...made.map((invite) => invite.email)],
        });
        return { outcome: "accepted" };
      },
      // drawer-api fetches the page; the fake can't, so it makes a title up from the site name. What a real page's
      // title looks like, and how long it takes, is a guess: a live check owed.
      linkTitle: async (circleId, projectId, lineId) => {
        const server = now();
        const line = server.home.lines.find((one) => one.id === lineId && one.projectId === projectId);
        if (dropped() || person() === undefined || circleId !== fakeHome.id || line?.link === undefined) return undefined;
        if (!needsTitle(line)) return (line.words === "" && line.link.title) || undefined;
        const title = `Title of ${siteName(line.link.url)}`;
        const named = server.home.lines.map((one) => (one === line ? { ...one, link: { url: line.link?.url ?? "", title } } : one));
        keep({ ...server, home: { ...server.home, lines: named } });
        return title;
      },
      checkInvite: async (token) => {
        if (dropped()) return { outcome: "failed" };
        const at = serverTime(Date.now());
        const step = joinStep((await joinRead(now(), { token }, at)).snapshot, at);
        return step.outcome === "doesntWork" ? step : { outcome: step.outcome, circle: fakeHome };
      },
      // As drawer-api's joinCircle does, in one step: the fake has no races to reload after.
      joinCircle: async (by, name) => {
        if (dropped()) return { outcome: "failed" };
        const server = now();
        const at = serverTime(Date.now());
        const { works, snapshot } = await joinRead(server, by, at);
        const nameTaken = works && server.home.members.some((m) => nameKey(m.name) === nameKey(name));
        const decision = decideJoin(name, { ...snapshot, nameTaken }, at, { person: freshId(), activity: freshId() });
        if (decision.outcome === "refused") return decision;
        if (decision.outcome === "joined" && signedInAs !== undefined) {
          const { joining } = decision;
          keep({
            ...server,
            invites: server.invites.filter((one) => one.tokenHash !== joining.invite.tokenHash),
            people: { ...server.people, [signedInAs]: joining.member.personId },
            joins: [...server.joins, { person: joining.member.personId, invite: joining.invite.tokenHash }],
            home: { ...server.home, members: [...server.home.members, joining.member], activity: [...server.home.activity, joining.activity] },
          });
        }
        return { outcome: "accepted" };
      },
    },
  };
}
