import { useEffect, useEffectEvent, useRef, useState } from "react";
import { byPosition, dayLabel, decide, fieldWas, goesAfter, sectionOf, type CircleSnapshot, type Command, keepingOpen, menuUndo, ownUndo, serverTime, timeOf, todayIn, type ActivityId, linkName, type Pasted, projectPage, whereAfter, type Line, type LineId, type PersonId, type Position, type ProjectId } from "../domain";
import { freshId } from "../fresh-id";
import { LoadFailed } from "../notices";
import { AddBox, count, type Adding } from "./AddBox";
import { keepWords, keptWords } from "./kept-words";
import { LineEditor } from "./LineEditor";
import { LineShown, LinkTo, lineSays } from "./LineShown";
import { movedSaid, whereSaid } from "./moving";
import type { useUndoable } from "./undoable";
import { useDrag } from "./use-drag";
import { focusRow, MoveButtons, useMove } from "./use-move";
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
  const list = useRef<HTMLUListElement>(null);
  const pageTitle = useRef<HTMLHeadingElement>(null);
  /**
   * Where the focus goes once a line's menu closes, first choice first: the line, then, if it's gone, the one that
   * takes its place, or the nearest before it. With none left, the page's title: never the page itself.
   */
  const focusNext = useRef<readonly LineId[]>(undefined);
  useEffect(() => {
    const next = focusNext.current;
    focusNext.current = undefined;
    // Another line's menu may have opened as this one closed, and has the focus itself.
    if (editing !== undefined || next === undefined) return;
    if (!next.some((id) => focusRow(list.current, id))) pageTitle.current?.focus({ preventScroll: true });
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
  const current = page?.outcome === "found" ? keepingOpen(page.lines, keep) : [];
  // While a line's menu is open or a line is moving, the page keeps the order it had: someone else's move read
  // meanwhile shows once it's over (ADR 0007 D6, P20). Lines added meanwhile take their own places.
  const [keptOrder, setKeptOrder] = useState<ReadonlyMap<LineId, Position>>();
  const inKeptOrder = (line: Line) => ({ ...line, position: keptOrder?.get(line.id) ?? line.position });
  const inOrderKept = (shown: readonly Line[]) => (keptOrder ? shown.map(inKeptOrder).toSorted(byPosition) : shown);
  const lines = inOrderKept(current);
  const runs = reader ? addedRuns(lines, reader) : new Map<string, number>();
  /** An archived Project is read-only, with one button, Bring back. */
  const archived = page?.outcome === "found" ? page.project.archived : undefined;
  const editable = status === "ready" && page?.outcome === "found" && archived === undefined;
  const title = page?.outcome === "found" ? page.project.title.trim() : "";
  // A refusal, or a note, is said where it happened: by its line, or under the title; a move's, in the toast.
  const notice = projects.notice?.projectId === projectId && !projects.notice.inToast ? projects.notice : undefined;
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

  /** The lines just moved here, marked where they landed for a moment (P20). */
  const [landed, setLanded] = useState<readonly LineId[]>([]);
  useEffect(() => {
    if (landed.length === 0) return;
    const timer = setTimeout(() => setLanded([]), 2000);
    return () => clearTimeout(timer);
  }, [landed]);
  /**
   * What Ctrl+Z can take back, newest last: moves made on this page in this visit and not refused, each with the
   * actions known as it was made, and Drops made here.
   */
  const mine = useRef<Array<{ id: ActivityId; seen: CircleSnapshot["activity"] } | { id: ActivityId; dropped: true }>>([]);
  /** What the server would decide of a command sent now, on `snapshot`. */
  const decided = (command: Command, snapshot: CircleSnapshot) => reader && decide(command, reader, snapshot, serverTime(timeOf(command.id)));
  /** The Circle as this page shows it, for where a line may land. */
  const seen = keptOrder ? { ...projects.snapshot, lines: projects.snapshot.lines.map(inKeptOrder) } : projects.snapshot;
  const move = useMove({
    page: lines,
    list,
    // A heading's section as the server has it: not a dropped line kept open here.
    carries: (line) => {
      const known = page?.outcome === "found" ? inOrderKept(page.lines) : [];
      const heading = line.kind === "heading" ? known.find((each) => each.id === line.id) : undefined;
      return heading ? sectionOf(heading, known) : [line.id];
    },
    canLand: (moved) => decided({ type: "moveLines", id: freshId(), circleId, projectId, lines: moved }, seen)?.outcome === "accepted",
    onLand: (moving, rest, slot, moved) => {
      const id = freshId<ActivityId>();
      mine.current.push({ id, seen: projects.snapshot.activity });
      setLanded(moving.map((line) => line.id));
      void perform(movedSaid(rest, moving, slot, today), { type: "moveLines", id, circleId, projectId, lines: moved }).then((saved) => {
        if (saved.outcome !== "accepted") mine.current = mine.current.filter((each) => each.id !== id);
      });
    },
  });
  const drag = useDrag(move, list, () => projects.tell({ text: "Too many lines to move at once", projectId, inToast: true }));
  const { moving } = move;
  const holding = editing !== undefined || moving !== undefined;
  if (holding && keptOrder === undefined) setKeptOrder(new Map(current.map((line) => [line.id, line.position])));
  if (!holding && keptOrder !== undefined) setKeptOrder(undefined);

  /** The action that took this one back, if any. */
  const undoOf = (id: ActivityId) => projects.snapshot.activity.find((action) => "undoes" in action && action.undoes === id);
  /** Taken back, and not brought back by a Redo since. */
  const takenBack = (id: ActivityId): boolean => {
    const back = undoOf(id);
    return back !== undefined && !takenBack(back.id);
  };
  /** The toast's row for a Drop, or for its newest Redo, while that row still offers Undo. */
  const dropRow = (id: ActivityId): (typeof undoable.rows)[number] | undefined => {
    const back = undoOf(id);
    const redo = back && undoOf(back.id);
    return redo ? dropRow(redo.id) : undoable.rows.find((row) => row.undo === id && !row.withoutUndo);
  };
  // Ctrl+Z (⌘Z) takes back the newest move made here, unless it's been taken back already, or the newest Drop made
  // here while its toast still offers Undo (ADR 0007 D7): a Drop past that isn't a candidate, so Ctrl+Z goes
  // on to the move before it. A Drop comes back as its toast's Undo brings it. If someone has changed a move since,
  // nothing is sent and it says so. A text box keeps its own, and a menu or a move in hand comes first.
  const undoMine = useEffectEvent((event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== "z" || !(event.ctrlKey || event.metaKey) || event.shiftKey || moving || editing !== undefined) return;
    if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]")) return;
    const last = mine.current.findLast((each) => ("dropped" in each ? dropRow(each.id) !== undefined : !takenBack(each.id)));
    if (last === undefined) return;
    event.preventDefault();
    if ("dropped" in last) {
      const row = dropRow(last.id);
      return void (row && undoable.undo(row));
    }
    const command: Command = { type: "takeBack", id: freshId(), circleId, activityId: last.id };
    const decision = decided(command, projects.snapshot);
    if (decision?.outcome === "refused") return projects.refusedHere(command, decision.reason, last.seen);
    takeBack("Undone.", last.id, true);
  });
  useEffect(() => {
    const keyed = (event: KeyboardEvent) => undoMine(event);
    document.addEventListener("keydown", keyed);
    return () => document.removeEventListener("keydown", keyed);
  }, []);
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
      {/* For a screen reader, where a moving line would land; fixed, out of the add box's way (app.css). */}
      <p className="visually-hidden said-aloud" aria-live="polite">
        {moving && whereSaid(moving.rest, moving.lines, moving.slot, today)}
      </p>
      <button type="button" className="link back" onClick={onBack}>
        ‹ Projects
      </button>
      {page?.outcome === "found" && <h2 id="project-title-shown" ref={pageTitle} tabIndex={-1}>{page.project.title}</h2>}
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
        <ul
          ref={list}
          className={["page", editable && editing === undefined && "movable", moving && "moving", drag.dragging && "dragging"].filter(Boolean).join(" ")}
          style={moving && { minHeight: moving.height }}
          aria-label="Lines"
        >
          {editable && anchor === undefined && addBox && (
            <li key="add-top" className="add-inline">
              {addBox}
            </li>
          )}
          {/* Flat, so every row's key is among its siblings': a row that moves is moved, not made again (the add box
              made again would scroll the page back to where it was last held). */}
          {lines.flatMap((line) => {
            const run = runs.get(line.id);
            const { chased } = line;
            const was = fieldWas("date", line, page.activity, today, timeZone);
            const wasFor = fieldWas("todo", line, page.activity, today, timeZone);
            // Your own chase or Save has its Undo on the line; anyone's is in the line's menu. Not one the server would
            // refuse: a Tick can't be given back to someone who has left.
            const own = reader && ownUndo(line, page.activity, reader, today, timeZone);
            const undo = own && decided({ type: "takeBack", id: freshId(), circleId, activityId: own }, projects.snapshot)?.outcome === "accepted" ? own : undefined;
            // Said against the Circle's today: a changed date, and a Waiting on's since and last chase.
            const meta = [
              line.todo && forName(line.todo),
              wasFor && `was for ${who(wasFor)}`,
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
            const lifted = moving?.lines[0] === line;
            // A moving section shows folded, its heading saying how many lines go with it.
            const folded = lifted && line.kind === "heading" && moving.lines.length > 1 ? ` · ${count(moving.lines.slice(1))}` : "";
            return [
              <li
                key={line.id}
                data-line={line.id}
                hidden={!lifted && moving?.lines.includes(line)}
                className={["line", line.kind, lifted && "lifted", landed.includes(line.id) && "landed"].filter(Boolean).join(" ")}
                onPointerDown={editable && editing === undefined ? (event) => drag.press(event, line) : undefined}
              >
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
                    perform={(text, command, undoing) => {
                      if (command.type === "dropLine") mine.current.push({ id: command.id, dropped: true });
                      return perform(text, command, undoing);
                    }}
                    onRefused={(draft) => projects.saveRefused(line, draft)}
                    held={projects.refusedSaves[line.id]?.typed}
                    typing={typed}
                    said={byLine && notice?.lineId === line.id ? said : undefined}
                    members={forList(line)}
                    onMove={move.liftable(line) ? () => (setEditing(undefined), move.lift(line, "menu")) : undefined}
                    onClose={(saved) => {
                      const at = lines.indexOf(line);
                      focusNext.current = [...lines.slice(at), ...lines.slice(0, at).toReversed()].map((each) => each.id);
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
                        <span className="words linked">
                          {line.kind === "heading" ? (
                            <h3>
                              <LinkTo url={line.link.url} name={name} />
                              {folded}
                            </h3>
                          ) : (
                            shown
                          )}
                        </span>
                        <button type="button" className="btn btn-secondary btn-compact" aria-label={`Change ${name}`} onClick={openEditor}>
                          Change
                        </button>
                      </>
                    ) : line.kind === "heading" ? (
                      <h3>
                        <button type="button" className="words" onClick={moving ? undefined : openEditor}>
                          {line.words}
                          {folded}
                        </button>
                      </h3>
                    ) : (
                      <button type="button" className="words" onClick={moving ? undefined : openEditor}>
                        {shown}
                      </button>
                    )}
                    {undo && !lifted && (
                      <button type="button" className="btn btn-secondary btn-compact" onClick={() => (focusRow(list.current, line.id), takeBack("Undone.", undo, true))}>
                        Undo
                      </button>
                    )}
                    {lifted && moving.by === "menu" && <MoveButtons moving={moving} onNudge={move.nudge} onCancel={move.cancel} onDone={move.done} />}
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

