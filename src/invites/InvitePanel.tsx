import { useRef, useState, type FormEvent } from "react";
import type { DrawerApi } from "../backend";
import { emailFrom, newId, withinClockWindow, type ActivityId, type CircleId, type Command, type Reason } from "../domain";
import { inviteHashOf, inviteLink, newInviteToken } from "./invite-link";

type Made = { email: string; link: string };

const refusals: Record<Reason, string> = {
  invalid: "That didn't work. Check your phone's date and time are right, then try again.",
  notFound: "Couldn't make the invite. You may not be a Member here any more.",
  changedSince: "Couldn't make the invite. Try again.",
  tooManyChanges: "Couldn't make the invite. Try again.",
};

/**
 * Any Member invites someone by email (ADR 0003 §4.3). Drawer sends no email: this shows the link,
 * and the inviter sends it however they like.
 */
export function InvitePanel({ api, circleId, onClose }: { api: DrawerApi; circleId: CircleId; onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [made, setMade] = useState<Made>();
  const [problem, setProblem] = useState<string>();
  const [copied, setCopied] = useState<string>();
  const busy = useRef(false);
  /**
   * The invite that couldn't be sent, so trying again resends the same one rather than making a second link.
   * Past the server's 10-minute clock window it would be refused, so a fresh one is made instead. If the
   * first send did land, its invite is left unused: nobody has its link, and it expires in 7 days.
   */
  const unsent = useRef<{ email: string; command: Command; link: string }>(undefined);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    const invited = emailFrom(email);
    if (invited === undefined) return setProblem("That doesn't look like an email address.");
    busy.current = true;
    setProblem(undefined);
    if (unsent.current?.email !== invited || !withinClockWindow(unsent.current.command.id, Date.now())) {
      const token = newInviteToken();
      const id = newId<ActivityId>(Date.now(), crypto.getRandomValues(new Uint8Array(10)));
      const command: Command = { type: "invite", id, circleId, email: invited, tokenHash: await inviteHashOf(token) };
      unsent.current = { email: invited, command, link: inviteLink(token) };
    }
    const { command, link } = unsent.current;
    const answer = await api.act(command);
    busy.current = false;
    if (answer.outcome === "failed") return setProblem("Couldn't make the invite. Check your connection and try again.");
    unsent.current = undefined;
    if (answer.outcome === "refused") return setProblem(refusals[answer.reason]);
    setMade({ email: invited, link });
  }

  function copy(link: string) {
    navigator.clipboard.writeText(link).then(
      () => setCopied("Copied."),
      () => setCopied("Couldn't copy it. Press and hold the link to copy it."),
    );
  }

  function again() {
    setMade(undefined);
    setEmail("");
    setCopied(undefined);
  }

  return (
    <section className="invite" aria-labelledby="invite-heading">
      <h2 id="invite-heading">Invite someone</h2>
      {made ? (
        <>
          <p>Send this link to {made.email}. It works once, only for that email, for 7 days.</p>
          <input aria-label="Invite link" readOnly value={made.link} onFocus={(e) => e.target.select()} />
          <div className="field-row">
            <button type="button" className="btn btn-primary" onClick={() => copy(made.link)}>
              Copy link
            </button>
            <button type="button" className="link" onClick={again}>
              Invite someone else
            </button>
          </div>
          {copied && <output>{copied}</output>}
        </>
      ) : (
        <form onSubmit={submit} noValidate>
          <label htmlFor="invite-email">Their email</label>
          <input id="invite-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          <p className="hint">Drawer doesn't email them: you send them the link.</p>
          <button type="submit" className="btn btn-primary">
            Make an invite link
          </button>
          {problem && <p role="alert">{problem}</p>}
        </form>
      )}
      <button type="button" className="link" onClick={onClose}>
        Done
      </button>
    </section>
  );
}
