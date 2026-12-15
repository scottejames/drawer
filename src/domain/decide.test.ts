import { describe, expect, test } from "vitest";
import { decide, withinClockWindow, type Command, type Decision } from "./decide";
import { checkIdeaWords } from "./words";
import {
  captureOf,
  commandId,
  deleteOf,
  home,
  homeWith,
  ideaBy,
  ideaId,
  izzy,
  jo,
  kit,
  minutes,
  now,
  nowMs,
  sam,
  uuidv7At,
} from "./fixtures";
import type { ActivityId, CircleId, IdeaId } from "./ids";
import type { Activity, Idea, IdeaFields } from "./records";
import { visibleIdeas } from "./visibility";

const notFound: Decision = { outcome: "refused", reason: "notFound" };
const changedSince: Decision = { outcome: "refused", reason: "changedSince" };
const invalid: Decision = { outcome: "refused", reason: "invalid" };

const capture = (newIdea: IdeaId, text: string, id = commandId(1)): Command => ({
  type: "captureIdea",
  id,
  circleId: home.id,
  ideaId: newIdea,
  text,
});
const deleteIdea = (idea: IdeaId, id = commandId(2)): Command => ({
  type: "deleteIdea",
  id,
  circleId: home.id,
  ideaId: idea,
});
const takeBack = (activityId: ActivityId, id = commandId(3)): Command => ({
  type: "takeBack",
  id,
  circleId: home.id,
  activityId,
});

describe("capturing an Idea", () => {
  test("creates an unsorted Idea by its author, with the words exactly as typed", () => {
    const words = "  Ask Jo about the van for Sat ";

    const decision = decide(capture(ideaId(1), words), sam.personId, homeWith(), now);

    expect(decision).toEqual({
      outcome: "accepted",
      changes: [
        {
          kind: "createIdea",
          idea: {
            id: ideaId(1),
            circleId: home.id,
            createdBy: sam.personId,
            createdAt: now,
            text: words,
            state: "unsorted",
          },
        },
      ],
      activity: {
        id: commandId(1),
        circleId: home.id,
        by: sam.personId,
        at: now,
        verb: "idea.captured",
        ideaId: ideaId(1),
        after: { state: "unsorted" },
      },
    });
  });

  test("the new Idea is seen by its author and by nobody else", () => {
    const created: Idea = {
      id: ideaId(1),
      circleId: home.id,
      createdBy: sam.personId,
      createdAt: now,
      text: "Jo's present",
      state: "unsorted",
    };

    const decision = decide(capture(created.id, created.text), sam.personId, homeWith(), now);
    const afterCapture = homeWith({ ideas: [created] });

    expect(decision).toMatchObject({ outcome: "accepted", changes: [{ kind: "createIdea", idea: created }] });
    expect(visibleIdeas(sam.personId, afterCapture)).toEqual({ outcome: "found", ideas: [created] });
    expect(visibleIdeas(jo.personId, afterCapture)).toEqual({ outcome: "found", ideas: [] });
  });

  test.each(["", "   ", "\n\t", "\u200B", " \u200B\u2060\uFEFF "])("words that are only blank (%j) are invalid", (words) => {
    expect(decide(capture(ideaId(1), words), sam.personId, homeWith(), now)).toEqual(invalid);
  });

  test("words over 1,000 characters are invalid", () => {
    expect(decide(capture(ideaId(1), "a".repeat(1001)), sam.personId, homeWith(), now)).toEqual(invalid);
  });

  test("exactly 1,000 characters are accepted", () => {
    expect(decide(capture(ideaId(1), "a".repeat(1000)), sam.personId, homeWith(), now)).toMatchObject({
      outcome: "accepted",
    });
  });

  test.each(["🎄", "👍🏽", "🇬🇧"])("%s counts as one character, so 1,000 of them are accepted", (emoji) => {
    expect(decide(capture(ideaId(1), emoji.repeat(1000)), sam.personId, homeWith(), now)).toMatchObject({
      outcome: "accepted",
    });
  });

  test("1,001 of 👍🏽 are invalid", () => {
    expect(decide(capture(ideaId(1), "👍🏽".repeat(1001)), sam.personId, homeWith(), now)).toEqual(invalid);
  });

  test("an Idea id that's already taken is notFound, giving away nothing about whose it is", () => {
    const samsIdea = ideaBy(sam, 1);

    expect(decide(capture(samsIdea.id, "Mine now"), jo.personId, homeWith({ ideas: [samsIdea] }), now)).toEqual(
      notFound,
    );
    expect(decide(capture(samsIdea.id, "Again"), sam.personId, homeWith({ ideas: [samsIdea] }), now)).toEqual(
      notFound,
    );
  });
});

