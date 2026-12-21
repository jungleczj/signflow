import type { ProjectMilestone } from "@signflow/workflow-core";

export type ProjectStageKey = "details" | "survey" | "mockups" | "proposal";

export function projectDisplayName(project: Readonly<{
  clientName: string | null | undefined;
  name: string;
}>): string {
  return project.clientName?.trim() || project.name;
}

const PROJECT_STAGE_KEYS: readonly ProjectStageKey[] = [
  "details",
  "survey",
  "mockups",
  "proposal",
];

export function projectStageFromValue(value: string | null | undefined): ProjectStageKey {
  return PROJECT_STAGE_KEYS.includes(value as ProjectStageKey)
    ? (value as ProjectStageKey)
    : "details";
}

export function projectStageHref(projectId: string, stage: ProjectStageKey): string {
  return `/projects/${encodeURIComponent(projectId)}?stage=${stage}`;
}

export function projectMockupsOverviewHref(projectId: string): string {
  return `${projectStageHref(projectId, "details")}#mockups`;
}

export function projectProposalHref(
  projectId: string,
  selection: Readonly<{ signId?: string; photoId?: string }> = {},
): string {
  const query = new URLSearchParams();
  if (selection.signId) query.set("signId", selection.signId);
  if (selection.photoId) query.set("photoId", selection.photoId);
  const suffix = query.toString();
  return `/projects/${encodeURIComponent(projectId)}/proposal${suffix ? `?${suffix}` : ""}`;
}

export type ProjectWorkspaceView = Readonly<{
  project: Readonly<{
    id: string;
    name: string;
    currentMilestone: ProjectMilestone;
    dealOutcome?: "WON" | "LOST" | null;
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

export type ProjectMapView = Readonly<{
  id: string;
  label: string;
  type: string;
  assetHash: string | null;
}>;

export type ProjectMapSurface =
  | Readonly<{ kind: "GOOGLE" }>
  | Readonly<{ kind: "IMAGE"; src: string; alt: string }>
  | Readonly<{ kind: "UNAVAILABLE"; reason: string }>;

export type ProjectVisibleStage = Readonly<{
  key: ProjectStageKey;
  label: string;
  status: "COMPLETE" | "CURRENT" | "UPCOMING" | "NEEDS_ATTENTION";
}>;

export type ProjectArtifactStatus = Readonly<{
  surveyReady: boolean;
  mockupReady: boolean;
  mockupReviewRequired?: boolean;
}>;

export function projectArtifactStatus(
  input: Readonly<{
    hasSurveyPhoto: boolean;
    hasSiteConditions: boolean;
    hasAcceptedRenderedConcept: boolean;
    hasCompleteMockupCoverage?: boolean;
    hasMockupReviewRequired?: boolean;
  }>,
): ProjectArtifactStatus {
  return {
    surveyReady: input.hasSurveyPhoto && input.hasSiteConditions,
    ...(input.hasMockupReviewRequired ? { mockupReviewRequired: true } : {}),
    mockupReady:
      input.hasCompleteMockupCoverage ?? input.hasAcceptedRenderedConcept,
  };
}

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
  { key: "proposal", label: "Proposal Build", completion: "agreement_executed" },
] as const;

export function projectVisibleStages(
  workspace: ProjectWorkspaceView,
  artifacts: ProjectArtifactStatus | null = null,
): readonly ProjectVisibleStage[] {
  const currentIndex = MILESTONE_ORDER.indexOf(
    workspace.project.currentMilestone,
  );
  const published = currentIndex >= MILESTONE_ORDER.indexOf("proposal_published");
  const conceptSelected = currentIndex >= MILESTONE_ORDER.indexOf("concept_selected");

  return BASE_STAGES.map((stage) => {
    const completionIndex = MILESTONE_ORDER.indexOf(stage.completion);
    if (stage.key === "survey" && artifacts) {
      if (artifacts.surveyReady) {
        return { key: stage.key, label: stage.label, status: "COMPLETE" };
      }
      return {
        key: stage.key,
        label: stage.label,
        status:
          currentIndex >= MILESTONE_ORDER.indexOf("survey_complete")
            ? "NEEDS_ATTENTION"
            : "CURRENT",
      };
    }
    if (stage.key === "mockups" && artifacts) {
      if (!published && !artifacts.surveyReady) {
        return {
          key: stage.key,
          label: stage.label,
          status: conceptSelected || artifacts.mockupReady ? "NEEDS_ATTENTION" : "UPCOMING",
        };
      }
      if (artifacts.mockupReviewRequired)
        return {
          key: stage.key,
          label: stage.label,
          status: "NEEDS_ATTENTION",
        };
      if (artifacts.mockupReady) {
        return { key: stage.key, label: stage.label, status: "COMPLETE" };
      }
      return {
        key: stage.key,
        label: stage.label,
        status:
          conceptSelected
            ? "NEEDS_ATTENTION"
            : artifacts.surveyReady
              ? "CURRENT"
              : "UPCOMING",
      };
    }
    if (stage.key === "proposal") {
      const ready = artifacts
        ? artifacts.surveyReady && artifacts.mockupReady
        : conceptSelected;
      return {
        key: stage.key,
        label: stage.label,
        status: currentIndex >= completionIndex
          ? "COMPLETE"
          : published || ready
            ? "CURRENT"
            : "UPCOMING",
      };
    }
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

export function projectMapSurface(
  projectId: string,
  map: ProjectMapView,
): ProjectMapSurface {
  if (map.type === "SATELLITE") return { kind: "GOOGLE" };
  if (!/^[0-9a-f]{64}$/.test(map.assetHash ?? "")) {
    return { kind: "UNAVAILABLE", reason: "Map asset unavailable" };
  }
  return {
    kind: "IMAGE",
    src: `/api/projects/${encodeURIComponent(projectId)}/maps/${encodeURIComponent(map.id)}/asset`,
    alt: map.label,
  };
}
