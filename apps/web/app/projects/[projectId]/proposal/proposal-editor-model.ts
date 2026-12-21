import type {
  GeneratedMockupGeneration,
  MockupWorkspace,
  MockupSign,
} from "../../../../src/lib/projects/mockup-read-model";
import { visibleMockupGeneration } from "../../../../src/lib/projects/mockup-read-model";

export type ProposalConcept = Readonly<{
  id: string;
  label: string;
  signId: string;
  photoId: string;
  generationId: string;
  signName: string;
  signType: string;
  beforeUrl: string | null;
  dayUrl: string | null;
  nightUrl: string | null;
  faceColor: string;
  raceway: boolean;
  widthInches: number | null;
  heightInches: number | null;
  accuracy: string;
  artworkUrl: string | null;
  artworkFallbackUrl: string | null;
  artworkAspectRatio: number | null;
  faceMaterial: string | null;
  returnMaterial: string | null;
  illumination: string | null;
  mounting: string | null;
}>;

export type ProposalConceptConfig = Readonly<{
  mapLabel: string;
  images: Readonly<{ before: boolean; day: boolean; night: boolean }>;
  specs: Readonly<{
    measurement: boolean;
    crossSection: boolean;
    perElementDimensions: boolean;
    colors: boolean;
    options: boolean;
    signElements: boolean;
  }>;
}>;

export type ProposalEditorDraft = Readonly<{
  conceptId: string;
  companyLogo: boolean;
  companyTitle: boolean;
  companyLogoChoice: "none" | "primary" | "secondary";
  notes: string;
  accentColor: string;
  includeMaps: boolean;
  // Legacy single-concept fields, kept so saved drafts from before the
  // multi-concept editor still hydrate. Per-concept values live in
  // conceptConfigs and take precedence when present.
  mapLabel: string;
  images: Readonly<{ before: boolean; day: boolean; night: boolean }>;
  specs: Readonly<{
    measurement: boolean;
    crossSection: boolean;
    perElementDimensions: boolean;
    colors: boolean;
    options: boolean;
    signElements: boolean;
  }>;
  conceptConfigs: Readonly<Record<string, ProposalConceptConfig>>;
  pricing: Readonly<{
    materials: string;
    labor: string;
    installation: string;
    addOns: string;
    include: boolean;
  }>;
  payment: Readonly<{
    depositPercent: string;
    balancePercent: string;
  }>;
}>;

export const DEFAULT_PROPOSAL_EDITOR_DRAFT: ProposalEditorDraft = {
  conceptId: "",
  companyLogo: true,
  companyTitle: true,
  companyLogoChoice: "primary",
  notes: "",
  accentColor: "#90C1E7",
  includeMaps: false,
  mapLabel: "No linked map label",
  images: { before: true, day: true, night: true },
  specs: {
    measurement: false,
    crossSection: false,
    perElementDimensions: true,
    colors: true,
    options: false,
    signElements: false,
  },
  conceptConfigs: {},
  pricing: {
    materials: "0",
    labor: "0",
    installation: "0",
    addOns: "0",
    include: true,
  },
  payment: {
    depositPercent: "50",
    balancePercent: "50",
  },
};

const firstUrl = (
  assets: readonly { assetUrl?: string | null }[] | undefined,
) => assets?.find((asset) => Boolean(asset.assetUrl))?.assetUrl ?? null;

