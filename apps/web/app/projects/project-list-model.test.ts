import { describe, expect, it } from "vitest";

import {
  filterAndSortProjects,
  normalizeProjectListControls,
  type ProjectListItem,
} from "./project-list-model";

const projects: readonly ProjectListItem[] = [
  {
    id: "2",
    clientName: "Beacon Dental",
    name: "Lobby signs",
    currentMilestone: "survey_complete",
    address: "20 Oak Street, Austin, TX",
    signCount: 2,
    mapCount: 1,
    updatedAt: "2026-09-17T10:00:00.000Z",
  },
  {
    id: "1",
    clientName: "Northstar Group",
    name: "Riverside monument",
    currentMilestone: "details_complete",
    address: "10 Riverside Drive, Austin, TX",
    signCount: 3,
    mapCount: 2,
    updatedAt: "2026-09-18T10:00:00.000Z",
  },
];

describe("Project list controls", () => {
  it("normalizes URL controls and rejects unknown values", () => {
    expect(
      normalizeProjectListControls({
        view: "grid",
        stage: "survey_complete",
        sort: "oldest",
        query: "  dental  ",
      }),
    ).toEqual({
      view: "grid",
      stage: "survey_complete",
      sort: "oldest",
      query: "dental",
    });
    expect(
      normalizeProjectListControls({
        view: "cards",
        stage: "unknown",
        sort: "random",
        query: null,
      }),
    ).toEqual({ view: "list", stage: "ALL", sort: "newest", query: "" });
  });

  it("filters across client, Project and address, then sorts deterministically", () => {
    expect(
      filterAndSortProjects(projects, {
        view: "grid",
        stage: "ALL",
        sort: "oldest",
        query: "Austin",
      }).map((project) => project.id),
    ).toEqual(["2", "1"]);
    expect(
      filterAndSortProjects(projects, {
        view: "list",
        stage: "details_complete",
        sort: "newest",
        query: "northstar",
      }).map((project) => project.id),
    ).toEqual(["1"]);
  });

  it("returns an empty result without mutating the source collection", () => {
    expect(
      filterAndSortProjects(projects, {
        view: "list",
        stage: "ALL",
        sort: "newest",
        query: "no match",
      }),
    ).toEqual([]);
    expect(projects.map((project) => project.id)).toEqual(["2", "1"]);
  });
});
