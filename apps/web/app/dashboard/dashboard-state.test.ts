import { describe, expect, it } from "vitest";

import { dashboardAccessFromProjectResponse, dashboardPipelineCounts, initialDashboardAccess } from "./dashboard-state";

describe("dashboard workspace access", () => {
  it("does not ask a signed-in user to sign in while membership is pending", () => {
    expect(initialDashboardAccess("SESSION_PENDING")).toBe("PENDING");
  });

  it("uses the protected project API to confirm active membership", () => {
    expect(dashboardAccessFromProjectResponse(200, { projects: [] })).toBe("MEMBER");
    expect(dashboardAccessFromProjectResponse(200, { projects: null })).toBe("ERROR");
  });

  it("distinguishes no session, no workspace, and API errors", () => {
    expect(dashboardAccessFromProjectResponse(401, {})).toBe("PUBLIC");
    expect(dashboardAccessFromProjectResponse(403, {})).toBe("NO_WORKSPACE");
    expect(dashboardAccessFromProjectResponse(502, {})).toBe("ERROR");
  });
});

it("counts pricing and proposal projects in the same status group as the Projects badge", () => {
  expect(dashboardPipelineCounts([
    { currentMilestone: "details_complete", surveyStatus: "NEEDS_SURVEY" },
    { currentMilestone: "codes_ready", surveyStatus: "SURVEY_IN_PROGRESS" },
    { currentMilestone: "survey_complete", surveyStatus: "SURVEY_COMPLETE" },
    { currentMilestone: "concept_selected", surveyStatus: "SURVEY_COMPLETE" },
    { currentMilestone: "pricing_frozen", surveyStatus: "SURVEY_COMPLETE" },
    { currentMilestone: "proposal_published", surveyStatus: "SURVEY_COMPLETE" },
    { currentMilestone: "agreement_executed", surveyStatus: "SURVEY_COMPLETE" },
  ])).toEqual([1, 1, 2, 2, 1]);
});
