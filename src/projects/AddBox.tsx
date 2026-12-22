import { useLayoutEffect, useRef, type ClipboardEvent, type FormEvent, type MouseEvent } from "react";
import { following, goesAfter, lineProblem, needsTitle, pasteLimit, placedAt, placesFor, readPaste, readTyped, splitPaste, type Command, type Line, type LineId, type LocalDate, type Pasted, type PastedLine, type PersonId, type ProjectId, type Reading, type TypedLine, type Where } from "../domain";
import { freshId } from "../fresh-id";
import { scrollToShow, visibleArea } from "./in-view";
import { LineShown, lineSays } from "./LineShown";

/** The box's state, held by the page so the box can sit under the line just added. */
export interface Adding {
  where: Where;
  /** The line just added in this go: the next goes right after it, and the box sits under it. */
  after?: LineId;
  text: string;
  /** The preview's Plain, pressed for the line being typed: it holds while the typing goes on, until Add. */
  plain?: true;
  tooLong?: boolean;
  /** A paste of several lines, previewed until they're added or put back. */
  pasted?: Pasted[];
  /** How far down the screen the box was when Add was tapped: it's kept there, under the finger. */
  heldAt?: number;
}

/** A pasted line with its Plain let go, a blank line before it still remembered. */
const unpressed = ({ plain: _plain, ...each }: Pasted): Pasted => each;

/** "1 line", "3 lines". */
export const count = (lines: readonly unknown[]) => `${lines.length} ${lines.length === 1 ? "line" : "lines"}`;

/**
 * "+ Add a line": one box, and under it the line as it will look on the page (P19), with Plain to keep every word
 * as typed; then Where. A paste previews every line first.
 */
