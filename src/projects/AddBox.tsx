import { Fragment, useLayoutEffect, useRef, type ClipboardEvent, type FormEvent, type KeyboardEvent, type MouseEvent } from "react";
import { checkIdeaWords, following, goesAfter, infer, inferPasted, linkIn, linkName, pasteLimit, wordsToEdit, placedAt, placesFor, type Command, type Escape, type Inferred, type Line, type LineId, type PastedLine, type ProjectId, type Reading, type Where } from "../domain";
import { freshId } from "../fresh-id";

/** The box's state, held by the page so the box can sit under the line just added. */
export interface Adding {
  where: Where;
  /** The line just added in this go: the next goes right after it, and the box sits under it (round 10a). */
  after?: LineId;
  /** The person's tap on the label, for the line being typed only (Scott, 16 Dec). */
  escape?: Escape;
  text: string;
  tooLong?: boolean;
  /** A paste of several lines, shown with their labels until Sam adds them or not (ui check, 16 Dec). */
  pasted?: Inferred[];
  /** How far down the screen the box was when Add was tapped: it's kept there, under the finger (ui check, 16 Dec). */
  heldAt?: number;
  /** When the last line was added: Enter pressed again in a hurry isn't a gap (ui re-check 5). The box is made anew after each add, so it's kept here. */
  addedAt?: number;
}

/** "1 line", "3 lines". */
const count = (lines: readonly unknown[]) => `${lines.length} ${lines.length === 1 ? "line" : "lines"}`;

/** Enter on an empty box this soon after an add is a key pressed again, not a gap. */
const enterAgain = 300;

