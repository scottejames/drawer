import { expect, test } from "vitest";
import { applyAccepted } from "./applying";
import { decide, type Accepted, type Command, type Decision } from "./decide";
import { commandId, home, homeWith, jo, lineOn, now, positions, projectBy, sam } from "./fixtures";
import { serverTime } from "./ids";
import { menuUndo } from "./menu-undo";
import { positionBetween, type Position } from "./position";
import type { CircleSnapshot, Line } from "./records";

const samsProject = projectBy(sam, 1, "Camping");
const bread = lineOn(samsProject, 1, { kind: "tick", words: "Bread", done: { by: jo.personId, at: serverTime(Date.parse(now) - 60_000) } });
const on = { circleId: home.id, projectId: samsProject.id };
const accepted = (decision: Decision): Accepted => {
  if (decision.outcome !== "accepted") throw new Error(`expected accepted, got ${JSON.stringify(decision)}`);
  return decision;
};
const landed = (snapshot: CircleSnapshot, command: Command) => applyAccepted(snapshot, accepted(decide(command, sam.personId, snapshot, now)));

test("offers a move to anyone, past a newer action it can't take back: Moved by Sam · Undo (ADR 0007 D7)", () => {
  const moved = landed(homeWith({ projects: [samsProject], lines: [bread] }), { type: "moveLines", id: commandId(1), ...on, lines: [{ lineId: bread.id, from: bread.position, to: positionBetween(positions[1] as Position, undefined) }] });
  const unticked = landed(moved, { type: "untickLine", id: commandId(2), ...on, lineId: bread.id });

  expect(menuUndo(jo.personId, unticked.lines[0] as Line, unticked, { id: commandId(5), now })?.id).toBe(commandId(1));
});
