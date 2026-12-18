import { useLayoutEffect, useRef, type ClipboardEvent, type FormEvent, type MouseEvent } from "react";
import { checkIdeaWords, following, pasteLimit, pastedLines, placedAt, placesFor, readAsPlain, readLine, type Command, type Line, type LineId, type LocalDate, type PastedLine, type PersonId, type ProjectId, type Reading, type TypedLine, type Where } from "../domain";
import { freshId } from "../fresh-id";
import { LineShown, lineSays } from "./LineShown";

/** One line of a paste as typed, and whether its preview's Plain is pressed. */
export interface Pasted {
  typed: string;
  plain?: true;
}

/** The box's state, held by the page so the box can sit under the line just added. */
export interface Adding {
  where: Where;
  /** The line just added in this go: the next goes right after it, and the box sits under it (round 10a). */
  after?: LineId;
  text: string;
  /** The preview's Plain, pressed for the line being typed: it holds while the typing goes on, until Add. */
  plain?: true;
  tooLong?: boolean;
  /** A paste of several lines, previewed until Sam adds them or not (ui check, 16 Dec). */
  pasted?: Pasted[];
  /** How far down the screen the box was when Add was tapped: it's kept there, under the finger (ui check, 16 Dec). */
  heldAt?: number;
}

/** "1 line", "3 lines". */
const count = (lines: readonly unknown[]) => `${lines.length} ${lines.length === 1 ? "line" : "lines"}`;