describe("deleting an Idea", () => {
  test("its author's Delete sets the state to deleted, keeps its own id on the Idea for Undo, and records the state before", () => {
    const idea = ideaBy(sam, 1, "later");

    const decision = decide(deleteIdea(idea.id), sam.personId, homeWith({ ideas: [idea] }), now);

    const after = { state: "deleted", deletedIn: commandId(2) };
    expect(decision).toEqual({
      outcome: "accepted",
      changes: [{ kind: "updateIdea", ideaId: idea.id, before: { state: "later" }, after }],
      activity: {
        id: commandId(2),
        circleId: home.id,
        by: sam.personId,
        at: now,
        verb: "idea.deleted",
        ideaId: idea.id,
        before: { state: "later" },
        after,
      },
    });
    // No key for a value that isn't there, so storage never sees undefined.
    expect(decision.outcome === "accepted" && "before" in decision.activity && Object.keys(decision.activity.before ?? {})).toEqual(["state"]);
  });

  test("deleting an Idea that is already deleted is changedSince", () => {
    const deleted = ideaBy(sam, 1, "deleted");

    expect(decide(deleteIdea(deleted.id), sam.personId, homeWith({ ideas: [deleted] }), now)).toEqual(changedSince);
  });
});

describe("taking back a Delete (Undo)", () => {
  test("restores the state the Idea had before: a Later Idea goes back to Later", () => {
    const idea = ideaBy(sam, 1, "deleted");
    const deletion = deleteOf(idea, "later", 10);

    const decision = decide(takeBack(deletion.id), sam.personId, homeWith({ ideas: [idea], activity: [deletion] }), now);

    expect(decision).toEqual({
      outcome: "accepted",
      changes: [{ kind: "updateIdea", ideaId: idea.id, before: { state: "deleted" }, after: { state: "later" } }],
      activity: {
        id: commandId(3),
        circleId: home.id,
        by: sam.personId,
        at: now,
        verb: "takenBack",
        ideaId: idea.id,
        before: { state: "deleted" },
        after: { state: "later" },
        undoes: deletion.id,
      },
    });
  });

  test("taking back a Delete that kept its id clears that id along with restoring the state", () => {
    const deletion = { ...deleteOf(ideaBy(sam, 1), "unsorted", 10), after: { state: "deleted" as const, deletedIn: commandId(10, nowMs - 30 * minutes) } };
    const idea = { ...ideaBy(sam, 1, "deleted"), deletedIn: deletion.id };

    const decision = decide(takeBack(deletion.id), sam.personId, homeWith({ ideas: [idea], activity: [deletion] }), now);

    expect(decision).toMatchObject({
      outcome: "accepted",
      changes: [{ kind: "updateIdea", ideaId: idea.id, before: deletion.after, after: { state: "unsorted" } }],
    });
  });

  test("a Delete can't be taken back once the Idea was deleted again by another Delete", () => {
    const deletion = { ...deleteOf(ideaBy(sam, 1), "unsorted", 10), after: { state: "deleted" as const, deletedIn: commandId(10, nowMs - 30 * minutes) } };
    const idea = { ...ideaBy(sam, 1, "deleted"), deletedIn: commandId(12) };

    expect(decide(takeBack(deletion.id), sam.personId, homeWith({ ideas: [idea], activity: [deletion] }), now)).toEqual(changedSince);
  });

  test("is refused with changedSince if the Idea changed after the Delete, and nothing is written", () => {
    const idea = ideaBy(sam, 1, "unsorted");
    const deletion = deleteOf(idea, "later", 10);

    expect(
      decide(takeBack(deletion.id), sam.personId, homeWith({ ideas: [idea], activity: [deletion] }), now),
    ).toEqual(changedSince);
  });

  test("every field the Delete wrote must still be there, not only the state", () => {
    const idea = ideaBy(sam, 1, "deleted");
    // A field that arrives with Later (St2), so the take-back condition is pinned before it exists.
    const after = { state: "deleted", laterUntil: "2027-01-09" } as IdeaFields;
    const deletion = { ...deleteOf(idea, "later", 10), after };

    expect(
      decide(takeBack(deletion.id), sam.personId, homeWith({ ideas: [idea], activity: [deletion] }), now),
    ).toEqual(changedSince);
  });

  test("taking back the Undo deletes the Idea again", () => {
    const idea = ideaBy(sam, 1, "later");
    const deletion = deleteOf(idea, "later", 10);
    const undo: Activity = {
      id: commandId(11),
      circleId: home.id,
      by: sam.personId,
      at: now,
      verb: "takenBack",
      ideaId: idea.id,
      before: { state: "deleted" },
      after: { state: "later" },
      undoes: deletion.id,
    };

    const decision = decide(takeBack(undo.id), sam.personId, homeWith({ ideas: [idea], activity: [deletion, undo] }), now);

    expect(decision).toMatchObject({
      outcome: "accepted",
      changes: [{ kind: "updateIdea", ideaId: idea.id, before: { state: "later" }, after: { state: "deleted" } }],
      activity: { verb: "takenBack", undoes: undo.id },
    });
  });

  test("a capture can't be taken back (slice 1 has no Undo of capturing): invalid", () => {
    const idea = ideaBy(sam, 1);
    const capturing = captureOf(idea, 10);

    expect(
      decide(takeBack(capturing.id), sam.personId, homeWith({ ideas: [idea], activity: [capturing] }), now),
    ).toEqual(invalid);
  });
});

