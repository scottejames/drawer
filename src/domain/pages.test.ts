import { describe, expect, test } from "vitest";
import { decide, type Accepted, type Command, type Decision, type Reworded } from "./decide";
import {
  commandId,
  home,
  homeWith,
  ideaBy,
  ideaId,
  izzy,
  jo,
  kit,
  lineId,
  lineOn,
  minutes,
  now,
  nowMs,
  positions,
  projectBy,
  projectId,
  sam,
} from "./fixtures";
import { serverTime, type ActivityId, type LineId, type PersonId, type ProjectId } from "./ids";
import { lineBytes, pasteLimit, type PastedLine } from "./pages";
import { positionBetween, type Position } from "./position";
import type { Activity, CircleSnapshot, Idea, Line, PageActivity, Project } from "./records";
import { projectPage, visibleProjects } from "./visibility";

const notFound: Decision = { outcome: "refused", reason: "notFound" };
const changedSince: Decision = { outcome: "refused", reason: "changedSince" };
const invalid: Decision = { outcome: "refused", reason: "invalid" };

const id = commandId(1);
const samsProject = projectBy(sam, 1, "Winter tyres");
const tick = (n: number, fields: Partial<Line> = {}) => lineOn(samsProject, n, { kind: "tick", words: `Tick ${n}`, ...fields });
const done = { by: jo.personId, at: serverTime(nowMs - 20 * minutes) };
const page = (lines: Line[], more: Partial<Omit<CircleSnapshot, "circle" | "members">> = {}) =>
  homeWith({ projects: [samsProject], lines, ...more });

/** The change every page command makes to its Project: it becomes the newest action there. */
const touch = (project: Project = samsProject, fields: { before?: object; after?: object } = {}) => ({
  kind: "updateProject",
  projectId: project.id,
  lastActivityWas: project.lastActivity,
  before: fields.before ?? {},
  after: fields.after ?? {},
});

/** Applies an accepted decision to a snapshot, as the handler's transaction would, with D2's condition on `earlier`. */
function landed(snapshot: CircleSnapshot, decision: Decision): CircleSnapshot {
  if (decision.outcome === "unchanged") return snapshot;
  if (decision.outcome !== "accepted") throw new Error(`expected accepted, got ${JSON.stringify(decision)}`);
  const { changes, activity } = decision;
  const write = <R extends { earlier: Line["earlier"] }>(record: R, change: { before: object; after: object; reworded?: Reworded }, words: "words" | "title"): R => {
    const next = { ...record } as Record<string, unknown>;
    for (const key of Object.keys({ ...change.before, ...change.after })) delete next[key];
    const { reworded } = change;
    if (reworded === undefined) return { ...next, ...change.after } as R;
    if (record.earlier.length !== reworded.earlierLength || record.earlier.at(-1)?.activityId !== reworded.lastChange) throw new Error("D2's condition failed");
    return { ...next, ...change.after, [words]: reworded.words, earlier: [...record.earlier, reworded.replaced] } as unknown as R;
  };
  let { projects, lines, ideas } = snapshot;
  for (const change of changes) {
    if (change.kind === "createProject") projects = [...projects, change.project];
    if (change.kind === "createLine") lines = [...lines, change.line];
    if (change.kind === "updateIdea") ideas = ideas.map((idea) => (idea.id === change.ideaId ? ({ ...idea, ...change.after }) as Idea : idea));
    if (change.kind === "updateProject")
      projects = projects.map((project) => (project.id === change.projectId ? { ...write(project, change, "title"), lastActivity: activity.id, lastActivityAt: activity.at } : project));
    if (change.kind === "updateLine") lines = lines.map((line) => (line.id === change.lineId ? write(line, change, "words") : line));
  }
  return { ...snapshot, projects, lines, ideas, activity: [...snapshot.activity, activity] };
}

const accepted = (decision: Decision): Accepted => {
  if (decision.outcome !== "accepted") throw new Error(`expected accepted, got ${JSON.stringify(decision)}`);
  return decision;
};
const activityOf = (decision: Decision) => accepted(decision).activity as PageActivity;
const pageOf = (snapshot: CircleSnapshot, person: PersonId = sam.personId, project: ProjectId = samsProject.id) => {
  const view = projectPage(person, project, snapshot);
  return view.outcome === "found" ? view : undefined;
};
const wordsOn = (snapshot: CircleSnapshot) => pageOf(snapshot)?.lines.map((line) => line.words);

const rename = (title: string, lastChange?: ActivityId, cid = id): Command => ({
  type: "renameProject",
  id: cid,
  circleId: home.id,
  projectId: samsProject.id,
  title,
  ...(lastChange && { lastChange }),
});
const add = (words: string, more: Partial<Extract<Command, { type: "addLine" }>> = {}): Command => ({
  type: "addLine",
  id,
  circleId: home.id,
  projectId: samsProject.id,
  lineId: lineId(50),
  words,
  kind: "plain",
  position: positionBetween(positions[3], undefined),
  ...more,
});
const change = (line: LineId, words: string, more: Partial<Extract<Command, { type: "changeLine" }>> = {}): Command => ({
  type: "changeLine",
  id,
  circleId: home.id,
  projectId: samsProject.id,
  lineId: line,
  words,
  kind: "tick",
  ...more,
});
const mark = (type: "tickLine" | "untickLine" | "dropLine" | "bringBackLine", line: LineId, cid = id): Command => ({ type, id: cid, circleId: home.id, projectId: samsProject.id, lineId: line });
const takeBack = (activityId: ActivityId, cid = commandId(2)): Command => ({ type: "takeBack", id: cid, circleId: home.id, activityId });
const makeProject = (idea: Idea, project = projectId(6), cid = id): Command => ({ type: "makeProject", id: cid, circleId: home.id, ideaId: idea.id, projectId: project });
const archiving = (type: "archiveProject" | "bringBackProject", cid = id, project: ProjectId = samsProject.id): Command => ({ type, id: cid, circleId: home.id, projectId: project });

describe("making a Project", () => {
  test("only from an Idea (Scott, 16 Dec): a Project made from a title is refused", () => {
    const fromTitle = { type: "createProject", id, circleId: home.id, projectId: projectId(5), title: "Winter tyres" } as unknown as Command;

    expect(decide(fromTitle, sam.personId, homeWith(), now)).toMatchObject({ outcome: "refused" });
  });

  test("a Project id that's taken is notFound", () => {
    const idea = ideaBy(sam, 1);
    expect(decide(makeProject(idea, samsProject.id), sam.personId, page([], { ideas: [idea] }), now)).toEqual(notFound);
  });
});

