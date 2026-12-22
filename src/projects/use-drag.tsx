import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type PointerEvent as Press, type RefObject } from "react";
import type { Line } from "../domain";
import { edgeScroll, nearest, slotAt } from "./dragging";
import { rowIn, topIn, type useMove } from "./use-move";

type Moving = NonNullable<ReturnType<typeof useMove>["moving"]>;

/** A press that moves less than this many pixels is a click. */
const dragFrom = 5;

/** The pointer pressed on a row, before and while it drags. */
interface Pressed {
  line: Line;
  x: number;
  y: number;
  /** How far below the row's top it took hold. */
  grab: number;
  dragging: boolean;
}

/**
 * Dragging lines with a pointer (ADR 0007 D1): a mouse drags any row, and lands it where the button comes up; a finger
 * drags only a line lifted from its menu, which stays lifted until Done. A press under 5 px is a click; the tick box,
 * links and buttons keep their own. A section too big to move isn't lifted, and `tooMany` says so. Call it after
 * `useMove`, so the lifted row follows the pointer over its gap.
 */
export function useDrag(move: ReturnType<typeof useMove>, list: RefObject<HTMLUListElement | null>, tooMany: () => void) {
  const { moving } = move;
  const pressed = useRef<Pressed>(undefined);
  const [pressing, setPressing] = useState(false);
  /** Where the pointer is on screen while it drags, and how far below the row's top it took hold. */
  const [pointer, setPointer] = useState<{ y: number; grab: number }>();
  /** A drag has just ended: the click it ends with isn't a tap on a row. */
  const dragged = useRef(false);
  useEffect(() => {
    const swallow = (click: MouseEvent) => {
      if (!dragged.current) return;
      dragged.current = false;
      click.stopPropagation();
      click.preventDefault();
    };
    const pressedAgain = () => (dragged.current = false);
    addEventListener("click", swallow, true);
    addEventListener("pointerdown", pressedAgain, true);
    return () => {
      removeEventListener("click", swallow, true);
      removeEventListener("pointerdown", pressedAgain, true);
    };
  }, []);

  /** The place for a pointer, among the other rows where they're laid out (a gap's shift aside). Off the page, back. */
  function slotFor({ rest, allowed, origin }: Moving, clientX: number, clientY: number): number {
    const box = list.current?.getBoundingClientRect();
    if (!box || clientX < box.left || clientX > box.right) return origin;
    const rows = rest.flatMap((line) => {
      const row = rowIn(list.current, line.id);
      return row ? [{ top: topIn(list.current, row), height: row.offsetHeight, heading: line.kind === "heading" }] : [];
    });
    return nearest(slotAt(clientY - box.top, rows), allowed);
  }

  function press(event: Press, line: Line) {
    const ownLifted = moving?.by === "menu" && moving.lines[0].id === line.id;
    if (event.button !== 0 || (!ownLifted && (event.pointerType !== "mouse" || moving))) return;
    if ((event.target as Element).closest("a, .tick-box, .btn")) return;
    const top = event.currentTarget.getBoundingClientRect().top;
    pressed.current = { line, x: event.clientX, y: event.clientY, grab: event.clientY - top, dragging: false };
    setPressing(true);
  }

  /** Lets go: where the pointer came up, or with none, back where it was. */
  function letGo(at?: { clientX: number; clientY: number }) {
    const held = pressed.current;
    pressed.current = undefined;
    setPressing(false);
    setPointer(undefined);
    if (!held?.dragging) return;
    // The click a drag ends with is swallowed, even with nothing left to move (someone dropped it meanwhile); a
    // finger's drag has none, so it's forgotten after this turn.
    dragged.current = true;
    setTimeout(() => (dragged.current = false));
    if (!moving) return;
    const to = at ? slotFor(moving, at.clientX, at.clientY) : moving.origin;
    if (moving.by === "mouse") move.land(to);
    else move.place(to);
  }

  const pointerMoved = useEffectEvent((event: PointerEvent) => {
    const held = pressed.current;
    if (!held) return;
    // No button down: it came up off the window, where no pointerup reaches the page.
    if (event.buttons === 0) return letGo();
    if (!held.dragging) {
      if (Math.hypot(event.clientX - held.x, event.clientY - held.y) < dragFrom) return;
      held.dragging = true;
      // Too big to move: it stays where it was, and it's said; letting go is still the end of a drag.
      if (!move.liftable(held.line)) return tooMany();
      if (!moving) move.lift(held.line, "mouse");
    } else if (moving) move.place(slotFor(moving, event.clientX, event.clientY));
    setPointer({ y: event.clientY, grab: held.grab });
  });

  const pointerUp = useEffectEvent((event: PointerEvent) => letGo(event.type === "pointercancel" ? undefined : event));
  const blurred = useEffectEvent(() => letGo());
  const keyed = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    // The move puts it back; letting go after this is no click on the row either.
    if (pressed.current?.dragging) dragged.current = true;
    pressed.current = undefined;
    setPointer(undefined);
  });

  useEffect(() => {
    if (!pressing) return;
    const moved = (event: PointerEvent) => pointerMoved(event);
    const up = (event: PointerEvent) => pointerUp(event);
    const away = () => blurred();
    const key = (event: KeyboardEvent) => keyed(event);
    addEventListener("pointermove", moved);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    addEventListener("blur", away);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("pointermove", moved);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      removeEventListener("blur", away);
      removeEventListener("keydown", key);
    };
  }, [pressing]);

  // Near the screen's top or bottom edge, a dragged line scrolls the page, and its place is found again. Only as far
  // as the page's own end, as it was before the drag: the line held past it makes the page longer, but not to stay.
  const scrolled = useEffectEvent((end: number) => {
    const by = pointer ? edgeScroll(pointer.y, innerHeight, { above: scrollY, below: end - scrollY }) : 0;
    if (by === 0 || !pointer || !moving) return;
    scrollBy(0, by);
    move.place(slotFor(moving, list.current?.getBoundingClientRect().left ?? 0, pointer.y));
  });
  const dragging = moving !== undefined && pointer !== undefined;
  useEffect(() => {
    if (!dragging) return;
    const end = document.documentElement.scrollHeight - innerHeight;
    let frame = requestAnimationFrame(function step() {
      scrolled(end);
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [dragging]);

  // The lifted row (marked so by the page) follows the pointer, over the gap `useMove` opened for it.
  useLayoutEffect(() => {
    const block = list.current?.querySelector<HTMLElement>(".line.lifted");
    if (!block || !pointer) return;
    const listTop = list.current?.getBoundingClientRect().top ?? 0;
    block.style.transform = `translateY(${pointer.y - pointer.grab - listTop - topIn(list.current, block)}px)`;
  });

  return { press, dragging };
}
