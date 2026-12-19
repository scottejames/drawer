import { describe, expect, test } from "vitest";
import { commandId, home, ideaId, lineId, personId, positions, projectId, tokenHash } from "../../../src/domain/fixtures";
import { moveLimit, pasteLimit } from "../../../src/domain";
import { commandFrom } from "./command";

const capture = { type: "captureIdea", id: commandId(1), circleId: home.id, ideaId: ideaId(1), text: " Fix the gate " };
const archiveIt = { type: "archiveIdea", id: commandId(2), circleId: home.id, ideaId: ideaId(1) };
const takeBack = { type: "takeBack", id: commandId(3), circleId: home.id, activityId: commandId(2) };
const invite = { type: "invite", id: commandId(4), circleId: home.id, email: " Jo@example.com ", tokenHash: tokenHash(1) };

const page = { id: commandId(5), circleId: home.id, projectId: projectId(1) };
const renameProject = { ...page, type: "renameProject", title: "Snow tyres", lastChange: commandId(4) };
const addLine = { ...page, type: "addLine", lineId: lineId(1), words: "Spares", kind: "plain", listItem: true, position: positions[0], url: "https://pitchup.com/x" };
const pastedLine = { lineId: lineId(2), words: "Tent", kind: "tick", position: positions[1] };
const addLines = { ...page, type: "addLines", lines: [{ lineId: lineId(1), words: "Packing", kind: "heading", position: positions[0] }, pastedLine, { ...pastedLine, lineId: lineId(3), words: "", kind: "plain", url: "https://pitchup.com/x" }] };
const changeLine = { ...page, type: "changeLine", lineId: lineId(1), words: "Fit chains", lastChange: commandId(4) };
/** The menu's Save on a Tick with every field its kind has (#95): the text, a date and who it's for. */
const changeTick = { ...changeLine, words: "Ring the vet", todo: personId(2), date: "2027-01-12" };
const changeLink = { ...changeLine, words: "Our campsite", url: "https://pitchup.com/y" };
const marks = (["tickLine", "untickLine", "dropLine", "bringBackLine"] as const).map((type) => ({ ...page, type, lineId: lineId(1) }));
const makeProject = { ...page, type: "makeProject", ideaId: ideaId(1) };
const dateLine = { ...page, type: "addLine", lineId: lineId(1), words: "Jo dentist", kind: "tick", todo: personId(2), date: "2027-01-12", position: positions[0] };
const waitingLine = { lineId: lineId(2), words: "Dan about the quote", kind: "waitingOn", waitOn: "Dan", position: positions[1] };
const onLine = (["chase", "stopWaiting"] as const).map((type) => ({ ...page, type, lineId: lineId(1) }));
const archiving = (["archiveProject", "bringBackProject"] as const).map((type) => ({ ...page, type }));
const movedLine = { lineId: lineId(2), from: positions[1], to: positions[3] };
/** A heading and its one line, moved (ADR 0007). */
const moveLines = { ...page, type: "moveLines", lines: [{ lineId: lineId(1), from: positions[0], to: positions[2] }, movedLine] };

