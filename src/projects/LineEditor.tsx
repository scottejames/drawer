import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Saved } from "../ideas/save-watcher";
import { checkIdeaWords, lineProblem, linesOf, linkName, localDateFrom, type ActivityId, type Command, type Line, type LineProblem, type PageActivity, type PersonId, type ProjectId } from "../domain";
import { freshId } from "../fresh-id";

/** The menu's boxes as typed, "" for none: the line's text and its kind's fields. The kind isn't here. */
export interface Typed {
  words: string;
  date: string;
  todo: string;
  waitOn: string;
  url: string;
}

const typedOf = (line: Line): Typed => ({ words: line.words, date: line.date ?? "", todo: line.todo ?? "", waitOn: line.waitOn ?? "", url: line.link?.url ?? "" });
const same = (a: Typed, b: Typed) => a.words === b.words && a.date === b.date && a.todo === b.todo && a.waitOn === b.waitOn && a.url === b.url;
/** As Save sends them: trimmed, and words nobody can see are none, so a link shows its name and a Date only its day. */
const trimmed = ({ words, waitOn, url, ...rest }: Typed): Typed => ({ ...rest, words: checkIdeaWords(words) === "blank" ? "" : words.trim(), waitOn: waitOn.trim(), url: url.trim() });

/** What the menu says of the action its Undo takes back ("Chased by Sam, Mon"), and its button. */
const undoes: Partial<Record<PageActivity["verb"], { did: string; button: (action: PageActivity) => string }>> = {
  "line.changed": { did: "Changed", button: () => "Undo that change" },
  "line.chased": { did: "Chased", button: () => "Undo that change" },
  "line.moved": { did: "Moved", button: () => "Undo that move" },
  "line.added": { did: "Added", button: () => "Undo adding it" },
  "lines.added": { did: "Added", button: (action) => `Undo adding these ${linesOf(action).length} lines` },
};

/** Why Save can't send what's typed, said in the menu. */
const problems: Record<LineProblem, string> = {
  tooLong: "A line can be up to 1,000 characters.",
  noDay: "A Date needs its day.",
  notADay: "Type the whole date, year and all.",
  noName: "Say who it's waiting on.",
  badAddress: "Type the whole address, starting https://",
  noWords: "Type some words, or Drop the line.",
  invalid: "That can't be saved.",
};

/**
 * The line's menu edits the line in its own terms: its text, words only (nothing typed here is read), and only the
 * fields its kind has: a Tick's date and who it's for, a Date's day, a Waiting on's name with I chased them and
 * Still waiting? No, a link's name and address. The kind never changes. One Save, "Saved."; Move; Drop; the Undo of its
 * newest change, or of your own Add or paste; Close. Save closes the menu at once, with or without signal; a refused
 * Save opens it again with what was typed (`held`), which is never kept on the phone.
 */