function conceptFromGeneration(
  sign: MockupSign,
  generation: GeneratedMockupGeneration,
  index: number,
  projectId?: string,
): ProposalConcept {
  const visible = visibleMockupGeneration(generation);
  const concept = sign.concepts.find(
    (item) => item.photoVersionId === generation.photoVersionId,
  );
  const photo = sign.photos.find(
    (item) => item.id === generation.photoVersionId,
  );
  const artwork =
    sign.artworks.find((item) => item.id === concept?.artworkVersionId) ??
    sign.artworks.find(
      (item) => item.photoVersionId === generation.photoVersionId,
    ) ??
    null;
  const measurement = sign.measurements.find(
    (item) =>
      item.photoVersionId === generation.photoVersionId &&
      (item.coreMeasurement ||
        item.accuracy === "FIELD_CALIBRATED" ||
        item.accuracy === "CALIBRATION_REVIEW_REQUIRED") &&
      item.pixelsPerInch > 0 &&
      item.realLengthInches > 0,
  );
  const beforeUrl = photo?.assetUrl ?? firstUrl(sign.photos);
  const artworkWidth = artwork?.widthPixels ?? null;
  const artworkHeight = artwork?.heightPixels ?? null;
  const aspect =
    artworkWidth && artworkHeight ? artworkWidth / artworkHeight : null;
  const photoWidth = photo?.widthPixels ?? null;
  const widthPixels =
    photoWidth && concept && concept.placement.widthRatio > 0
      ? photoWidth * concept.placement.widthRatio
      : null;
  const heightPixels = widthPixels && aspect ? widthPixels / aspect : null;
  const ppi = measurement?.pixelsPerInch ?? null;
  const widthInches = widthPixels && ppi ? widthPixels / ppi : null;
  const heightInches = heightPixels && ppi ? heightPixels / ppi : null;
  const artworkUrl =
    artwork && projectId && /^[a-f0-9]{64}$/.test(artwork.hash)
      ? `/api/projects/${projectId}/assets/${artwork.hash}?download=1`
      : (artwork?.assetUrl ?? visible?.dayAsset.assetUrl ?? null);
  const accuracy =
    concept?.accuracy === "FIELD_CALIBRATED" ||
    concept?.accuracy === "CALIBRATION_REVIEW_REQUIRED"
      ? "FIELD_CALIBRATED"
      : "VISUAL_ONLY";
  return {
    id: `${sign.id}:${generation.photoVersionId}`,
    label: `Concept ${String.fromCharCode(65 + (index % 26))}`,
    signId: sign.id,
    photoId: generation.photoVersionId,
    // The saved budget is keyed to the job that produced the displayed day
    // asset, including an available saved candidate. A later failed retry must
    // not select a budget or image unrelated to the displayed version.
    generationId: visible?.jobId ?? "uncreated",
    signName: sign.name,
    signType: concept?.spec.signType ?? "Channel Letters",
    beforeUrl,
    dayUrl: visible?.dayAsset.assetUrl ?? null,
    nightUrl: visible?.nightAsset?.assetUrl ?? null,
    // Prefer the face colour frozen in the successful generation manifest;
    // sign_spec_versions is empty in production so concept.spec.faceColor is
    // usually "—". Falls back to the spec value for older workspaces.
    faceColor:
      visible?.faceColor ??
      (concept?.spec.faceColor && /^#[0-9a-f]{6}$/i.test(concept.spec.faceColor)
        ? concept.spec.faceColor
        : "—"),
    raceway: concept?.spec.raceway ?? false,
    widthInches,
    heightInches,
    accuracy,
    artworkUrl,
    artworkFallbackUrl: visible?.dayAsset.assetUrl ?? beforeUrl,
    artworkAspectRatio: aspect,
    faceMaterial: null,
    returnMaterial: null,
    illumination: "Halo",
    mounting: concept?.spec.raceway ? "Raceway" : "Flush Mount",
  };
}

export function proposalConceptsFromWorkspace(
  workspace: MockupWorkspace | null,
  projectId?: string,
): readonly ProposalConcept[] {
  if (!workspace) return [];
  const concepts: ProposalConcept[] = [];
  for (const sign of workspace.signs) {
    for (const generation of sign.generatedMockups ?? []) {
      const photo = sign.photos.find(
        (item) => item.id === generation.photoVersionId,
      );
      if (
        !photo ||
        !visibleMockupGeneration(
          generation,
          photo.activeCleanupVersionId ?? null,
        )
      )
        continue;
      concepts.push(
        conceptFromGeneration(sign, generation, concepts.length, projectId),
      );
    }
  }
  return concepts;
}