describe("another Member's Idea looks exactly like a missing one", () => {
  const samsIdea = ideaBy(sam, 1, "deleted");
  const samsDelete = deleteOf(samsIdea, "unsorted", 10);
  const samsCapture = captureOf(samsIdea, 11);
  const snapshot = homeWith({ ideas: [samsIdea], activity: [samsCapture, samsDelete] });

  test("Jo can't delete Sam's Idea: notFound, as for an id that doesn't exist", () => {
    expect(decide(deleteIdea(samsIdea.id), jo.personId, snapshot, now)).toEqual(notFound);
    expect(decide(deleteIdea(ideaId(99)), jo.personId, snapshot, now)).toEqual(notFound);
  });

  test("Jo can't take back Sam's Delete: notFound, as for an activity that doesn't exist", () => {
    expect(decide(takeBack(samsDelete.id), jo.personId, snapshot, now)).toEqual(notFound);
    expect(decide(takeBack(commandId(99)), jo.personId, snapshot, now)).toEqual(notFound);
  });

  test("Jo taking back Sam's capture is notFound, not invalid, so it says nothing about Sam", () => {
    expect(decide(takeBack(samsCapture.id), jo.personId, snapshot, now)).toEqual(notFound);
  });
});

describe("a command for another Circle is notFound", () => {
  const otherCircle = uuidv7At<CircleId>(Date.UTC(2026, 0, 2), 0);
  const samsIdea = ideaBy(sam, 1, "deleted");
  const samsDelete = deleteOf(samsIdea, "unsorted", 10);
  const snapshot = homeWith({ ideas: [samsIdea], activity: [samsDelete] });

  test.each<Command>([
    { ...capture(ideaId(2), "Book the dentist"), circleId: otherCircle },
    { ...deleteIdea(samsIdea.id), circleId: otherCircle },
    { ...takeBack(samsDelete.id), circleId: otherCircle },
  ])("$type", (command) => {
    expect(decide(command, sam.personId, snapshot, now)).toEqual(notFound);
  });
});

describe("someone who isn't a current Member gets notFound for every command", () => {
  const izzysIdea = ideaBy(izzy, 1);
  const izzysCapture = captureOf(izzysIdea, 10);
  const snapshot = homeWith({ ideas: [izzysIdea], activity: [izzysCapture] });

  test.each([
    ["Kit, who was never a Member", kit],
    ["Izzy, who has left, even for her own Idea", izzy.personId],
  ])("%s", (_who, person) => {
    expect(decide(capture(ideaId(2), "Book the dentist"), person, snapshot, now)).toEqual(notFound);
    expect(decide(deleteIdea(izzysIdea.id), person, snapshot, now)).toEqual(notFound);
    expect(decide(takeBack(izzysCapture.id), person, snapshot, now)).toEqual(notFound);
  });

  test("Izzy, who has left, retrying her own earlier capture: membership is checked before the retry", () => {
    const retry = capture(izzysIdea.id, izzysIdea.text, izzysCapture.id);

    expect(decide(retry, izzy.personId, snapshot, now)).toEqual(notFound);
  });
});

