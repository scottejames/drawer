import { useCallback, useEffect, useRef, useState } from "react";
import type { Backend } from "./backend";
import type { Circle } from "./domain";
import { IdeasTab } from "./ideas/IdeasTab";
import { SignInScreen } from "./sign-in/SignInScreen";

type Where = "checking" | "signedOut" | "loading" | "failed" | { circles: Circle[] };

/**
 * Slice 1 has only Ideas, so the app opens there with no tab bar (P3). The three tabs, opening on
 * Projects (spec §5), come back when Projects arrive in slice 2.
 */
export function App({ backend }: { backend: Backend }) {
  const [where, setWhere] = useState<Where>("checking");
  const unsaved = useRef(false);

  const findCircles = useCallback(async () => {
    setWhere("loading");
    const answer = await backend.api.circles();
    setWhere(answer.outcome === "found" ? { circles: answer.circles } : "failed");
  }, [backend]);

  useEffect(() => {
    void backend.signIn.isSignedIn().then((signedIn) => (signedIn ? findCircles() : setWhere("signedOut")));
  }, [backend, findCircles]);

  function signOut() {
    const warning = "Some changes aren't saved yet, and signing out loses them. Sign out anyway?";
    if (unsaved.current && !window.confirm(warning)) return;
    unsaved.current = false;
    setWhere("signedOut");
    void backend.signIn.signOut();
  }

  if (where === "signedOut") return <SignInScreen signIn={backend.signIn} onSignedIn={findCircles} />;
  // v1 has one Circle, Home (spec §9).
  const circle = typeof where === "string" ? undefined : where.circles[0];
  return (
    <main>
      <header className="top">
        <h1>Ideas</h1>
        {where !== "checking" && (
          <button type="button" className="link" onClick={signOut}>
            Sign out
          </button>
        )}
      </header>
      {(where === "checking" || where === "loading") && <p className="quiet">Loading…</p>}
      {where === "failed" && (
        <p role="alert">
          Couldn't reach the Drawer. Check your connection.
          <button type="button" className="link" onClick={findCircles}>
            Try again
          </button>
        </p>
      )}
      {typeof where !== "string" &&
        (circle ? <IdeasTab api={backend.api} circleId={circle.id} onUnsaved={(now) => (unsaved.current = now)} /> : <p>Ask someone for an invite.</p>)}
    </main>
  );
}