/** Per-concept configuration with a safe fallback to legacy single-concept fields. */
export function conceptConfigFor(
  draft: ProposalEditorDraft,
  conceptId: string | undefined,
): ProposalConceptConfig {
  const stored = conceptId ? draft.conceptConfigs[conceptId] : undefined;
  if (stored) return stored;
  return {
    mapLabel: draft.mapLabel,
    images: draft.images,
    specs: draft.specs,
  };
}

/** Replace one concept's configuration while keeping the rest intact. */
export function patchConceptConfig(
  draft: ProposalEditorDraft,
  conceptId: string,
  patch: Omit<Partial<ProposalConceptConfig>, "images" | "specs"> & {
    images?: Partial<ProposalConceptConfig["images"]>;
    specs?: Partial<ProposalConceptConfig["specs"]>;
  },
): ProposalEditorDraft {
  const current = conceptConfigFor(draft, conceptId);
  return {
    ...draft,
    conceptConfigs: {
      ...draft.conceptConfigs,
      [conceptId]: {
        ...current,
        ...patch,
        images: { ...current.images, ...patch.images },
        specs: { ...current.specs, ...patch.specs },
      },
    },
  };
}

export function proposalDraftWithConcept(
  draft: ProposalEditorDraft,
  concept: ProposalConcept,
): ProposalEditorDraft {
  return { ...draft, conceptId: concept.id };
}

export function proposalPricingTotal(
  pricing: ProposalEditorDraft["pricing"],
): number {
  return [
    pricing.materials,
    pricing.labor,
    pricing.installation,
    pricing.addOns,
  ].reduce((sum, value) => {
    const amount = Number.parseFloat(value);
    return sum + (Number.isFinite(amount) ? amount : 0);
  }, 0);
}

export function projectField(
  project: Readonly<Record<string, unknown>> | null,
  key: string,
): string {
  const value = project?.[key];
  return typeof value === "string" ? value : "";
}

export type ProposalPublishAction =
  | "SAVE_SURVEY"
  | "SELECT_CONCEPT"
  | "PUBLISH_PROPOSAL";

/**
 * The workflow is a forward-only state machine. Each action is legal only
 * from a specific milestone (see advance_project_workflow). Derive the exact
 * remaining actions from the milestone we actually start at, so saving an
 * already-published proposal never replays SELECT_CONCEPT from
 * `proposal_published` and gets a 409. An unknown or already-complete stage
 * has no legal transition and must not trigger a save.
 */
/**
 * A proposal must be published before it can be signed. The signature
 * ceremony only advances the project to `agreement_executed` when the current
 * milestone is `proposal_published` or `pricing_frozen`; signing from an
 * earlier stage leaves a completed ceremony with a stale project status.
 * Treat every published-or-later milestone as save-complete so a re-sign on
 * an already-executed agreement is not blocked.
 */
export function isProposalSaved(milestone: string): boolean {
  return (
    milestone === "proposal_published" ||
    milestone === "pricing_frozen" ||
    milestone === "agreement_executed" ||
    milestone === "handoff_released"
  );
}

export function proposalPublishActions(
  milestone: string,
): readonly ProposalPublishAction[] {
  switch (milestone) {
    case "details_complete":
    case "codes_ready":
      return ["SAVE_SURVEY", "SELECT_CONCEPT", "PUBLISH_PROPOSAL"];
    case "survey_complete":
      return ["SELECT_CONCEPT", "PUBLISH_PROPOSAL"];
    case "concept_selected":
      return ["PUBLISH_PROPOSAL"];
    default:
      // proposal_published, pricing_frozen, agreement_executed,
      // handoff_released and unknown stages have no legal publish action.
      return [];
  }
}
