import { useCallback, useEffect, useRef, useState } from "react";
import type { Backend } from "./backend";
import type { Circle } from "./domain";
import { IdeasTab } from "./ideas/IdeasTab";
import { inviteTokenIn } from "./invites/invite-link";
import { InvitePanel } from "./invites/InvitePanel";
import { JoinScreen } from "./invites/JoinScreen";
import { SignInScreen } from "./sign-in/SignInScreen";

type Where = "checking" | "signedOut" | "loading" | "failed" | { circles: Circle[] };

/**
 * Slice 1 has only Ideas, so the app opens there with no tab bar (P3). The three tabs, opening on
 * Projects (spec §5), come back when Projects arrive in slice 2. An invite link opens the join step
 * once signed in.
 */
export function App({ backend }: { backend: Backend }) {
  const [where, setWhere] = useState<Where>("checking");
  const [inviteToken, setInviteToken] = useState(() => inviteTokenIn(location.hash));
  const [inviting, setInviting] = useState(false);
  const unsaved = useRef(false);

  const findCircles = useCallback(async () => {
    setWhere("loading");
    const answer = await backend.api.circles();
    setWhere(answer.outcome === "found" ? { circles: answer.circles } : "failed");
  }, [backend]);

  useEffect(() => {
    void backend.signIn.isSignedIn().then((signedIn) => (signedIn ? findCircles() : setWhere("signedOut")));
  }, [backend, findCircles]);

  // A link opened while the app is already open, in this tab.
  useEffect(() => {
    const read = () => setInviteToken(inviteTokenIn(location.hash));
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);

  /** Done with the link, joined or not: it leaves the address, so a reload doesn't offer it again. */
  function leaveInvite() {
    history.replaceState(null, "", location.pathname + location.search);
    setInviteToken(undefined);
  }

  function signOut() {
    const warning = "Some changes aren't saved yet, and signing out loses them. Sign out anyway?";
    if (unsaved.current && !window.confirm(warning)) return;
    unsaved.current = false;
    setInviting(false);
    setWhere("signedOut");
    void backend.signIn.signOut();
  }

  if (where === "signedOut") return <SignInScreen signIn={backend.signIn} onSignedIn={findCircles} invited={inviteToken !== undefined} />;
  const joining = inviteToken !== undefined && where !== "checking";
  // v1 has one Circle, Home (spec §9).
  const circle = typeof where === "string" ? undefined : where.circles[0];
  return (
    <main>
      <header className="top">
        <h1>{joining ? "Join" : "Ideas"}</h1>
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
      {joining && <JoinScreen api={backend.api} token={inviteToken} onJoined={() => (leaveInvite(), void findCircles())} onNotNow={leaveInvite} />}
      {!joining && (where === "checking" || where === "loading") && <p className="quiet">Loading…</p>}
      {!joining && where === "failed" && (
        <p role="alert">
          Couldn't reach the Drawer. Check your connection.
          <button type="button" className="link" onClick={findCircles}>
            Try again
          </button>
        </p>
      )}
      {circle && inviting && !joining && <InvitePanel api={backend.api} circleId={circle.id} onClose={() => setInviting(false)} />}
      {/* Hidden, not unmounted, while joining: unmounting would drop Ideas still waiting to save. */}
      {typeof where !== "string" && (
        <div hidden={joining}>
          {circle ? <IdeasTab api={backend.api} circleId={circle.id} onUnsaved={(now) => (unsaved.current = now)} /> : <p>Ask someone for an invite.</p>}
        </div>
      )}
    </main>
  );
}
