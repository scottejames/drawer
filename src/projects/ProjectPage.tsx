import { useEffect, useRef, useState } from "react";
import { dateWas, dayLabel, goesAfter, keepingOpen, menuUndo, ownUndo, serverTime, timeOf, todayIn, type ActivityId, linkName, type Pasted, projectPage, whereAfter, type Line, type LineId, type PersonId, type ProjectId } from "../domain";
import { freshId } from "../fresh-id";
import { LoadFailed } from "../notices";
import { AddBox, type Adding } from "./AddBox";
import { keepWords, keptWords } from "./kept-words";
import { LineEditor } from "./LineEditor";
import { LineShown, LinkTo, lineSays } from "./LineShown";
import type { useUndoable } from "./undoable";
import type { Projects } from "./use-projects";
import { addedRuns, dayWord, dayWordOf } from "./who-when";

/** One Project's page: its lines in order, with who added them, ticks, and a way back from every change: a Drop's for 30 seconds (P16). */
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
  /** A Project just made opens with the add box. */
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
  /** The line last opened, as it was: kept on the page while open or its Save is refused, if dropped meanwhile. */
  const [opened, setOpened] = useState<Line>();
  const [restored, setRestored] = useState(false);
  const [takenPaste, setTakenPaste] = useState<readonly Pasted[]>();
  /** The line whose editor just closed: the focus goes back to it, not to the page. */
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
  // Kept on this phone while the box is open, so leaving never asks and never loses them.
  const addText = adding?.text;
  useEffect(() => {
    if (addText !== undefined) keepWords({ circleId, projectId }, typing ? addText : undefined);
  }, [circleId, projectId, addText, typing]);

  function mark(line: Line, type: "tickLine" | "untickLine", text: string) {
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
  const { timeZone } = projects.snapshot.circle;
  // What a typed line is read against: today in the Circle's time zone, and its current Members (ADR 0005).
  const members = projects.snapshot.members.filter((member) => member.leftAt === undefined);
  const today = todayIn(timeZone, now.getTime());
  const reading = { today, members };
  const forName = (person: PersonId) => (person === reader ? "For you" : `For ${projects.nameOf(person)}`);
  /** Who a Tick can be for in its menu: the current Members, and whoever has left that it's still for. */
  const forList = (line: Line) => [
    ...members.map((member) => ({ personId: member.personId, name: member.personId === reader ? "You" : member.name })),
    ...(line.todo !== undefined && !members.some((member) => member.personId === line.todo) ? [{ personId: line.todo, name: `${projects.nameOf(line.todo)} (left)` }] : []),
  ];
  // The menu's Undo, for anyone: as the server would decide a take-back sent now.
  const menuUndoOf = (line: Line) => {
    const id = freshId<ActivityId>();
    return reader && menuUndo(reader, line, projects.snapshot, { id, now: serverTime(timeOf(id)) });
  };
  const takeBack = (text: string, activityId: ActivityId, undoing = false) => void perform(text, { type: "takeBack", id: freshId(), circleId, activityId }, undoing);
  const who = (person: PersonId) => (person === reader ? "you" : projects.nameOf(person));
  const held = Object.values(projects.refusedSaves).flatMap((refused) => (refused?.line.projectId === projectId ? [refused.line] : []));
  const keep = opened !== undefined && opened.id === editing ? [opened, ...held] : held;
  const lines = page?.outcome === "found" ? keepingOpen(page.lines, keep) : [];
  const runs = reader ? addedRuns(lines, reader) : new Map<string, number>();
  /** An archived Project is read-only, with one button, Bring back. */
  const archived = page?.outcome === "found" ? page.project.archived : undefined;
  const editable = status === "ready" && page?.outcome === "found" && archived === undefined;
  const title = page?.outcome === "found" ? page.project.title.trim() : "";
  // A refusal, or a note, is said where it happened: by its line, or under the title.
  const notice = projects.notice?.projectId === projectId ? projects.notice : undefined;
  const byLine = notice?.lineId !== undefined && lines.some((line) => line.id === notice.lineId);
  // Coming back, words kept from last time are back in the add box, open. Set as the page is first shown, so it
  // never shows without them.
  if (!restored && editable) {
    setRestored(true);
    const kept = keptWords({ circleId, projectId });
    if (kept !== undefined) setAdding((open) => open ?? { ...whereAfter(lines, undefined), text: kept });
  }
  // A refused Save opens its menu again with what was typed, here or on coming back, once no other menu is open.
  const refusedSave = editable && editing === undefined ? lines.find((line) => projects.refusedSaves[line.id] !== undefined) : undefined;
  if (refusedSave) {
    setEditing(refusedSave.id);
    setOpened(refusedSave);
  }
  const { saveShown } = projects;
  useEffect(() => {
    if (editing !== undefined) saveShown(editing);
  }, [saveShown, editing]);
  // A refused paste is shown again to add, here or on coming back, once no other paste is shown.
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
  // The box sits under the line the next one goes after, so the new line appears next to it, in sight.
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
      reading={reading}
      forName={forName}
    />
  );
  return (
    // Room below while adding, so the page can scroll to keep the box under the finger.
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
      {/* The box at the top sits in the card too, so the first line doesn't move it; with no lines and no box,
          there's no card. */}
      {status === "ready" && page?.outcome === "found" && (lines.length > 0 || (editable && addBox)) && (
        <ul className="page" aria-label="Lines">
          {editable && anchor === undefined && addBox && (
            <li key="add-top" className="add-inline">
              {addBox}
            </li>
          )}
          {lines.map((line) => {
            const run = runs.get(line.id);
            const { chased } = line;
            const was = dateWas(line, page.activity, today, timeZone);
            // Your own chase or change of date has its Undo on the line; anyone's is in the line's menu.
            const undo = reader && ownUndo(line, page.activity, reader, today, timeZone);
            // Said against the Circle's today: a changed date, and a Waiting on's since and last chase.
            const meta = [
              line.todo && forName(line.todo),
              was && `was ${dayLabel(was, today)}`,
              line.since && `since ${dayWordOf(line.since, today)}`,
              chased && `chased ${dayWordOf(chased, today)}`,
              line.done && `done by ${who(line.done.by)}, ${dayWord(line.done.at, now)}`,
              run && `added by ${who(line.createdBy)}, ${dayWord(line.createdAt, now)}${run > 1 ? ` (${run} lines)` : ""}`,
              projects.unsaved[line.id] && "Not saved yet",
            ].filter((each) => typeof each === "string");
            const name = linkName(line);
            const says = lineSays(line, today);
            const shown = <LineShown line={line} link={line.link} today={today} meta={meta} />;
            const openEditor = () => (setEditing(line.id), setOpened(line));
            return [
              <li key={line.id} data-line={line.id} className={`line ${line.kind}`}>
                {archived ? (
                  <span className="words">
                    {line.kind === "tick" && <span aria-hidden="true">{line.done ? "✓" : "○"}</span>}
                    {shown}
                  </span>
                ) : editing === line.id ? (
                  <LineEditor
                    line={line}
                    undoable={menuUndoOf(line)}
                    ids={{ circleId, projectId }}
                    who={who}
                    when={(at) => dayWord(at, now)}
                    perform={perform}
                    onRefused={(draft) => projects.saveRefused(line, draft)}
                    held={projects.refusedSaves[line.id]?.typed}
                    typing={typed}
                    said={byLine && notice?.lineId === line.id ? said : undefined}
                    members={forList(line)}
                    onClose={(saved) => {
                      closedEditor.current = line.id;
                      setEditing(undefined);
                      if (saved) setTouched(line.id);
                    }}
                  />
                ) : (
                  <>
                    {line.kind === "tick" && (
                      <button
                        type="button"
                        className="tick-box"
                        aria-pressed={line.done !== undefined}
                        aria-label={`${line.done ? "Untick" : "Tick"} ${says}`}
                        onClick={() => (line.done ? mark(line, "untickLine", "Unticked.") : mark(line, "tickLine", "Ticked."))}
                      >
                        {line.done ? "✓" : ""}
                      </button>
                    )}
                    {line.link ? (
                      // A link opens its page; Change opens the menu. A heading's stays a heading.
                      <>
                        <span className="words linked">{line.kind === "heading" ? <h3><LinkTo url={line.link.url} name={name} /></h3> : shown}</span>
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
                      <button type="button" className="words" onClick={openEditor}>
                        {shown}
                      </button>
                    )}
                    {undo && (
                      <button type="button" className="btn btn-secondary btn-compact" onClick={() => takeBack("Undone.", undo, true)}>
                        Undo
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

