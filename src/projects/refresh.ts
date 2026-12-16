import { useEffect, useRef } from "react";

/** How far down a finger must pull, from the top of the screen, to read the page again. */
const pullDistance = 80;

/**
 * Others' changes arrive only when asked for (Scott's answer 5): on coming back to the app, and on a pull down
 * from the top of the screen. Never while someone is looking, so nothing moves under them (P20).
 */
export function useRefresh(refresh: () => void) {
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  });

  useEffect(() => {
    let from = Infinity;
    const back = () => document.visibilityState === "visible" && latest.current();
    const start = (event: TouchEvent) => (from = scrollY <= 0 ? (event.touches[0]?.clientY ?? Infinity) : Infinity);
    const end = (event: TouchEvent) => (event.changedTouches[0]?.clientY ?? 0) - from >= pullDistance && latest.current();
    document.addEventListener("visibilitychange", back);
    addEventListener("touchstart", start, { passive: true });
    addEventListener("touchend", end, { passive: true });
    return () => {
      document.removeEventListener("visibilitychange", back);
      removeEventListener("touchstart", start);
      removeEventListener("touchend", end);
    };
  }, []);
}
