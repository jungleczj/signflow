import { describe, expect, it } from "vitest";

import {
  filterAndSortProjects,
  formatProjectCreatedAt,
  formatProjectRecency,
  projectFilterStatus,
  projectStatusPresentation,
  projectStatusFromEvidence,
  projectStatusInputFromRow,
  normalizeProjectListControls,
  type ProjectListControls,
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
  it("shares the dashboard and list status fields regardless of API casing", () => {
    const live = {
      currentMilestone: "details_complete", surveyStatus: "SURVEY_COMPLETE",
      hasCurrentMockup: true, dealOutcome: null,
    };
    const fromDb = projectStatusInputFromRow({
      current_milestone: "details_complete", survey_status: "SURVEY_COMPLETE",
      has_current_mockup: true, deal_outcome: null,
    });
    expect(fromDb).toEqual(live);
    expect(projectStatusInputFromRow(live)).toEqual(fromDb);
    expect(projectFilterStatus(fromDb)).toBe("IN_DESIGN");
    expect(projectFilterStatus(projectStatusInputFromRow({ ...live, dealOutcome: "LOST" }))).toBe("DEAL_LOST");
  });

  it("normalizes every requested status and sort option", () => {
    for (const stage of [
      "ALL",
      "NEEDS_SURVEY",
      "SURVEY_IN_PROGRESS",
      "SURVEY_COMPLETE",
      "IN_DESIGN",
      "PROPOSAL_READY",
      "COMPLETED",
      "DEAL_WON",
      "DEAL_LOST",
    ]) {
      expect(normalizeProjectListControls({ stage }).stage).toBe(stage);
    }
    for (const sort of [
      "newest",
      "oldest",
      "recently-updated",
      "most-stale",
      "name-asc",
      "name-desc",
    ]) {
      expect(normalizeProjectListControls({ sort }).sort).toBe(sort);
    }
  });

  it("sorts creation, update and name orders independently", () => {
    const sortable = [
      {
        ...projects[0],
        id: "a",
        name: "Zephyr",
        createdAt: "2026-09-01T10:00:00.000Z",
        updatedAt: "2026-09-20T10:00:00.000Z",
      },
      {
        ...projects[1],
        id: "b",
        name: "Atlas",
        createdAt: "2026-09-19T10:00:00.000Z",
        updatedAt: "2026-09-02T10:00:00.000Z",
      },
    ] as const;
    const ids = (sort: string) =>
      filterAndSortProjects(sortable, {
        view: "list",
        stage: "ALL",
        sort,
        query: "",
      } as ProjectListControls).map((project) => project.id);

    expect(ids("newest")).toEqual(["b", "a"]);
    expect(ids("oldest")).toEqual(["a", "b"]);
    expect(ids("recently-updated")).toEqual(["a", "b"]);
    expect(ids("most-stale")).toEqual(["b", "a"]);
    expect(ids("name-asc")).toEqual(["b", "a"]);
    expect(ids("name-desc")).toEqual(["a", "b"]);
  });

  it("filters the requested project statuses from milestone and deal state", () => {
    const statusProjects = [
      { ...projects[0], id: "needs", currentMilestone: "details_complete" },
      { ...projects[0], id: "progress", currentMilestone: "codes_ready" },
      { ...projects[0], id: "survey", currentMilestone: "survey_complete" },
      { ...projects[0], id: "design", currentMilestone: "concept_selected" },
      { ...projects[0], id: "won", currentMilestone: "agreement_executed" },
      { ...projects[0], id: "complete", currentMilestone: "handoff_released" },
      { ...projects[0], id: "lost", dealOutcome: "LOST" },
    ] as const;
    const ids = (stage: string) =>
      filterAndSortProjects(statusProjects, {
        view: "list",
        stage,
        sort: "newest",
        query: "",
      } as ProjectListControls).map((project) => project.id);

    expect(ids("NEEDS_SURVEY")).toEqual(["needs"]);
    expect(ids("SURVEY_IN_PROGRESS")).toEqual(["progress"]);
    expect(ids("SURVEY_COMPLETE")).toEqual(["survey"]);
    expect(ids("IN_DESIGN")).toEqual(["design"]);
    // Handoff is no longer a status: legacy released projects fold into Deal Won.
    expect(ids("DEAL_WON")).toEqual(expect.arrayContaining(["won", "complete"]));
    expect(ids("COMPLETED")).toEqual([]);
    expect(ids("DEAL_LOST")).toEqual(["lost"]);
  });

  it("uses current Survey evidence to update the badge and filter even when the milestone is stale", () => {
    const fromCurrentEvidence: readonly ProjectListItem[] = [
      {
        ...projects[1],
        id: "complete-from-evidence",
        surveyStatus: "SURVEY_COMPLETE",
      },
      {
        ...projects[0],
        id: "reverted-after-measurement-removal",
        surveyStatus: "SURVEY_IN_PROGRESS",
      },
    ];
    const matching = (stage: string) =>
      filterAndSortProjects(fromCurrentEvidence, {
        view: "list",
        stage,
        sort: "newest",
        query: "",
      }).map((project) => project.id);

    expect(matching("SURVEY_COMPLETE")).toEqual(["complete-from-evidence"]);
    expect(matching("SURVEY_IN_PROGRESS")).toEqual([
      "reverted-after-measurement-removal",
    ]);
    expect(matching("NEEDS_SURVEY")).toEqual([]);
    expect(
      projectStatusPresentation(
        "details_complete",
        undefined,
        "SURVEY_COMPLETE",
      ),
    ).toEqual({
      label: "Survey Complete",
      tone: "complete",
    });
    expect(
      projectStatusPresentation(
        "survey_complete",
        undefined,
        "SURVEY_IN_PROGRESS",
      ),
    ).toEqual({
      label: "Survey in Progress",
      tone: "survey",
    });
  });

  it("returns unpublished downstream milestones to Survey when current evidence is no longer complete", () => {
    const changed: readonly ProjectListItem[] = [
      {
        ...projects[0],
        id: "design-stale",
        currentMilestone: "concept_selected",
        surveyStatus: "SURVEY_IN_PROGRESS",
      },
      {
        ...projects[0],
        id: "pricing-stale",
        currentMilestone: "pricing_frozen",
        surveyStatus: "NEEDS_SURVEY",
      },
      {
        ...projects[0],
        id: "published",
        currentMilestone: "proposal_published",
        surveyStatus: "NEEDS_SURVEY",
      },
    ];
    const matching = (stage: string) =>
      filterAndSortProjects(changed, {
        view: "list",
        stage,
        sort: "newest",
        query: "",
      }).map((project) => project.id);

    expect(matching("SURVEY_IN_PROGRESS")).toEqual(["design-stale"]);
    expect(matching("NEEDS_SURVEY")).toEqual(["pricing-stale"]);
    expect(matching("PROPOSAL_READY")).toEqual(["published"]);
    for (const stage of ["proposal_published", "pricing_frozen"])
      expect(normalizeProjectListControls({ stage }).stage).toBe(stage);
    expect(matching("proposal_published")).toEqual(["published"]);
    expect(matching("pricing_frozen")).toEqual(["published"]);
    expect(matching("IN_DESIGN")).toEqual([]);
    expect(matching("concept_selected")).toEqual([]);
    expect(
      projectStatusPresentation(
        "concept_selected",
        undefined,
        "SURVEY_IN_PROGRESS",
      ),
    ).toEqual({ label: "Survey in Progress", tone: "survey" });
    expect(
      projectStatusPresentation("pricing_frozen", undefined, "NEEDS_SURVEY"),
    ).toEqual({ label: "Needs Survey", tone: "survey" });
    expect(
      projectStatusPresentation(
        "proposal_published",
        undefined,
        "NEEDS_SURVEY",
      ),
    ).toEqual({ label: "Proposal Ready", tone: "proposal" });
  });

  it("shows current Mockup design activity only while Survey remains complete", () => {
    const mockup = {
      ...projects[0],
      currentMilestone: "survey_complete",
      surveyStatus: "SURVEY_COMPLETE" as const,
      hasCurrentMockup: true,
    };
    expect(projectFilterStatus(mockup)).toBe("IN_DESIGN");
    expect(
      filterAndSortProjects([mockup], {
        view: "list", stage: "concept_selected", sort: "newest", query: "",
      }),
    ).toEqual([mockup]);
    expect(
      projectStatusPresentation(
        mockup.currentMilestone,
        mockup.dealOutcome,
        mockup.surveyStatus,
        mockup.hasCurrentMockup,
      ),
    ).toEqual({ label: "In Design", tone: "design" });
    expect(projectFilterStatus({ ...mockup, hasCurrentMockup: false })).toBe(
      "SURVEY_COMPLETE",
    );
    expect(
      projectFilterStatus({ ...mockup, surveyStatus: "SURVEY_IN_PROGRESS" }),
    ).toBe("SURVEY_IN_PROGRESS");
  });

  it("maps milestones to the status language and tones used by both project views", () => {
    expect(projectStatusPresentation("details_complete")).toEqual({
      label: "Needs Survey",
      tone: "survey",
    });
    expect(projectStatusPresentation("codes_ready")).toEqual({
      label: "Survey in Progress",
      tone: "survey",
    });
    expect(projectStatusPresentation("survey_complete")).toEqual({
      label: "Survey Complete",
      tone: "complete",
    });
    expect(projectStatusPresentation("concept_selected")).toEqual({
      label: "In Design",
      tone: "design",
    });
    expect(projectStatusPresentation("agreement_executed")).toEqual({
      label: "Deal Won",
      tone: "accepted",
    });
    expect(projectStatusPresentation("handoff_released")).toEqual({
      label: "Deal Won",
      tone: "accepted",
    });
    expect(projectStatusPresentation("concept_selected", "LOST")).toEqual({
      label: "Deal Lost",
      tone: "lost",
    });
  });

  it("uses the same global status for a list row and workspace evidence at every lifecycle milestone", () => {
    for (const milestone of [
      "details_complete",
      "codes_ready",
      "survey_complete",
      "concept_selected",
      "pricing_frozen",
      "proposal_published",
      "agreement_executed",
      "handoff_released",
    ]) {
      for (const surveyStatus of [
        "NEEDS_SURVEY",
        "SURVEY_IN_PROGRESS",
        "SURVEY_COMPLETE",
      ] as const) {
        const evidence = {
          milestone,
          signCount: 1,
          readySignCount: surveyStatus === "SURVEY_COMPLETE" ? 1 : 0,
          activePhotoCount: surveyStatus === "NEEDS_SURVEY" ? 0 : 1,
          checkedCount: surveyStatus === "SURVEY_COMPLETE" ? 1 : 0,
          checklistCount: 1,
          hasCurrentMockup: surveyStatus === "SURVEY_COMPLETE",
        };
        expect(projectStatusFromEvidence(evidence)).toEqual(
          projectStatusPresentation(
            milestone,
            undefined,
            surveyStatus,
            evidence.hasCurrentMockup,
          ),
        );
      }
    }
  });

  it("formats an absolute UTC creation date for the card and list surfaces", () => {
    expect(formatProjectCreatedAt("2026-09-17T10:00:00.000Z")).toBe(
      "Created Sep 17, 2026",
    );
    expect(formatProjectCreatedAt("2026-12-10T23:30:00.000Z")).toBe(
      "Created Dec 10, 2026",
    );
    expect(formatProjectCreatedAt(undefined)).toBe("Creation date unavailable");
    expect(formatProjectCreatedAt("")).toBe("Creation date unavailable");
    expect(formatProjectCreatedAt("not-a-date")).toBe(
      "Creation date unavailable",
    );
  });

  it("formats deterministic project recency for the card and list surfaces", () => {
    const now = new Date("2026-09-28T12:00:00.000Z");
    expect(formatProjectRecency("2026-09-28T11:57:00.000Z", now)).toEqual({
      label: "3 minutes ago",
      tone: "recent",
    });
    expect(formatProjectRecency("2026-09-23T12:00:00.000Z", now)).toEqual({
      label: "5 days ago",
      tone: "stale",
    });
    expect(formatProjectRecency("", now)).toEqual({
      label: "Update time unavailable",
      tone: "unknown",
    });
  });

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

it("withdraws unpublished readiness after removal of the last current sign, preserving terminal milestones", () => {
  for (const milestone of ["concept_selected", "pricing_frozen"]) {
    expect(projectStatusPresentation(milestone, null, "SURVEY_COMPLETE", false).label).toBe("Survey Complete");
  }
  expect(projectStatusPresentation("proposal_published", null, "SURVEY_COMPLETE", false).label).toBe("Proposal Ready");
  expect(projectStatusPresentation("agreement_executed", null, "NEEDS_SURVEY", false).label).toBe("Deal Won");
  expect(projectStatusPresentation("concept_selected", "LOST", "NEEDS_SURVEY", false).label).toBe("Deal Lost");
});
