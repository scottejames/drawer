import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Saved } from "../ideas/save-watcher";
import { checkIdeaWords, dayLabel, inferInMenu, linkName, linkToEdit, menuSave, withDatePicked, type ActivityId, type Command, type Line, type LocalDate, type PageActivity, type ProjectId, type Reading } from "../domain";
import { KindLabel } from "./AddBox";
import { keepWords, keptMenu, keptWords } from "./kept-words";
import { freshId } from "../fresh-id";

/** What the line's menu names its newest action by ("Chased by Sam, Mon"), for the Undo anyone can use. */
const doneAs: Partial<Record<string, string>> = { "line.changed": "Changed", "line.chased": "Chased", "line.dateChanged": "Date changed" };

/**
 * The line's menu: its words, with the same live label and taps as adding (ADR 0005), Drop, a way back from its last
 * change, and what its kind offers: a Date's date, I chased them, and Still waiting? No. One Save keeps everything
 * changed here (#25, #26): a date picked is written into the words, so the box and its label show what Save does. Save
 * closes the menu at once, with or without signal; what was typed is kept on the phone until the server accepts it,
 * and a refused Save opens the menu again with it (`reopen`), so it's never lost.
 */
export function LineEditor({
  line,
  undoable,
  ids,
  who,
  when,
  perform,
  reopen,
  typed,
  said,
  reading,
  onClose,
}: {
  line: Line;
  /** The change, chase or Change date the menu offers to undo, for anyone (`menuUndo`). */
  undoable: PageActivity | undefined;
  ids: { circleId: Command["circleId"]; projectId: ProjectId };
  who: (person: Line["createdBy"]) => string;
  when: (at: Line["createdAt"]) => string;
  /** Sends it with a toast, and settles with the server's answer; an Undo's toast (`undoing`) offers Redo. */
  perform: (text: string, command: Command, undoing?: boolean) => Promise<Saved>;
  /** Opens this menu again, after the server refused its Save. */
  reopen: () => void;
  /** Tells the page there are words here a reload would lose. */
  typed: (box: "edit", words: boolean) => void;
  /** Why the last Save didn't happen: said by the words, above the buttons, so it's on screen on a phone. */
  said?: ReactNode;
  reading: Reading | undefined;
  onClose: (saved?: boolean) => void;
}) {
  // A link's name box shows its name as the page does (title or site), so a bare link never opens as a blank line.
  const asNow = linkToEdit(line);
  // Words changed and not saved are kept on this phone, and come back here (Scott, 16 Dec).
  const box = { ...ids, line: line.id };
  const [restored] = useState(() => keptMenu(box));
  const [opened, setOpened] = useState(restored.opened ?? asNow);
  const [text, setText] = useState(() => keptWords(box) ?? opened);
  const typing = text !== opened;
  useEffect(() => {
    typed("edit", typing);
    return () => typed("edit", false);
  }, [typed, typing]);
  const [escape, setEscape] = useState(restored.escape);
  /** A date picked here: kept as the line's own date, so a past one is still read as a date. */
  const [picked, setPicked] = useState(restored.picked);
  const { circleId, projectId } = ids;
  useEffect(
    () => keepWords({ circleId, projectId, line: line.id }, typing ? text : undefined, { opened, ...(picked && { picked }), ...(escape && { escape }) }),
    [circleId, projectId, line.id, typing, text, opened, picked, escape],
  );
  const [tooLong, setTooLong] = useState(false);
  /** The line's last change when the editor opened: a Save names it, so anyone's change since is never overwritten. */
  const [seen, setSeen] = useState(() => line.earlier.at(-1)?.activityId);
  /** The line as the box opened it, which Save compares the box with: a date it changes is Change date's `from`. */
  const [base, setBase] = useState(line);
  /** A date being typed in the Date field that the words can't say yet (the year 202 on the way to 2028): shown there, never written. */
  const [typingDate, setTypingDate] = useState<string>();
  // The line changed under the editor, by someone else or on another device (sim Jo, 16 Dec): with nothing typed, the
  // box shows it as it is now; typed words stay, and the line as it is now shows under them.
  if (asNow !== opened && !typing) {
    setOpened(asNow);
    setText(asNow);
    setSeen(line.earlier.at(-1)?.activityId);
    setBase(line);
    setPicked(undefined);
  }
  const input = useRef<HTMLInputElement>(null);
  // A Date or a Waiting on is usually tapped for its buttons, so the keyboard stays down; any other line is ready to type (ui check, 16 Dec).
  const forButtons = line.date !== undefined || line.kind === "waitingOn";
  useEffect(() => {
    if (!forButtons) input.current?.focus();
  }, [forButtons]);

  // As saved until the words are edited or the label tapped (P19), then read under the rules of the day; Save does
  // what the label shows (Scott, 16 Dec, Q14).
  const kept = picked ? { ...line, date: picked } : line;
  const shown = inferInMenu(text, kept, escape, reading);
  const unticks = line.done !== undefined && shown.kind !== "tick";
  const label = unticks && line.done ? `${shown.label} · no longer ticked (was done by ${who(line.done.by)})` : shown.label;

  /** One tap on the line, sent with its toast; the menu closes, and the line shows what it did. */
  const tap = (message: string, command: Command) => (void perform(message, command), onClose(true));
  const onLine = { id: freshId<ActivityId>(), ...ids, lineId: line.id };

  function save(event: FormEvent) {
    event.preventDefault();
    if (shown.words === "" && !line.link) return;
    if (checkIdeaWords(shown.words) === "tooLong") return setTooLong(true);
    const sending = menuSave(base, shown);
    if (sending.send === "nothing") return (keepWords(box, undefined), onClose());
    const command: Command =
      sending.send === "changeDate"
        ? { type: "changeDate", ...onLine, from: sending.from, date: sending.date, dateText: sending.dateText }
        : {
            type: "changeLine",
            ...onLine,
            words: shown.words,
            kind: shown.kind,
            ...(shown.listItem && { listItem: true }),
            ...(shown.todo && { todo: shown.todo }),
            ...(shown.date && { date: shown.date, dateText: shown.dateText }),
            ...(shown.waitOn && { waitOn: shown.waitOn }),
            ...(seen && { lastChange: seen }),
            ...(unticks && { untick: true }),
          };
    const message = sending.send === "changeDate" ? `Changed the date to ${dayLabel(sending.date, reading?.today ?? sending.date)}.` : `Saved: ${shown.label}.`;
    // Kept until the server accepts it (review of #25-#28, 4): a refusal opens the menu again, as it was.
    const menu = { opened, ...(picked && { picked }), ...(escape && { escape }) };
    keepWords(box, text, menu);
    onClose(true);
    void perform(message, command).then((saved) => {
      const keptNow = keptWords(box);
      if (saved.outcome !== "refused") return keptNow === text && keepWords(box, undefined);
      if (keptNow === undefined) keepWords(box, text, menu);
      reopen();
    });
  }

  const changed = undoable && doneAs[undoable.verb];
  /**
   * The picker shows the date the words have now, and a date picked goes into the words, where Save finds it. A day
   * the words can't say, or none, is only shown in the field while it's typed.
   */
  function pickDate(value: string) {
    const written = reading && value !== "" ? withDatePicked(text, line.dateText ?? "", value as LocalDate, reading.today) : undefined;
    setTypingDate(written === undefined ? value : undefined);
    if (written === undefined) return;
    setText(written);
    setPicked(value as LocalDate);
    setEscape(undefined);
    setTooLong(false);
  }
  return (
    <form className="line-editor" onSubmit={save}>
      {line.date && (
        <div className="field-row">
          <label htmlFor="line-date">Date</label>
          <input id="line-date" type="date" value={typingDate ?? shown.date ?? ""} onChange={(event) => pickDate(event.target.value)} />
        </div>
      )}
      {line.kind === "waitingOn" && (
        <div className="field-row">
          <button type="button" className="btn btn-secondary" onClick={() => tap("Chased.", { type: "chase", ...onLine })}>
            I chased them
          </button>
          <span>Still waiting?</span>
          <button type="button" className="btn btn-secondary" aria-label="Still waiting? No" onClick={() => tap("No longer waiting.", { type: "stopWaiting", ...onLine })}>
            No
          </button>
        </div>
      )}
      <div className="line-words">
        <label className="visually-hidden" htmlFor="line-words">
          {line.link ? "Link name" : "Words"}
        </label>
        <input id="line-words" ref={input} autoComplete="off" value={text} onChange={(event) => (setText(event.target.value), setTypingDate(undefined), setTooLong(false))} />
        {/* A bare link isn't a blank line: the label goes by the name the line shows. */}
        <KindLabel shown={{ ...shown, label, words: linkName({ ...line, words: shown.words }) }} onTap={(tapped) => (setEscape(tapped), input.current?.focus({ preventScroll: true }))} />
        {/* The name above, the address apart: a new name keeps it (Scott, 16 Dec). */}
        {line.link && (
          <p className="meta">
            Link: <span className="address">{line.link.url}</span>
          </p>
        )}
        {asNow !== opened && asNow !== text && <p className="meta">It's now: {asNow}</p>}
        {tooLong && <p role="alert">A line can be up to 1,000 characters.</p>}
        {said}
        {changed && undoable && (
          <p className="meta">
            {changed} by {who(undoable.by)}, {when(undoable.at)}
            <button type="button" className="btn btn-secondary btn-compact" onClick={() => (void perform("Undone.", { type: "takeBack", id: freshId(), ...ids, activityId: undoable.id }, true), onClose())}>
              Undo that change
            </button>
          </p>
        )}
        <div className="field-row">
          <button type="submit" className="btn btn-primary">
            Save
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => (perform("Dropped.", { type: "dropLine", id: freshId(), ...ids, lineId: line.id }), onClose(true))}>
            Drop
          </button>
          <button type="button" className="link" onClick={() => onClose()}>
            Cancel
          </button>
        </div>
      </div>
    </form>
  );
}
