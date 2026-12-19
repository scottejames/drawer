import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** Long enough to reach Undo, short enough not to linger. */
const toastMs = 6000;

/**
 * A toast's state, gone after 6 seconds, or its own `lasts`; a new one starts its time again. When one goes, `next`
 * may give one to show again in its place.
 */
export function useToast<T extends { text: string; lasts?: number }>(next: () => T | undefined = () => undefined) {
  const [toast, setToast] = useState<T>();
  const following = useEffectEvent(next);
  useEffect(() => {
    if (toast === undefined) return;
    const timer = setTimeout(() => setToast(following()), toast.lasts ?? toastMs);
    return () => clearTimeout(timer);
  }, [toast]);
  return [toast, setToast] as const;
}

/** What was tapped last, so the toast it brings doesn't cover it. Read only when a toast is placed. */
let lastTapped: Element | undefined;

/** Watches taps while the app is shown, for the toast; the toast comes after the tap, so it can't watch itself. */
export function useTapsWatched() {
  useEffect(() => {
    const tapped = (event: MouseEvent) => (lastTapped = event.target as Element);
    document.addEventListener("click", tapped, true);
    return () => {
      document.removeEventListener("click", tapped, true);
      lastTapped = undefined;
    };
  }, []);
}

/**
 * As in the round-10 prototype: at the bottom, unless an open form (the add box, a line's editor) or the line just
 * tapped is in the lower half of the screen; then at the top, under the tabs.
 */
function belongsAtTop(): boolean {
  const kept = [...document.querySelectorAll(".add-box, .line-editor"), lastTapped?.closest("li, .row")];
  return kept.some((element) => {
    if (!element) return false;
    const { top, bottom } = element.getBoundingClientRect();
    return bottom > 0 && top < innerHeight && (top + bottom) / 2 > innerHeight / 2;
  });
}

function place(toast: HTMLOutputElement | null) {
  if (!toast) return;
  const top = belongsAtTop();
  toast.classList.toggle("toast-top", top);
  // Under a save's Try again kept in sight, never over it.
  const waiting = document.querySelector('[role="alert"].stays')?.getBoundingClientRect().bottom;
  toast.style.top = top && waiting !== undefined ? `${waiting + 8}px` : "";
}

export function Toast({ text, onUndo, undoLabel = "Undo", onOpen }: { text: string; onUndo?: () => void; undoLabel?: "Undo" | "Redo"; onOpen?: () => void }) {
  const shown = useRef<HTMLOutputElement>(null);
  // On every render, as a new toast follows a new tap; and as the page scrolls.
  useLayoutEffect(() => {
    const scrolled = () => place(shown.current);
    scrolled();
    addEventListener("scroll", scrolled, { passive: true });
    return () => removeEventListener("scroll", scrolled);
  });
  return (
    <output className="toast" ref={shown}>
      {text}
      {onOpen && (
        <button type="button" className="toast-undo" onClick={onOpen}>
          Open
        </button>
      )}
      {onUndo && (
        <button type="button" className="toast-undo" onClick={onUndo}>
          {undoLabel}
        </button>
      )}
    </output>
  );
}

/**
 * Something that couldn't load: Try again, and it reads again by itself on coming back online or back to the app.
 */
export function LoadFailed({
  children,
  onRetry,
  retryAfterMs,
}: {
  children: ReactNode;
  onRetry: () => void;
  /** Tried once more by itself after this long, while still shown. */
  retryAfterMs?: number;
}) {
  // The retry for what's on screen now, even straight after a change.
  const latest = useEffectEvent(onRetry);
  useEffect(() => {
    const back = () => document.visibilityState === "visible" && latest();
    addEventListener("online", back);
    addEventListener("focus", back);
    document.addEventListener("visibilitychange", back);
    const waiting = retryAfterMs === undefined ? undefined : setTimeout(() => latest(), retryAfterMs);
    return () => {
      removeEventListener("online", back);
      removeEventListener("focus", back);
      document.removeEventListener("visibilitychange", back);
      clearTimeout(waiting);
    };
  }, [retryAfterMs]);
  return <RetryAlert onRetry={onRetry}>{children}</RetryAlert>;
}

/** Something that didn't work, and the button to try it again. */
export function RetryAlert({ children, onRetry, stays }: { children: ReactNode; onRetry: () => void; /** Kept in sight under the tabs as the page scrolls. */ stays?: boolean }) {
  return (
    <p role="alert" className={stays ? "stays" : undefined}>
      {children}
      <button type="button" className="btn btn-secondary btn-compact" onClick={onRetry}>
        Try again
      </button>
    </p>
  );
}