describe("renaming a Project", () => {
  test("keeps the old title in `earlier` under this action's id, never in the activity", () => {
    const decision = decide(rename("Snow tyres"), jo.personId, page([]), now);

    expect(decision).toEqual({
      outcome: "accepted",
      changes: [{ ...touch(), reworded: { words: "Snow tyres", replaced: { words: "Winter tyres", activityId: id }, earlierLength: 0 } }],
      activity: { id, circleId: home.id, by: jo.personId, at: now, verb: "project.renamed", projectId: samsProject.id, before: {}, after: {}, reworded: true },
    });
  });

  test("someone else's rename since the box opened is changedSince", () => {
    const renamed = landed(page([]), decide(rename("Snow tyres", undefined, commandId(9)), jo.personId, page([]), now));

    expect(decide(rename("Tyres"), sam.personId, renamed, now)).toEqual(changedSince);
    expect(decide(rename("Tyres", commandId(9)), sam.personId, renamed, now)).toMatchObject({ outcome: "accepted" });
  });

  test("the same title again, or a blank one, is invalid", () => {
    expect(decide(rename("Winter tyres"), sam.personId, page([]), now)).toEqual(invalid);
    expect(decide(rename(" "), sam.personId, page([]), now)).toEqual(invalid);
  });
});

describe("adding a line", () => {
  test("writes the line with its kind and words, and only ids and its kind in the activity", () => {
    const position = positionBetween(positions[3], undefined);

    const decision = decide(add("Milk", { listItem: true }), jo.personId, page([]), now);

    expect(decision).toEqual({
      outcome: "accepted",
      changes: [
        {
          kind: "createLine",
          line: { id: lineId(50), projectId: samsProject.id, circleId: home.id, createdBy: jo.personId, createdAt: now, kind: "plain", listItem: true, words: "Milk", position, earlier: [] },
        },
        touch(),
      ],
      activity: { id, circleId: home.id, by: jo.personId, at: now, verb: "line.added", projectId: samsProject.id, lineId: lineId(50), after: { kind: "plain", listItem: true } },
    });
  });

  test.each([
    ["a list item that isn't Plain", add("Milk", { kind: "tick", listItem: true })],
    ["words that are only spaces", add("  ")],
    ["a blank Tick", add("", { kind: "tick" })],
    ["a blank list item", add("", { listItem: true })],
    ["a blank heading", add("", { kind: "heading" })],
    ["over 1,000 characters", add("a".repeat(1001))],
    ["two lines in one", add("Milk\nEggs")],
    // 1,000 characters as a person counts them, each an "e" under 15 accents: 31,000 bytes (review, 16 Dec).
    [`over ${lineBytes.toLocaleString("en-GB")} bytes`, add(`e${"\u0301".repeat(15)}`.repeat(1000))],
  ])("%s is invalid", (_what, command) => {
    expect(decide(command, sam.personId, page([]), now)).toEqual(invalid);
  });

  test("a blank line is a Plain line with no words: Enter on an empty box (Scott, 16 Dec)", () => {
    expect(decide(add(""), sam.personId, page([]), now)).toMatchObject({ outcome: "accepted", changes: [{ kind: "createLine", line: { kind: "plain", words: "" } }, touch()] });
  });

  test("a line with a link stores its address apart from its words, the name; a bare link has no words (Scott, 16 Dec)", () => {
    const url = "https://pitchup.com/sites/123";
    expect(decide(add("Book the campsite", { kind: "tick", url }), sam.personId, page([]), now)).toMatchObject({
      outcome: "accepted",
      changes: [{ kind: "createLine", line: { kind: "tick", words: "Book the campsite", link: { url } } }, touch()],
    });
    expect(decide(add("", { url }), sam.personId, page([]), now)).toMatchObject({ outcome: "accepted", changes: [{ kind: "createLine", line: { words: "", link: { url } } }, touch()] });
  });

  test.each([
    ["javascript:", "javascript:alert(1)"],
    ["ftp:", "ftp://files.example.com"],
    ["no http", "pitchup.com"],
    ["over 2,000 characters", `https://example.com/${"a".repeat(2000)}`],
  ])("a link that's %s is invalid", (_what, url) => {
    expect(decide(add("Campsite", { url }), sam.personId, page([]), now)).toEqual(invalid);
  });

  test.each(["", "A1", "a0", "z".repeat(1001)])("a position that isn't a key (%j) is invalid, so no later add can loop on it", (position) => {
    expect(decide(add("Milk", { position: position as Position }), sam.personId, page([]), now)).toEqual(invalid);
  });

  test("a line id that's taken, on any page, is notFound", () => {
    expect(decide(add("Milk", { lineId: lineId(1) }), sam.personId, page([lineOn(projectBy(jo, 2), 1)]), now)).toEqual(notFound);
  });

  test("Sam and Jo add at the same place at the same moment: both are kept, Sam's (made first) above Jo's", () => {
    const before = page([tick(1), tick(2)]);
    const between = positionBetween(positions[1], positions[2]);
    const samsAdd = add("Spare wheel", { lineId: lineId(10, nowMs - 2000), position: between, id: commandId(10) });
    const josAdd = add("Locking nut", { lineId: lineId(11, nowMs - 1000), position: between, id: commandId(11) });

    const samsFirst = landed(before, decide(samsAdd, sam.personId, before, now));
    // Jo's write fails its condition on the Project, so the handler decides it again against Sam's.
    const both = landed(samsFirst, decide(josAdd, jo.personId, samsFirst, now));

    expect(wordsOn(both)).toEqual(["Tick 1", "Spare wheel", "Locking nut", "Tick 2"]);
  });

});

