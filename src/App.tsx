import { useCallback, useEffect, useRef, useState } from "react";
import type { Backend } from "./backend";
import type { Circle } from "./domain";
import { CircleTabs, type Tab } from "./CircleTabs";
import { inviteTokenIn } from "./invites/invite-link";
import { InvitedTo } from "./invites/InvitedTo";
import { InvitePanel } from "./invites/InvitePanel";
import { JoinScreen } from "./invites/JoinScreen";
import { LoadFailed } from "./notices";
import { useRefresh } from "./projects/refresh";
import { SignInScreen } from "./sign-in/SignInScreen";

/** Signed in: your Circles, or with none, the Circles your email is invited to. */
type Where = "checking" | "signedOut" | "loading" | "failed" | { circles: Circle[] } | { invitedTo: Circle[] };

/**
 * Signing in, then the Circle's tabs (`CircleTabs`). An invite link opens the join step once signed in; so does
 * Join on an invite found by email, for someone with no Circle.
 */
export function App({ backend }: { backend: Backend }) {
  const [where, setWhere] = useState<Where>("checking");
  const [inviteToken, setInviteToken] = useState(() => inviteTokenIn(location.hash));
  const [joiningCircle, setJoiningCircle] = useState<Circle>();
  const [inviting, setInviting] = useState(false);
  const [tab, setTab] = useState<Tab>("projects");
  /** Each tab's changes the server hasn't answered yet. */
  const unsaved = useRef<Record<Tab, boolean>>({ ideas: false, projects: false });
  const anyUnsaved = () => unsaved.current.ideas || unsaved.current.projects;

  // A reload or closing the tab would lose them: the browser asks first (Scott, 15 Dec 2026).
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (unsaved.current.ideas || unsaved.current.projects) event.preventDefault();
    };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, []);

  // The start-up error is tried once more by itself after 30 s; any retry, by hand or on coming back, uses that up.
  const [triedLater, setTriedLater] = useState(false);
  const findCircles = useCallback(async () => {
    setWhere("loading");
    const answer = await backend.api.circles();
    if (answer.outcome !== "found") return setWhere("failed");
    if (answer.circles.length > 0) return setWhere({ circles: answer.circles });
    const invited = await backend.api.invitedTo();
    setWhere(invited.outcome === "found" ? { invitedTo: invited.circles } : "failed");
  }, [backend]);

  useEffect(() => {
    void backend.signIn.isSignedIn().then((signedIn) => (signedIn ? findCircles() : setWhere("signedOut")));
  }, [backend, findCircles]);

  // Showing an invite, coming back to the app reads again, as the tabs do: the person may have joined on another
  // device (household check, 16 Dec). Only a Circle found moves on, so nothing else on screen changes.
  useRefresh(() => {
    if (typeof where === "string" || !("invitedTo" in where) || inviteToken !== undefined || joiningCircle !== undefined) return;
    void backend.api.circles().then((answer) => answer.outcome === "found" && answer.circles.length > 0 && setWhere({ circles: answer.circles }));
  });

  useEffect(() => {
    const read = () => setInviteToken(inviteTokenIn(location.hash));
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);

  /** Done with joining, joined or not. A link leaves the address, so a reload doesn't offer it again. */
  const leaveInvite = useCallback(() => {
    history.replaceState(null, "", location.pathname + location.search);
    setInviteToken(undefined);
    setJoiningCircle(undefined);
  }, []);
  const joined = useCallback(() => (leaveInvite(), void findCircles()), [leaveInvite, findCircles]);

  function signOut() {
    const warning = "Some changes aren't saved yet, and signing out loses them. Sign out anyway?";
    if (anyUnsaved() && !window.confirm(warning)) return;
    unsaved.current = { ideas: false, projects: false };
    setInviting(false);
    setTab("projects");
    setJoiningCircle(undefined);
    setWhere("signedOut");
    void backend.signIn.signOut();
  }

  if (where === "signedOut") return <SignInScreen signIn={backend.signIn} onSignedIn={findCircles} invited={inviteToken !== undefined} />;
  const joinBy = inviteToken !== undefined ? { token: inviteToken } : joiningCircle && { circleId: joiningCircle.id };
  const joining = joinBy !== undefined && where !== "checking";
  // v1 has one Circle, Home (spec §9).
  const circle = typeof where !== "string" && "circles" in where ? where.circles[0] : undefined;
  // By Circle, the list is read again: the invite may have stopped working. Only someone with no Circle
  // joins that way, so there are no Ideas waiting to save that reading again could drop.
  const notNow = inviteToken === undefined ? () => (leaveInvite(), void findCircles()) : leaveInvite;
  return (
    <main>
      <header className="top">
        <h1>{joining ? "Join" : tab === "ideas" ? "Ideas" : "Projects"}</h1>
        <span>
          {circle && !joining && !inviting && (
            <button type="button" className="link" onClick={() => setInviting(true)}>
              Invite
            </button>
          )}
          {where !== "checking" && (
            <button type="button" className="link" onClick={signOut}>
              Sign out
            </button>
          )}
        </span>
      </header>
      {joining && <JoinScreen api={backend.api} invite={joinBy} circleName={inviteToken === undefined ? joiningCircle?.name : undefined} onJoined={joined} onNotNow={notNow} />}
      {!joining && (where === "checking" || where === "loading") && <p className="quiet">Loading…</p>}
      {!joining && where === "failed" && (
        // Tried once more by itself after 30 s, once (ui re-check 5).
        <LoadFailed onRetry={() => (setTriedLater(true), void findCircles())} retryAfterMs={triedLater ? undefined : 30_000}>Couldn't reach the Drawer. Check your connection.</LoadFailed>
      )}
      {circle && inviting && !joining && <InvitePanel api={backend.api} circleId={circle.id} onClose={() => setInviting(false)} />}
      {/* Hidden, not unmounted, while joining: unmounting would drop Ideas still waiting to save. */}
      {typeof where !== "string" && (
        <div hidden={joining}>
          {"invitedTo" in where ? (
            <InvitedTo circles={where.invitedTo} onJoin={setJoiningCircle} />
          ) : (
            circle && <CircleTabs api={backend.api} circleId={circle.id} tab={tab} onTab={setTab} onUnsaved={(each, now) => (unsaved.current[each] = now)} />
          )}
        </div>
      )}
    </main>
  );
}
