import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { decide } from "./decide";
import { commandId, home, homeWith, ideaBy, ideaId, izzy, jo, kit, lineId, lineOn, minutes, now, nowMs, personId, projectBy, sam } from "./fixtures";
import { serverTime } from "./ids";
import type { CircleSnapshot, IdeaState, Line, Member, PageActivity } from "./records";
import { changedSinceBy, keepingOpen, lastActionOn, newestFirst, projectPage, visibleIdeas, visibleProjects } from "./visibility";

describe("the Ideas a person sees", () => {
  test("are only their own, in every state, newest first", () => {
    const oldest = ideaBy(sam, 1, "unsorted");
    const middle = ideaBy(sam, 2, "later");
    const newest = ideaBy(sam, 3, "archived");
    const josIdea = ideaBy(jo, 4);

    const view = visibleIdeas(sam.personId, homeWith({ ideas: [middle, josIdea, oldest, newest] }));

    expect(view).toEqual({ outcome: "found", ideas: [newest, middle, oldest] });
  });

  test("never include another Member's Idea, whatever its state", () => {
    const samsIdeas = (["unsorted", "later", "archived", "promoted", "added"] as const).map((state, n) =>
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

const states: IdeaState[] = ["unsorted", "later", "archived", "promoted", "added"];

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

  test("another Member's Idea answers an Archive exactly as a missing one does", () => {
    fc.assert(
      fc.property(circles, (circle) => {
        for (const { personId: person } of circle.members) {
          const missing = decide(
            { type: "archiveIdea", id: commandId(1), circleId: home.id, ideaId: ideaId(999) },
            person,
            circle,
            now,
          );
          for (const idea of circle.ideas.filter((other) => other.createdBy !== person)) {
            const command = { type: "archiveIdea", id: commandId(1), circleId: home.id, ideaId: idea.id } as const;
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

const samsProject = projectBy(sam, 1, "Winter tyres");
const tick = (n: number, fields: Partial<Line> = {}) => lineOn(samsProject, n, { kind: "tick", words: `Tick ${n}`, ...fields });
const done = { by: jo.personId, at: serverTime(nowMs - 20 * minutes) };
const page = (lines: Line[]) => homeWith({ projects: [samsProject], lines });

/** Every view names its reader, every Member by name, Izzy (who has left) included, as her lines stay hers, and the Circle's time zone. */
const namesFor = (reader: Member) => ({
  reader: reader.personId,
  names: [sam, jo, izzy].map(({ circleId: _circle, ...member }) => member),
  timeZone: "Europe/London",
});
/** As the list shows a Project: with its "for you" count, none here. */
const listed = <P extends object>(project: P) => ({ ...project, forYou: 0 });

describe("what a Member sees", () => {
  const older = projectBy(jo, 2, "Christmas", 800);
  const hidden = { ...projectBy(sam, 3), removedAt: now };

  test("every Project in the Circle except hidden ones, the one with the newest action first", () => {
    const snapshot = homeWith({ projects: [older, samsProject, hidden] });

    expect(visibleProjects(jo.personId, snapshot)).toEqual({ outcome: "found", projects: [samsProject, older].map(listed), ...namesFor(jo) });
  });

  test("the list's order is by when the server took each newest action, not by ids made on phones", () => {
    // Jo's id was made on a phone running 9 minutes slow, so it sorts before Sam's though it arrived after.
    const josLater = { ...projectBy(jo, 2, "Christmas", 800), lastActivityAt: now };
    const samsEarlier = { ...projectBy(sam, 3, "Tyres", 950), lastActivityAt: serverTime(nowMs - 9 * minutes) };
    const sameMoment = { ...projectBy(sam, 4, "Gate", 700), lastActivityAt: now };

    expect(visibleProjects(sam.personId, homeWith({ projects: [samsEarlier, sameMoment, josLater] }))).toEqual({ outcome: "found", projects: [josLater, sameMoment, samsEarlier].map(listed), ...namesFor(sam) });
  });

  // A dropped or ended line is off everyone's page at once, until the nightly clean-up erases it (MODEL §7).
  test("a page's lines in order; removed, dropped and ended ones left out", () => {
    const lines = [tick(3), tick(1, { removedAt: now }), tick(2, { dropped: done }), tick(4, { ended: done }), lineOn(samsProject, 0)];

    expect(projectPage(jo.personId, samsProject.id, page(lines))).toEqual({ outcome: "found", project: samsProject, lines: [lineOn(samsProject, 0), tick(3)], activity: [], ...namesFor(jo) });
  });

  test("the lines Jo has open, or a refused Save on, go back in their places, as she had them, when gone from the page; never twice", () => {
    expect(keepingOpen([tick(1), tick(3)], [tick(2)])).toEqual([tick(1), tick(2), tick(3)]);
    expect(keepingOpen([tick(3)], [tick(4), tick(1), tick(4)])).toEqual([tick(1), tick(3), tick(4)]);
    expect(keepingOpen([tick(1), tick(2, { done: done }), tick(3)], [tick(2)])).toEqual([tick(1), tick(2, { done: done }), tick(3)]);
    expect(keepingOpen([tick(1)], [])).toEqual([tick(1)]);
  });

  test("a page brings the actions on it, newest first, for Undo on a line and who changed it since", () => {
    const action = (n: number, more: Partial<PageActivity> = {}): PageActivity => ({ id: commandId(n), circleId: home.id, by: sam.personId, at: now, verb: "line.ticked", projectId: samsProject.id, lineId: lineId(1), before: {}, after: {}, ...more });
    const elsewhere = action(4, { projectId: projectBy(jo, 2).id });
    const capture = { id: commandId(5), circleId: home.id, by: sam.personId, at: now, verb: "idea.captured" as const, ideaId: ideaId(1), after: { state: "unsorted" as const } };
    const snapshot = { ...page([tick(1)]), activity: [action(1), action(3), elsewhere, capture] };

    expect(projectPage(jo.personId, samsProject.id, snapshot)).toMatchObject({ activity: [action(3), action(1)] });
  });

  test("an action that sorted an Idea names the Idea only to its author: Ideas are private (decision 3)", () => {
    const idea = { id: ideaId(1), before: { state: "unsorted" as const }, after: { state: "added" as const } };
    const adding: PageActivity = { id: commandId(1), circleId: home.id, by: sam.personId, at: now, verb: "line.added", projectId: samsProject.id, lineId: lineId(1), after: { kind: "tick" }, idea };
    const snapshot = { ...page([tick(1)]), activity: [adding] };
    const { idea: _named, ...withoutIdea } = adding;

    expect(projectPage(sam.personId, samsProject.id, snapshot)).toMatchObject({ activity: [adding] });
    expect(projectPage(jo.personId, samsProject.id, snapshot)).toMatchObject({ activity: [withoutIdea] });
    expect(JSON.stringify(projectPage(jo.personId, samsProject.id, snapshot))).not.toContain(ideaId(1));
  });

  // "was for Izzy" (#101) comes from these actions, so whoever gets them must already be given her name.
  test("For taken off Izzy, who has left: a current Member's page has the action and her name; anyone else gets neither", () => {
    const unassigned: PageActivity = { id: commandId(1), circleId: home.id, by: sam.personId, at: now, verb: "line.changed", projectId: samsProject.id, lineId: lineId(1), before: { todo: izzy.personId }, after: {}, reworded: true };
    const snapshot = { ...page([tick(1)]), activity: [unassigned] };

    expect(projectPage(jo.personId, samsProject.id, snapshot)).toMatchObject({ activity: [unassigned], names: expect.arrayContaining([expect.objectContaining({ personId: izzy.personId, name: izzy.name })]) });
    for (const person of [izzy.personId, kit]) expect(projectPage(person, samsProject.id, snapshot)).toEqual({ outcome: "refused", reason: "notFound" });
  });

  test.each([
    ["a missing Project", homeWith(), sam.personId],
    ["a hidden Project", homeWith({ projects: [{ ...samsProject, removedAt: now }] }), sam.personId],
    ["Izzy, who has left", page([]), izzy.personId],
    ["Kit, who never joined", page([]), kit],
  ])("%s is notFound", (_what, snapshot, person) => {
    expect(projectPage(person, samsProject.id, snapshot)).toEqual({ outcome: "refused", reason: "notFound" });
  });

  test.each([izzy.personId, kit])("the Projects list is notFound for someone who isn't a current Member", (person) => {
    expect(visibleProjects(person, page([]))).toEqual({ outcome: "refused", reason: "notFound" });
  });
});

test("who last acted on a line comes from the newest activity naming it, whatever kind of action it was", () => {
  const act = (n: number, by: Member, line = lineId(1)): PageActivity => ({
    id: commandId(n),
    circleId: home.id,
    by: by.personId,
    at: now,
    verb: "line.unticked",
    projectId: samsProject.id,
    lineId: line,
    before: {},
    after: {},
  });
  const activity = [act(3, jo), act(1, sam), act(5, sam, lineId(2))];

  expect(lastActionOn([lineId(1)], activity)).toBe(activity[0]);
  expect(lastActionOn([lineId(9)], activity)).toBeUndefined();
});

test("a paste's action names each of its lines: it's the last action on any of them, and an Undo of it names who changed one since", () => {
  const paste: PageActivity = { id: commandId(1), circleId: home.id, by: sam.personId, at: serverTime(nowMs - 9 * minutes), verb: "lines.added", projectId: samsProject.id, lineIds: [lineId(1), lineId(2)], after: {} };
  const josTick: PageActivity = { id: commandId(2), circleId: home.id, by: jo.personId, at: serverTime(nowMs - minutes), verb: "line.ticked", projectId: samsProject.id, lineId: lineId(2), before: {}, after: {} };
  const izzyElsewhere: PageActivity = { ...josTick, id: commandId(3), by: izzy.personId, at: now, lineId: lineId(5) };

  expect(lastActionOn([lineId(1)], [paste, josTick])).toBe(paste);
  expect(lastActionOn([lineId(2)], [paste, josTick])).toBe(josTick);
  expect(changedSinceBy({ projectId: samsProject.id, lines: [lineId(1), lineId(2)] }, [paste, josTick, izzyElsewhere], sam.personId, [paste])).toBe(josTick);
});

test("the last action on a line is the one the server took last, even if a slow phone made its id earlier", () => {
  const action = (n: number, by: Member, at: number): PageActivity => ({ id: commandId(n), circleId: home.id, by: by.personId, at: serverTime(at), verb: "line.dropped", projectId: samsProject.id, lineId: lineId(1), before: {}, after: {} });
  // Sam drops the line; Jo brings it back 9 minutes later, under an id her slow phone made before Sam's.
  const samsDrop = action(5, sam, nowMs - 9 * minutes);
  const josBringBack = { ...action(3, jo, nowMs), verb: "line.broughtBack" as const };
  const sameMoment = action(2, izzy, nowMs);

  expect(lastActionOn([lineId(1)], [samsDrop, josBringBack])).toBe(josBringBack);
  expect(lastActionOn([lineId(1)], [sameMoment, samsDrop, josBringBack])).toBe(josBringBack);
});

test("'Jo has changed this since' names the newest action on the line by someone other than the person refused, or no one", () => {
  const action = (n: number, by: Member, at: number, line = lineId(1)): PageActivity => ({ id: commandId(n), circleId: home.id, by: by.personId, at: serverTime(at), verb: "line.changed", projectId: samsProject.id, lineId: line, before: {}, after: {} });
  const josChange = action(1, jo, nowMs - 9 * minutes);
  const izzysChange = action(2, izzy, nowMs - 20 * minutes);
  const samsOwn = action(3, sam, nowMs);
  const elsewhere = action(4, izzy, nowMs, lineId(2));

  const on = { projectId: samsProject.id, lines: [lineId(1)] };
  expect(changedSinceBy(on, [izzysChange, samsOwn, josChange, elsewhere], sam.personId)).toBe(josChange);
  // Only Sam has acted on it since: on another of Sam's devices.
  expect(changedSinceBy(on, [samsOwn, elsewhere], sam.personId)).toBeUndefined();
});

test("only actions the phone hadn't seen count: Jo's own change elsewhere is hers, not the older add or change by Sam (sim Jo; re-check 8)", () => {
  const action = (n: number, by: Member, at: number): PageActivity => ({ id: commandId(n), circleId: home.id, by: by.personId, at: serverTime(at), verb: "line.changed", projectId: samsProject.id, lineId: lineId(1), before: {}, after: {} });
  const samsAdd = { ...action(1, sam, nowMs - 30 * minutes), verb: "line.added" as const };
  const samsChange = action(2, sam, nowMs - 9 * minutes);
  const josChangeElsewhere = action(3, jo, nowMs);
  const on = { projectId: samsProject.id, lines: [lineId(1)] };

  // Jo's phone had seen Sam's add and change; since then only Jo has acted, on another device.
  expect(changedSinceBy(on, [samsAdd, samsChange, josChangeElsewhere], jo.personId, [samsAdd, samsChange])).toBeUndefined();
  // Jo's phone had seen only the add: Sam's change is news.
  expect(changedSinceBy(on, [samsAdd, samsChange, josChangeElsewhere], jo.personId, [samsAdd])).toBe(samsChange);
  // The page was read again after Sam's change, but Jo's editor was made knowing only the add: Sam's new words count.
  const reworded = { ...samsChange, reworded: true as const };
  expect(changedSinceBy(on, [samsAdd, reworded], jo.personId, [samsAdd, reworded])).toBeUndefined();
  expect(changedSinceBy(on, [samsAdd, reworded], jo.personId, [samsAdd, reworded], { change: undefined })).toBe(reworded);
  expect(changedSinceBy(on, [samsAdd, reworded], jo.personId, [samsAdd, reworded], { change: reworded.id })).toBeUndefined();
});

test("for a refusal on the Project itself (an Undo of making it), it names the newest action anywhere on the page by someone else", () => {
  const action = (n: number, by: Member, at: number, projectId = samsProject.id): PageActivity => ({ id: commandId(n), circleId: home.id, by: by.personId, at: serverTime(at), verb: "line.added", projectId, lineId: lineId(n), after: {} });
  const josLine = action(1, jo, nowMs - minutes);
  const izzysEarlier = action(2, izzy, nowMs - 9 * minutes);
  const samsOwn = action(3, sam, nowMs);
  const otherPage = action(4, izzy, nowMs, projectBy(sam, 9).id);

  expect(changedSinceBy({ projectId: samsProject.id }, [izzysEarlier, samsOwn, otherPage, josLine], sam.personId)).toBe(josLine);
  expect(changedSinceBy({ projectId: samsProject.id }, [samsOwn, otherPage], sam.personId)).toBeUndefined();
});
