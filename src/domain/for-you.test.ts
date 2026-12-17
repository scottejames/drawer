// "For you" (MODEL §5.4): your open Ticks on each Project, counted on the Projects list.
import { describe, expect, test } from "vitest";
import type { LocalDate } from "./dates";
import { homeWith, izzy, jo, lineOn, now, projectBy, sam } from "./fixtures";
import type { CircleSnapshot, Line } from "./records";
import { visibleProjects } from "./visibility";

const samsProject = projectBy(sam, 1, "Christmas");
const josProject = projectBy(jo, 2, "Garden");
const day = (date: string) => date as LocalDate;
const forSam = (n: number, fields: Partial<Line> = {}) => lineOn(samsProject, n, { kind: "tick", words: `@Sam ${n}`, todo: sam.personId, ...fields });
const page = (lines: Line[]) => homeWith({ projects: [samsProject, josProject], lines });
const counts = (snapshot: CircleSnapshot, reader = sam.personId) => {
  const view = visibleProjects(reader, snapshot);
  return view.outcome === "found" ? Object.fromEntries(view.projects.map((project) => [project.title, project.forYou])) : view;
};

describe("'2 for you' on the Projects list", () => {
  test("counts your open Ticks on each Project, and nothing else", () => {
    const lines = [
      forSam(1),
      forSam(2),
      forSam(3, { done: { by: sam.personId, at: now } }),
      forSam(4, { dropped: { by: jo.personId, at: now } }),
      forSam(5, { removedAt: now }),
      lineOn(samsProject, 6, { kind: "tick", words: "@Jo 6", todo: jo.personId }),
      lineOn(samsProject, 7, { kind: "tick", words: "Nobody's" }),
      lineOn(samsProject, 8, { kind: "date", words: "Dentist 12 Jan @Sam", date: day("2027-01-12"), dateText: "12 Jan" }),
      lineOn(josProject, 9, { kind: "tick", words: "@Sam 9", todo: sam.personId }),
    ];
    expect(counts(page(lines))).toEqual({ Christmas: 2, Garden: 1 });
    expect(counts(page(lines), jo.personId)).toEqual({ Christmas: 1, Garden: 0 });
  });

  test("an archived Project counts nothing for you: it's read-only", () => {
    const archived = { ...samsProject, archived: { by: jo.personId, at: now } };
    expect(counts(homeWith({ projects: [archived, josProject], lines: [forSam(1)] }))).toEqual({ Christmas: 0, Garden: 0 });
  });

  test("the list names the Circle's time zone and every Member, with who has left, for reading lines as they're typed", () => {
    expect(visibleProjects(sam.personId, page([]))).toMatchObject({ timeZone: "Europe/London", names: [{ name: "Sam" }, { name: "Jo" }, { name: "Izzy", leftAt: izzy.leftAt }] });
  });
});
