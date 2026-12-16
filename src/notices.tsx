import { useEffect, useState, type ReactNode } from "react";

/** Long enough to reach Undo, short enough not to linger. */
const toastMs = 6000;

/** A toast's state, gone after 6 seconds; a new one starts the 6 seconds again. */
export function useToast<T>() {
  const [toast, setToast] = useState<T>();
  useEffect(() => {
    if (toast === undefined) return;
    const timer = setTimeout(() => setToast(undefined), toastMs);
    return () => clearTimeout(timer);
  }, [toast]);
  return [toast, setToast] as const;
}

export function Toast({ text, onUndo }: { text: string; onUndo?: () => void }) {
  return (
    <output className="toast">
      {text}
      {onUndo && (
        <button type="button" className="toast-undo" onClick={onUndo}>
          Undo
        </button>
      )}
    </output>
  );
}

/** Something that didn't work, and the button to try it again. */
export function RetryAlert({ children, onRetry }: { children: ReactNode; onRetry: () => void }) {
  return (
    <p role="alert">
      {children}
      <button type="button" className="link" onClick={onRetry}>
        Try again
      </button>
    </p>
  );
}
