import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DrawerApi, IdeaShown } from "../backend";
import { checkIdeaWords, type ActivityId, type CircleId, type IdeaId } from "../domain";
import { useIdeas } from "./use-ideas";

/** As in the prototype: long enough to reach Undo, short enough not to linger. */
const toastMs = 6000;

/** Capture one sentence, see your own Ideas, and delete one with Undo, straight away or from the Deleted row (P16). */
export function IdeasTab({
  api,
  circleId,
  onUnsaved = () => {},
}: {
  api: DrawerApi;
  circleId: CircleId;
  /** Told whenever there start or stop being changes the server hasn't answered, so Sign out can warn. */
  onUnsaved?: (unsaved: boolean) => void;
}) {
  const ideas = useIdeas(api, circleId, onUnsaved);
  // Double-tap guards (ENGINEERING §4): the Ideas deleted on screen, and the Deletes already undone.
  const deleting = useRef(new Set<IdeaId>());
  const undone = useRef(new Set<ActivityId>());
  const box = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<IdeaId>();
  const [tooLong, setTooLong] = useState(false);
  /** The Delete the toast offers to undo. */
  const [deleted, setDeleted] = useState<{ ideaId: IdeaId; deleteId: ActivityId }>();
  const [showDeleted, setShowDeleted] = useState(false);

  useEffect(() => {
    if (deleted === undefined) return;
    const timer = setTimeout(() => setDeleted(undefined), toastMs);
    return () => clearTimeout(timer);
  }, [deleted]);

  async function add(event: FormEvent) {
    event.preventDefault();
    const input = box.current;
    if (input === null) return;
    // Read and cleared straight from the box, so a second submit before React re-renders finds it empty.
    const text = input.value;
    const check = checkIdeaWords(text);
    setTooLong(check === "tooLong");
    if (check !== "ok") return;
    input.value = "";
    input.focus();
    if (!(await ideas.capture(text)) && input.value === "") input.value = text;
  }

  function deleteIdea(idea: IdeaShown) {
    if (deleting.current.has(idea.id)) return;
    deleting.current.add(idea.id);
    setOpen(undefined);
    const { deleteId, saved } = ideas.deleteIdea(idea.id);
    setDeleted({ ideaId: idea.id, deleteId });
    void saved.then((done) => {
      if (done) return;
      // No Undo for a Delete the server refused, and the Idea can be deleted again.
      deleting.current.delete(idea.id);
      setDeleted((shown) => (shown?.deleteId === deleteId ? undefined : shown));
    });
  }

  function undo(ideaId: IdeaId, deleteId: ActivityId) {
    if (undone.current.has(deleteId)) return;
    undone.current.add(deleteId);
    deleting.current.delete(ideaId);
    setDeleted((shown) => (shown?.deleteId === deleteId ? undefined : shown));
    ideas.undo(ideaId, deleteId);
  }

  if (ideas.list === "notMember") return <p>Ask someone for an invite.</p>;
  const unsorted = typeof ideas.list === "string" ? [] : ideas.list.filter((idea) => idea.state === "unsorted");
  const deletedIdeas = typeof ideas.list === "string" ? [] : ideas.list.filter((idea) => idea.state === "deleted");
  return (
    <>
      {ideas.list === "loading" && <p className="quiet">Loading your ideas…</p>}
      {ideas.list === "failed" && (
        <p role="alert">
          Couldn't load your ideas. Check your connection.
          <button type="button" className="link" onClick={ideas.retryLoad}>
            Try again
          </button>
        </p>
      )}
      {typeof ideas.list !== "string" && (
        <>
          <form className="field-row" onSubmit={add}>
            <label className="visually-hidden" htmlFor="idea-text">
              New idea
            </label>
            <input id="idea-text" ref={box} autoComplete="off" placeholder="+ New idea…" onChange={() => setTooLong(false)} />
            <button type="submit" className="btn btn-secondary">
              Add
            </button>
          </form>
          {tooLong && <p role="alert">An idea can be up to 1,000 characters.</p>}
          <p className="hint">Only you can see your ideas.</p>
          {unsorted.length === 0 ? (
            <p className="quiet empty">No ideas yet.</p>
          ) : (
            <ul className="rows" aria-label="Your ideas">
              {unsorted.map((idea) => (
                <li key={idea.id}>
                  <button
                    type="button"
                    className="row"
                    aria-expanded={open === idea.id}
                    onClick={() => setOpen(open === idea.id ? undefined : idea.id)}
                  >
                    {idea.text}
                  </button>
                  {open === idea.id && (
                    <div className="choices">
                      <button type="button" className="btn btn-secondary" onClick={() => deleteIdea(idea)}>
                        Delete
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {deletedIdeas.length > 0 && (
            <>
              <button type="button" className="fold" aria-expanded={showDeleted} onClick={() => setShowDeleted(!showDeleted)}>
                Deleted
              </button>
              {showDeleted && (
                <ul className="rows" aria-label="Deleted ideas">
                  {deletedIdeas.map(({ id, text, deletedIn }) => (
                    <li key={id} className="deleted">
                      <span>{text}</span>
                      {/* An Idea deleted before Deletes kept their id has nothing to take back. */}
                      {deletedIn && (
                        <button type="button" className="link" onClick={() => undo(id, deletedIn)}>
                          Undo
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
      {ideas.failing && (
        <p role="alert">
          Not saved yet. Check your connection.
          <button type="button" className="link" onClick={ideas.tryAgain}>
            Try again
          </button>
        </p>
      )}
      {ideas.problem && <p role="alert">{ideas.problem}</p>}
      {deleted && (
        <output className="toast">
          Deleted.
          <button type="button" className="toast-undo" onClick={() => undo(deleted.ideaId, deleted.deleteId)}>
            Undo
          </button>
        </output>
      )}
    </>
  );
}
