import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { DrawerApi, JoinBy, JoinCheck } from "../backend";
import { checkName, type JoinRefusal } from "../domain";

/** Every invite failure has the one message, so a link reveals nothing about the Circle. */
const problems: Record<JoinRefusal | "failed", string> = {
  inviteDoesntWork: "This invite doesn't work. Ask for a new one.",
  nameTaken: "That name's taken, pick another.",
  nameInvalid: "A name can be up to 40 characters.",
  failed: "Something went wrong. Check your connection and try again.",
};

/**
 * Joining by an invite link, or one found by email, once signed in (ADR 0003 §4.3). A link is checked first, so
 * the step names the Circle ("Join Home?") before asking for a name, says straight away if it doesn't work, and
 * lets someone who has used it already straight in.
 */
export function JoinScreen({
  api,
  invite,
  circleName,
  onJoined,
  onNotNow,
}: {
  api: DrawerApi;
  invite: JoinBy;
  /** Known already for an invite found by email. */
  circleName?: string;
  onJoined: () => void;
  onNotNow: () => void;
}) {
  /** A link's check; an invite found by email needs none. */
  const [check, setCheck] = useState<JoinCheck>();
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string>();
  const busy = useRef(false);
  const token = "token" in invite ? invite.token : undefined;
  // A link used already lets its Member straight in.
  const ask = useCallback(() => {
    if (token !== undefined) void api.checkInvite(token).then((answer) => (answer.outcome === "alreadyMember" ? onJoined() : setCheck(answer)));
  }, [api, token, onJoined]);
  useEffect(ask, [ask]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const named = checkName(name);
    if (busy.current || named === "blank") return;
    if (named === "tooLong") return setProblem(problems.nameInvalid);
    busy.current = true;
    const answer = await api.joinCircle(invite, name);
    busy.current = false;
    if (answer.outcome === "accepted") return onJoined();
    setProblem(problems[answer.outcome === "refused" ? answer.reason : "failed"]);
  }

  const notNow = (
    <button type="button" className="link" onClick={onNotNow}>
      Not now
    </button>
  );
  const circle = circleName ?? (check?.outcome === "works" ? check.circle.name : undefined);
  if (circle === undefined && check === undefined) return <p className="quiet">Checking the invite…</p>;
  if (circle === undefined) {
    return (
      <div className="join">
        <p role="alert">{check?.outcome === "failed" ? problems.failed : problems.inviteDoesntWork}</p>
        {check?.outcome === "failed" && (
          <button type="button" className="btn btn-secondary btn-compact" onClick={() => (setCheck(undefined), ask())}>
            Try again
          </button>
        )}
        {notNow}
      </div>
    );
  }
  return (
    <form className="join" onSubmit={submit}>
      <h2>Join {circle}?</h2>
      <p>Choose the name the others will see.</p>
      <label htmlFor="member-name">Your name</label>
      <input id="member-name" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
      <button type="submit" className="btn btn-primary">
        Join
      </button>
      {problem && <p role="alert">{problem}</p>}
      {notNow}
    </form>
  );
}