describe("sending the same command again (a retry)", () => {
  const idea = ideaBy(sam, 1);
  const capturing = captureOf(idea, 10);
  const retry = capture(idea.id, idea.text, capturing.id);
  const snapshot = homeWith({ ideas: [idea], activity: [capturing] });

  test("by the same person returns the same activity and writes nothing new", () => {
    expect(decide(retry, sam.personId, snapshot, now)).toEqual({ outcome: "accepted", changes: [], activity: capturing });
  });

  test("of a Delete is answered as done, not changedSince, even though the Idea is now deleted", () => {
    const deleted = { ...idea, state: "deleted" as const };
    const deletion = deleteOf(deleted, "unsorted", 11);

    expect(
      decide(deleteIdea(deleted.id, deletion.id), sam.personId, homeWith({ ideas: [deleted], activity: [deletion] }), now),
    ).toEqual({ outcome: "accepted", changes: [], activity: deletion });
  });

  const deletion = deleteOf(idea, "unsorted", 11);

  // Recent ids, so these check the used-id rule (decision 16) rather than the clock.
  const recentCapture = { ...capturing, id: commandId(13) };
  const recentDeletion = { ...deletion, id: commandId(11) };

  test.each<[string, Command, Decision]>([
    ["a capture reusing a Delete's id", capture(ideaId(2), "Something new", recentDeletion.id), invalid],
    ["a Delete reusing a capture's id", deleteIdea(idea.id, recentCapture.id), invalid],
    ["a take-back of a capture, reusing a Delete's id", takeBack(recentCapture.id, recentDeletion.id), invalid],
    ["a Delete of an Idea that doesn't exist", deleteIdea(ideaId(2), recentDeletion.id), notFound],
  ])("that is a different command (%s) gets the rules' answer, and invalid where they'd accept it", (_what, command, expected) => {
    const withBoth = homeWith({ ideas: [idea], activity: [recentCapture, recentDeletion] });
    expect(decide(command, sam.personId, withBoth, now)).toEqual(expected);
  });

  test("of a take-back returns the stored answer", () => {
    const deleted = ideaBy(sam, 1, "unsorted");
    const undo: Activity = {
      id: commandId(12),
      circleId: home.id,
      by: sam.personId,
      at: now,
      verb: "takenBack",
      ideaId: deleted.id,
      before: { state: "deleted" },
      after: { state: "unsorted" },
      undoes: deletion.id,
    };
    const afterUndo = homeWith({ ideas: [deleted], activity: [deletion, undo] });

    expect(decide(takeBack(deletion.id, undo.id), sam.personId, afterUndo, now)).toEqual({
      outcome: "accepted",
      changes: [],
      activity: undo,
    });
  });

  test("with someone else's old command id is invalid, as an unused old id is", () => {
    expect(decide(capture(ideaId(2), "Something else", capturing.id), jo.personId, snapshot, now)).toEqual(invalid);
  });
});