export function LineEditor({
  line,
  undoable,
  ids,
  who,
  when,
  perform,
  onRefused,
  held,
  typing,
  said,
  members,
  onMove,
  onClose,
}: {
  line: Line;
  /** The change, chase or your own Add the menu offers to undo (`menuUndo`). */
  undoable: PageActivity | undefined;
  ids: { circleId: Command["circleId"]; projectId: ProjectId };
  who: (person: Line["createdBy"]) => string;
  when: (at: Line["createdAt"]) => string;
  /** Sends it with a toast, and settles with the server's answer; an Undo's toast (`undoing`) offers Redo. */
  perform: (text: string, command: Command, undoing?: boolean) => Promise<Saved>;
  /** Holds what was typed, after the server refused its Save, to open this menu again with it. */
  onRefused: (typed: Typed) => void;
  /** What was typed before a refused Save, to start from. */
  held?: Typed;
  /** Tells the page there are words here a reload would lose. */
  typing: (box: "edit", words: boolean) => void;
  /** Why the last Save didn't happen: said by the words, above the buttons, so it's on screen on a phone. */
  said?: ReactNode;
  /** Who a Tick can be for: the current Members, "You" for the reader, and anyone who has left it's still for. */
  members: readonly { personId: PersonId; name: string }[];
  /** Closes the menu and lifts the line to move it (ADR 0007 D2); none for a section too big to move at once. */
  onMove?: () => void;
  onClose: (saved?: boolean) => void;
}) {
  /** The boxes as the menu opened: Save with nothing changed sends nothing. */
  const [opened] = useState(() => typedOf(line));
  const [draft, setDraft] = useState(() => held ?? opened);
  /** The line's last change when the menu opened: Save names it, so anyone's change since is never overwritten. */
  const [seen] = useState(() => line.earlier.at(-1)?.activityId);
  const [problem, setProblem] = useState<string>();
  const edited = !same(draft, opened);
  useEffect(() => {
    typing("edit", edited);
    return () => typing("edit", false);
  }, [typing, edited]);
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  // A Date or a Waiting on is usually tapped for its buttons or its day, so the keyboard stays down and the menu
  // itself has the focus; any other line is ready to type.
  const forButtons = line.kind === "date" || line.kind === "waitingOn";
  useEffect(() => {
    if (forButtons) form.current?.focus({ preventScroll: true });
    else input.current?.focus();
  }, [forButtons]);

  const set = (typed: Partial<Typed>) => (setDraft({ ...draft, ...typed }), setProblem(undefined));
  /** One tap on the line, sent with its toast; the menu closes, and the line shows what it did. */
  const tap = (message: string, command: Command) => (void perform(message, command), onClose(true));
  const onLine = { id: freshId<ActivityId>(), ...ids, lineId: line.id };

  function save(event: FormEvent) {
    event.preventDefault();
    const sending = trimmed(draft);
    const { words, date, todo, waitOn, url } = sending;
    const fields = { words, ...(todo && { todo: todo as PersonId }), ...(line.kind === "waitingOn" && { waitOn }), ...(line.link && { url }) };
    const why = lineProblem({ kind: line.kind, ...fields, ...(date && { date }) });
    if (why) return setProblem(problems[why]);
    if (same(sending, opened)) return onClose();
    onClose(true);
    const day = localDateFrom(date);
    const command: Command = { type: "changeLine", ...onLine, ...fields, ...(day && { date: day }), ...(seen && { lastChange: seen }) };
    void perform("Saved.", command).then((saved) => saved.outcome === "refused" && onRefused(draft));
  }

  const undo = undoable && undoes[undoable.verb];
  const named = line.link !== undefined;
  return (
    // Our own words say what Save needs, not the browser's bubble over the address box.
    <form ref={form} tabIndex={-1} className="line-editor" noValidate onSubmit={save}>
      <div className="field-row">
        <label htmlFor="line-words">{named ? "Link name, words only" : "Words only"}</label>
        <input
          id="line-words"
          ref={input}
          autoComplete="off"
          value={draft.words}
          placeholder={named ? linkName({ words: "", link: line.link }) : undefined}
          onChange={(event) => set({ words: event.target.value })}
        />
      </div>
      {named && (
        <div className="field-row">
          <label htmlFor="line-url">Link address</label>
          <input id="line-url" type="url" autoComplete="off" value={draft.url} onChange={(event) => set({ url: event.target.value })} />
        </div>
      )}
      {(line.kind === "tick" || line.kind === "date") && (
        <div className="field-row">
          <label htmlFor="line-date">Date</label>
          <input id="line-date" type="date" value={draft.date} onChange={(event) => set({ date: event.target.value })} />
          {/* A Tick's date can be taken away; a Date is its day. */}
          {line.kind === "tick" && draft.date && (
            <button type="button" className="btn btn-secondary btn-compact" onClick={() => set({ date: "" })}>
              No date
            </button>
          )}
        </div>
      )}
      {line.kind === "tick" && (
        <div className="field-row">
          <label htmlFor="line-for">For</label>
          <select id="line-for" value={draft.todo} onChange={(event) => set({ todo: event.target.value })}>
            <option value="">No one</option>
            {members.map((member) => (
              <option key={member.personId} value={member.personId}>
                {member.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {line.kind === "waitingOn" && (
        <>
          <div className="field-row">
            <label htmlFor="line-wait-on">Waiting on</label>
            <input id="line-wait-on" autoComplete="off" value={draft.waitOn} onChange={(event) => set({ waitOn: event.target.value })} />
          </div>
          <div className="field-row">
            <button type="button" className="btn btn-secondary" onClick={() => tap("Chased.", { type: "chase", ...onLine })}>
              I chased them
            </button>
            <span>Still waiting?</span>
            <button type="button" className="btn btn-secondary" aria-label="Still waiting? No" onClick={() => tap(line.waitOn ? `No longer waiting on ${line.waitOn}.` : "No longer waiting.", { type: "stopWaiting", ...onLine })}>
              No
            </button>
          </div>
        </>
      )}
      {problem && <p role="alert">{problem}</p>}
      {said}
      {undo && undoable && (
        <p className="meta">
          {undo.did} by {who(undoable.by)}, {when(undoable.at)}
          <button type="button" className="btn btn-secondary btn-compact" onClick={() => (void perform("Undone.", { type: "takeBack", id: freshId(), ...ids, activityId: undoable.id }, true), onClose())}>
            {undo.button(undoable)}
          </button>
        </p>
      )}
      <div className="field-row">
        <button type="submit" className="btn btn-primary">
          Save
        </button>
        {onMove && (
          <button type="button" className="btn btn-secondary" onClick={onMove}>
            Move
          </button>
        )}
        <button type="button" className="btn btn-secondary" onClick={() => tap(`Dropped ${linkName(line)}.`, { type: "dropLine", id: freshId(), ...ids, lineId: line.id })}>
          Drop
        </button>
        <button type="button" className="link" onClick={() => onClose()}>
          Close
        </button>
      </div>
    </form>
  );
}
