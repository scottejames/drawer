import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Saved } from "../ideas/save-watcher";
import { checkIdeaWords, infer, linkIn, linkName, wordsToEdit, type ActivityId, type Command, type Escape, type Line, type PageActivity, type ProjectId } from "../domain";
import { KindLabel } from "./AddBox";
import { freshId } from "../fresh-id";

/**
 * Changing a line: its words, with the same live label and Plain/Tick tap as adding (ADR 0005), Drop, and a way
 * back from its last change. Its words are never lost: a refused Save keeps them here.
 */
export function LineEditor({
  line,
  lastAction,
  ids,
  who,
  when,
  send,
  perform,
  toast,
  typed,
  said,
  onClose,
}: {
  line: Line;
  /** The newest action on this line, for Undo of its last change. */
  lastAction: PageActivity | undefined;
  ids: { circleId: Command["circleId"]; projectId: ProjectId };
  who: (person: Line["createdBy"]) => string;
  when: (at: Line["createdAt"]) => string;
  send: (command: Command) => Promise<Saved>;
  /** Sends them with a toast; an Undo's toast (`undoing`) offers Redo. */
  perform: (text: string, commands: Command[], undoing?: boolean) => void;
  /** A toast whose Undo takes back these actions, already sent. */
  toast: (text: string, undo: ActivityId[]) => void;
  /** Tells the page there are words here a reload would lose. */
  typed: (box: "edit", words: boolean) => void;
  /** Why the last Save didn't happen: said by the words, above the buttons, so it's on screen on a phone. */
  said?: ReactNode;
  onClose: (saved?: boolean) => void;
}) {
  // A link's name box shows its name as the page does (title or site), so a bare link never opens as a blank line.
  const name = line.link ? linkName({ ...line, link: line.link }) : line.words;
  const [opened] = useState(() => wordsToEdit({ ...line, words: name }));
  const [text, setText] = useState(opened);
  const typing = text !== opened;
  useEffect(() => {
    typed("edit", typing);
    return () => typed("edit", false);
  }, [typed, typing]);
  const [escape, setEscape] = useState<Escape>();
  const [tooLong, setTooLong] = useState(false);
  /** The line's last change when the editor opened: a Save names it, so anyone's change since is never overwritten. */
  const [seen, setSeen] = useState(() => line.earlier.at(-1)?.activityId);
  const now = useRef(line);
  useEffect(() => {
    now.current = line;
  });
  const busy = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  // Ready to type (ui check, 16 Dec).
  useEffect(() => input.current?.focus(), []);

  // Read under the rules of the day, and Save does what the label shows (Scott, 16 Dec, Q14). A link's kind is judged
  // with its address back in, as typing did, so "Read this: https://…" stays Plain (ui test 4); the name is then the
  // words without it.
  const url = line.link?.url;
  const read = infer(url === undefined ? text : withAddress(text, url, line.kind), undefined, escape);
  const shown = url === undefined ? read : { ...read, words: linkIn(read.words).words };
  const unticks = line.done !== undefined && shown.kind !== "tick";
  const label = unticks && line.done ? `${shown.label} · no longer ticked (was done by ${who(line.done.by)})` : shown.label;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy.current || shown.words === "") return;
    if (checkIdeaWords(shown.words) === "tooLong") return setTooLong(true);
    if (shown.words === name && shown.kind === line.kind && shown.listItem === line.listItem) return onClose();
    busy.current = true;
    const id = freshId<ActivityId>();
    const saved = await send({
      type: "changeLine",
      id,
      ...ids,
      lineId: line.id,
      words: shown.words,
      kind: shown.kind,
      ...(shown.listItem && { listItem: true }),
      ...(seen && { lastChange: seen }),
      ...(unticks && { untick: true }),
    });
    busy.current = false;
    if (saved.outcome === "accepted") {
      toast(`Saved: ${shown.label}.`, [id]);
      return onClose(true);
    }
    // Refused: the page has been read again. The words stay, and a second Save is made knowing what's there now.
    setSeen(now.current.earlier.at(-1)?.activityId);
  }

  const changed = lastAction?.verb === "line.changed" ? lastAction : undefined;
  return (
    <form className="line-editor" onSubmit={save}>
      <label className="visually-hidden" htmlFor="line-words">
        {line.link ? "Link name" : "Words"}
      </label>
      <input id="line-words" ref={input} autoComplete="off" value={text} onChange={(event) => (setText(event.target.value), setTooLong(false))} />
      <KindLabel shown={{ ...shown, label }} onTap={(tapped) => (setEscape(tapped), input.current?.focus({ preventScroll: true }))} />
      {/* The name above, the address apart: a new name keeps it (Scott, 16 Dec). */}
      {line.link && (
        <p className="meta">
          Link: <span className="address">{line.link.url}</span>
        </p>
      )}
      {tooLong && <p role="alert">A line can be up to 1,000 characters.</p>}
      {said}
      {changed && (
        <p className="meta">
          Changed by {who(changed.by)}, {when(changed.at)}
          <button type="button" className="btn btn-secondary btn-compact" onClick={() => (perform("Undone.", [{ type: "takeBack", id: freshId(), ...ids, activityId: changed.id }], true), onClose())}>
            Undo that change
          </button>
        </p>
      )}
      <div className="field-row">
        <button type="submit" className="btn btn-primary">
          Save
        </button>
        <button type="button" className="btn" onClick={() => (perform("Dropped.", [{ type: "dropLine", id: freshId(), ...ids, lineId: line.id }]), onClose(true))}>
          Drop
        </button>
        <button type="button" className="btn" onClick={() => onClose()}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** The name box's words with the address put back where typing had it: before a heading's ":", otherwise at the end. */
function withAddress(text: string, url: string, kind: Line["kind"]): string {
  return kind === "heading" && /:\s*$/u.test(text) ? text.replace(/\s*:\s*$/u, ` ${url}:`) : `${text} ${url}`;
}