/** "+ Add a line": one box, with a live label saying what will be saved (ADR 0005), and Where when the page has headings. */
export function AddBox({
  page,
  adding,
  onChange,
  onAdd,
  onClose,
  ids,
  reading,
}: {
  page: readonly Line[];
  adding: Adding;
  onChange: (adding: Adding) => void;
  /** With the lines as shown, so a refused paste can be shown again. */
  onAdd: (text: string, command: Command, lines: Inferred[]) => void;
  onClose: () => void;
  ids: { circleId: Command["circleId"]; projectId: ProjectId };
  /** Today, the Members and who's typing, for dates and names (ADR 0005); none until the page is read. */
  reading: Reading | undefined;
}) {
  const box = useRef<HTMLInputElement>(null);
  // A line with no marker is like the line directly above where it lands (Scott, 16 Dec).
  const above = goesAfter(page, adding.where, adding.after);
  const aboveLine = page.find((line) => line.id === above);
  const shown = infer(adding.text, aboveLine, adding.escape, reading);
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

  const newLine = (line: Inferred, position: Line["position"]): PastedLine => {
    // The first web address is the line's link; the other words are its name (Scott, 16 Dec).
    const { words, url } = linkIn(line.words);
    const { kind, listItem, todo, date, dateText, waitOn } = line;
    return { lineId: freshId(), words, kind, ...(listItem && { listItem }), ...(todo && { todo }), ...(date && { date, dateText }), ...(waitOn && { waitOn }), position, ...(url !== undefined && { url }) };
  };

  /**
   * Adds these lines one after another, says where, and holds the box under the last, with `next` for what follows.
   * A paste is one command, saved all or nothing (Scott, 16 Dec).
   */
  function addLines(lines: Inferred[], where: Where, after: LineId | undefined, say: (place: string) => string, next: (last: LineId) => Partial<Adding>, pasted = false) {
    const positions = placesFor(page, where, after, lines.length);
    const made = lines.flatMap((line, n) => {
      const position = positions[n];
      return position ? [newLine(line, position)] : [];
    });
    const [first, last] = [made[0], made.at(-1)];
    if (!first || !last) return;
    const command: Command = pasted ? { type: "addLines", id: freshId(), ...ids, lines: made } : { type: "addLine", id: freshId(), ...ids, ...first };
    onAdd(say(placeText(first.position)), command, lines);
    onChange({ ...adding, after: last.lineId, pasted: undefined, escape: undefined, text: "", heldAt: atNow(), addedAt: Date.now(), ...next(last.lineId) });
  }

  function add(event: FormEvent | KeyboardEvent) {
    event.preventDefault();
    if (checkIdeaWords(shown.words) === "tooLong") return onChange({ ...adding, tooLong: true });
    // A heading goes where the box is, like any line, and the next lines go under it (review 4, Q1).
    if (shown.kind === "heading") return addLines([shown], adding.where, adding.after, () => `Added a heading: ${shown.words}.`, (lineId) => ({ where: lineId }));
    addLines([shown], adding.where, adding.after, (place) => `Added${place}: ${shown.label}.`, () => ({}));
  }

  /** A paste of several lines is shown first, each read as typing it would be (Scott, item 17), in order. */
  function paste(event: ClipboardEvent<HTMLInputElement>) {
    const text = event.clipboardData.getData("text");
    if (!/[\r\n]/.test(text)) return;
    event.preventDefault();
    const pasted = inferPasted(text, aboveLine, reading);
    if (pasted.length === 0) return;
    if (pasted.some((each) => checkIdeaWords(each.words) === "tooLong")) return onChange({ ...adding, tooLong: true });
    onChange({ ...adding, pasted, tooLong: false });
  }

  const addPasted = (pasted: Inferred[]) => addLines(pasted, adding.where, adding.after, (place) => `Added ${count(pasted)}${place}.`, () => ({}), true);

  if (adding.pasted) {
    const { pasted } = adding;
    const tooMany = pasted.length > pasteLimit;
    return (
      <div className="add-box">
        <ul className="pasted" aria-label="Pasted lines">
          {pasted.map((line, n) => (
            // A pasted line has no id yet, and the list doesn't change while it's shown.
            // oxlint-disable-next-line react/no-array-index-key
            <li key={n}>
              {line.listItem && <span aria-hidden="true">• </span>}
              {/* As the row will read once added (household check, 16 Dec). */}
              {line.kind === "waitingOn" && "Waiting on "}
              {line.words}
              {/* Each line's label has its taps, as typing it would, so every one can be changed before Add. */}
              <KindLabel shown={line} onTap={(escape) => onChange({ ...adding, pasted: pasted.map((each, m) => (m === n ? infer(wordsToEdit(each), pasted[n - 1] ?? aboveLine, escape, reading) : each)) })} />
            </li>
          ))}
        </ul>
        {tooMany && <p role="alert">That's {pasted.length} lines: a paste can add up to {pasteLimit} at a time.</p>}
        <div className="field-row">
          <button type="button" className="btn btn-primary" disabled={tooMany} onClick={() => addPasted(pasted)}>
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
          onKeyDown={(event) => {
            // Only Enter on an empty box adds a blank line (Scott, 16 Dec); the Add button never does (ui test 4).
            if (event.key !== "Enter" || shown.words !== "") return;
            if (Date.now() - (adding.addedAt ?? 0) < enterAgain) return event.preventDefault();
            add(event);
          }}
        />
        <button type="submit" className="btn btn-primary" disabled={shown.words === ""}>
          Add
        </button>
      </div>
      <KindLabel shown={shown} onTap={(escape) => (onChange({ ...adding, escape }), box.current?.focus({ preventScroll: true }))} />
      {adding.tooLong && <p role="alert">A line can be up to 1,000 characters.</p>}
      <div className="field-row">
        {/* Always shown, and always where the next line lands, so it's never a surprise (Scott, 16 Dec; household check 7). */}
        <label htmlFor="add-where">Where</label>
        <select
          id="add-where"
          value={follows?.id ?? adding.where}
          onChange={(event) => event.target.value !== follows?.id && onChange({ ...adding, where: event.target.value as Where, after: undefined, heldAt: atNow() })}
        >
          {follows && <option value={follows.id}>After {follows.words === "" && !follows.link ? "the blank line" : `"${linkName(follows)}"`}</option>}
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

/** What each of the label's taps makes the line. */
const offerWords: Record<Escape, string> = { tick: "a Tick", plain: "Plain", date: "a plain Date", keepPlain: "Plain" };

/**
 * The label under a box: what will be saved. A tap offers what else it could be, for this line only: one choice makes
 * the whole label the button; with more (a Date: a Tick or Plain), each is its own word. A heading kept Plain offers
 * the Heading back, by clearing the tap (review 6). A blank line has no other choice.
 */
export function KindLabel({ shown, onTap }: { shown: Inferred; onTap: (escape: Escape | undefined) => void }) {
  const offers = shown.words === "" || shown.keptPlain ? [] : shown.offers;
  const [only] = offers;
  // The typing stays in the box, so Enter adds rather than taps the label again (ui test 2, N3).
  const keepFocus = (event: MouseEvent) => event.preventDefault();
  if (offers.length > 1)
    return (
      <fieldset className="kind-label" aria-label="Saved as">
        {shown.label}
        <span className="quiet">
          {" · make it "}
          {offers.map((offer, n) => (
            <Fragment key={offer}>
              {n === 0 ? "" : n === offers.length - 1 ? " or " : ", "}
              <button type="button" className="offer" aria-label={`make it ${offerWords[offer]}`} onMouseDown={keepFocus} onClick={() => onTap(offer)}>
                {offerWords[offer]}
              </button>
            </Fragment>
          ))}
        </span>
      </fieldset>
    );
  const offer = shown.keptPlain ? "a Heading" : only === undefined ? undefined : offerWords[only];
  return (
    <button type="button" className="kind-label" disabled={offer === undefined} onMouseDown={keepFocus} onClick={() => offer && onTap(only)}>
      {shown.label}
      {offer && <span className="quiet"> · make it {offer}</span>}
    </button>
  );
}
