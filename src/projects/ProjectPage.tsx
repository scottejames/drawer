import { useEffect, useRef, useState } from "react";
import { goesAfter, lastActionOn, linkedPart, linkName, projectPage, whereAfter, type Inferred, type Line, type LineId, type PersonId, type ProjectId } from "../domain";
import { freshId } from "../fresh-id";
import { LoadFailed } from "../notices";
import { AddBox, type Adding } from "./AddBox";
import { keepWords, keptWords } from "./kept-words";
import { LineEditor } from "./LineEditor";
import type { useUndoable } from "./undoable";
import type { Projects } from "./use-projects";
import { addedRuns, dayWord } from "./who-when";

/** One Project's page: its lines in order, with who added them, ticks, and a way back from every change (P16). */
export function ProjectPage({
  projects,
  undoable,
  projectId,
  adding: startAdding,
  onBack,
}: {
  projects: Projects;
  undoable: ReturnType<typeof useUndoable>;
  projectId: ProjectId;
  /** A Project just made opens with the add box (Scott, 16 Dec). */
  adding?: true;
  onBack: () => void;
}) {
  const { openPage, typed } = projects;
  const { perform } = undoable;
  const circleId = projects.snapshot.circle.id;
  /** "today" is the day the page was opened. */
  const [now] = useState(() => new Date());
  const [adding, setAdding] = useState<Adding | undefined>(() => (startAdding ? { where: "top", text: "" } : undefined));
  /** The line last added or changed here in this visit: the add box opens in its section. */
  const [touched, setTouched] = useState<LineId>();
  const [editing, setEditing] = useState<LineId>();
  const [restored, setRestored] = useState(false);
  const [takenPaste, setTakenPaste] = useState<readonly Inferred[]>();
  /** The line whose editor just closed: the focus goes back to it, not to the page (ui test 2, N3). */
  const closedEditor = useRef<LineId>(undefined);
  useEffect(() => {
    if (editing !== undefined || closedEditor.current === undefined) return;
    document.querySelector<HTMLElement>(`[data-line="${closedEditor.current}"] .words`)?.focus({ preventScroll: true });
    closedEditor.current = undefined;
  }, [editing]);

  useEffect(() => openPage(projectId), [openPage, projectId]);
  // Words in the box that aren't a line yet ("- " alone is only the start of one).
  const typing = adding !== undefined && adding.text.replace(/^\s*-\s*/, "").trim() !== "";
  useEffect(() => {
    typed("add", typing);
    return () => typed("add", false);
  }, [typed, typing]);
  // Kept on this phone while the box is open, so leaving never asks and never loses them (Scott, 16 Dec).
  const addText = adding?.text;
  useEffect(() => {
    if (addText !== undefined) keepWords({ circleId, projectId }, typing ? addText : undefined);
  }, [circleId, projectId, addText, typing]);

  function mark(line: Line, type: "tickLine" | "untickLine" | "bringBackLine", text: string) {
    void perform(text, { type, id: freshId(), circleId, projectId, lineId: line.id });
  }

  /** Archive leaves the page, so words typed and not added are asked about, as leaving the app does (decision 52). */
  function archive() {
    if (projects.typing() && !window.confirm("The words you've typed aren't added yet, and archiving loses them. Archive anyway?")) return;
    void perform(`Archived ${title}.`, { type: "archiveProject", id: freshId(), circleId, projectId });
    onBack();
  }

  const status = projects.pages[projectId] ?? "loading";
  const page = projects.reader && projectPage(projects.reader, projectId, projects.snapshot);
  const reader = projects.reader;
  const who = (person: PersonId) => (person === reader ? "you" : projects.nameOf(person));
  const runs = page?.outcome === "found" && reader ? addedRuns(page.lines, reader) : new Map<string, number>();
  const lines = page?.outcome === "found" ? page.lines : [];
  /** An archived Project is read-only, with one button, Bring back (Scott, 16 Dec). */
  const archived = page?.outcome === "found" ? page.project.archived : undefined;
  const editable = status === "ready" && page?.outcome === "found" && archived === undefined;
  const title = page?.outcome === "found" ? page.project.title.trim() : "";
  // A refusal, or a note, is said where it happened: by its line, or under the title (ui and household checks, 16 Dec).
  const notice = projects.notice?.projectId === projectId ? projects.notice : undefined;
  const byLine = notice?.lineId !== undefined && lines.some((line) => line.id === notice.lineId);
  // Coming back, words kept from last time are back in their box, open: the add box's, or else a line's. Set as the
  // page is first shown, so it never shows without them.
  if (!restored && editable) {
    setRestored(true);
    const kept = keptWords({ circleId, projectId });
    const changing = lines.find((line) => line.dropped === undefined && keptWords({ circleId, projectId, line: line.id }) !== undefined);
    if (kept !== undefined) setAdding((open) => open ?? { ...whereAfter(lines, undefined), text: kept });
    else if (changing) setEditing(changing.id);
  }
  // A refused paste is shown again to add (Scott, 16 Dec), here or on coming back, once no other paste is shown.
  const refusedPaste = projects.refusedPastes[projectId];
  if (refusedPaste !== undefined && refusedPaste !== takenPaste && editable && adding?.pasted === undefined) {
    setTakenPaste(refusedPaste);
    setAdding((open) => ({ ...(open ?? { ...whereAfter(lines, undefined), text: "" }), pasted: [...refusedPaste] }));
  }
  const { pasteShown } = projects;
  useEffect(() => {
    if (takenPaste !== undefined) pasteShown(projectId, takenPaste);
  }, [pasteShown, projectId, takenPaste]);
  const said = notice && <p className={notice.quiet ? "quiet" : "problem"} role={notice.quiet ? undefined : "alert"}>{notice.text}</p>;
  // The box sits where the next line goes, so it's added next to the box, in sight (Scott, 16 Dec).
  const anchor = adding && goesAfter(lines, adding.where, adding.after);
  const addBox = adding && (
    <AddBox
      page={lines}
      adding={adding}
      onChange={setAdding}
      onAdd={(text, command, added) => {
        void perform(text, command).then((saved) => {
          // Kept by the tab, not this page, which Sam may have left by the time the answer comes.
          if (command.type === "addLines" && saved.outcome === "refused") projects.pasteRefused(projectId, added);
        });
        setTouched(command.type === "addLines" ? command.lines.at(-1)?.lineId : command.type === "addLine" ? command.lineId : undefined);
      }}
      onClose={() => setAdding(undefined)}
      ids={{ circleId, projectId }}
    />
  );
  return (
    // Room below while adding, so the page can scroll to keep the box under the finger (ui check, 16 Dec).
    <section aria-labelledby="project-title-shown" className={adding ? "adding" : undefined}>
      <button type="button" className="link back" onClick={onBack}>
        ‹ Projects
      </button>
      {page?.outcome === "found" && <h2 id="project-title-shown">{page.project.title}</h2>}
      {!byLine && said}
      {status === "loading" && <p className="quiet">{projects.failing ? "Waiting for your last change to save first." : "Loading…"}</p>}
      {(status === "notFound" || (status === "ready" && page?.outcome !== "found")) && <p>That isn't in the Drawer any more.</p>}
      {status === "failed" && <LoadFailed onRetry={() => openPage(projectId)}>Couldn't load this project. Check your connection.</LoadFailed>}
      {archived && (
        <p className="quiet">
          Archived by {who(archived.by)}, {dayWord(archived.at, now)}. Bring it back to change it.{" "}
          <button type="button" className="btn btn-secondary btn-compact" onClick={() => void perform(`Brought back ${title}.`, { type: "bringBackProject", id: freshId(), circleId, projectId })}>
            Bring back
          </button>
        </p>
      )}
      {editable && !adding && (
        <button type="button" className="btn btn-secondary add-a-line" onClick={() => setAdding({ ...whereAfter(lines, touched), text: keptWords({ circleId, projectId }) ?? "" })}>
          + Add a line
        </button>
      )}
      {/* The box at the top sits in the card too, so the first line doesn't move it (ui test 2, N5); with no lines
          and no box, there's no card (N6). */}
      {status === "ready" && page?.outcome === "found" && (lines.length > 0 || (editable && addBox)) && (
        <ul className="page" aria-label="Lines">
          {editable && anchor === undefined && addBox && (
            <li key="add-top" className="add-inline">
              {addBox}
            </li>
          )}
          {page.lines.map((line) => {
            const run = runs.get(line.id);
            const meta = [
              line.done && `done by ${who(line.done.by)}, ${dayWord(line.done.at, now)}`,
              run && `added by ${who(line.createdBy)}, ${dayWord(line.createdAt, now)}${run > 1 ? ` (${run} lines)` : ""}`,
              projects.unsaved[line.id] && "Not saved yet",
            ].filter(Boolean);
            const name = linkName(line);
            const openEditor = () => setEditing(line.id);
            return [
              <li key={line.id} data-line={line.id} className={`line ${line.kind}${line.dropped ? " dropped" : ""}${line.words === "" && line.link === undefined ? " blank" : ""}`}>
                {archived ? (
                  <span className="words">
                    {line.kind === "tick" && <span aria-hidden="true">{line.done ? "✓" : "○"}</span>}
                    {line.listItem && <span aria-hidden="true">• </span>}
                    {line.dropped ? <s>{name}</s> : name}
                    {meta.length > 0 && <span className="meta">{meta.join(" · ")}</span>}
                  </span>
                ) : editing === line.id ? (
                  <LineEditor
                    line={line}
                    lastAction={lastActionOn([line.id], page.activity)}
                    ids={{ circleId, projectId }}
                    who={who}
                    when={(at) => dayWord(at, now)}
                    send={projects.act}
                    perform={perform}
                    toast={(text, id) => undoable.offer({ text, undo: id })}
                    typed={typed}
                    said={byLine && notice?.lineId === line.id ? said : undefined}
                    onClose={(saved) => {
                      closedEditor.current = line.id;
                      setEditing(undefined);
                      if (saved) setTouched(line.id);
                    }}
                  />
                ) : line.dropped ? (
                  <>
                    <span className="words">
                      <s>{name}</s> <span className="quiet">Dropped</span>
                    </span>
                    <button type="button" className="btn btn-secondary btn-compact" onClick={() => mark(line, "bringBackLine", "Brought back.")}>
                      Bring back
                    </button>
                  </>
                ) : (
                  <>
                    {line.kind === "tick" && (
                      <button
                        type="button"
                        className="tick-box"
                        aria-pressed={line.done !== undefined}
                        aria-label={`${line.done ? "Untick" : "Tick"} ${name}`}
                        onClick={() => (line.done ? mark(line, "untickLine", "Unticked.") : mark(line, "tickLine", "Ticked."))}
                      >
                        {line.done ? "✓" : ""}
                      </button>
                    )}
                    {line.link ? (
                      // A link opens its page; Change opens the editor (Scott, 16 Dec). A heading's stays a heading.
                      <>
                        <span className="words linked">
                          {line.listItem && <span aria-hidden="true">• </span>}
                          {line.kind === "heading" ? <h3>{linkTo(line.link.url, name)}</h3> : linkTo(line.link.url, name)}
                          {meta.length > 0 && <span className="meta">{meta.join(" · ")}</span>}
                        </span>
                        <button type="button" className="btn btn-secondary btn-compact" aria-label={`Change ${name}`} onClick={openEditor}>
                          Change
                        </button>
                      </>
                    ) : line.kind === "heading" ? (
                      <h3>
                        <button type="button" className="words" onClick={openEditor}>
                          {line.words}
                        </button>
                      </h3>
                    ) : (
                      // A blank line is a small gap, opened like any line by a tap anywhere on it (Scott, 16 Dec, Q15).
                      <button type="button" className="words" aria-label={line.words === "" ? "A blank line" : undefined} onClick={openEditor}>
                        {line.listItem && <span aria-hidden="true">• </span>}
                        {line.words}
                        {meta.length > 0 && <span className="meta">{meta.join(" · ")}</span>}
                      </button>
                    )}
                  </>
                )}
                {byLine && notice?.lineId === line.id && editing !== line.id && said}
              </li>,
              editable && line.id === anchor && (
                <li key={`add-${line.id}`} className="add-inline">
                  {addBox}
                </li>
              ),
            ];
          })}
        </ul>
      )}
      {editable && (
        <button type="button" className="btn btn-secondary btn-compact" onClick={archive}>
          Archive
        </button>
      )}
    </section>
  );
}

function linkTo(url: string, name: string) {
  const { linked, rest } = linkedPart(name);
  return (
    <>
      <a className="link-name" href={url} target="_blank" rel="noopener noreferrer">
        {linked}
      </a>
      {rest && ` ${rest}`}
    </>
  );
}
