export const PROJECT_MILESTONES = [
  "details_complete",
  "codes_ready",
  "survey_complete",
  "concept_selected",
  "pricing_frozen",
  "proposal_published",
  "agreement_executed",
  "handoff_released",
] as const;

export type ProjectMilestone = (typeof PROJECT_MILESTONES)[number];