describe("adding a paste: several lines in one command, saved all or nothing (Scott, 16 Dec)", () => {
  const pastedLine = (n: number, words = `Thing ${n}`, more: Partial<PastedLine> = {}): PastedLine => ({ lineId: lineId(60 + n), words, kind: "plain", position: positions[n] as Position, ...more });
  const paste = (lines: PastedLine[], cid = id): Command => ({ type: "addLines", id: cid, circleId: home.id, projectId: samsProject.id, lines });
  const three = [pastedLine(1, "Packing", { kind: "heading" }), pastedLine(2, "passports", { listItem: true }), pastedLine(3, "", { kind: "tick", url: "https://pitchup.com/sites/123" })];
  const pasted = () => {
    const decision = decide(paste(three, commandId(10)), sam.personId, page([tick(9)]), now);
    return { snapshot: landed(page([tick(9)]), decision), activity: activityOf(decision) };
  };
  const live = (snapshot: CircleSnapshot) => snapshot.lines.filter((line) => line.removedAt === undefined).map((line) => line.words);

  test("writes every line as its own record, moves the Project once, and records one action naming the lines in order, with no words or kinds", () => {
    const decision = decide(paste(three), jo.personId, page([]), now);

    const made = { projectId: samsProject.id, circleId: home.id, createdBy: jo.personId, createdAt: now, earlier: [] };
    expect(decision).toEqual({
      outcome: "accepted",
      changes: [
        { kind: "createLine", line: { id: lineId(61), ...made, kind: "heading", words: "Packing", position: positions[1] } },
        { kind: "createLine", line: { id: lineId(62), ...made, kind: "plain", listItem: true, words: "passports", position: positions[2] } },
        { kind: "createLine", line: { id: lineId(63), ...made, kind: "tick", words: "", link: { url: "https://pitchup.com/sites/123" }, position: positions[3] } },
        touch(),
      ],
      activity: { id, circleId: home.id, by: jo.personId, at: now, verb: "lines.added", projectId: samsProject.id, lineIds: [lineId(61), lineId(62), lineId(63)], after: {} },
    });
  });

  const many = (count: number) => Array.from({ length: count }, (_, n) => pastedLine(n, `Thing ${n}`, { lineId: lineId(100 + n), position: positions[1] as Position }));
  test.each([
    [pasteLimit, "accepted"],
    [pasteLimit + 1, "refused"],
  ])(`%i lines is %s: one paste holds up to ${pasteLimit} (its transaction: the lines, the Project, the action and the Member check, inside DynamoDB's 100 items)`, (count, outcome) => {
    expect(decide(paste(many(count)), sam.personId, page([]), now).outcome).toBe(outcome);
  });

  test.each([
    ["no lines", []],
    [`a line of over ${lineBytes} bytes`, [pastedLine(1), pastedLine(2, `e${"\u0301".repeat(15)}`.repeat(1000))]],
    ["one line id twice", [pastedLine(1), pastedLine(2, "Other", { lineId: lineId(61) })]],
    ["a line with a break in it", [pastedLine(1), pastedLine(2, "Milk\nEggs")]],
    ["a blank heading", [pastedLine(1), pastedLine(2, "", { kind: "heading" })]],
    ["a list item that isn't Plain", [pastedLine(1, "Tent", { kind: "tick", listItem: true })]],
    ["a link that isn't one", [pastedLine(1, "Campsite", { url: "javascript:alert(1)" })]],
    ["a position that isn't a key", [pastedLine(1, "Tent", { position: "a0" as Position })]],
  ])("%s is invalid, and nothing of it is written", (_what, lines) => {
    expect(decide(paste(lines), sam.personId, page([]), now)).toEqual(invalid);
  });

  test("a line id that's taken is notFound; an archived page is changedSince: none of the paste is written", () => {
    expect(decide(paste([pastedLine(1), pastedLine(2, "Tick 1", { lineId: lineId(1) })]), sam.personId, page([tick(1)]), now)).toEqual(notFound);
    expect(decide(paste(three), sam.personId, page([], { projects: [{ ...samsProject, archived: done }] }), now)).toEqual(changedSince);
  });

  test("Undo takes the whole paste back in one step, Redo puts it all back, and Undo again takes it back again", () => {
    const { snapshot, activity } = pasted();

    const undo = decide(takeBack(activity.id, commandId(11)), jo.personId, snapshot, now);
    const hidden = { removedAt: now };
    expect(undo).toEqual({
      outcome: "accepted",
      changes: [...[61, 62, 63].map((n) => ({ kind: "updateLine", projectId: samsProject.id, lineId: lineId(n), before: {}, after: hidden })), { ...touch(), lastActivityWas: activity.id }],
      activity: { id: commandId(11), circleId: home.id, by: jo.personId, at: now, verb: "takenBack", projectId: samsProject.id, lineIds: activity.lineIds, before: {}, after: hidden, undoes: activity.id },
    });
    const undone = landed(snapshot, undo);
    expect(live(undone)).toEqual(["Tick 9"]);

    const redone = landed(undone, decide(takeBack(commandId(11), commandId(12)), sam.personId, undone, now));
    expect(live(redone)).toEqual(["Tick 9", "Packing", "passports", ""]);
    expect(live(landed(redone, decide(takeBack(commandId(12), commandId(13)), sam.personId, redone, now)))).toEqual(["Tick 9"]);
  });

  test.each([
    ["ticked", (snapshot: CircleSnapshot) => decide(mark("tickLine", lineId(63), commandId(11)), jo.personId, snapshot, now)],
    ["changed", (snapshot: CircleSnapshot) => decide(change(lineId(62), "passports", { kind: "tick", listItem: undefined, id: commandId(11) }), jo.personId, snapshot, now)],
    ["dropped", (snapshot: CircleSnapshot) => decide(mark("dropLine", lineId(63), commandId(11)), jo.personId, snapshot, now)],
  ])("Undo is changedSince once Jo has changed one of its lines (%s): no line of it is hidden", (_what, josChange) => {
    const { snapshot, activity } = pasted();
    const changed = landed(snapshot, josChange(snapshot));

    expect(decide(takeBack(activity.id), sam.personId, changed, now)).toEqual(changedSince);
  });

  test("sent again, it's the stored answer with nothing written; another paste under its id is not taken for it", () => {
    const { snapshot, activity } = pasted();

    expect(decide(paste(three, commandId(10)), sam.personId, snapshot, now)).toEqual({ outcome: "accepted", changes: [], activity });
    expect(decide(paste([pastedLine(7)], commandId(10)), sam.personId, snapshot, now)).toEqual(invalid);
    // Not a resend, as its last line differs: the rules answer, and two of its line ids are taken.
    expect(decide(paste([...three.slice(0, 2), pastedLine(7)], commandId(10)), sam.personId, snapshot, now)).toEqual(notFound);
  });
});

