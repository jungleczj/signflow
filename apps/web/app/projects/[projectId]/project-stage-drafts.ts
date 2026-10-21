export type ProjectStageDraft = Readonly<{
  survey: Readonly<{
    saved: boolean;
    measurementReference: string;
    conditions: string;
  }>;
  mockup: Readonly<{
    ready: boolean;
    selectedConcept: string;
    pricingReady: boolean;
  }>;
  proposal: Readonly<{
    ready: boolean;
    priceCents: number | null;
    published: boolean;
    executed: boolean;
  }>;
  handoff: Readonly<{ ready: boolean; released: boolean }>;
}>;

export type ProjectDraftAction =
  | Readonly<{
      type: "SAVE_SURVEY";
      measurementReference: string;
      conditions: string;
    }>
  | Readonly<{ type: "SELECT_CONCEPT"; conceptName: string }>
  | Readonly<{
      type: "PUBLISH_PROPOSAL";
      priceCents: number;
      published: true;
    }>
  | Readonly<{ type: "RELEASE_HANDOFF" }>;

export type ProjectStageEvent = Readonly<{
  milestone: string;
  metadata: Readonly<Record<string, unknown>>;
}>;

export const emptyProjectStageDraft: ProjectStageDraft = Object.freeze({
  survey: Object.freeze({
    saved: false,
    measurementReference: "",
    conditions: "",
  }),
  mockup: Object.freeze({
    ready: false,
    selectedConcept: "",
    pricingReady: false,
  }),
  proposal: Object.freeze({
    ready: false,
    priceCents: null,
    published: false,
    executed: false,
  }),
  handoff: Object.freeze({ ready: false, released: false }),
});

export function gateProjectStageDraft(
  draft: ProjectStageDraft,
  evidence: Readonly<{ surveyComplete: boolean; currentPricingReady: boolean }>,
): ProjectStageDraft {
  if (draft.proposal.published) return draft;
  const mockupReady = draft.mockup.ready && evidence.surveyComplete;
  const pricingReady =
    mockupReady && draft.mockup.pricingReady && evidence.currentPricingReady;
  return {
    ...draft,
    mockup: { ...draft.mockup, ready: mockupReady, pricingReady },
    proposal: {
      ...draft.proposal,
      ready: Boolean(draft.mockup.selectedConcept) && pricingReady,
    },
  };
}

export function projectStageDraftFromEvents(
  events: readonly ProjectStageEvent[],
  activeSignIds?: ReadonlySet<string>,
): ProjectStageDraft {
  const latest = (milestone: string) =>
    [...events].reverse().find((event) => event.milestone === milestone);
  const survey = latest("survey_complete")?.metadata;
  const latestConceptEvent = latest("concept_selected");
  const conceptSignId = latestConceptEvent?.metadata.signId;
  const concept =
    typeof conceptSignId === "string" &&
    activeSignIds &&
    !activeSignIds.has(conceptSignId)
      ? undefined
      : latestConceptEvent?.metadata;
  const proposal = latest("proposal_published")?.metadata;
  const executed = Boolean(latest("agreement_executed"));
  const released = Boolean(latest("handoff_released"));
  const measurementReference = readString(survey, "measurementReference");
  const conditions = readString(survey, "conditions");
  const selectedConcept = readString(concept, "conceptName");
  const pricingReady =
    concept?.pricingReady === true && concept?.accuracy === "FIELD_CALIBRATED";
  const priceCents = readPositiveInteger(proposal, "priceCents");
  const surveySaved = Boolean(measurementReference && conditions);

  return Object.freeze({
    survey: Object.freeze({
      saved: surveySaved,
      measurementReference,
      conditions,
    }),
    mockup: Object.freeze({
      ready: surveySaved,
      selectedConcept,
      pricingReady,
    }),
    proposal: Object.freeze({
      ready: Boolean(selectedConcept) && pricingReady,
      priceCents,
      published: Boolean(proposal),
      executed,
    }),
    handoff: Object.freeze({ ready: executed, released }),
  });
}

function readString(
  value: Readonly<Record<string, unknown>> | undefined,
  key: string,
): string {
  const candidate = value?.[key];
  return typeof candidate === "string" ? candidate : "";
}

function readPositiveInteger(
  value: Readonly<Record<string, unknown>> | undefined,
  key: string,
): number | null {
  const candidate = value?.[key];
  return typeof candidate === "number" &&
    Number.isSafeInteger(candidate) &&
    candidate > 0
    ? candidate
    : null;
}
