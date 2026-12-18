import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Saved } from "../ideas/save-watcher";
import { checkIdeaWords, linkName, localDateFrom, urlWorks, type ActivityId, type Command, type Line, type LocalDate, type PageActivity, type PersonId, type ProjectId } from "../domain";
import { freshId } from "../fresh-id";
import { LineShown } from "./LineShown";

/** The menu's boxes as typed, "" for none: the line's text and its kind's fields (#95). The kind isn't here. */
export interface Typed {
  words: string;
  date: string;
  todo: string;
  waitOn: string;
  url: string;
}

/** What was typed in a menu whose Save the server refused: held in memory until it's shown again (R5). */
export interface Draft {
  /** The boxes as the menu opened, so it can tell what's been changed since. */
  opened: Typed;
  typed: Typed;
}

const typedOf = (line: Line): Typed => ({ words: line.words, date: line.date ?? "", todo: line.todo ?? "", waitOn: line.waitOn ?? "", url: line.link?.url ?? "" });
const same = (a: Typed, b: Typed) => a.words === b.words && a.date === b.date && a.todo === b.todo && a.waitOn === b.waitOn && a.url === b.url;
/** As Save sends them: trimmed. */
const trimmed = ({ words, waitOn, url, ...rest }: Typed): Typed => ({ ...rest, words: words.trim(), waitOn: waitOn.trim(), url: url.trim() });

/** What the line's menu names its newest action by ("Chased by Sam, Mon"), for the Undo it offers. */
const doneAs: Partial<Record<string, string>> = { "line.changed": "Changed", "line.chased": "Chased", "line.added": "Added" };

/** Why Save can't send what's typed, said in the menu; none if it can. */
function whyNot(line: Line, typed: Typed): string | undefined {
  if (checkIdeaWords(typed.words) === "tooLong") return "A line can be up to 1,000 characters.";
  if (line.kind === "date" && typed.date === "") return "A Date needs its day.";
  if (line.kind === "waitingOn" && typed.waitOn === "") return "Say who it's waiting on.";
  if (line.link && !urlWorks(typed.url)) return "Type the whole address, starting https://";
  // Words may be empty only where the row still says something: a day, a name or a link (#88).
  if (typed.words === "" && typed.date === "" && typed.waitOn === "" && typed.url === "") return "Type some words, or Drop the line.";
  return undefined;
}

/**
 * The line's menu edits the line in its own terms (#95): its text, words only (nothing typed here is read), and only
 * the fields its kind has: a Tick's date and who it's for, a Date's day, a Waiting on's name with I chased them and
 * Still waiting? No, a link's name and address. The kind never changes. One Save, "Saved."; Drop; the Undo of its
 * newest change, or of your own Add; Close. Save closes the menu at once, with or without signal; a refused Save
 * opens it again with what was typed (`held`), which is never kept on the phone (Q4).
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
  typed: typing,
  said,
  today,
  members,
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
  onRefused: (draft: Draft) => void;
  /** What was typed before a refused Save, to start from. */
  held?: Draft;
  /** Tells the page there are words here a reload would lose. */
  typed: (box: "edit", words: boolean) => void;
  /** Why the last Save didn't happen: said by the words, above the buttons, so it's on screen on a phone. */
  said?: ReactNode;
  today: LocalDate;
  /** Who a Tick can be for: the current Members, "You" for the reader. */
  members: readonly { personId: PersonId; name: string }[];
  onClose: (saved?: boolean) => void;
}) {
  const [opened, setOpened] = useState(() => held?.opened ?? typedOf(line));
  const [draft, setDraft] = useState(() => held?.typed ?? opened);
  /** The line's last change when the menu opened: Save names it, so anyone's change since is never overwritten. */
  const [seen, setSeen] = useState(() => line.earlier.at(-1)?.activityId);
  const [problem, setProblem] = useState<string>();
  const edited = !same(draft, opened);
  const changedSince = !same(typedOf(line), opened);
  useEffect(() => {
    typing("edit", edited);
    return () => typing("edit", false);
  }, [typing, edited]);
  // The line changed under the menu, by someone else or on another device (sim Jo, 16 Dec): with nothing typed, the
  // menu shows it as it is now; what was typed stays, and the line as it is now shows under it.
  if (changedSince && !edited) {
    setOpened(typedOf(line));
    setDraft(typedOf(line));
    setSeen(line.earlier.at(-1)?.activityId);
  }
  const input = useRef<HTMLInputElement>(null);
  // A Date or a Waiting on is usually tapped for its buttons or its day, so the keyboard stays down; any other line
  // is ready to type (ui check, 16 Dec).
  const forButtons = line.kind === "date" || line.kind === "waitingOn";
  useEffect(() => {
    if (!forButtons) input.current?.focus();
  }, [forButtons]);

  const set = (typed: Partial<Typed>) => (setDraft({ ...draft, ...typed }), setProblem(undefined));
  /** One tap on the line, sent with its toast; the menu closes, and the line shows what it did. */
  const tap = (message: string, command: Command) => (void perform(message, command), onClose(true));
  const onLine = { id: freshId<ActivityId>(), ...ids, lineId: line.id };

  function save(event: FormEvent) {
    event.preventDefault();
    const sending = trimmed(draft);
    const why = whyNot(line, sending);
    if (why) return setProblem(why);
    if (same(sending, opened)) return onClose();
    const { words, date, todo, waitOn, url } = sending;
    const day = localDateFrom(date);
    const fields = { words, ...(day && { date: day }), ...(todo && { todo: todo as PersonId }), ...(waitOn && { waitOn }), ...(url && { url }) };
    const kept: Draft = { opened, typed: draft };
    onClose(true);
    void perform("Saved.", { type: "changeLine", ...onLine, ...fields, ...(seen && { lastChange: seen }) }).then((saved) => saved.outcome === "refused" && onRefused(kept));
  }

  const undoneAs = undoable && doneAs[undoable.verb];
  const named = line.link !== undefined;
  return (
    // Our own words say what Save needs, not the browser's bubble over the address box.
    <form className="line-editor" noValidate onSubmit={save}>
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
          {/* A Tick's date can be taken away; a Date is its day (#95). */}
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
            <button type="button" className="btn btn-secondary" aria-label="Still waiting? No" onClick={() => tap("No longer waiting.", { type: "stopWaiting", ...onLine })}>
              No
            </button>
          </div>
        </>
      )}
      {changedSince && edited && (
        <p className="meta">
          It's now: <LineShown line={line} today={today} meta={[]} linked={false} />
        </p>
      )}
      {problem && <p role="alert">{problem}</p>}
      {said}
      {undoneAs && undoable && (
        <p className="meta">
          {undoneAs} by {who(undoable.by)}, {when(undoable.at)}
          <button type="button" className="btn btn-secondary btn-compact" onClick={() => (void perform("Undone.", { type: "takeBack", id: freshId(), ...ids, activityId: undoable.id }, true), onClose())}>
            {undoable.verb === "line.added" ? "Undo adding it" : "Undo that change"}
          </button>
        </p>
      )}
      <div className="field-row">
        <button type="submit" className="btn btn-primary">
          Save
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => tap("Dropped.", { type: "dropLine", id: freshId(), ...ids, lineId: line.id })}>
          Drop
        </button>
        <button type="button" className="link" onClick={() => onClose()}>
          Close
        </button>
      </div>
    </form>
  );
}
