import { describe, expect, test } from "vitest";
import { applyAccepted } from "./applying";
import { decide, type Accepted, type Command, type Decision } from "./decide";
import { commandId, home, homeWith, ideaBy, ideaId, inviteFor, jo, lineId, lineOn, now, projectBy, projectId, sam } from "./fixtures";
import { positionBetween } from "./position";
import type { CircleSnapshot, Line } from "./records";
import { projectPage, visibleIdeas, visibleProjects } from "./visibility";

const samsProject = projectBy(sam, 1, "Winter tyres");
const accepted = (decision: Decision): Accepted => {
  if (decision.outcome !== "accepted") throw new Error(`expected accepted, got ${JSON.stringify(decision)}`);
  return decision;
};
/** Decides the commands one after another, each on what the ones before left. */
function landAll(start: CircleSnapshot, ...commands: [Command, typeof sam][]): CircleSnapshot {
  return commands.reduce((snapshot, [command, who]) => applyAccepted(snapshot, accepted(decide(command, who.personId, snapshot, now))), start);
}
const lines = (snapshot: CircleSnapshot, project = samsProject.id): readonly Line[] => {
  const view = projectPage(sam.personId, project, snapshot);
  return view.outcome === "found" ? view.lines : [];
};

describe("a snapshot after an accepted command, as storage would hold it", () => {
  test("a captured Idea, archived, then put back", () => {
    const capture = { type: "captureIdea", id: commandId(1), circleId: home.id, ideaId: ideaId(1), text: "Fence" } as const;
    const archiveIt = { type: "archiveIdea", id: commandId(2), circleId: home.id, ideaId: ideaId(1) } as const;
    const archived = landAll(homeWith(), [capture, sam], [archiveIt, sam]);
    expect(archived.ideas).toMatchObject([{ state: "archived", archivedIn: commandId(2) }]);

    const back = landAll(archived, [{ type: "takeBack", id: commandId(3), circleId: home.id, activityId: commandId(2) }, sam]);
    expect(back.ideas[0]).not.toHaveProperty("archivedIn");
    expect(visibleIdeas(sam.personId, back)).toMatchObject({ ideas: [{ text: "Fence", state: "unsorted" }] });
    expect(back.activity.map((action) => action.id)).toEqual([commandId(1), commandId(2), commandId(3)]);
  });

  test("a Project made from an Idea, a line added, ticked, reworded, and unticked by Jo: the list order and the line follow", () => {
    const older = projectBy(jo, 2);
    const idea = ideaBy(sam, 1);
    const make = { type: "makeProject", id: commandId(1), circleId: home.id, projectId: projectId(1), ideaId: idea.id } as const;
    const add = { type: "addLine", id: commandId(2), circleId: home.id, projectId: projectId(1), lineId: lineId(1), words: "Ring the garage", kind: "tick", position: positionBetween(undefined, undefined) } as const;
    const mark = { circleId: home.id, projectId: projectId(1), lineId: lineId(1) } as const;
    const snapshot = landAll(
      homeWith({ projects: [older], ideas: [idea] }),
      [make, sam],
      [add, sam],
      [{ type: "tickLine", id: commandId(3), ...mark }, sam],
      [{ type: "changeLine", id: commandId(4), ...mark, words: "Ring Smiths Garage", kind: "tick" }, sam],
      [{ type: "untickLine", id: commandId(5), ...mark }, jo],
    );

    expect(visibleProjects(sam.personId, snapshot)).toMatchObject({ projects: [{ id: projectId(1), lastActivity: commandId(5) }, { id: older.id }] });
    const [line] = lines(snapshot, projectId(1));
    expect(line).toMatchObject({ words: "Ring Smiths Garage", kind: "tick", earlier: [{ words: "Ring the garage", activityId: commandId(4) }] });
    expect(line).not.toHaveProperty("done");
  });

  test("an Undo of a rename puts the title back, keeping the renamed one in earlier", () => {
    const rename = { type: "renameProject", id: commandId(1), circleId: home.id, projectId: samsProject.id, title: "Tyres" } as const;
    const undo = { type: "takeBack", id: commandId(2), circleId: home.id, activityId: commandId(1) } as const;
    const [project] = landAll(homeWith({ projects: [samsProject] }), [rename, sam], [undo, jo]).projects;
    expect(project).toMatchObject({ title: "Winter tyres", earlier: [{ words: "Winter tyres" }, { words: "Tyres" }], lastActivity: commandId(2) });
  });

  test("an Undo of an add hides the line, and an Undo of that brings it back", () => {
    const start = homeWith({ projects: [samsProject], lines: [lineOn(samsProject, 1)] });
    const add = { type: "addLine", id: commandId(1), circleId: home.id, projectId: samsProject.id, lineId: lineId(2), words: "Locking nut", kind: "plain", position: positionBetween(lineOn(samsProject, 1).position, undefined) } as const;
    const hidden = landAll(start, [add, sam], [{ type: "takeBack", id: commandId(2), circleId: home.id, activityId: commandId(1) }, jo]);
    expect(lines(hidden).map((line) => line.words)).toEqual(["Line 1"]);
    const back = landAll(hidden, [{ type: "takeBack", id: commandId(3), circleId: home.id, activityId: commandId(2) }, sam]);
    expect(lines(back).map((line) => line.words)).toEqual(["Line 1", "Locking nut"]);
  });

  test("a retry, which has no changes, adds nothing; an invite, which isn't part of a snapshot, leaves it as it was", () => {
    const capture = { type: "captureIdea", id: commandId(1), circleId: home.id, ideaId: ideaId(1), text: "Fence" } as const;
    const once = landAll(homeWith(), [capture, sam]);
    expect(landAll(once, [capture, sam])).toEqual(once);

    const invite = inviteFor("jo@example.com");
    const made = applyAccepted(homeWith({ ideas: [ideaBy(sam, 1)] }), {
      outcome: "accepted",
      changes: [{ kind: "createInvite", invite }],
      activity: { id: commandId(2), circleId: home.id, by: sam.personId, at: now, verb: "member.invited", invite: invite.tokenHash },
    });
    expect(made).toMatchObject({ ideas: [ideaBy(sam, 1)], activity: [{ verb: "member.invited" }] });
  });
});
