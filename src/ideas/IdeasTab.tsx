import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DrawerApi, IdeaShown } from "../backend";
import { checkIdeaWords, type ActivityId, type CircleId, type IdeaId } from "../domain";
import { RetryAlert, Toast, useToast } from "../notices";
import { useIdeas } from "./use-ideas";

/**
 * Capture one sentence, see your own Ideas, and empty the list: make one a project, or delete it with Undo,
 * straight away or from the Deleted row (P16).
 */
export function IdeasTab({
  api,
  circleId,
  onUnsaved,
  making,
  onMake,
  readAgain,
  settled,
}: {
  api: DrawerApi;
  circleId: CircleId;
  /** Told whenever there start or stop being changes the server hasn't answered, so Sign out can warn. */
  onUnsaved: (unsaved: boolean) => void;
  /** Ideas being made into a Project: off the list unless that's undone. */
  making: ReadonlySet<IdeaId>;
  /** Make it a project, once this tab's changes, the Idea's capture among them, are saved (`saved`). */
  onMake: (idea: IdeaShown, saved: Promise<void>) => void;
  /** Counts the times the tab was shown again, each of which reads the list again. */
  readAgain: number;
  /** Settles once the Projects tab's changes are saved: a Make or its Undo changes an Idea too. */
  settled: () => Promise<void>;
}) {
  const ideas = useIdeas(api, circleId, onUnsaved);
  const { reload } = ideas;
  useEffect(() => {
    if (readAgain > 0) void settled().then(reload);
  }, [readAgain, reload, settled]);
  // Double-tap guards (ENGINEERING §4): the Ideas deleted on screen, and the Deletes already undone.
  const deleting = useRef(new Set<IdeaId>());
  const undone = useRef(new Set<ActivityId>());
  const box = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<IdeaId>();
  const [tooLong, setTooLong] = useState(false);
  /** The Delete the toast offers to undo. */
  const [deleted, setDeleted] = useToast<{ ideaId: IdeaId; deleteId: ActivityId }>();
  const [showDeleted, setShowDeleted] = useState(false);
  /** Refused words that didn't fit back in the box: kept on screen, never lost. */
  const [notSaved, setNotSaved] = useState<{ key: number; text: string }[]>([]);
  const keptCount = useRef(0);
  const addedAgain = useRef(new Set<number>());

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
    await capture(text);
  }

  /** The words go back in the box if it's empty, otherwise under "Not saved", if the server refuses them. */
  async function capture(text: string) {
    if (await ideas.capture(text)) return;
    if (box.current?.value === "") box.current.value = text;
    else setNotSaved((kept) => [...kept, { key: keptCount.current++, text }]);
  }

  function addAgain({ key, text }: { key: number; text: string }) {
    if (addedAgain.current.has(key)) return;
    addedAgain.current.add(key);
    setNotSaved((kept) => kept.filter((entry) => entry.key !== key));
    void capture(text);
  }

  function deleteIdea(idea: IdeaShown) {
    if (deleting.current.has(idea.id)) return;
    deleting.current.add(idea.id);
    setOpen(undefined);
    const { deleteId, saved } = ideas.deleteIdea(idea.id, settled());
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
  const unsorted = typeof ideas.list === "string" ? [] : ideas.list.filter((idea) => idea.state === "unsorted" && !making.has(idea.id));
  const deletedIdeas = typeof ideas.list === "string" ? [] : ideas.list.filter((idea) => idea.state === "deleted");
  return (
    <>
      {ideas.list === "loading" && <p className="quiet">Loading your ideas…</p>}
      {ideas.list === "failed" && (
        <RetryAlert onRetry={ideas.retryLoad}>Couldn't load your ideas. Check your connection.</RetryAlert>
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
          {notSaved.length > 0 && (
            <>
            <h2 id="not-saved" className="side-heading">
              Not saved
            </h2>
            <ul className="rows" aria-labelledby="not-saved">
              {notSaved.map((entry) => (
                <li key={entry.key} className="side-row">
                  <span>{entry.text}</span>
                  <button type="button" className="link" onClick={() => addAgain(entry)}>
                    Add again
                  </button>
                </li>
              ))}
            </ul>
            </>
          )}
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
                      <button type="button" className="btn btn-primary" onClick={() => (setOpen(undefined), onMake(idea, ideas.idle()))}>
                        Make it a project
                      </button>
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
                    <li key={id} className="side-row">
                      <span>{text}</span>
                      {/* Shown on screen before the server refused its Delete: nothing to take back. */}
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
        <RetryAlert onRetry={ideas.tryAgain}>Not saved yet. Check your connection.</RetryAlert>
      )}
      {ideas.problem && <p role="alert">{ideas.problem}</p>}
      {deleted && <Toast text="Deleted." onUndo={() => undo(deleted.ideaId, deleted.deleteId)} />}
    </>
  );
}