describe("changing a line's words", () => {
  test("keeps the replaced words in `earlier` under this action's id, and none in the activity", () => {
    const decision = decide(change(lineId(1), "Fit snow chains"), jo.personId, page([tick(1)]), now);

    expect(decision).toEqual({
      outcome: "accepted",
      changes: [{ kind: "updateLine", projectId: samsProject.id, lineId: lineId(1), before: {}, after: {}, reworded: { words: "Fit snow chains", replaced: { words: "Tick 1", activityId: id }, earlierLength: 0 } }, touch()],
      activity: { id, circleId: home.id, by: jo.personId, at: now, verb: "line.changed", projectId: samsProject.id, lineId: lineId(1), before: {}, after: {}, reworded: true },
    });
  });

  test("a bare link's kind changes and its words stay \"\", so its title still names it (review 7); a line with no link can't have none", () => {
    const bare = lineOn(samsProject, 1, { words: "", link: { url: "https://pitchup.com" } });
    expect(decide(change(bare.id, ""), sam.personId, page([bare]), now)).toMatchObject({ outcome: "accepted", changes: [{ after: { kind: "tick" } }, touch()] });
    expect(decide(change(lineId(1), ""), sam.personId, page([tick(1)]), now)).toEqual({ outcome: "refused", reason: "invalid" });
  });

  test("a cue in the new words changes the kind, and a list item made a Tick loses its bullet", () => {
    const item = lineOn(samsProject, 1, { listItem: true, words: "Spares" });

    expect(decide(change(item.id, "Spares", { kind: "heading" }), sam.personId, page([item]), now)).toMatchObject({
      changes: [{ before: { kind: "plain", listItem: true }, after: { kind: "heading" } }, touch()],
    });
    expect(decide(change(item.id, "Spares"), sam.personId, page([item]), now)).toMatchObject({
      changes: [{ before: { kind: "plain", listItem: true }, after: { kind: "tick" } }, touch()],
    });
  });

  test("Jo ticks a line while Sam changes its words: both are kept, whichever lands first", () => {
    const before = page([tick(1)]);
    const samsChange = change(lineId(1), "Fit snow chains", { id: commandId(10) });
    const josTick = mark("tickLine", lineId(1), commandId(11));

    // Whichever lands second fails its condition on the Project, so the handler decides it again.
    const ticked = landed(before, decide(josTick, jo.personId, before, now));
    const tickFirst = landed(ticked, decide(samsChange, sam.personId, ticked, now));
    const changeFirst = landed(before, decide(samsChange, sam.personId, before, now));
    const changeThenTick = landed(changeFirst, decide(josTick, jo.personId, changeFirst, now));

    for (const both of [tickFirst, changeThenTick]) {
      expect(pageOf(both)?.lines).toMatchObject([{ words: "Fit snow chains", done: { by: jo.personId } }]);
    }
  });

  test("making a done Tick into something else unticks it only if the label said so", () => {
    const ticked = tick(1, { done });

    expect(decide(change(ticked.id, "Tick 1", { kind: "plain" }), sam.personId, page([ticked]), now)).toEqual(changedSince);
    expect(decide(change(ticked.id, "Tick 1", { kind: "plain", untick: true }), sam.personId, page([ticked]), now)).toMatchObject({
      changes: [{ before: { kind: "tick", done }, after: { kind: "plain" } }, touch()],
    });
  });

  test("Sam drops a line Jo has open: Jo's Save is changedSince, so the app keeps her words", () => {
    const dropped = landed(page([tick(1)]), decide(mark("dropLine", lineId(1), commandId(9)), sam.personId, page([tick(1)]), now));

    expect(decide(change(lineId(1), "Fit snow chains"), jo.personId, dropped, now)).toEqual(changedSince);
  });

  test("someone else's change since the editor opened is changedSince; the change it saw is fine", () => {
    const changed = landed(page([tick(1)]), decide(change(lineId(1), "Fit chains", { id: commandId(9) }), jo.personId, page([tick(1)]), now));

    expect(decide(change(lineId(1), "Snow chains"), sam.personId, changed, now)).toEqual(changedSince);
    expect(decide(change(lineId(1), "Snow chains", { lastChange: commandId(9) }), sam.personId, changed, now)).toMatchObject({ outcome: "accepted" });
  });

  test.each([
    ["nothing changed", change(lineId(1), "Tick 1")],
    ["blank words", change(lineId(1), "")],
    ["a list item that isn't Plain", change(lineId(1), "Tick 1", { listItem: true })],
  ])("%s is invalid", (_what, command) => {
    expect(decide(command, sam.personId, page([tick(1)]), now)).toEqual(invalid);
  });
});

describe("ticking, unticking, dropping and bringing back", () => {
  test("a tick records who and when on the line, and in the activity", () => {
    const decision = decide(mark("tickLine", lineId(1)), jo.personId, page([tick(1)]), now);
    const ticked = { by: jo.personId, at: now };

    expect(decision).toEqual({
      outcome: "accepted",
      changes: [{ kind: "updateLine", projectId: samsProject.id, lineId: lineId(1), before: {}, after: { done: ticked } }, touch()],
      activity: { id, circleId: home.id, by: jo.personId, at: now, verb: "line.ticked", projectId: samsProject.id, lineId: lineId(1), before: {}, after: { done: ticked } },
    });
  });

  test.each([
    ["untick", "untickLine", tick(1, { done }), { done }, {}],
    ["drop a done Tick", "dropLine", tick(1, { done }), {}, { dropped: { by: jo.personId, at: now } }],
    ["bring back", "bringBackLine", tick(1, { dropped: done }), { dropped: done }, {}],
  ] as const)("%s changes only its own field", (_what, type, line, before, after) => {
    expect(decide(mark(type, line.id), jo.personId, page([line]), now)).toMatchObject({
      changes: [{ kind: "updateLine", projectId: samsProject.id, lineId: line.id, before, after }, touch()],
      activity: { verb: { untickLine: "line.unticked", dropLine: "line.dropped", bringBackLine: "line.broughtBack" }[type], before, after },
    });
  });

  test.each([
    ["ticking a line that isn't a Tick", "tickLine", lineOn(samsProject, 1)],
    ["ticking a dropped line", "tickLine", tick(1, { dropped: done })],
    ["unticking a dropped line", "untickLine", tick(1, { done, dropped: done })],
    ["dropping a dropped line", "dropLine", tick(1, { dropped: done })],
    ["bringing back a line that's there", "bringBackLine", tick(1)],
  ] as const)("%s is changedSince: someone got there first", (_what, type, line) => {
    expect(decide(mark(type, line.id), sam.personId, page([line]), now)).toEqual(changedSince);
  });

  test.each([
    ["ticking a done Tick", "tickLine", tick(1, { done })],
    ["unticking an open Tick", "untickLine", tick(1)],
  ] as const)("%s is already as asked: unchanged, and nothing is written", (_what, type, line) => {
    expect(decide(mark(type, line.id), sam.personId, page([line]), now)).toEqual({ outcome: "unchanged" });
  });
});

