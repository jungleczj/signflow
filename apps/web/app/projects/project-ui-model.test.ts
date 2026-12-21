import { describe, expect, it } from "vitest";

import {
  deriveProjectBlocker,
  projectArtifactStatus,
  projectDisplayName,
  projectMapSurface,
  projectMapPlacements,
  projectMockupsOverviewHref,
  projectStageFromValue,
  projectStageHref,
  projectVisibleStages,
  type ProjectWorkspaceView,
} from "./project-ui-model";

const workspace: ProjectWorkspaceView = {
  project: {
    id: "41",
    name: "Riverside signs",
    currentMilestone: "details_complete",
    version: 1,
    origin: "MANUAL",
  },
  signs: [
    {
      id: "sign-a",
      name: "Monument sign",
      placements: [
        { mapId: "satellite", x: 0.2, y: 0.3 },
        { mapId: "floor-plan", x: 0.7, y: 0.8 },
      ],
    },
  ],
};

describe("Project UI model", () => {
  it("uses the current Client Name for display and falls back to the saved Project name", () => {
    expect(projectDisplayName({ clientName: "  New Client  ", name: "Old Project Title" })).toBe("New Client");
    expect(projectDisplayName({ clientName: " ", name: "Old Project Title" })).toBe("Old Project Title");
  });

  it("normalizes stable Project stage URL state", () => {
    expect(projectStageFromValue("mockups")).toBe("mockups");
    expect(projectStageFromValue("handoff")).toBe("details");
    expect(projectStageFromValue("unknown")).toBe("details");
    expect(projectStageHref("p 41", "proposal")).toBe(
      "/projects/p%2041?stage=proposal",
    );
    expect(projectMockupsOverviewHref("p 41")).toBe(
      "/projects/p%2041?stage=details#mockups",
    );
  });
  it("always shows the same four stages, including after agreement execution", () => {
    expect(projectVisibleStages(workspace).map((stage) => stage.label)).toEqual(
      ["Details", "Survey", "Mockups", "Proposal Build"],
    );
    expect(
      projectVisibleStages({
        ...workspace,
        project: {
          ...workspace.project,
          currentMilestone: "agreement_executed",
        },
      }).map((stage) => stage.label),
    ).toEqual(["Details", "Survey", "Mockups", "Proposal Build"]);
  });

  it("keeps Survey available once the Project details artifact exists", () => {
    expect(deriveProjectBlocker("survey", workspace)).toBeNull();
  });

  it.each(["concept_selected", "pricing_frozen"] as const)(
    "withdraws draft Proposal progress at %s if current evidence changes",
    (currentMilestone) => {
      const saved = { ...workspace, project: { ...workspace.project, currentMilestone } };
      const stages = (surveyReady: boolean, mockupReady: boolean) =>
        projectVisibleStages(saved, { surveyReady, mockupReady })
          .filter((stage) => stage.key === "mockups" || stage.key === "proposal")
          .map((stage) => stage.status);
      expect(stages(true, true)).toEqual(["COMPLETE", "CURRENT"]);
      expect(stages(false, true)).toEqual(["NEEDS_ATTENTION", "UPCOMING"]);
      expect(stages(true, false)).toEqual(["NEEDS_ATTENTION", "UPCOMING"]);
    },
  );

  it("keeps an executed proposal complete after survey changes", () => {
    const stages = projectVisibleStages(
      { ...workspace, project: { ...workspace.project, currentMilestone: "agreement_executed" } },
      { surveyReady: false, mockupReady: false },
    );
    expect(stages.find((stage) => stage.key === "proposal")?.status).toBe("COMPLETE");
  });

  it("does not let legacy milestones claim Survey or Mockups are complete without real artifacts", () => {
    const legacyWorkspace: ProjectWorkspaceView = {
      ...workspace,
      project: {
        ...workspace.project,
        currentMilestone: "proposal_published",
      },
    };

    expect(
      projectVisibleStages(
        legacyWorkspace,
        projectArtifactStatus({
          hasSurveyPhoto: false,
          hasSiteConditions: true,
          hasAcceptedRenderedConcept: false,
        }),
      ).map(({ key, status }) => ({ key, status })),
    ).toEqual([
      { key: "details", status: "COMPLETE" },
      { key: "survey", status: "NEEDS_ATTENTION" },
      { key: "mockups", status: "NEEDS_ATTENTION" },
      { key: "proposal", status: "CURRENT" },
    ]);
  });

  it("marks Survey and Mockups complete only from persisted user artifacts", () => {
    const legacyWorkspace: ProjectWorkspaceView = {
      ...workspace,
      project: {
        ...workspace.project,
        currentMilestone: "proposal_published",
      },
    };

    expect(
      projectVisibleStages(
        legacyWorkspace,
        projectArtifactStatus({
          hasSurveyPhoto: true,
          hasSiteConditions: true,
          hasAcceptedRenderedConcept: true,
        }),
      ).map(({ key, status }) => ({ key, status })),
    ).toEqual([
      { key: "details", status: "COMPLETE" },
      { key: "survey", status: "COMPLETE" },
      { key: "mockups", status: "COMPLETE" },
      { key: "proposal", status: "CURRENT" },
    ]);
  });

  it("shows saved review images without marking the Mockups stage complete", () => {
    const artifacts = projectArtifactStatus({
      hasSurveyPhoto: true,
      hasSiteConditions: true,
      hasAcceptedRenderedConcept: false,
      hasCompleteMockupCoverage: true,
      hasMockupReviewRequired: true,
    });
    expect(artifacts.mockupReady).toBe(true);
    expect(projectVisibleStages(workspace, artifacts).find(stage => stage.key === "mockups")?.status).toBe("NEEDS_ATTENTION");
  });

  it.each([
    ["mockups", "Complete the site survey", "Publish survey measurements"],
    ["proposal", "Select a concept", "Choose one mockup for pricing"],
  ] as const)(
    "returns a concrete blocker and action for %s",
    (stage, reason, action) => {
      expect(deriveProjectBlocker(stage, workspace)).toEqual({
        reason,
        action,
      });
    },
  );

  it("keeps the same Sign identity at independent coordinates on each map", () => {
    expect(projectMapPlacements(workspace, "satellite")).toEqual([
      { signId: "sign-a", signName: "Monument sign", x: 0.2, y: 0.3 },
    ]);
    expect(projectMapPlacements(workspace, "floor-plan")).toEqual([
      { signId: "sign-a", signName: "Monument sign", x: 0.7, y: 0.8 },
    ]);
  });

  it("renders an imported map from its authenticated Project asset route", () => {
    expect(
      projectMapSurface("41", {
        id: "4",
        label: "Lobby floor plan",
        type: "FLOOR_PLAN",
        assetHash: "b".repeat(64),
      }),
    ).toEqual({
      kind: "IMAGE",
      src: "/api/projects/41/maps/4/asset",
      alt: "Lobby floor plan",
    });
  });

  it("never substitutes a satellite map for an imported map missing an asset", () => {
    expect(
      projectMapSurface("41", {
        id: "4",
        label: "Lobby floor plan",
        type: "FLOOR_PLAN",
        assetHash: null,
      }),
    ).toEqual({ kind: "UNAVAILABLE", reason: "Map asset unavailable" });
  });
});