describe("reading a command at the boundary", () => {
  test.each([capture, archiveIt, takeBack, invite])("reads $type, keeping the words exactly as sent", (sent) => {
    expect(commandFrom(sent)).toEqual(sent);
  });

  test.each([renameProject, addLine, addLines, changeLine, ...marks, makeProject, ...archiving, dateLine, { ...addLines, lines: [waitingLine] }, { ...changeLine, words: "about the quote", waitOn: "Dan" }, changeTick, changeLink, ...onLine])("reads $type on a page, and nothing else that was sent", (sent) => {
    expect(commandFrom({ ...sent, createdBy: "someone else", done: { by: "someone else" }, earlier: [] })).toEqual(sent);
  });

  test.each([
    ["a rename with no change seen, as for a title never changed", "lastChange", renameProject],
    ["a change with no change seen", "lastChange", changeLine],
    ["a line that isn't a list item", "listItem", addLine],
    ["a line with no link", "url", addLine],
  ])("reads %s: that field is left out", (_what, field, sent) => {
    const without: Record<string, unknown> = { ...sent };
    delete without[field];
    expect(commandFrom(without)).toEqual(without);
  });

  test("reads a change without a kind, list mark, untick or date as typed: the menu never changes a line's kind (#95)", () => {
    expect(commandFrom({ ...changeTick, kind: "plain", listItem: true, untick: true, dateText: "12 Jan" })).toEqual(changeTick);
  });

  test("reads a new line without a date as typed: a date is only a field (#95)", () => {
    expect(commandFrom({ ...dateLine, dateText: "12 Jan" })).toEqual(dateLine);
  });

  test("reads each line of a paste, and nothing else that was sent with it", () => {
    expect(commandFrom({ ...addLines, lines: addLines.lines.map((line) => ({ ...line, createdBy: "someone else", earlier: [] })) })).toEqual(addLines);
  });

  test("reads each line of a move, and nothing else that was sent with it", () => {
    expect(commandFrom({ ...moveLines, createdBy: "someone else", lines: moveLines.lines.map((line) => ({ ...line, kind: "plain", words: "Tent" })) })).toEqual(moveLines);
  });

  test("reads a command sent as a JSON string, as AppSync may pass AWSJSON", () => {
    expect(commandFrom(JSON.stringify(capture))).toEqual(capture);
  });

  test("keeps only the fields the command has, so nothing extra reaches the core", () => {
    expect(commandFrom({ ...archiveIt, createdBy: "someone else", state: "unsorted" })).toEqual(archiveIt);
  });

  test.each<[string, unknown]>([
    ["an unknown type", { ...archiveIt, type: "promoteIdea" }],
    ["a command id that isn't a UUIDv7", { ...archiveIt, id: "not-a-uuid" }],
    ["a Circle id that isn't a UUIDv7", { ...archiveIt, circleId: 7 }],
    ["an Idea id that isn't a UUIDv7", { ...archiveIt, ideaId: "IDEA#1" }],
    ["a capture with no words", { ...capture, text: undefined }],
    ["a capture whose words aren't a string", { ...capture, text: ["Fix", "the gate"] }],
    ["a take-back with no activity id", { ...takeBack, activityId: undefined }],
    ["an invite with no email", { ...invite, email: undefined }],
    ["an invite whose hash isn't 64 hex digits", { ...invite, tokenHash: "ABC" }],
    ["an invite with the token where its hash should be", { ...invite, tokenHash: "a-token-only-the-link-holds" }],
    ["a Project id that isn't a UUIDv7", { ...renameProject, projectId: "PROJECT#1" }],
    ["a Project made from a title, not an Idea (Scott, 16 Dec: every Project comes from an Idea)", { ...page, type: "createProject", title: "Winter tyres" }],
    ["a rename with no title", { ...renameProject, title: 7 }],
    ["a rename whose change seen isn't an id", { ...renameProject, lastChange: "the last one" }],
    ["a line with no Project", { ...addLine, projectId: undefined }],
    ["a line id that isn't a UUIDv7", { ...addLine, lineId: "LINE#1" }],
    ["a line whose words aren't a string", { ...addLine, words: ["Spares"] }],
    ["a kind there isn't", { ...addLine, kind: "event" }],
    ["a list item that says false rather than leaving it out", { ...addLine, listItem: false }],
    ["a position that isn't a key", { ...addLine, position: "A1" }],
    ["a link that isn't a string", { ...addLine, url: { href: "https://pitchup.com" } }],
    ["a line with no position", { ...addLine, position: undefined }],
    ["a paste with no lines field", { ...addLines, lines: undefined }],
    ["a paste of no lines", { ...addLines, lines: [] }],
    [`a paste of ${pasteLimit + 1} lines, refused before reading any`, { ...addLines, lines: Array.from({ length: pasteLimit + 1 }, () => pastedLine) }],
    ["a paste whose lines aren't a list", { ...addLines, lines: pastedLine }],
    ["a paste with one line that doesn't read", { ...addLines, lines: [pastedLine, { ...pastedLine, lineId: "LINE#1" }] }],
    ["a paste with a line that isn't an object", { ...addLines, lines: [pastedLine, "Tent"] }],
    ["a move with no lines field", { ...moveLines, lines: undefined }],
    ["a move of no lines", { ...moveLines, lines: [] }],
    [`a move of ${moveLimit + 1} lines, refused before reading any`, { ...moveLines, lines: Array.from({ length: moveLimit + 1 }, () => movedLine) }],
    ["a move whose lines aren't a list", { ...moveLines, lines: movedLine }],
    ["a move with a line that isn't an object", { ...moveLines, lines: [movedLine, "Tent"] }],
    ["a move with a line id that isn't a UUIDv7", { ...moveLines, lines: [{ ...movedLine, lineId: "LINE#2" }] }],
    ["a move from a key that isn't one", { ...moveLines, lines: [{ ...movedLine, from: "A1" }] }],
    ["a move to a key that isn't one", { ...moveLines, lines: [{ ...movedLine, to: "10" }] }],
    ["a move with no Project", { ...moveLines, projectId: undefined }],
    ["a change with no Project", { ...changeLine, projectId: undefined }],
    ["a change whose change seen is null: leave a field out, never send null", { ...changeLine, lastChange: null }],
    ["a line whose list item is null", { ...addLine, listItem: null }],
    ["a change with no words", { ...changeLine, words: undefined }],
    ["a change whose To do isn't a person's id", { ...changeTick, todo: "Jo" }],
    ["a change whose date isn't a day", { ...changeTick, date: "12 Jan" }],
    ["a change whose Waiting on name isn't a string", { ...changeLine, waitOn: 7 }],
    ["a change whose address isn't a string", { ...changeLink, url: { href: "https://pitchup.com/y" } }],
    ["a change whose address is null: a link is never taken away (#95)", { ...changeLink, url: null }],
    ["a tick with no line", { ...marks[0], lineId: undefined }],
    ["a tick with no Project", { ...marks[0], projectId: undefined }],
    ["Make a Project with no Idea", { ...makeProject, ideaId: undefined }],
    ["Hide till tomorrow, which is no longer a command (Scott, 17 Dec, #37)", { ...page, type: "hideTillTomorrow", lineId: lineId(1) }],
    ["its Undo, likewise", { ...page, type: "undoHide", lineId: lineId(1) }],
    ["Add to a Project, which is no longer a command (Scott, 16 Dec)", { ...page, type: "addIdeaToProject", ideaId: ideaId(1), lineId: lineId(2), words: "Tyres", kind: "heading", position: positions[1] }],
    ["an archive with no Project", { ...archiving[0], projectId: undefined }],
    ["a To do that isn't a person's id", { ...dateLine, todo: "Jo" }],
    ["a To do sent as null", { ...dateLine, todo: null }],
    ["a date that isn't a day", { ...dateLine, date: "2027-02-30" }],
    ["a Waiting on name that isn't a string", { ...addLines, lines: [{ ...waitingLine, waitOn: ["Dan"] }] }],
    ["a change whose date is null", { ...changeLine, date: null }],
    ["Change date, which is no longer a command: a date is changed with the menu's one Save (#95)", { ...page, type: "changeDate", lineId: lineId(1), from: "2027-01-12", date: "2027-01-19", dateText: "19 Jan" }],
    ...onLine.map((sent): [string, unknown] => [`${sent.type} with no line`, { ...sent, lineId: undefined }]),
    ...onLine.map((sent): [string, unknown] => [`${sent.type} with no Project`, { ...sent, projectId: undefined }]),
    ["a Bring back of a Project with no Project", { ...archiving[1], projectId: undefined }],
    ["JSON that doesn't parse", "{ type: captureIdea"],
    ["JSON that isn't an object", "42"],
    ["null", null],
    ["nothing", undefined],
  ])("refuses %s", (_what, sent) => {
    expect(commandFrom(sent)).toBeUndefined();
  });
});
