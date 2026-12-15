import { useRef, useState, type FormEvent } from "react";
import type { DrawerApi, JoinBy } from "../backend";
import { checkName, type JoinRefusal } from "../domain";

/** Every invite failure has the one message, so a link reveals nothing about the Circle. */
const problems: Record<JoinRefusal | "failed", string> = {
  inviteDoesntWork: "This invite doesn't work. Ask for a new one.",
  nameTaken: "That name's taken, pick another.",
  nameInvalid: "A name can be up to 40 characters.",
  failed: "Something went wrong. Check your connection and try again.",
};

/** Joining by an invite link, or one found by email, once signed in: choose your name in the Circle, then join (ADR 0003 §4.3). */
export function JoinScreen({ api, invite, onJoined, onNotNow }: { api: DrawerApi; invite: JoinBy; onJoined: () => void; onNotNow: () => void }) {
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string>();
  const busy = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const check = checkName(name);
    if (busy.current || check === "blank") return;
    if (check === "tooLong") return setProblem(problems.nameInvalid);
    busy.current = true;
    const answer = await api.joinCircle(invite, name);
    busy.current = false;
    if (answer.outcome === "accepted") return onJoined();
    setProblem(problems[answer.outcome === "refused" ? answer.reason : "failed"]);
  }

  return (
    <form className="join" onSubmit={submit}>
      <p>Choose the name the others will see.</p>
      <label htmlFor="member-name">Your name</label>
      <input id="member-name" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
      <button type="submit" className="btn btn-primary">
        Join
      </button>
      {problem && <p role="alert">{problem}</p>}
      <button type="button" className="link" onClick={onNotNow}>
        Not now
      </button>
    </form>
  );
}
