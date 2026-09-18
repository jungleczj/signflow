import { describe, expect, it } from "vitest";

import {
  deriveProjectBlocker,
  projectMapPlacements,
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
  it("shows four stages before agreement execution and reveals Handoff after it", () => {
    expect(projectVisibleStages(workspace).map((stage) => stage.label)).toEqual([
      "Details",
      "Survey",
      "Mockups",
      "Proposal",
    ]);
    expect(
      projectVisibleStages({
        ...workspace,
        project: { ...workspace.project, currentMilestone: "agreement_executed" },
      }).map((stage) => stage.label),
    ).toEqual(["Details", "Survey", "Mockups", "Proposal", "Handoff"]);
  });

  it("keeps Survey available once the Project details artifact exists", () => {
    expect(deriveProjectBlocker("survey", workspace)).toBeNull();
  });

  it.each([
    ["mockups", "Complete the site survey", "Publish survey measurements"],
    ["proposal", "Select a concept", "Choose one mockup for pricing"],
  ] as const)("returns a concrete blocker and action for %s", (stage, reason, action) => {
    expect(deriveProjectBlocker(stage, workspace)).toEqual({ reason, action });
  });

  it("keeps the same Sign identity at independent coordinates on each map", () => {
    expect(projectMapPlacements(workspace, "satellite")).toEqual([
      { signId: "sign-a", signName: "Monument sign", x: 0.2, y: 0.3 },
    ]);
    expect(projectMapPlacements(workspace, "floor-plan")).toEqual([
      { signId: "sign-a", signName: "Monument sign", x: 0.7, y: 0.8 },
    ]);
  });
});