export function AddBox({
  page,
  adding,
  onChange,
  onAdd,
  onClose,
  ids,
  reading,
  forName,
}: {
  page: readonly Line[];
  adding: Adding;
  onChange: (adding: Adding) => void;
  /** With the paste as typed, so a refused paste can be shown again. */
  onAdd: (text: string, command: Command, pasted: readonly Pasted[]) => void;
  onClose: () => void;
  ids: { circleId: Command["circleId"]; projectId: ProjectId };
  /** Today and the Members, for dates and names (ADR 0005). */
  reading: Reading;
  /** "For Jo", or "For you". */
  forName: (person: PersonId) => string;
}) {
  const box = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  // Read against the line it goes after, so a list carries on.
  const before = page.find((line) => line.id === goesAfter(page, adding.where, adding.after));
  const shown = readTyped({ typed: adding.text, ...(adding.plain && { plain: adding.plain }) }, reading, before);
  const blank = lineProblem(shown) === "noWords";
  const follows = following(page, adding.where, adding.after);
  const headings = page.filter((line) => line.kind === "heading" && line.dropped === undefined);
  // Kept from the first render: the effect below runs once, as the box is made.
  const heldAt = useRef(adding.heldAt);
  // How far down the screen the box is held, while it's open.
  const held = useRef(0);

  // The box follows what's added: it's made again under the new line, with the focus. Made after an Add, or a choice
  // in Where (which is asking), the page scrolls by as much as the box moved, so the box stays under the finger and
  // the next tap lands on Add again; otherwise only as far as it must (P20).
  // While it's open, anything above it that grows or shrinks ("Not saved yet" coming and going) is scrolled away
  // too, so the box stays under the finger.
  useLayoutEffect(() => {
    const input = box.current;
    if (input === null) return;
    input.focus({ preventScroll: true });
    const topNow = () => input.getBoundingClientRect().top;
    if (heldAt.current === undefined) input.scrollIntoView({ block: "nearest" });
    held.current = heldAt.current ?? topNow();
    const keep = () => window.scrollBy(0, topNow() - held.current);
    keep();
    const scrolled = () => (held.current = topNow());
    addEventListener("scroll", scrolled, { passive: true });
    const resized = new ResizeObserver(keep);
    resized.observe(input.closest("section") ?? document.body);
    return () => {
      removeEventListener("scroll", scrolled);
      resized.disconnect();
    };
  }, []);

  // While typing, what will be saved stays in sight: with the keyboard up, a box low on the page has its preview, its
  // reasons and Where under the keyboard, so the page scrolls up just enough to show them, the box staying in sight.
  // Nothing moves while they're in sight already, or as the box is made: it's held under the finger then (P20).
  const typedBefore = useRef(JSON.stringify([adding.text, adding.plain]));
  useLayoutEffect(() => {
    const [input, shape, typed] = [box.current, form.current, JSON.stringify([adding.text, adding.plain])];
    if (typed === typedBefore.current) return;
    typedBefore.current = typed;
    if (input === null || shape === null || document.activeElement !== input) return;
    const by = scrollToShow(input.getBoundingClientRect().top, shape.getBoundingClientRect().bottom, visibleArea());
    if (by === 0) return;
    window.scrollBy(0, by);
    // Held where it is now, so the box isn't put back under the keyboard.
    held.current = input.getBoundingClientRect().top;
  }, [adding.text, adding.plain]);

  /** Where the first of these lines went, said truly or not at all. */
  function placeText(position: Line["position"]): string {
    const placed = placedAt(page, position);
    if (placed === undefined) return "";
    return "under" in placed ? ` under ${placed.under.words}` : ` at the ${placed.at}`;
  }
  const atNow = () => box.current?.getBoundingClientRect().top;

  const newLine = ({ notRead: _notRead, nameKept: _nameKept, afterListItem: _afterListItem, ...line }: TypedLine, position: Line["position"]): PastedLine => ({ ...line, lineId: freshId(), position });

  /**
   * Adds these lines one after another, says where, and holds the box under the last, with `next` for what follows.
   * A paste is one command, saved all or nothing.
   */
  function addLines(lines: readonly TypedLine[], say: (place: string) => string, next: (last: LineId) => Partial<Adding>, pasted?: readonly Pasted[]) {
    const positions = placesFor(page, adding.where, adding.after, lines.length);
    const made = lines.flatMap((line, n) => {
      const position = positions[n];
      return position ? [newLine(line, position)] : [];
    });
    const [first, last] = [made[0], made.at(-1)];
    if (!first || !last) return;
    const command: Command = pasted ? { type: "addLines", id: freshId(), ...ids, lines: made } : { type: "addLine", id: freshId(), ...ids, ...first };
    onAdd(say(placeText(first.position)), command, pasted ?? []);
    onChange({ ...adding, after: last.lineId, pasted: undefined, plain: undefined, text: "", heldAt: atNow(), ...next(last.lineId) });
  }

  function add(event: FormEvent) {
    event.preventDefault();
    // There's no blank line: an empty box adds nothing.
    if (blank) return;
    if (lineProblem(shown) === "tooLong") return onChange({ ...adding, tooLong: true });
    // A heading goes where the box is, like any line, and the next lines go under it.
    if (shown.kind === "heading") return addLines([shown], () => `Added a heading: ${shown.words}.`, (lineId) => ({ where: lineId }));
    addLines([shown], (place) => `Added${place}.`, () => ({}));
  }

  /** A paste of several lines is previewed first, in order, without any that has no words. One alone goes in the box, as if typed. */
  function paste(event: ClipboardEvent<HTMLInputElement>) {
    const text = event.clipboardData.getData("text");
    if (!/[\r\n]/.test(text)) return;
    event.preventDefault();
    const pasted = splitPaste(text, reading);
    const [first] = pasted;
    if (first === undefined) return;
    if (pasted.length === 1) {
      // Typed in by the browser, so the box's own change handler sees it, and Backspace and Ctrl+Z work on it.
      if (document.execCommand("insertText", false, first.typed)) return;
      const { value, selectionStart, selectionEnd } = event.currentTarget;
      return onChange({ ...adding, text: value.slice(0, selectionStart ?? 0) + first.typed + value.slice(selectionEnd ?? 0), tooLong: false });
    }
    if (readPaste(pasted, reading).some((line) => lineProblem(line) === "tooLong")) return onChange({ ...adding, tooLong: true });
    onChange({ ...adding, pasted, tooLong: false });
  }

  if (adding.pasted) {
    const { pasted } = adding;
    const tooMany = pasted.length > pasteLimit;
    const lines = readPaste(pasted, reading, before);
    const previews = pasted.flatMap((each, n) => (lines[n] ? [{ ...each, line: lines[n] }] : []));
    const togglePlain = (n: number) => onChange({ ...adding, pasted: pasted.map((each, m) => (m !== n ? each : each.plain ? unpressed(each) : { ...each, plain: true })) });
    return (
      <div className="add-box">
        <ul className="pasted" aria-label="Pasted lines">
          {previews.map(({ typed, plain, line }, n) => (
            // A pasted line has no id yet, and the list doesn't change while it's shown.
            // oxlint-disable-next-line react/no-array-index-key
            <li key={n}>
              <Preview line={line} plain={plain} today={reading.today} forName={forName} onPlain={() => togglePlain(n)} plainName={`Plain: ${typed}`} />
            </li>
          ))}
        </ul>
        {tooMany && <p role="alert">That's {pasted.length} lines: a paste can add up to {pasteLimit} at a time.</p>}
        <div className="field-row">
          <button
            type="button"
            className="btn btn-primary"
            disabled={tooMany}
            onClick={() => addLines(previews.map((each) => each.line), (place) => `Added ${count(pasted)}${place}.`, () => ({}), pasted)}
          >
            Add {count(pasted)}
          </button>
          <button type="button" className="link" onClick={() => onChange({ ...adding, pasted: undefined })}>
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <form ref={form} className="add-box" onSubmit={add}>
      <div className="field-row">
        <label className="visually-hidden" htmlFor="add-line">
          Add a line
        </label>
        <input
          id="add-line"
          ref={box}
          autoComplete="off"
          placeholder="Type it as you like"
          value={adding.text}
          onChange={(event) => onChange({ ...adding, text: event.target.value, tooLong: false })}
          onPaste={paste}
        />
        <button type="submit" className="btn btn-primary" disabled={blank}>
          Add
        </button>
      </div>
      {!blank && (
        <fieldset className="add-preview" aria-label="Preview">
          <Preview
            line={shown}
            plain={adding.plain}
            today={reading.today}
            forName={forName}
            onPlain={() => (onChange({ ...adding, plain: adding.plain ? undefined : true }), box.current?.focus({ preventScroll: true }))}
          />
        </fieldset>
      )}
      {adding.tooLong && <p role="alert">A line can be up to 1,000 characters.</p>}
      <div className="field-row">
        {/* Always shown, and always where the next line lands, so it's never a surprise. */}
        <label htmlFor="add-where">Where</label>
        <select
          id="add-where"
          value={follows?.id ?? adding.where}
          onChange={(event) => event.target.value !== follows?.id && onChange({ ...adding, where: event.target.value as Where, after: undefined, heldAt: atNow() })}
        >
          {follows && <option value={follows.id}>After "{lineSays(follows, reading.today)}"</option>}
          <option value="top">Top of the page</option>
          {headings.map((heading) => (
            <option key={heading.id} value={heading.id}>
              Under {heading.words}
            </option>
          ))}
          <option value="end">At the end</option>
        </select>
        {/* Never asks: typed words are kept for next time. */}
        <button type="button" className="link" onClick={onClose}>
          Close
        </button>
      </div>
    </form>
  );
}

/** "12 Dec is past, kept as words": a part typed that wasn't read, and what became of it. */
const keptAsWords = (why: string) => `${why.charAt(0).toUpperCase()}${why.slice(1)}, kept as words`;

/**
 * One line as it will look on the page, before Add: the row itself, with Plain beside it while anything was read
 * from the words (or Plain is pressed), why any part wasn't read, and what will name a bare link.
 */
function Preview({
  line,
  plain,
  today,
  forName,
  onPlain,
  plainName,
}: {
  line: TypedLine;
  plain: true | undefined;
  today: LocalDate;
  forName: (person: PersonId) => string;
  onPlain: () => void;
  /** A paste's Plain names its line, as there's one on each. */
  plainName?: string;
}) {
  const read = line.kind !== "plain" || line.listItem === true;
  const link = line.url === undefined ? undefined : { url: line.url };
  const reasons = [
    ...(line.afterListItem ? ["After a list item"] : []),
    ...line.notRead.map(keptAsWords),
    ...(line.nameKept ? [`@${line.nameKept} stays as words on a Date`] : []),
    // The row shows the site till the server has fetched the title.
    ...(needsTitle({ words: line.words, link }) ? ["Named by its page title once added"] : []),
  ];
  // The typing stays in the box, so Enter adds rather than taps Plain again.
  const keepFocus = (event: MouseEvent) => event.preventDefault();
  return (
    <>
      <div className={`line ${line.kind} preview`}>
        {line.kind === "tick" && <span className="tick-box" aria-hidden="true" />}
        <span className="words">
          <LineShown line={line} link={link} today={today} meta={line.todo ? [forName(line.todo)] : []} linked={false} />
        </span>
        {(read || plain) && (
          <button type="button" className="btn btn-secondary btn-compact" aria-pressed={plain === true} aria-label={plainName} onMouseDown={keepFocus} onClick={onPlain}>
            Plain
          </button>
        )}
      </div>
      {reasons.length > 0 && <p className="meta">{reasons.join(" · ")}</p>}
    </>
  );
}
