import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { moveLimit, type Line, type LineId, type MovedLine } from "../domain";
import { movedTo, type Carried } from "./moving";

/** A line, or a heading and its section, lifted to move (ADR 0007). */
interface Lifted {
  lineIds: readonly LineId[];
  /** Where it would land: before this line, or at the end. */
  before?: LineId;
  /** By the mouse it lands when the button comes up; from the menu it stays lifted until Done. */
  by: "mouse" | "menu";
  /** The list's height as it was lifted: kept while a section is folded, so the page doesn't get shorter and scroll. */
  height: number;
}

export const rowIn = (list: HTMLElement | null, id: LineId) => list?.querySelector<HTMLElement>(`[data-line="${id}"]`) ?? undefined;
/** Focuses a line where its menu opens from (its words, or a link's Change), with no scroll. False if it isn't on the page. */
export function focusRow(list: HTMLElement | null, id: LineId): boolean {
  const opens = rowIn(list, id)?.querySelector<HTMLElement>("button.words, .words.linked + .btn");
  opens?.focus({ preventScroll: true });
  return Boolean(opens);
}
/** A row's top from the list's, as laid out: a shift it's been given to open a gap doesn't count. */
export const topIn = (list: HTMLElement | null, row: HTMLElement) => row.offsetTop - (list?.offsetTop ?? 0);

/**
 * Moving lines on a page (ADR 0007): a mouse drags any row (D1, `useDrag`); Move in the menu lifts a line, then ↑ and
 * ↓ or the arrow keys move it until Done (D2). `page` is the lines as shown; `carries` the ids that move with a line
 * (a heading takes its section, D3); `canLand` says whether the server would take a move (so a heading lands only
 * between sections); `onLand` sends it.
 */