/**
 * "+ Add a line": one box, and under it the line as it will look on the page (P19, #95), with Plain to keep every word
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
  forWhom,
}: {
  page: readonly Line[];
  adding: Adding;
  onChange: (adding: Adding) => void;
  /** With the paste as typed, so a refused paste can be shown again. */
  onAdd: (text: string, command: Command, pasted: readonly Pasted[]) => void;
  onClose: () => void;
  ids: { circleId: Command["circleId"]; projectId: ProjectId };
  /** Today and the Members, for dates and names (ADR 0005, as amended). */
  reading: Reading;
  /** "For Jo", or "For you". */
  forWhom: (person: PersonId) => string;
}) {
  const box = useRef<HTMLInputElement>(null);
  const read = ({ typed, plain }: Pasted) => (plain ? readAsPlain(typed) : readLine(typed, reading));
  const shown = read({ typed: adding.text, ...(adding.plain && { plain: adding.plain }) });
  const follows = following(page, adding.where, adding.after);
  const headings = page.filter((line) => line.kind === "heading" && line.dropped === undefined);
  // Kept from the first render: the effect below runs once, as the box is made.
  const heldAt = useRef(adding.heldAt);

  // The box follows what's added: it's made again under the new line, with the focus. Made after an Add, or a choice
  // in Where (which is asking: ui test 2, N2), the page scrolls by as much as the box moved, so the box stays under
  // the finger and the next tap lands on Add again; otherwise only as far as it must (P20).
  // While it's open, anything above it that grows or shrinks ("Not saved yet" coming and going) is scrolled away
  // too, so the box stays under the finger (ui check, 16 Dec).
  useLayoutEffect(() => {
    const input = box.current;
    if (input === null) return;
    input.focus({ preventScroll: true });
    const topNow = () => input.getBoundingClientRect().top;
    if (heldAt.current === undefined) input.scrollIntoView({ block: "nearest" });
    let held = heldAt.current ?? topNow();
    const keep = () => window.scrollBy(0, topNow() - held);
    keep();
    const scrolled = () => (held = topNow());
    addEventListener("scroll", scrolled, { passive: true });
    const resized = new ResizeObserver(keep);
    resized.observe(input.closest("section") ?? document.body);
    return () => {
      removeEventListener("scroll", scrolled);
      resized.disconnect();
    };
  }, []);

  /** Where the first of these lines went, said truly or not at all. */
  function placeText(position: Line["position"]): string {
    const placed = placedAt(page, position);
    if (placed === undefined) return "";
    return "under" in placed ? ` under ${placed.under.words}` : ` at the ${placed.at}`;
  }
  const atNow = () => box.current?.getBoundingClientRect().top;

  const newLine = ({ kind, listItem, words, todo, date, waitOn, url }: TypedLine, position: Line["position"]): PastedLine => ({
    lineId: freshId(),
    position,
    kind,
    words,
    ...(listItem && { listItem }),
    ...(todo && { todo }),
    ...(date && { date }),
    ...(waitOn !== undefined && { waitOn }),
    ...(url !== undefined && { url }),
  });

  /**
   * Adds these lines one after another, says where, and holds the box under the last, with `next` for what follows.
   * A paste is one command, saved all or nothing (Scott, 16 Dec).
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
    // There's no blank line any more (R1): an empty box adds nothing.
    if (adding.text.trim() === "") return;
    if (checkIdeaWords(shown.words) === "tooLong") return onChange({ ...adding, tooLong: true });
    // A heading goes where the box is, like any line, and the next lines go under it (review 4, Q1).
    if (shown.kind === "heading") return addLines([shown], () => `Added a heading: ${shown.words}.`, (lineId) => ({ where: lineId }));
    addLines([shown], (place) => `Added${place}.`, () => ({}));
  }

  /** A paste of several lines is previewed first, each line read alone (R1), in order. */
  function paste(event: ClipboardEvent<HTMLInputElement>) {
    const text = event.clipboardData.getData("text");
    if (!/[\r\n]/.test(text)) return;
    event.preventDefault();
    const pasted = pastedLines(text).map((typed) => ({ typed }));
    if (pasted.length === 0) return;
    if (pasted.some((each) => checkIdeaWords(read(each).words) === "tooLong")) return onChange({ ...adding, tooLong: true });
    onChange({ ...adding, pasted, tooLong: false });
  }

  if (adding.pasted) {
    const { pasted } = adding;
    const tooMany = pasted.length > pasteLimit;
    const previews = pasted.map((each) => ({ ...each, line: read(each) }));
    const togglePlain = (n: number) => onChange({ ...adding, pasted: pasted.map((each, m) => (m !== n ? each : each.plain ? { typed: each.typed } : { ...each, plain: true })) });
    return (
      <div className="add-box">
        <ul className="pasted" aria-label="Pasted lines">
          {previews.map(({ typed, plain, line }, n) => (
            // A pasted line has no id yet, and the list doesn't change while it's shown.
            // oxlint-disable-next-line react/no-array-index-key
            <li key={n}>
              <Preview line={line} plain={plain} today={reading.today} forWhom={forWhom} onPlain={() => togglePlain(n)} plainName={`Plain: ${typed}`} />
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
    <form className="add-box" onSubmit={add}>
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
        <button type="submit" className="btn btn-primary" disabled={adding.text.trim() === ""}>
          Add
        </button>
      </div>
      {adding.text.trim() !== "" && (
        <fieldset className="add-preview" aria-label="Preview">
          <Preview
            line={shown}
            plain={adding.plain}
            today={reading.today}
            forWhom={forWhom}
            onPlain={() => (onChange({ ...adding, plain: adding.plain ? undefined : true }), box.current?.focus({ preventScroll: true }))}
          />
        </fieldset>
      )}
      {adding.tooLong && <p role="alert">A line can be up to 1,000 characters.</p>}
      <div className="field-row">
        {/* Always shown, and always where the next line lands, so it's never a surprise (Scott, 16 Dec; household check 7). */}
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
        {/* Never asks: typed words are kept for next time (Scott, 16 Dec). */}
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
 * from the words (or Plain is pressed), and why any part wasn't read.
 */
function Preview({
  line,
  plain,
  today,
  forWhom,
  onPlain,
  plainName,
}: {
  line: TypedLine;
  plain: true | undefined;
  today: LocalDate;
  forWhom: (person: PersonId) => string;
  onPlain: () => void;
  /** A paste's Plain names its line, as there's one on each. */
  plainName?: string;
}) {
  const read = line.kind !== "plain" || line.listItem === true;
  // The typing stays in the box, so Enter adds rather than taps Plain again (ui test 2, N3).
  const keepFocus = (event: MouseEvent) => event.preventDefault();
  const shown = { ...line, ...(line.url !== undefined && { link: { url: line.url } }) };
  return (
    <>
      <div className={`line ${line.kind} preview`}>
        {line.kind === "tick" && <span className="tick-box" aria-hidden="true" />}
        <span className="words">
          <LineShown line={shown} today={today} meta={line.todo ? [forWhom(line.todo)] : []} linked={false} />
        </span>
        {(read || plain) && (
          <button type="button" className="btn btn-secondary btn-compact" aria-pressed={plain === true} aria-label={plainName} onMouseDown={keepFocus} onClick={onPlain}>
            Plain
          </button>
        )}
      </div>
      {line.notRead.length > 0 && <p className="meta">{line.notRead.map(keptAsWords).join(" · ")}</p>}
    </>
  );
}