describe("a used id that isn't the caller's retry is answered as an unused id would be", () => {
  // ADR 0003 §4.1: the answer must not reveal that someone else's activity exists. One case remains
  // (decision 16): a recent id with a command the rules would accept.
  const samsIdea = ideaBy(sam, 1);
  const josIdea = ideaBy(jo, 2);
  const josDeleted = ideaBy(jo, 4, "deleted");
  const samsOld = captureOf(samsIdea, 10);
  const samsFresh = { ...deleteOf(samsIdea, "unsorted", 11), id: commandId(11) };
  const josFresh = { ...captureOf(josIdea, 12), id: commandId(12) };
  const used = homeWith({ ideas: [samsIdea, josIdea, josDeleted], activity: [samsOld, samsFresh, josFresh] });
  const unused = homeWith({ ideas: [samsIdea, josIdea, josDeleted] });

  const commands = (id: ActivityId): [string, Command][] => [
    ["a capture", capture(ideaId(3), "Fix the gate", id)],
    ["a blank capture", capture(ideaId(3), "  ", id)],
    ["a capture with a taken Idea id", capture(samsIdea.id, "Fix the gate", id)],
    ["a Delete of Sam's private Idea", deleteIdea(samsIdea.id, id)],
    ["a Delete of an Idea that doesn't exist", deleteIdea(ideaId(9), id)],
    ["a Delete of Jo's own Idea", deleteIdea(josIdea.id, id)],
    ["a Delete of Jo's own Idea that's already deleted", deleteIdea(josDeleted.id, id)],
    ["an Undo of Sam's Delete", takeBack(samsFresh.id, id)],
  ];

  test.each([
    ...(
      [
        ["Sam's old", samsOld],
        ["Sam's recent", samsFresh],
        ["Jo's own recent", josFresh],
      ] as const
    ).flatMap(([whose, activity]) => commands(activity.id).map(([what, command]) => [what, whose, command] as const)),
    // An Undo naming its own id finds that activity as its target; Sam's must look missing to Jo.
    // (Under Jo's own id it finds her own capture, which she may know about.)
    ["an Undo naming its own id", "Sam's old", takeBack(samsOld.id, samsOld.id)] as const,
    ["an Undo naming its own id", "Sam's recent", takeBack(samsFresh.id, samsFresh.id)] as const,
  ])("%s from Jo, under %s used id", (_what, _whose, command) => {
    const asIfUnused = decide(command, jo.personId, unused, now);
    // An id can't be written twice, so where an unused id would be accepted the used one is invalid (decision 4).
    expect(decide(command, jo.personId, used, now)).toEqual(asIfUnused.outcome === "accepted" ? invalid : asIfUnused);
  });

  test("used and unused ids differ only where an unused one would be accepted", () => {
    const capturing = capture(ideaId(3), "Fix the gate", samsFresh.id);

    expect(decide(deleteIdea(samsIdea.id, samsFresh.id), jo.personId, used, now)).toEqual(notFound);
    expect(decide(capturing, jo.personId, unused, now)).toMatchObject({ outcome: "accepted" });
    expect(decide(capturing, jo.personId, used, now)).toEqual(invalid);
  });
});

describe("the clock check: a command id's time must be within 10 minutes of the server's", () => {
  test.each([-11, 11])("%i minutes off is invalid", (offBy) => {
    const id = commandId(1, nowMs + offBy * minutes);

    expect(decide(capture(ideaId(1), "Fix the gate", id), sam.personId, homeWith(), now)).toEqual(invalid);
  });

  test.each([-10, 10])("exactly %i minutes off is accepted", (offBy) => {
    const id = commandId(1, nowMs + offBy * minutes);

    expect(decide(capture(ideaId(1), "Fix the gate", id), sam.personId, homeWith(), now)).toMatchObject({
      outcome: "accepted",
    });
  });

  test("an id whose time can't be read is invalid", () => {
    const unreadable = "not-a-uuid" as ActivityId;

    expect(decide(capture(ideaId(1), "Fix the gate", unreadable), sam.personId, homeWith(), now)).toEqual(invalid);
  });

  test("a retry of an old command is still answered, because the retry check comes first", () => {
    const idea = ideaBy(sam, 1);
    const capturing = { ...captureOf(idea, 10), id: commandId(10, nowMs - 60 * minutes) };

    expect(
      decide(capture(idea.id, idea.text, capturing.id), sam.personId, homeWith({ ideas: [idea], activity: [capturing] }), now),
    ).toEqual({ outcome: "accepted", changes: [], activity: capturing });
  });

  test("a non-member with a bad clock gets notFound, because membership is checked first", () => {
    const id = commandId(1, nowMs + 60 * minutes);

    expect(decide(capture(ideaId(1), "Fix the gate", id), kit, homeWith(), now)).toEqual(notFound);
  });
});

describe("checking an Idea's words before sending (the app uses the same rule as decide)", () => {
  test.each(["", "   ", "\u200B \uFEFF"])("blank words (%j) are blank", (words) => {
    expect(checkIdeaWords(words)).toBe("blank");
  });

  test("1,000 characters as a person counts them are fine, 1,001 are too long", () => {
    expect(checkIdeaWords("👍🏽".repeat(1000))).toBe("ok");
    expect(checkIdeaWords("a".repeat(1001))).toBe("tooLong");
  });
});

test("withinClockWindow is decide's clock rule: up to 10 minutes either way, and an unreadable id is outside", () => {
  expect(withinClockWindow(commandId(1, nowMs - 10 * minutes), nowMs)).toBe(true);
  expect(withinClockWindow(commandId(1, nowMs - 10 * minutes - 1), nowMs)).toBe(false);
  expect(withinClockWindow(commandId(1, nowMs + 10 * minutes + 1), nowMs)).toBe(false);
  expect(withinClockWindow("not-an-id" as ActivityId, nowMs)).toBe(false);
});