describe("taking back an action on a page (Undo)", () => {
  const ticking = (line = tick(1)) => {
    const before = page([line]);
    const decision = decide(mark("tickLine", line.id, commandId(10)), sam.personId, before, now);
    return { snapshot: landed(before, decision), activity: activityOf(decision) };
  };

  test("of a tick removes the mark, recording what it put back", () => {
    const { snapshot, activity } = ticking();

    expect(decide(takeBack(activity.id), sam.personId, snapshot, now)).toEqual({
      outcome: "accepted",
      changes: [{ kind: "updateLine", projectId: samsProject.id, lineId: lineId(1), before: activity.after, after: {} }, { ...touch(), lastActivityWas: activity.id }],
      activity: { id: commandId(2), circleId: home.id, by: sam.personId, at: now, verb: "takenBack", projectId: samsProject.id, lineId: lineId(1), before: activity.after, after: {}, undoes: activity.id },
    });
  });

  test("by anyone who can see the page, as decided for slice 1 (decision 3)", () => {
    const { snapshot, activity } = ticking();

    expect(decide(takeBack(activity.id), jo.personId, snapshot, now)).toMatchObject({ outcome: "accepted" });
  });

  test.each([
    ["Jo has", jo.personId, now],
    ["Sam himself has, a minute later,", sam.personId, serverTime(nowMs + minutes)],
  ])("of a tick is changedSince once %s unticked and ticked it again", (_who, person, when) => {
    const { snapshot, activity } = ticking();
    const unticked = landed(snapshot, decide(mark("untickLine", lineId(1), commandId(11)), person, snapshot, when));
    const retick = landed(unticked, decide(mark("tickLine", lineId(1), commandId(12)), person, unticked, when));

    expect(decide(takeBack(activity.id), sam.personId, retick, when)).toEqual(changedSince);
  });

  test("of a change that made a line a Tick, after Jo ticked it, is changedSince: Plain can't keep a tick", () => {
    const plain = lineOn(samsProject, 1, { words: "Tyres" });
    const changed = landed(page([plain]), decide(change(plain.id, "Buy tyres", { id: commandId(10) }), sam.personId, page([plain]), now));
    const ticked = landed(changed, decide(mark("tickLine", plain.id, commandId(11)), jo.personId, changed, now));

    expect(decide(takeBack(commandId(10)), sam.personId, ticked, now)).toEqual(changedSince);
  });

  test("of an untick, after Sam made the line Plain, is changedSince: Plain can't be ticked", () => {
    const before = page([tick(1, { done })]);
    const unticked = landed(before, decide(mark("untickLine", lineId(1), commandId(10)), jo.personId, before, now));
    const plain = landed(unticked, decide(change(lineId(1), "Tick 1", { kind: "plain", id: commandId(11) }), sam.personId, unticked, now));

    expect(decide(takeBack(commandId(10)), jo.personId, plain, now)).toEqual(changedSince);
  });

  test("of a change, once the line is dropped, is changedSince, as changing a dropped line is", () => {
    const changed = landed(page([tick(1)]), decide(change(lineId(1), "Fit chains", { id: commandId(10) }), sam.personId, page([tick(1)]), now));
    const dropped = landed(changed, decide(mark("dropLine", lineId(1), commandId(11)), jo.personId, changed, now));

    expect(decide(takeBack(commandId(10)), sam.personId, dropped, now)).toEqual(changedSince);
  });

  test.each([
    ["a tick", tick(1), "tickLine"],
    ["an untick", tick(1, { done }), "untickLine"],
  ] as const)("of %s, once the line is dropped, is changedSince, as ticking a dropped line is", (_what, line, type) => {
    const marked = landed(page([line]), decide(mark(type, lineId(1), commandId(10)), jo.personId, page([line]), now));
    const dropped = landed(marked, decide(mark("dropLine", lineId(1), commandId(11)), sam.personId, marked, now));

    expect(decide(takeBack(commandId(10)), jo.personId, dropped, now)).toEqual(changedSince);
  });

  test("of a drop on a done Tick brings it back still ticked: only a tick or untick waits for the line to come back", () => {
    const line = tick(1, { done });
    const dropped = landed(page([line]), decide(mark("dropLine", lineId(1), commandId(10)), sam.personId, page([line]), now));

    expect(decide(takeBack(commandId(10)), jo.personId, dropped, now)).toMatchObject({ outcome: "accepted", activity: { before: { dropped: { by: sam.personId } }, after: {} } });
  });

  test("of a change puts the old words back and keeps the replaced ones, so it can itself be taken back", () => {
    const changed = landed(page([tick(1)]), decide(change(lineId(1), "Fit chains", { id: commandId(10) }), sam.personId, page([tick(1)]), now));
    const undo = decide(takeBack(commandId(10)), sam.personId, changed, now);
    const undone = landed(changed, undo);
    const redone = landed(undone, decide(takeBack(commandId(2), commandId(3)), sam.personId, undone, now));

    expect(undo).toMatchObject({
      changes: [{ kind: "updateLine", projectId: samsProject.id, before: {}, after: {}, reworded: { words: "Tick 1", replaced: { words: "Fit chains", activityId: commandId(2) }, earlierLength: 1, lastChange: commandId(10) } }, { kind: "updateProject" }],
      activity: { verb: "takenBack", reworded: true, undoes: commandId(10) },
    });
    expect(wordsOn(undone)).toEqual(["Tick 1"]);
    expect(wordsOn(redone)).toEqual(["Fit chains"]);
    expect(pageOf(redone)?.lines[0]?.earlier.map((entry) => entry.activityId)).toEqual([commandId(10), commandId(2), commandId(3)]);
  });

  test("of a change after Jo changed the words again is changedSince, and nothing is written", () => {
    const changed = landed(page([tick(1)]), decide(change(lineId(1), "Fit chains", { id: commandId(10) }), sam.personId, page([tick(1)]), now));
    const josChange = landed(changed, decide(change(lineId(1), "Fit snow chains", { id: commandId(11), lastChange: commandId(10) }), jo.personId, changed, now));

    expect(decide(takeBack(commandId(10)), sam.personId, josChange, now)).toEqual(changedSince);
  });

  test("of a change keeps a tick Jo made since: it reverses only what the change wrote", () => {
    const changed = landed(page([tick(1)]), decide(change(lineId(1), "Fit chains", { id: commandId(10) }), sam.personId, page([tick(1)]), now));
    const ticked = landed(changed, decide(mark("tickLine", lineId(1), commandId(11)), jo.personId, changed, now));

    const undone = landed(ticked, decide(takeBack(commandId(10)), sam.personId, ticked, now));

    expect(pageOf(undone)?.lines).toMatchObject([{ words: "Tick 1", done: { by: jo.personId } }]);
  });

  test("of a change that unticked a line ticks it again with the original mark", () => {
    const before = page([tick(1, { done })]);
    const changed = landed(before, decide(change(lineId(1), "Tick 1", { kind: "plain", untick: true, id: commandId(10) }), sam.personId, before, now));

    expect(pageOf(landed(changed, decide(takeBack(commandId(10)), sam.personId, changed, now)))?.lines).toMatchObject([{ kind: "tick", done }]);
  });

  test("of an add hides the line as if it was never added, and taking that back shows it again", () => {
    const added = landed(page([]), decide(add("Milk", { id: commandId(10) }), sam.personId, page([]), now));
    const undo = decide(takeBack(commandId(10)), sam.personId, added, now);
    const hidden = landed(added, undo);

    expect(undo).toMatchObject({ changes: [{ kind: "updateLine", projectId: samsProject.id, before: {}, after: { removedAt: now } }, { kind: "updateProject" }], activity: { before: {}, after: { removedAt: now } } });
    expect(wordsOn(hidden)).toEqual([]);
    expect(wordsOn(landed(hidden, decide(takeBack(commandId(2), commandId(3)), sam.personId, hidden, now)))).toEqual(["Milk"]);
  });

  test.each([
    ["ticked", mark("tickLine", lineId(50), commandId(11))],
    ["changed", change(lineId(50), "Oat milk", { id: commandId(11) })],
    ["dropped", mark("dropLine", lineId(50), commandId(11))],
  ])("of an add is changedSince once Jo has %s the line", (_what, command) => {
    const added = landed(page([]), decide(add("Milk", { id: commandId(10), kind: "tick" }), sam.personId, page([]), now));
    const since = landed(added, decide(command, jo.personId, added, now));

    expect(decide(takeBack(commandId(10)), sam.personId, since, now)).toEqual(changedSince);
  });

  test("of an add, twice, is changedSince: it's already hidden by the first", () => {
    const added = landed(page([]), decide(add("Milk", { id: commandId(10) }), sam.personId, page([]), now));
    const hidden = landed(added, decide(takeBack(commandId(10)), sam.personId, added, now));

    expect(decide(takeBack(commandId(10), commandId(3)), sam.personId, hidden, now)).toEqual(changedSince);
  });

  test("of a drop brings the line back", () => {
    const dropped = landed(page([tick(1)]), decide(mark("dropLine", lineId(1), commandId(10)), sam.personId, page([tick(1)]), now));

    expect(pageOf(landed(dropped, decide(takeBack(commandId(10)), sam.personId, dropped, now)))?.lines[0]).not.toHaveProperty("dropped");
  });

  test("of a rename puts the old title back", () => {
    const renamed = landed(page([]), decide(rename("Snow tyres", undefined, commandId(10)), sam.personId, page([]), now));

    expect(pageOf(landed(renamed, decide(takeBack(commandId(10)), sam.personId, renamed, now)))?.project.title).toBe("Winter tyres");
  });

  test("of making a Project hides it, unless the page has a line", () => {
    const withIdea = homeWith({ ideas: [ideaBy(sam, 1)] });
    const made = landed(withIdea, decide(makeProject(ideaBy(sam, 1), projectId(5), commandId(10)), sam.personId, withIdea, now));
    const hidden = landed(made, decide(takeBack(commandId(10)), sam.personId, made, now));
    const withLine = landed(made, decide(add("Milk", { projectId: projectId(5), id: commandId(11) }), jo.personId, made, now));

    expect(visibleProjects(sam.personId, hidden)).toMatchObject({ outcome: "found", projects: [] });
    expect(decide(takeBack(commandId(10)), sam.personId, withLine, now)).toEqual(changedSince);
  });

  test("of an action on a line, once its Project is hidden, is notFound", () => {
    const { snapshot, activity } = ticking();
    const hidden = { ...snapshot, projects: [{ ...samsProject, removedAt: now }] };

    expect(decide(takeBack(activity.id), sam.personId, hidden, now)).toEqual(notFound);
  });
});

