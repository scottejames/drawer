import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { decide } from "./decide";
import { commandId, home, homeWith, ideaBy, ideaId, izzy, jo, kit, now, nowMs, personId, sam } from "./fixtures";
import { serverTime } from "./ids";
import type { CircleSnapshot, IdeaState, Member } from "./records";
import { newestFirst, visibleIdeas } from "./visibility";

describe("the Ideas a person sees", () => {
  test("are only their own, in every state, newest first", () => {
    const oldest = ideaBy(sam, 1, "unsorted");
    const middle = ideaBy(sam, 2, "later");
    const newest = ideaBy(sam, 3, "deleted");
    const josIdea = ideaBy(jo, 4);

    const view = visibleIdeas(sam.personId, homeWith({ ideas: [middle, josIdea, oldest, newest] }));

    expect(view).toEqual({ outcome: "found", ideas: [newest, middle, oldest] });
  });

  test("never include another Member's Idea, whatever its state", () => {
    const samsIdeas = (["unsorted", "later", "deleted", "promoted", "added"] as const).map((state, n) =>
      ideaBy(sam, n, state),
    );

    expect(visibleIdeas(jo.personId, homeWith({ ideas: samsIdeas }))).toEqual({ outcome: "found", ideas: [] });
  });

  test.each([
    ["Kit, who was never a Member", kit],
    ["Izzy, who has left, even for her own Ideas", izzy.personId],
  ])("are notFound for %s", (_who, person) => {
    const snapshot = homeWith({ ideas: [ideaBy(izzy, 1), ideaBy(sam, 2)] });

    expect(visibleIdeas(person, snapshot)).toEqual({ outcome: "refused", reason: "notFound" });
  });
});

const states: IdeaState[] = ["unsorted", "later", "deleted", "promoted", "added"];

/** Any Circle of 1 to 6 people, some of whom have left, with up to 30 Ideas between them. */
const circles = fc
  .record({
    people: fc.uniqueArray(fc.record({ n: fc.integer({ min: 1, max: 99 }), hasLeft: fc.boolean() }), {
      selector: (person) => person.n,
      minLength: 1,
      maxLength: 6,
    }),
    ideas: fc.array(fc.record({ author: fc.nat(), state: fc.constantFrom(...states) }), { maxLength: 30 }),
  })
  .map(({ people, ideas }): CircleSnapshot => {
    const members = people.map(
      ({ n, hasLeft }): Member => ({
        circleId: home.id,
        personId: personId(n),
        name: `Person ${n}`,
        ...(hasLeft ? { leftAt: serverTime(nowMs) } : {}),
      }),
    );
    return {
      circle: home,
      members,
      // `?? sam` is never used: the index is taken modulo the length.
      ideas: ideas.map(({ author, state }, n) => ideaBy(members[author % members.length] ?? sam, n, state)),
      projects: [],
      lines: [],
      activity: [],
    };
  });

describe("in any Circle (property)", () => {
  test("no Member ever sees another Member's Idea, in any state", () => {
    fc.assert(
      fc.property(circles, (circle) => {
        for (const { personId: person } of circle.members) {
          const view = visibleIdeas(person, circle);
          const seen = view.outcome === "found" ? view.ideas : [];
          expect(seen.every((idea) => idea.createdBy === person)).toBe(true);
        }
      }),
    );
  });

  test("another Member's Idea answers a Delete exactly as a missing one does", () => {
    fc.assert(
      fc.property(circles, (circle) => {
        for (const { personId: person } of circle.members) {
          const missing = decide(
            { type: "deleteIdea", id: commandId(1), circleId: home.id, ideaId: ideaId(999) },
            person,
            circle,
            now,
          );
          for (const idea of circle.ideas.filter((other) => other.createdBy !== person)) {
            const command = { type: "deleteIdea", id: commandId(1), circleId: home.id, ideaId: idea.id } as const;
            expect(decide(command, person, circle, now)).toEqual(missing);
          }
        }
      }),
    );
  });
});

test("newestFirst puts the latest-made id first, so the app can put an Idea back where the server lists it", () => {
  const ideas = [ideaBy(sam, 1), ideaBy(sam, 3), ideaBy(sam, 2)];

  expect(ideas.toSorted(newestFirst).map((idea) => idea.id)).toEqual([ideaId(3), ideaId(2), ideaId(1)]);
  expect(newestFirst(ideaBy(sam, 1), ideaBy(sam, 1))).toBe(0);
});