export function useMove({
  page,
  list,
  carries,
  canLand,
  onLand,
}: {
  page: readonly Line[];
  list: RefObject<HTMLUListElement | null>;
  carries: (line: Line) => readonly LineId[];
  canLand: (moved: MovedLine[]) => boolean;
  onLand: (moving: Carried, rest: readonly Line[], slot: number, moved: MovedLine[]) => void;
}) {
  const [lifted, setLifted] = useState<Lifted>();
  /** The line to focus once a move from the menu is over, as the menu's own line was. */
  const focusAfter = useRef<LineId>(undefined);

  const [first, ...others] = lifted ? page.filter((line) => lifted.lineIds.includes(line.id)) : [];
  const lines: Carried | undefined = first && [first, ...others];
  // Gone from the page meanwhile (dropped, say): there's nothing left to move.
  if (lifted && !lines) setLifted(undefined);
  const rest = page.filter((line) => !lines?.includes(line));
  const origin = first ? page.indexOf(first) : 0;
  // Back where it was, or wherever the server would take it.
  const allowed = lines
    ? Array.from({ length: rest.length + 1 }, (_, n) => n).filter((to) => {
        const moved = to === origin ? undefined : movedTo(rest, lines, to);
        return to === origin || (moved !== undefined && canLand(moved));
      })
    : [];
  const at = lifted?.before === undefined ? rest.length : rest.findIndex((line) => line.id === lifted.before);
  const slot = at < 0 ? origin : at;
  const moving = lines && lifted && { ...lifted, lines, rest, slot, allowed, origin };

  /** A line, or a heading whose section a move can carry. */
  const liftable = (line: Line) => carries(line).length <= moveLimit;

  /** Lifts a line, or a heading with its section. */
  function lift(line: Line, by: Lifted["by"]) {
    const lineIds = carries(line);
    const height = list.current?.offsetHeight ?? 0;
    setLifted({ lineIds, before: page.slice(page.indexOf(line)).find((each) => !lineIds.includes(each.id))?.id, by, height });
  }

  /** Puts it back where it was, nothing sent. */
  function end() {
    if (lifted) focusAfter.current = lifted.lineIds[0];
    setLifted(undefined);
  }

  /** Sends the move, unless it's back where it was. */
  function land(to: number) {
    const moved = lines && to !== origin ? movedTo(rest, lines, to) : undefined;
    if (lines && moved) onLand(lines, rest, to, moved);
    end();
  }

  /** Puts it, still lifted, at a place. */
  function place(to: number) {
    if (lifted) setLifted({ ...lifted, before: rest[to]?.id });
  }

  /** One place up or down among those it may land. */
  function nudge(by: -1 | 1) {
    const to = allowed[allowed.indexOf(slot) + by];
    if (to !== undefined) place(to);
  }

  const keyed = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Escape") return end();
    const by = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (by === 0) return;
    event.preventDefault();
    nudge(by);
  });
  /** A tap anywhere but the lifted line is Done. */
  const tapped = useEffectEvent((event: PointerEvent) => {
    const block = first && rowIn(list.current, first.id);
    if (!block?.contains(event.target as Node)) land(slot);
  });
  useEffect(() => {
    if (!lifted) return;
    const key = (event: KeyboardEvent) => keyed(event);
    const tap = (event: PointerEvent) => tapped(event);
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", tap, true);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", tap, true);
    };
  }, [lifted]);

  // The other rows slide apart to open a gap where it would land, and the lifted row sits in the gap.
  useLayoutEffect(() => {
    const rows = [...(list.current?.children ?? [])].filter((row) => row instanceof HTMLElement);
    const block = first && rowIn(list.current, first.id);
    const shifts = new Map<HTMLElement, number>();
    if (block) {
      const topOf = (row: HTMLElement) => topIn(list.current, row);
      const from = rows.indexOf(block);
      const target = rest[slot] && rowIn(list.current, rest[slot].id);
      const to = target ? rows.indexOf(target) : rows.length;
      const height = block.offsetHeight;
      const bottom = Math.max(...rows.filter((row) => !row.hidden).map((row) => topOf(row) + row.offsetHeight));
      const top = target ? topOf(target) : bottom;
      rows.forEach((row, n) => {
        if (n > from && n < to) shifts.set(row, -height);
        if (n >= to && n < from) shifts.set(row, height);
      });
      shifts.set(block, (to > from ? top - height : top) - topOf(block));
    }
    for (const row of rows) row.style.transform = shifts.get(row) ? `translateY(${shifts.get(row)}px)` : "";
  });

  useEffect(() => {
    if (lifted || focusAfter.current === undefined) return;
    focusRow(list.current, focusAfter.current);
    focusAfter.current = undefined;
  });

  return { moving, liftable, lift, land, place, nudge, done: () => land(slot), cancel: end };
}

/** The lifted line's own buttons, from the menu's Move: ↑ and ↓ among the places it may land, Cancel (as Escape) and Done. */
export function MoveButtons({
  moving,
  onNudge,
  onCancel,
  onDone,
}: {
  moving: { slot: number; allowed: readonly number[] };
  onNudge: (by: -1 | 1) => void;
  onCancel: () => void;
  onDone: () => void;
}) {
  const done = useRef<HTMLButtonElement>(null);
  useEffect(() => done.current?.focus(), []);
  const { slot, allowed } = moving;
  return (
    <>
      <button type="button" className="btn btn-secondary btn-compact move-step" aria-label="Move up" disabled={allowed[0] === slot} onClick={() => onNudge(-1)}>
        ↑
      </button>
      <button type="button" className="btn btn-secondary btn-compact move-step" aria-label="Move down" disabled={allowed.at(-1) === slot} onClick={() => onNudge(1)}>
        ↓
      </button>
      <button type="button" className="btn btn-secondary btn-compact" onClick={onCancel}>
        Cancel
      </button>
      <button type="button" ref={done} className="btn btn-secondary btn-compact" onClick={onDone}>
        Done
      </button>
    </>
  );
}