describe("from an Idea", () => {
  const idea = { ...ideaBy(sam, 1), text: "Tyres:" };
  const withIdea = (snapshot: CircleSnapshot = page([])) => ({ ...snapshot, ideas: [idea] });

  test("Make a Project: the Idea's words become the title, and the Idea is sorted (kept, so Undo works)", () => {
    const decision = decide(makeProject(idea), sam.personId, withIdea(), now);

    expect(decision).toEqual({
      outcome: "accepted",
      changes: [
        { kind: "createProject", project: { id: projectId(6), circleId: home.id, createdBy: sam.personId, createdAt: now, title: "Tyres:", earlier: [], lastActivity: id, lastActivityAt: now } },
        { kind: "updateIdea", ideaId: idea.id, before: { state: "unsorted" }, after: { state: "promoted" } },
      ],
      activity: {
        id,
        circleId: home.id,
        by: sam.personId,
        at: now,
        verb: "project.created",
        projectId: projectId(6),
        after: {},
        idea: { id: idea.id, before: { state: "unsorted" }, after: { state: "promoted" } },
      },
    });
  });

  test("Make a Project, taken back: the Project goes and the Idea is unsorted again", () => {
    const made = landed(withIdea(), decide(makeProject(idea, projectId(6), commandId(10)), sam.personId, withIdea(), now));
    const undone = landed(made, decide(takeBack(commandId(10)), sam.personId, made, now));

    expect(undone.ideas).toEqual([idea]);
    expect(visibleProjects(sam.personId, undone)).toMatchObject({ projects: [samsProject] });
  });

  test("Make a Project can't be taken back once the Idea has changed since: an Archive isn't overwritten", () => {
    const made = landed(withIdea(), decide(makeProject(idea, projectId(6), commandId(10)), sam.personId, withIdea(), now));
    const archived = landed(made, decide({ type: "archiveIdea", id: commandId(11), circleId: home.id, ideaId: idea.id }, sam.personId, made, now));

    expect(decide(takeBack(commandId(10)), sam.personId, archived, now)).toEqual(changedSince);
  });

  test("Jo can't take back Sam's Make a Project: notFound, the same as an activity that doesn't exist", () => {
    const made = landed(withIdea(), decide(makeProject(idea, projectId(6), commandId(10)), sam.personId, withIdea(), now));

    expect(decide(takeBack(commandId(10)), jo.personId, made, now)).toEqual(notFound);
    expect(decide(takeBack(commandId(99)), jo.personId, made, now)).toEqual(notFound);
  });

  test("an Idea already sorted or archived is changedSince", () => {
    const sorted = { ...idea, state: "promoted" as const };

    expect(decide(makeProject(sorted), sam.personId, { ...page([]), ideas: [sorted] }, now)).toEqual(changedSince);
  });

  test("Jo can't make a Project from Sam's Idea: notFound, the same as a missing Idea", () => {
    const missing = { ...idea, id: ideaId(99) };

    expect(decide(makeProject(idea), jo.personId, withIdea(), now)).toEqual(notFound);
    expect(decide(makeProject(missing), jo.personId, withIdea(), now)).toEqual(notFound);
  });
});

