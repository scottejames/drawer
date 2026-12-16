import { useCallback, useEffect, useRef, useState } from "react";
import type { Backend } from "./backend";
import type { Circle } from "./domain";
import { IdeasTab } from "./ideas/IdeasTab";
import { inviteTokenIn } from "./invites/invite-link";
import { InvitedTo } from "./invites/InvitedTo";
import { InvitePanel } from "./invites/InvitePanel";
import { JoinScreen } from "./invites/JoinScreen";
import { ProjectsTab } from "./projects/ProjectsTab";
import { SignInScreen } from "./sign-in/SignInScreen";

/** Signed in: your Circles, or with none, the Circles your email is invited to. */
type Where = "checking" | "signedOut" | "loading" | "failed" | { circles: Circle[] } | { invitedTo: Circle[] };

type Tab = "ideas" | "projects";

/**
 * Two tabs, Ideas and Projects, opening on Projects (spec §5; Ask comes with AI). An invite link opens the join
 * step once signed in; so does Join on an invite found by email, for someone with no Circle.
 */
export function App({ backend }: { backend: Backend }) {
  const [where, setWhere] = useState<Where>("checking");
  const [inviteToken, setInviteToken] = useState(() => inviteTokenIn(location.hash));
  const [joiningCircle, setJoiningCircle] = useState<Circle>();
  const [inviting, setInviting] = useState(false);
  const [tab, setTab] = useState<Tab>("projects");
  /** Ideas is read only once first opened, then kept: hiding it mustn't drop Ideas still waiting to save. */
  const [ideasOpened, setIdeasOpened] = useState(false);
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

  useEffect(() => {
    const read = () => setInviteToken(inviteTokenIn(location.hash));
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);

  /** Done with joining, joined or not. A link leaves the address, so a reload doesn't offer it again. */
  function leaveInvite() {
    history.replaceState(null, "", location.pathname + location.search);
    setInviteToken(undefined);
    setJoiningCircle(undefined);
  }

  function signOut() {
    const warning = "Some changes aren't saved yet, and signing out loses them. Sign out anyway?";
    if (anyUnsaved() && !window.confirm(warning)) return;
    unsaved.current = { ideas: false, projects: false };
    setInviting(false);
    setTab("projects");
    setIdeasOpened(false);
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
      {joining && <JoinScreen api={backend.api} invite={joinBy} onJoined={() => (leaveInvite(), void findCircles())} onNotNow={notNow} />}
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
          {"invitedTo" in where ? (
            <InvitedTo circles={where.invitedTo} onJoin={setJoiningCircle} />
          ) : (
            circle && (
              <>
                <div className="tabs" role="tablist" aria-label="Drawer">
                  {(["ideas", "projects"] as const).map((each) => (
                    <button key={each} type="button" role="tab" aria-selected={tab === each} onClick={() => (setTab(each), each === "ideas" && setIdeasOpened(true))}>
                      {each === "ideas" ? "Ideas" : "Projects"}
                    </button>
                  ))}
                </div>
                <div hidden={tab !== "projects"}>
                  <ProjectsTab api={backend.api} circleId={circle.id} onUnsaved={(now) => (unsaved.current.projects = now)} />
                </div>
                {ideasOpened && (
                  <div hidden={tab !== "ideas"}>
                    <IdeasTab api={backend.api} circleId={circle.id} onUnsaved={(now) => (unsaved.current.ideas = now)} />
                  </div>
                )}
              </>
            )
          )}
        </div>
      )}
    </main>
  );
}
