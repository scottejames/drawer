import { useRef, useState, type FormEvent } from "react";
import type { SignIn } from "../backend";

type Answer = Awaited<ReturnType<SignIn["sendCode"]>> | Awaited<ReturnType<SignIn["confirmCode"]>>;

const problems: Partial<Record<Answer, string>> = {
  unknownEmail: "We can't sign in that email. Ask someone for an invite.",
  wrongCode: "That code isn't right. Check the email and try again.",
  expired: "That code has expired. Send a new one.",
  tooManyTries: "Too many tries. Wait a few minutes, then try again.",
  failed: "Something went wrong. Check your connection and try again.",
};

/** Sign in with an emailed code: the email, then the code (ADR 0003 §4.3). */
export function SignInScreen({ signIn, onSignedIn }: { signIn: SignIn; onSignedIn: () => void }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const typed = (step === "email" ? email : code).trim();
    if (busyRef.current || typed === "") return;
    busyRef.current = true;
    setBusy(true);
    const answer = step === "email" ? await signIn.sendCode(typed) : await signIn.confirmCode(typed);
    busyRef.current = false;
    setBusy(false);
    setProblem(problems[answer]);
    if (answer === "signedIn") onSignedIn();
    if (answer === "codeSent") setStep("code");
    if (answer === "expired") setStep("email");
  }

  function changeEmail() {
    setStep("email");
    setCode("");
    setProblem(undefined);
  }

  return (
    <main className="sign-in">
      <h1>Family Drawer</h1>
      <form onSubmit={submit}>
        {step === "email" ? (
          <>
            <label htmlFor="email">Your email</label>
            <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button type="submit" className="btn btn-primary" disabled={busy}>
              Send me a code
            </button>
          </>
        ) : (
          <>
            <p>We've emailed a code to {email.trim()}.</p>
            <label htmlFor="code">Code from the email</label>
            <input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={busy}>
              Sign in
            </button>
            <button type="button" className="link" onClick={changeEmail}>
              Use a different email
            </button>
          </>
        )}
        {problem && <p role="alert">{problem}</p>}
      </form>
    </main>
  );
}