describe("archiving a Project (Scott, 16 Dec): it leaves the list, stays whole, and is read-only until brought back", () => {
  const archived = { ...samsProject, archived: done };
  const onArchived = (lines: Line[] = [tick(1)], more: Partial<Omit<CircleSnapshot, "circle" | "members">> = {}) => page(lines, { projects: [archived], ...more });

  test("anyone in the Circle can archive it: who and when are kept on the Project", () => {
    const decision = decide(archiving("archiveProject"), jo.personId, page([tick(1)]), now);

    expect(decision).toEqual({
      outcome: "accepted",
      changes: [touch(samsProject, { before: {}, after: { archived: { by: jo.personId, at: now } } })],
      activity: { id, circleId: home.id, by: jo.personId, at: now, verb: "project.archived", projectId: samsProject.id, before: {}, after: { archived: { by: jo.personId, at: now } } },
    });
  });

  test("Bring back clears it, keeping who archived it in the activity", () => {
    expect(decide(archiving("bringBackProject"), sam.personId, onArchived(), now)).toEqual({
      outcome: "accepted",
      changes: [touch(archived, { before: { archived: done }, after: {} })],
      activity: { id, circleId: home.id, by: sam.personId, at: now, verb: "project.broughtBack", projectId: samsProject.id, before: { archived: done }, after: {} },
    });
  });

  test("nothing is lost: the archived page still reads in full, and the list still has it, marked", () => {
    const snapshot = landed(page([tick(1, { done })]), decide(archiving("archiveProject"), jo.personId, page([tick(1, { done })]), now));

    expect(pageOf(snapshot)?.lines).toEqual([tick(1, { done })]);
    expect(visibleProjects(sam.personId, snapshot)).toMatchObject({ projects: [{ id: samsProject.id, archived: { by: jo.personId, at: now } }] });
  });

  test.each([
    ["rename", rename("Snow tyres")],
    ["add a line", add("Milk")],
    ["change a line", change(lineId(1), "Fit chains")],
    ["tick", mark("tickLine", lineId(1))],
    ["drop", mark("dropLine", lineId(1))],
  ])("%s on an archived page is changedSince: someone archived it since", (_what, command) => {
    expect(decide(command, sam.personId, onArchived(), now)).toEqual(changedSince);
  });

  test("archiving twice, or bringing back one that isn't archived, is changedSince: someone got there first", () => {
    expect(decide(archiving("archiveProject"), sam.personId, onArchived(), now)).toEqual(changedSince);
    expect(decide(archiving("bringBackProject"), sam.personId, page([]), now)).toEqual(changedSince);
  });

  test("Undo of an archive brings it back, Undo of that archives it again, and that can be undone too", () => {
    const before = page([tick(1)]);
    const archivedNow = landed(before, decide(archiving("archiveProject", commandId(10)), jo.personId, before, now));
    const undone = landed(archivedNow, decide(takeBack(commandId(10), commandId(11)), jo.personId, archivedNow, now));
    const redone = landed(undone, decide(takeBack(commandId(11), commandId(12)), jo.personId, undone, now));

    expect(undone.projects[0]?.archived).toBeUndefined();
    expect(redone.projects[0]?.archived).toEqual({ by: jo.personId, at: now });
    expect(decide(takeBack(commandId(12), commandId(13)), jo.personId, redone, now).outcome).toBe("accepted");
  });

  test("while it's archived, an earlier action on it or its lines can't be taken back: it's read-only", () => {
    const before = page([tick(1)]);
    const ticked = landed(before, decide(mark("tickLine", lineId(1), commandId(10)), sam.personId, before, now));
    const archivedNow = landed(ticked, decide(archiving("archiveProject", commandId(11)), jo.personId, ticked, now));

    expect(decide(takeBack(commandId(10), commandId(12)), sam.personId, archivedNow, now)).toEqual(changedSince);
  });

  test("taking back the archive after Sam brought it back is changedSince", () => {
    const before = page([]);
    const archivedNow = landed(before, decide(archiving("archiveProject", commandId(10)), jo.personId, before, now));
    const brought = landed(archivedNow, decide(archiving("bringBackProject", commandId(11)), sam.personId, archivedNow, now));

    expect(decide(takeBack(commandId(10), commandId(12)), jo.personId, brought, now)).toEqual(changedSince);
  });
});

describe("a missing or hidden Project or line answers like one that was never there", () => {
  const hiddenProject = { ...samsProject, removedAt: now };
  const removedLine = tick(1, { removedAt: now });
  const idea = ideaBy(sam, 1);
  const commands: [string, Command][] = [
    ["rename", rename("Snow tyres")],
    ["add a line", add("Milk")],
    ["change a line", change(lineId(1), "Fit chains")],
    ["tick", mark("tickLine", lineId(1))],
    ["untick", mark("untickLine", lineId(1))],
    ["drop", mark("dropLine", lineId(1))],
    ["bring back", mark("bringBackLine", lineId(1))],
    ["archive", archiving("archiveProject")],
    ["bring back the Project", archiving("bringBackProject")],
  ];

  test.each(commands)("%s", (_what, command) => {
    const missing = homeWith({ ideas: [idea] });

    expect(decide(command, sam.personId, missing, now)).toEqual(notFound);
    expect(decide(command, sam.personId, { ...missing, projects: [hiddenProject], lines: [tick(1)] }, now)).toEqual(notFound);
    if ("lineId" in command && command.type !== "addLine") {
      expect(decide(command, sam.personId, { ...missing, projects: [samsProject], lines: [removedLine] }, now)).toEqual(notFound);
    }
  });

  test.each([
    ["change", change(lineId(1), "Fit chains")],
    ["tick", mark("tickLine", lineId(1))],
    ["drop", mark("dropLine", lineId(1))],
  ])("%s, naming the line on another page, is notFound: a line is found only on its own page", (_what, command) => {
    const josProject = projectBy(jo, 2, "Christmas");
    const elsewhere = lineOn(josProject, 1, { kind: "tick", words: "Tick 1" });

    expect(decide(command, sam.personId, homeWith({ projects: [samsProject, josProject], lines: [elsewhere] }), now)).toEqual(notFound);
  });

  test.each(commands)("%s by someone who isn't a current Member", (_what, command) => {
    const snapshot = page([tick(1)], { ideas: [idea] });

    expect(decide(command, izzy.personId, snapshot, now)).toEqual(notFound);
    expect(decide(command, kit, snapshot, now)).toEqual(notFound);
  });
});

