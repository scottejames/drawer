import { useLayoutEffect, useRef, type ClipboardEvent, type FormEvent } from "react";
import { checkIdeaWords, infer, type AddLine, placedAt, placesFor, sectionInto, sectionOf, type Command, type Escape, type Inferred, type Line, type LineId, type ProjectId, type Where } from "../domain";
import { freshId } from "../fresh-id";

/** The box's state, held by the page so the box can sit under the line just added. */
export interface Adding {
  where: Where;
  /** The line just added in this go: the next goes right after it, and the box sits under it (round 10a). */
  after?: LineId;
  /** The person's tap on the label, held for the next lines until Where changes or the box closes. */
  escape?: Escape;
  text: string;
  tooLong?: boolean;
  /** A paste of several lines, shown with their labels until Sam adds them or not (ui check, 16 Dec). */
  pasted?: Inferred[];
  /** How far down the screen the box was when Add was tapped: it's kept there, under the finger (ui check, 16 Dec). */
  heldAt?: number;
}

const switchTo = { plain: "tick", tick: "plain", heading: "tick" } as const;

/** "+ Add a line": one box, with a live label saying what will be saved (ADR 0005), and Where when the page has headings. */
export function AddBox({
  page,
  adding,
  onChange,
  onAdd,
  onClose,
  ids,
}: {
  page: readonly Line[];
  adding: Adding;
  onChange: (adding: Adding) => void;
  onAdd: (text: string, commands: Command[]) => void;
  onClose: () => void;
  ids: { circleId: Command["circleId"]; projectId: ProjectId };
}) {
  const box = useRef<HTMLInputElement>(null);
  const shown = infer(adding.text, sectionOf(page, sectionInto(page, adding.where, adding.after)), adding.escape);
  const headings = page.filter((line) => line.kind === "heading" && line.dropped === undefined);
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

  const addLine = (line: Inferred, position: Line["position"]): AddLine => ({
    type: "addLine",
    id: freshId(),
    ...ids,
    lineId: freshId(),
    words: line.words,
    kind: line.kind,
    ...(line.listItem && { listItem: true }),
    position,
  });

  /** Adds these lines one after another, says where, and holds the box under the last, with `next` for what follows. */
  function addLines(lines: readonly Inferred[], where: Where, after: LineId | undefined, say: (place: string) => string, next: (last: LineId) => Partial<Adding>) {
    const positions = placesFor(page, where, after, lines.length);
    const commands = lines.flatMap((line, n) => {
      const position = positions[n];
      return position ? [addLine(line, position)] : [];
    });
    const [first, last] = [commands[0], commands.at(-1)];
    if (!first || !last) return;
    onAdd(say(placeText(first.position)), commands);
    onChange({ ...adding, after: last.lineId, pasted: undefined, heldAt: atNow(), ...next(last.lineId) });
  }

  function add(event: FormEvent) {
    event.preventDefault();
    if (shown.words === "") {
      // An empty "- " ends the list.
      if (adding.text.trim() !== "") onChange({ ...adding, text: "" });
      return;
    }
    if (checkIdeaWords(shown.words) === "tooLong") return onChange({ ...adding, tooLong: true });
    const text = shown.listItem ? "- " : "";
    // A heading goes where the box is, like any line, and the next lines go under it (review 4, Q1).
    if (shown.kind === "heading") return addLines([shown], adding.where, adding.after, () => `Added a heading: ${shown.words}.`, (lineId) => ({ where: lineId, escape: undefined, text }));
    addLines([shown], adding.where, adding.after, (place) => `Added${place}: ${shown.label}.`, () => ({ text }));
  }

  /** A paste of several lines is shown first, each chosen as Plain (a list item stays one), in order. */
  function paste(event: ClipboardEvent<HTMLInputElement>) {
    const text = event.clipboardData.getData("text");
    if (!/[\r\n]/.test(text)) return;
    event.preventDefault();
    const pasted = text.split(/\r?\n|\r/).map((each) => infer(each, undefined, "plain")).filter((each) => each.words !== "");
    if (pasted.length === 0) return;
    if (pasted.some((each) => checkIdeaWords(each.words) === "tooLong")) return onChange({ ...adding, tooLong: true });
    onChange({ ...adding, pasted, tooLong: false });
  }

  const addPasted = (pasted: Inferred[]) => addLines(pasted, adding.where, adding.after, (place) => `Added ${pasted.length} lines${place}.`, () => ({}));


  if (adding.pasted) {
    const { pasted } = adding;
    return (
      <div className="add-box">
        <ul className="pasted" aria-label="Pasted lines">
          {pasted.map((line, n) => (
            // A pasted line has no id yet, and the list doesn't change while it's shown.
            // oxlint-disable-next-line react/no-array-index-key
            <li key={n}>
              {line.listItem && <span aria-hidden="true">• </span>}
              {line.words}
              <span className="meta">{line.label}</span>
            </li>
          ))}
        </ul>
        <div className="field-row">
          <button type="button" className="btn btn-primary" onClick={() => addPasted(pasted)}>
            Add {pasted.length} lines
          </button>
          <button type="button" className="btn" onClick={() => onChange({ ...adding, pasted: undefined })}>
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
        <button type="submit" className="btn btn-primary">
          Add
        </button>
      </div>
      {/* The typing stays in the box, so Enter adds rather than taps the label again (ui test 2, N3). */}
      <button
        type="button"
        className="kind-label"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => (onChange({ ...adding, escape: switchTo[shown.kind] }), box.current?.focus({ preventScroll: true }))}
      >
        {shown.label} <span className="quiet">· make it {switchTo[shown.kind] === "tick" ? "a Tick" : "Plain"}</span>
      </button>
      {adding.tooLong && <p role="alert">A line can be up to 1,000 characters.</p>}
      <div className="field-row">
        {/* Always shown, so where a line goes is never a surprise (Scott, 16 Dec). */}
        <label htmlFor="add-where">Where</label>
        <select id="add-where" value={adding.where} onChange={(event) => onChange({ ...adding, where: event.target.value as Where, after: undefined, escape: undefined, heldAt: atNow() })}>
          <option value="top">Top of the page</option>
          {headings.map((heading) => (
            <option key={heading.id} value={heading.id}>
              Under {heading.words}
            </option>
          ))}
          <option value="end">At the end</option>
        </select>
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </div>
    </form>
  );
}
