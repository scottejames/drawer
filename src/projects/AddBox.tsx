import { useEffect, useRef, type ClipboardEvent, type FormEvent } from "react";
import { checkIdeaWords, infer, placesFor, sectionOf, type Command, type Escape, type Line, type LineId, type ProjectId, type Where } from "../domain";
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
  const shown = infer(adding.text, sectionOf(page, adding.where), adding.escape);
  const headings = page.filter((line) => line.kind === "heading" && line.dropped === undefined);
  const whereText = adding.where === "top" ? "at the top" : adding.where === "end" ? "at the end" : `under ${headings.find((line) => line.id === adding.where)?.words ?? "it"}`;

  // The box follows what's added: it's made again under the new line, takes the focus, and scrolls only as far
  // as needed to be seen (P20).
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: "nearest" });
  }, []);

  const addLine = (lineId: LineId, line: { words: string; kind: Line["kind"]; listItem?: true }, position: Line["position"]): Command => ({
    type: "addLine",
    id: freshId(),
    ...ids,
    lineId,
    words: line.words,
    kind: line.kind,
    ...(line.listItem && { listItem: true }),
    position,
  });

  function add(event: FormEvent) {
    event.preventDefault();
    if (shown.words === "") {
      // An empty "- " ends the list.
      if (adding.text.trim() !== "") onChange({ ...adding, text: "" });
      return;
    }
    if (checkIdeaWords(shown.words) === "tooLong") return onChange({ ...adding, tooLong: true });
    const lineId = freshId<LineId>();
    // A new heading goes at the end, and the next lines go under it.
    const [position] = shown.kind === "heading" ? placesFor(page, "end") : placesFor(page, adding.where, adding.after);
    if (position === undefined) return;
    onAdd(`Added ${shown.kind === "heading" ? "a heading" : whereText}: ${shown.label}.`, [addLine(lineId, shown, position)]);
    const next = shown.kind === "heading" ? { where: lineId, escape: undefined } : {};
    onChange({ ...adding, after: lineId, ...next, text: shown.listItem ? "- " : "" });
  }

  /** A paste of several lines adds each one, chosen as Plain (a list item stays one), in order. */
  function paste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData("text");
    if (!/[\r\n]/.test(pasted)) return;
    event.preventDefault();
    const lines = pasted.split(/\r?\n|\r/).map((each) => infer(each, undefined, "plain")).filter((each) => each.words !== "");
    if (lines.length === 0) return;
    if (lines.some((each) => checkIdeaWords(each.words) === "tooLong")) return onChange({ ...adding, tooLong: true });
    const positions = placesFor(page, adding.where, adding.after, lines.length);
    const lineIds = lines.map(() => freshId<LineId>());
    const commands = lines.flatMap((line, n) => {
      const [lineId, position] = [lineIds[n], positions[n]];
      return lineId && position ? [addLine(lineId, line, position)] : [];
    });
    onAdd(`Added ${commands.length} lines as plain text ${whereText}.`, commands);
    onChange({ ...adding, after: lineIds.at(-1), tooLong: false });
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
      <button type="button" className="kind-label" onClick={() => onChange({ ...adding, escape: switchTo[shown.kind] })}>
        {shown.label} <span className="quiet">· make it {switchTo[shown.kind] === "tick" ? "a Tick" : "Plain"}</span>
      </button>
      {adding.tooLong && <p role="alert">A line can be up to 1,000 characters.</p>}
      <div className="field-row">
        {headings.length > 0 && (
          <>
            <label htmlFor="add-where">Where</label>
            <select id="add-where" value={adding.where} onChange={(event) => onChange({ ...adding, where: event.target.value as Where, after: undefined, escape: undefined })}>
              <option value="top">Top of the page</option>
              {headings.map((heading) => (
                <option key={heading.id} value={heading.id}>
                  Under {heading.words}
                </option>
              ))}
              <option value="end">At the end</option>
            </select>
          </>
        )}
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </div>
    </form>
  );
}