describe("the words a record keeps fit in storage, which holds 400 KB an item", () => {
  // Each entry costs its words in UTF-8 bytes plus 64; the record's words now and its new words count as entries.
  const big = (spare: number) => ({ words: "a".repeat(300_000 - spare), activityId: commandId(40) });
  const tooMany: Decision = { outcome: "refused", reason: "tooManyChanges" };

  test.each([
    // "Tick 1" is 6 bytes and "😀" 4 (2 in JavaScript's length): 6 + 4 + 3 × 64 = 202 spare is needed.
    ["changing a line", 202, (spare: number) => decide(change(lineId(1), "😀", { lastChange: commandId(40) }), sam.personId, page([tick(1, { earlier: [big(spare)] })]), now)],
    // "Winter tyres" is 12 bytes: 208 spare is needed.
    ["renaming a Project", 208, (spare: number) => decide(rename("😀", commandId(40)), sam.personId, homeWith({ projects: [{ ...samsProject, earlier: [big(spare)] }] }), now)],
    // Undo puts back "Tick 1" (6) in place of "Fit chains" (10), and both earlier entries stay: 6 + 10 + 4 × 64 + 6 = 278.
    [
      "taking back a change",
      278,
      (spare: number) => {
        const changed = tick(1, { words: "Fit chains", earlier: [big(spare), { words: "Tick 1", activityId: commandId(41) }] });
        const changing: PageActivity = { id: commandId(41), circleId: home.id, by: jo.personId, at: now, verb: "line.changed", projectId: samsProject.id, lineId: changed.id, before: {}, after: {}, reworded: true };
        return decide(takeBack(changing.id), sam.personId, page([changed], { activity: [changing] }), now);
      },
    ],
  ] as const)("%s is refused as tooManyChanges, with nothing written, once it wouldn't fit", (_what, needed, decision) => {
    expect(decision(needed).outcome).toBe("accepted");
    expect(decision(needed - 1)).toEqual(tooMany);
  });
});

describe("sending a page command again", () => {
  test("is the stored answer, with nothing written", () => {
    const decision = decide(mark("tickLine", lineId(1)), jo.personId, page([tick(1)]), now);
    const after = landed(page([tick(1)]), decision);

    expect(decide(mark("tickLine", lineId(1)), jo.personId, after, now)).toEqual({ outcome: "accepted", changes: [], activity: activityOf(decision) });
  });

  test("a different command under that id is invalid, even on the same line", () => {
    const after = landed(page([tick(1)]), decide(mark("tickLine", lineId(1)), jo.personId, page([tick(1)]), now));

    expect(decide(mark("dropLine", lineId(1)), jo.personId, after, now)).toEqual(invalid);
  });

  test("Make a Project from another Idea under the same id is invalid, not the earlier answer", () => {
    const one = ideaBy(sam, 1);
    const other = ideaBy(sam, 2);
    const snapshot = homeWith({ ideas: [one, other] });
    const made = landed(snapshot, decide(makeProject(one), sam.personId, snapshot, now));

    expect(decide(makeProject(other, projectId(7)), sam.personId, made, now)).toEqual(invalid);
    // Into the same Project id, the rules refuse it, and that's the answer rather than the earlier one.
    expect(decide(makeProject(other), sam.personId, made, now)).toEqual(notFound);
  });

  test("the same tap on another line under that id is invalid", () => {
    const before = page([tick(1), tick(2)]);
    const after = landed(before, decide(mark("tickLine", lineId(1)), jo.personId, before, now));

    expect(decide(mark("tickLine", lineId(2)), jo.personId, after, now)).toEqual(invalid);
  });
});

test("every accepted page decision moves its Project's lastActivity exactly once, so writes to one page are one at a time", () => {
  const idea = ideaBy(sam, 1);
  const before = page([tick(1), tick(2, { done }), tick(3, { dropped: done })], { ideas: [idea] });
  const ticked = landed(before, decide(mark("tickLine", lineId(1), commandId(10)), sam.personId, before, now));
  const made = landed(before, decide(makeProject(idea, projectId(5), commandId(10)), sam.personId, before, now));
  const decisions: [Decision, number][] = [
    [decide(makeProject(idea), sam.personId, before, now), 0],
    [decide(rename("Snow tyres"), sam.personId, before, now), 1],
    [decide(add("Milk"), sam.personId, before, now), 1],
    [decide({ type: "addLines", id, circleId: home.id, projectId: samsProject.id, lines: [{ lineId: lineId(50), words: "Milk", kind: "plain", position: positions[5] as Position }, { lineId: lineId(51), words: "Eggs", kind: "plain", position: positions[6] as Position }] }, sam.personId, before, now), 1],
    [decide(archiving("archiveProject"), sam.personId, before, now), 1],
    [decide(archiving("bringBackProject"), sam.personId, page([], { projects: [{ ...samsProject, archived: done }] }), now), 1],
    [decide(change(lineId(1), "Fit chains"), sam.personId, before, now), 1],
    [decide(mark("tickLine", lineId(1)), sam.personId, before, now), 1],
    [decide(mark("untickLine", lineId(2)), sam.personId, before, now), 1],
    [decide(mark("dropLine", lineId(1)), sam.personId, before, now), 1],
    [decide(mark("bringBackLine", lineId(3)), sam.personId, before, now), 1],
    [decide(takeBack(commandId(10)), sam.personId, ticked, now), 1],
    [decide(takeBack(commandId(10)), sam.personId, made, now), 1],
  ];

  for (const [decision, moves] of decisions) {
    // A new Project starts with its own lastActivity, so it has nothing to move.
    expect(accepted(decision).changes.filter((written) => written.kind === "updateProject")).toHaveLength(moves);
  }
});

test("an activity record never holds words", () => {
  const idea = ideaBy(sam, 1);
  const snapshot = page([tick(1)], { ideas: [idea] });
  const decisions: Decision[] = [
    decide(rename("Secret title"), sam.personId, snapshot, now),
    decide(add("Secret words"), sam.personId, snapshot, now),
    decide({ type: "addLines", id, circleId: home.id, projectId: samsProject.id, lines: [{ lineId: lineId(50), words: "Secret words", kind: "heading", position: positions[5] as Position }] }, sam.personId, snapshot, now),
    decide(change(lineId(1), "Secret words"), sam.personId, snapshot, now),
    decide(makeProject(idea), sam.personId, snapshot, now),
    decide(archiving("archiveProject"), sam.personId, snapshot, now),
  ];

  for (const decision of decisions) {
    const activity: Activity = accepted(decision).activity;
    expect(JSON.stringify(activity)).not.toMatch(/Secret|Sam's idea|Winter tyres|Tick 1/);
  }
});
