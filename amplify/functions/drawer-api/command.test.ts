import { describe, expect, test } from "vitest";
import { commandId, home, ideaId, tokenHash } from "../../../src/domain/fixtures";
import { commandFrom } from "./command";

const capture = { type: "captureIdea", id: commandId(1), circleId: home.id, ideaId: ideaId(1), text: " Fix the gate " };
const deletion = { type: "deleteIdea", id: commandId(2), circleId: home.id, ideaId: ideaId(1) };
const takeBack = { type: "takeBack", id: commandId(3), circleId: home.id, activityId: commandId(2) };
const invite = { type: "invite", id: commandId(4), circleId: home.id, email: " Jo@example.com ", tokenHash: tokenHash(1) };

describe("reading a command at the boundary", () => {
  test.each([capture, deletion, takeBack, invite])("reads $type, keeping the words exactly as sent", (sent) => {
    expect(commandFrom(sent)).toEqual(sent);
  });

  test("reads a command sent as a JSON string, as AppSync may pass AWSJSON", () => {
    expect(commandFrom(JSON.stringify(capture))).toEqual(capture);
  });

  test("keeps only the fields the command has, so nothing extra reaches the core", () => {
    expect(commandFrom({ ...deletion, createdBy: "someone else", state: "unsorted" })).toEqual(deletion);
  });

  test.each<[string, unknown]>([
    ["an unknown type", { ...deletion, type: "promoteIdea" }],
    ["a command id that isn't a UUIDv7", { ...deletion, id: "not-a-uuid" }],
    ["a Circle id that isn't a UUIDv7", { ...deletion, circleId: 7 }],
    ["an Idea id that isn't a UUIDv7", { ...deletion, ideaId: "IDEA#1" }],
    ["a capture with no words", { ...capture, text: undefined }],
    ["a capture whose words aren't a string", { ...capture, text: ["Fix", "the gate"] }],
    ["a take-back with no activity id", { ...takeBack, activityId: undefined }],
    ["an invite with no email", { ...invite, email: undefined }],
    ["an invite whose hash isn't 64 hex digits", { ...invite, tokenHash: "ABC" }],
    ["an invite with the token where its hash should be", { ...invite, tokenHash: "a-token-only-the-link-holds" }],
    ["JSON that doesn't parse", "{ type: captureIdea"],
    ["JSON that isn't an object", "42"],
    ["null", null],
    ["nothing", undefined],
  ])("refuses %s", (_what, sent) => {
    expect(commandFrom(sent)).toBeUndefined();
  });
});
