import type { ProjectMilestone } from "@signflow/workflow-core";

export type ProjectStageKey =
  | "details"
  | "survey"
  | "mockups"
  | "proposal"
  | "handoff";

export type ProjectWorkspaceView = Readonly<{
  project: Readonly<{
    id: string;
    name: string;
    currentMilestone: ProjectMilestone;
    version: number;
    origin: "MANUAL" | "OPPORTUNITY_CONVERSION" | "CRM_IMPORT";
  }>;
  signs: readonly Readonly<{
    id: string;
    name: string;
    placements: readonly Readonly<{
      mapId: string;
      x: number;
      y: number;
    }>[];
  }>[];
}>;

export type ProjectVisibleStage = Readonly<{
  key: ProjectStageKey;
  label: string;
  status: "COMPLETE" | "CURRENT" | "UPCOMING";
}>;

const MILESTONE_ORDER: readonly ProjectMilestone[] = [
  "details_complete",
  "codes_ready",
  "survey_complete",
  "concept_selected",
  "pricing_frozen",
  "proposal_published",
  "agreement_executed",
  "handoff_released",
];

const BASE_STAGES = [
  { key: "details", label: "Details", completion: "details_complete" },
  { key: "survey", label: "Survey", completion: "survey_complete" },
  { key: "mockups", label: "Mockups", completion: "concept_selected" },
  { key: "proposal", label: "Proposal", completion: "agreement_executed" },
] as const;

export function projectVisibleStages(
  workspace: ProjectWorkspaceView,
): readonly ProjectVisibleStage[] {
  const currentIndex = MILESTONE_ORDER.indexOf(
    workspace.project.currentMilestone,
  );
  const visible =
    currentIndex >= MILESTONE_ORDER.indexOf("agreement_executed")
      ? [
          ...BASE_STAGES,
          { key: "handoff", label: "Handoff", completion: "handoff_released" } as const,
        ]
      : BASE_STAGES;

  return visible.map((stage) => {
    const completionIndex = MILESTONE_ORDER.indexOf(stage.completion);
    return {
      key: stage.key,
      label: stage.label,
      status:
        currentIndex > completionIndex
          ? "COMPLETE"
          : currentIndex === completionIndex
            ? "CURRENT"
            : "UPCOMING",
    };
  });
}

export function deriveProjectBlocker(
  stage: Extract<ProjectStageKey, "survey" | "mockups" | "proposal">,
  workspace: ProjectWorkspaceView,
): Readonly<{ reason: string; action: string }> | null {
  const currentIndex = MILESTONE_ORDER.indexOf(
    workspace.project.currentMilestone,
  );
  const blockers = {
    survey: {
      threshold: MILESTONE_ORDER.indexOf("details_complete"),
      reason: "Complete the project details",
      action: "Confirm the site and sign locations",
    },
    mockups: {
      threshold: MILESTONE_ORDER.indexOf("survey_complete"),
      reason: "Complete the site survey",
      action: "Publish survey measurements",
    },
    proposal: {
      threshold: MILESTONE_ORDER.indexOf("concept_selected"),
      reason: "Select a concept",
      action: "Choose one mockup for pricing",
    },
  } as const;
  const blocker = blockers[stage];
  return currentIndex < blocker.threshold
    ? { reason: blocker.reason, action: blocker.action }
    : null;
}

export function projectMapPlacements(
  workspace: ProjectWorkspaceView,
  mapId: string,
): readonly Readonly<{
  signId: string;
  signName: string;
  x: number;
  y: number;
}>[] {
  return workspace.signs.flatMap((sign) =>
    sign.placements
      .filter((placement) => placement.mapId === mapId)
      .map((placement) => ({
        signId: sign.id,
        signName: sign.name,
        x: placement.x,
        y: placement.y,
      })),
  );
}
