import { visibleMockupGeneration } from "../../../src/lib/projects/mockup-read-model";
import type {
  GeneratedMockupGeneration,
  MockupAsset,
  MockupGenerationStatus,
  MockupSign,
} from "../../../src/lib/projects/mockup-read-model";
import type { SurveyPhotoDetailRecord } from "../../../src/lib/projects/survey-photo-client";
import type { SurveyPhotoMeasurement } from "./survey-photo-dialog";
import { DEFAULT_PROPOSAL_EDITOR_DRAFT } from "./proposal/proposal-editor-model";
import { isSurveyPhotoReady } from "./survey-status-model";
import { projectSurveyStatusFromEvidence } from "../project-list-model";

export type ProjectOverviewSummary = Readonly<{
  details: string;
  survey: string;
  mockups: string;
  proposal: string;
}>;

export type ProjectOverviewMockupDisplay = Readonly<{
  count: number;
  previewNeedsReview?: boolean;
  previewAsset: Readonly<{
    assetUrl: string;
    widthPixels: number | null;
    heightPixels: number | null;
    kind?: string;
    photoVersionId?: string;
  }> | null;
  hasNightView: boolean;
  latestStatus: Exclude<MockupGenerationStatus, "SUCCEEDED"> | null;
}>;

type ConceptInput = Readonly<{
  photoVersionId: string;
  measurementVersionId: string | null;
  cleanupVersionId?: string | null;
}>;

type RenderedConceptArtifact = ConceptInput &
  Readonly<{
    renderJobs: readonly Readonly<{
      status: string;
      assets: readonly unknown[];
    }>[];
  }>;

type CurrentConceptSign<Concept extends ConceptInput> = Readonly<{
  id?: string;
  photos: readonly Readonly<{
    id: string;
    cleanupSessionId?: string | null;
    activeCleanupVersionId?: string | null;
  }>[];
  measurements: readonly Readonly<{ id: string; photoVersionId: string }>[];
  concepts: readonly Concept[];
}>;

export type CurrentMockupEvidence = Readonly<{
  photos: readonly Readonly<{
    assignedSignId?: string;
    photo: Readonly<{ id: string }>;
    measurements?: readonly Readonly<{ id: string; photoVersionId: string }>[];
  }>[];
}>;

function evidenceForSign(
  signId: string | undefined,
  evidence?: CurrentMockupEvidence,
) {
  if (!evidence) return null;
  return new Map(
    evidence.photos
      .filter((entry) => entry.assignedSignId === undefined || entry.assignedSignId === signId)
      .map((entry) => [entry.photo.id, entry]),
  );
}

export function currentFieldCalibratedMeasurement<
  Measurement extends Readonly<{
    id: string;
    photoVersionId: string;
    accuracy: string;
  }>,
>(
  sign: Readonly<{
    id?: string;
    photos: readonly Readonly<{ id: string }>[];
    measurements: readonly Measurement[];
  }>,
  photoId: string,
  evidence?: CurrentMockupEvidence,
): Measurement | null {
  if (!sign.photos.some((photo) => photo.id === photoId)) return null;
  const currentPhoto = evidenceForSign(sign.id, evidence)?.get(photoId);
  if (evidence && !currentPhoto) return null;
  // Survey event IDs and legacy calibration IDs belong to different tables.
  // A loaded Survey detail supersedes the legacy projection even if IDs collide.
  if (currentPhoto?.measurements !== undefined) return null;
  return (
    sign.measurements.find(
      (measurement) =>
        measurement.photoVersionId === photoId &&
        measurement.accuracy === "FIELD_CALIBRATED",
    ) ?? null
  );
}

export function currentConcepts<Concept extends ConceptInput>(
  sign: CurrentConceptSign<Concept>,
  evidence?: CurrentMockupEvidence,
): readonly Concept[] {
  const currentPhotos = new Set(sign.photos.map((photo) => photo.id));
  const evidenceByPhoto = evidenceForSign(sign.id, evidence);
  return sign.concepts.filter(
    (concept) =>
      currentPhotos.has(concept.photoVersionId) &&
      (!sign.photos.find((photo) => photo.id === concept.photoVersionId)
        ?.cleanupSessionId ||
        (concept.cleanupVersionId ?? null) ===
          (sign.photos.find((photo) => photo.id === concept.photoVersionId)
            ?.activeCleanupVersionId ?? null)) &&
      (!evidenceByPhoto || evidenceByPhoto.has(concept.photoVersionId)) &&
      (concept.measurementVersionId === null ||
        (evidenceByPhoto?.get(concept.photoVersionId)?.measurements ===
          undefined &&
          sign.measurements.some(
            (measurement) =>
              measurement.id === concept.measurementVersionId &&
              measurement.photoVersionId === concept.photoVersionId,
          ))),
  );
}

export function currentRenderedConcepts<
  Concept extends RenderedConceptArtifact,
>(
  sign: CurrentConceptSign<Concept>,
  evidence?: CurrentMockupEvidence,
): readonly Concept[] {
  return currentConcepts(sign, evidence).filter((concept) =>
    concept.renderJobs.some(
      (job) => job.status === "SUCCEEDED" && job.assets.length > 0,
    ),
  );
}

export function currentPricingReadyConcepts<
  Concept extends RenderedConceptArtifact &
    Readonly<{
      accuracy: string;
      decision: string | null;
    }>,
>(
  sign: CurrentConceptSign<Concept>,
  evidence?: CurrentMockupEvidence,
): readonly Concept[] {
  return currentRenderedConcepts(sign, evidence).filter(
    (concept) =>
      concept.accuracy === "FIELD_CALIBRATED" &&
      concept.decision === "ACCEPTED" &&
      concept.measurementVersionId !== null,
  );
}

export function currentRenderedConceptCount(
  signs: readonly CurrentConceptSign<RenderedConceptArtifact>[],
  evidence?: CurrentMockupEvidence,
): number {
  return signs.reduce(
    (count, sign) => count + currentRenderedConcepts(sign, evidence).length,
    0,
  );
}

type OverviewMockupSign<Concept extends RenderedConceptArtifact> =
  CurrentConceptSign<Concept> &
    Readonly<{ generatedMockups?: readonly GeneratedMockupGeneration[] }>;

export function currentSignMockupDisplay<
  Concept extends RenderedConceptArtifact,
>(
  sign: OverviewMockupSign<Concept>,
  evidence?: CurrentMockupEvidence,
): ProjectOverviewMockupDisplay {
  const currentPhotos = new Map(sign.photos.map((photo) => [photo.id, photo]));
  const evidenceByPhoto = evidenceForSign(sign.id, evidence);
  const generatedByPhoto = new Map<string, GeneratedMockupGeneration>();

  for (const generation of sign.generatedMockups ?? []) {
    const photo = currentPhotos.get(generation.photoVersionId);
    const activeCleanupVersionId = photo?.activeCleanupVersionId ?? null;
    const visible = visibleMockupGeneration(generation, activeCleanupVersionId);
    if (
      !photo ||
      (evidenceByPhoto && !evidenceByPhoto.has(photo.id)) ||
      generation.activeCleanupVersionId !== activeCleanupVersionId ||
      !visible
    )
      continue;

    const displayed = {
      ...generation,
      currentJobId: visible.jobId,
      currentCleanupVersionId: visible.cleanupVersionId,
      currentAt: visible.createdAt,
      dayAsset: visible.dayAsset,
      nightAsset: visible.nightAsset,
    };
    const previous = generatedByPhoto.get(generation.photoVersionId);
    if (!previous || (displayed.currentAt ?? "") > (previous.currentAt ?? ""))
      generatedByPhoto.set(generation.photoVersionId, displayed);
  }

  const currentGeneratedPhotoIds = new Set(generatedByPhoto.keys());
  const legacyConcepts = currentRenderedConcepts(sign, evidence).filter(
    (concept) => !currentGeneratedPhotoIds.has(concept.photoVersionId),
  );
  const generated = [...generatedByPhoto.values()].sort((left, right) =>
    (right.currentAt ?? "").localeCompare(left.currentAt ?? ""),
  );
  const previewGeneration = generated[0] ?? null;
  type LegacyPreviewAsset = Readonly<{
    assetUrl?: string;
    widthPixels?: number | null;
    heightPixels?: number | null;
    kind?: string;
    photoVersionId?: string;
  }>;
  const legacyAssets = legacyConcepts.flatMap((concept) =>
    concept.renderJobs
      .filter((job) => job.status === "SUCCEEDED")
      .flatMap((job) =>
        (job.assets as readonly LegacyPreviewAsset[]).map((asset) => ({
          ...asset,
          photoVersionId: concept.photoVersionId,
        })),
      ),
  );
  const legacyPreview =
    legacyAssets.find((asset) => asset.kind === "DAY" && asset.assetUrl) ??
    legacyAssets.find((asset) => asset.assetUrl) ??
    null;
  const latestStatusRecord =
    (sign.generatedMockups ?? [])
      .filter((generation) => {
        const photo = currentPhotos.get(generation.photoVersionId);
        return (
          photo !== undefined &&
          (!evidenceByPhoto || evidenceByPhoto.has(photo.id)) &&
          generation.activeCleanupVersionId ===
            (photo.activeCleanupVersionId ?? null) &&
          generation.latestJobId !== null &&
          generation.latestStatus !== null &&
          generation.latestStatus !== "SUCCEEDED" &&
          (generation.latestStatus !== "MANUAL_REVIEW" ||
            !generatedByPhoto.has(generation.photoVersionId) ||
            generation.available?.status === "MANUAL_REVIEW")
        );
      })
      .sort((left, right) =>
        (right.latestCreatedAt ?? "").localeCompare(left.latestCreatedAt ?? ""),
      )[0] ?? null;

  return {
    count: generated.length + legacyConcepts.length,
    ...(previewGeneration?.available?.status === "MANUAL_REVIEW" &&
    previewGeneration.available.jobId === previewGeneration.currentJobId
      ? { previewNeedsReview: true }
      : {}),
    previewAsset:
      previewGeneration?.dayAsset !== null &&
      previewGeneration?.dayAsset !== undefined
        ? {
            assetUrl: previewGeneration.dayAsset.assetUrl,
            widthPixels: previewGeneration.dayAsset.widthPixels,
            heightPixels: previewGeneration.dayAsset.heightPixels,
            photoVersionId: previewGeneration.photoVersionId,
          }
        : legacyPreview?.assetUrl
          ? {
              assetUrl: legacyPreview.assetUrl,
              widthPixels: legacyPreview.widthPixels ?? null,
              heightPixels: legacyPreview.heightPixels ?? null,
              kind: legacyPreview.kind,
              photoVersionId: legacyPreview.photoVersionId,
            }
          : null,
    hasNightView:
      previewGeneration !== null
        ? previewGeneration.nightAsset !== null
        : legacyConcepts.some((concept) =>
            concept.renderJobs.some(
              (job) =>
                job.status === "SUCCEEDED" &&
                (job.assets as readonly LegacyPreviewAsset[]).some(
                  (asset) => asset.kind === "NIGHT",
                ),
            ),
          ),
    latestStatus:
      latestStatusRecord?.latestStatus &&
      latestStatusRecord.latestStatus !== "SUCCEEDED"
        ? latestStatusRecord.latestStatus
        : null,
  };
}

export function currentOverviewMockupReviewCount(
  signs: readonly OverviewMockupSign<RenderedConceptArtifact>[],
  evidence?: CurrentMockupEvidence,
): number {
  return signs.reduce((total, sign) => {
    const evidenceByPhoto = evidenceForSign(sign.id, evidence);
    const reviews = (sign.generatedMockups ?? []).filter((generation) => {
      const photo = sign.photos.find(
        (entry) => entry.id === generation.photoVersionId,
      );
      return (
        photo &&
        (!evidenceByPhoto || evidenceByPhoto.has(photo.id)) &&
        visibleMockupGeneration(
          generation,
          photo.activeCleanupVersionId ?? null,
        )?.status === "MANUAL_REVIEW"
      );
    });
    return total + reviews.length;
  }, 0);
}

export function currentOverviewMockupCount(
  signs: readonly OverviewMockupSign<RenderedConceptArtifact>[],
  evidence?: CurrentMockupEvidence,
): number {
  return signs.reduce(
    (count, sign) => count + currentSignMockupDisplay(sign, evidence).count,
    0,
  );
}

export type CurrentMockupSignCoverage = Readonly<{
  readySignCount: number;
  signCount: number;
  complete: boolean;
}>;

export function currentMockupSignCoverage<
  Concept extends RenderedConceptArtifact &
    Readonly<{ decision: string | null }>,
>(
  activeSigns: readonly Readonly<{ id: string }>[],
  signs: readonly (OverviewMockupSign<Concept> & Readonly<{ id: string }>)[],
  evidence?: CurrentMockupEvidence,
): CurrentMockupSignCoverage {
  const activeSignIds = [...new Set(activeSigns.map((sign) => sign.id))];
  const signsById = new Map(signs.map((sign) => [sign.id, sign]));
  const readySignCount = activeSignIds.filter((signId) => {
    const sign = signsById.get(signId);
    if (!sign) return false;

    const hasCurrentGeneratedMockup =
      currentSignMockupDisplay({ ...sign, concepts: [] }, evidence).count > 0;
    if (hasCurrentGeneratedMockup) return true;

    return currentRenderedConcepts(sign, evidence).some(
      (concept) => concept.decision === "ACCEPTED",
    );
  }).length;

  return {
    readySignCount,
    signCount: activeSignIds.length,
    complete:
      activeSignIds.length > 0 && readySignCount === activeSignIds.length,
  };
}

export type ProjectSurveyCardState = Readonly<{
  progress: string;
  projectProgress: string;
  signProgress: string;
  photoCount: number;
  status: string;
  complete: boolean;
}>;

export function activeSurveyPhotos<Photo>(
  activeSigns: readonly Readonly<{ id: string }>[],
  surveySigns: readonly Readonly<{ id: string; photos: readonly Photo[] }>[],
): readonly Photo[] {
  const activeSignIds = new Set(activeSigns.map((sign) => sign.id));
  return surveySigns
    .filter((sign) => activeSignIds.has(sign.id))
    .flatMap((sign) => sign.photos);
}

export function currentMeasurementsForPhoto<
  Measurement extends Readonly<{ photoVersionId: string }>,
>(
  photoVersionId: string,
  detail: Readonly<{
    currentPhotoVersionId: string;
    measurements: readonly Measurement[];
  }> | null,
): readonly Measurement[] {
  if (!detail || detail.currentPhotoVersionId !== photoVersionId) return [];
  return detail.measurements.filter(
    (measurement) => measurement.photoVersionId === photoVersionId,
  );
}

export type CurrentSurveyOverviewEvidence = Readonly<{
  photos: readonly Readonly<{
    assignedSignId: string;
    ready: boolean;
    photo: MockupAsset;
    measurements?: readonly SurveyPhotoMeasurement[];
  }>[];
  readySignCount: number;
}>;

export function currentSurveyOverviewEvidence(
  activeSigns: readonly Readonly<{ id: string }>[],
  surveySigns: readonly MockupSign[],
  details: Readonly<Record<string, SurveyPhotoDetailRecord | null>>,
): CurrentSurveyOverviewEvidence {
  const activeIds = new Set(activeSigns.map((sign) => sign.id));
  const readyIds = new Set<string>();
  const photos: Array<CurrentSurveyOverviewEvidence["photos"][number]> = [];
  const seenRootIds = new Set<string>();

  for (const sign of surveySigns) {
    for (const photo of sign.photos) {
      const rootId = photo.originalPhotoVersionId ?? photo.id;
      if (seenRootIds.has(rootId)) continue;
      seenRootIds.add(rootId);
      const detail = details[rootId];
      // Restore and reassignment can reuse an earlier photo ID. Compare the
      // root's revision whenever available, including revision zero.
      const useDetail =
        detail !== null &&
        detail !== undefined &&
        (photo.stateVersion !== undefined
          ? detail.stateVersion >= photo.stateVersion
          : BigInt(detail.currentPhotoVersionId) >= BigInt(photo.id));
      const assignedSignId = useDetail ? detail.detail.assignedSignId : sign.id;
      if (!activeIds.has(assignedSignId)) continue;

      if (useDetail) {
        const measurements = currentMeasurementsForPhoto(
          detail.currentPhotoVersionId,
          {
            currentPhotoVersionId: detail.currentPhotoVersionId,
            measurements: detail.detail.measurements,
          },
        );
        const ready = measurements.some(
          (measurement) =>
            (measurement.dimension === "WIDTH" ||
              measurement.dimension === "HEIGHT") &&
            measurement.core &&
            Number.isFinite(measurement.length) &&
            measurement.length > 0,
        );
        photos.push({
          assignedSignId,
          ready,
          photo: {
            ...photo,
            id: detail.currentPhotoVersionId,
            stateVersion: detail.stateVersion,
            originalPhotoVersionId: rootId,
            assetUrl: detail.currentAssetUrl,
          },
          measurements,
        });
        if (ready) readyIds.add(assignedSignId);
      } else {
        const ready = isSurveyPhotoReady(sign, photo.id);
        photos.push({ photo, assignedSignId, ready });
        if (ready) readyIds.add(assignedSignId);
      }
    }
  }
  return { photos, readySignCount: readyIds.size };
}

export function projectSurveyCardWithCurrentEvidence(
  card: ProjectSurveyCardState,
  evidence: CurrentSurveyOverviewEvidence,
  signCount: number,
  surveySaved: boolean,
): ProjectSurveyCardState {
  const match = /^(\d+)\/(\d+)$/.exec(card.projectProgress);
  const checklist = match
    ? { completed: Number(match[1]), total: Number(match[2]) }
    : null;
  return projectSurveyCardState({
    signCount,
    readySignCount: evidence.readySignCount,
    activePhotoCount: evidence.photos.length,
    checklist,
    surveySaved,
  });
}

export function projectSurveyCardState(
  input: Readonly<{
    signCount: number;
    readySignCount: number;
    activePhotoCount: number;
    checklist: Readonly<{ completed: number; total: number }> | null;
    surveySaved: boolean;
  }>,
): ProjectSurveyCardState {
  const {
    signCount,
    readySignCount,
    activePhotoCount,
    checklist,
    surveySaved,
  } = input;
  if (
    ![signCount, readySignCount, activePhotoCount].every(
      Number.isSafeInteger,
    ) ||
    signCount < 0 ||
    readySignCount < 0 ||
    readySignCount > signCount ||
    activePhotoCount < 0 ||
    (checklist !== null &&
      (!Number.isSafeInteger(checklist.completed) ||
        !Number.isSafeInteger(checklist.total) ||
        checklist.completed < 0 ||
        checklist.total < checklist.completed))
  )
    throw new Error("SURVEY_CARD_COUNTS_INVALID");

  const surveyStatus = projectSurveyStatusFromEvidence({
    signCount,
    readySignCount,
    activePhotoCount,
    checkedCount: checklist?.completed ?? 0,
    checklistCount: checklist?.total ?? 0,
  });
  const complete = surveyStatus === "SURVEY_COMPLETE";
  const progress = checklist
    ? `${checklist.completed + readySignCount}/${checklist.total + signCount}`
    : "—";
  const status = complete
    ? "Survey complete"
    : surveyStatus === "SURVEY_IN_PROGRESS" || (!checklist && surveySaved)
      ? "Survey in progress"
      : signCount > 0
        ? "Ready for survey"
        : "Not started";
  return {
    progress,
    projectProgress: checklist
      ? `${checklist.completed}/${checklist.total}`
      : "—",
    signProgress: `${readySignCount}/${signCount}`,
    photoCount: activePhotoCount,
    status,
    complete,
  };
}

export function signsWithProjectEvidence(
  signs: readonly Readonly<{
    id: string;
    photos: readonly unknown[];
    measurements: readonly unknown[];
    artworks: readonly unknown[];
    cleanups: readonly unknown[];
    concepts: readonly unknown[];
  }>[],
): ReadonlySet<string> {
  return new Set(
    signs
      .filter(
        (sign) =>
          sign.photos.length > 0 ||
          sign.measurements.length > 0 ||
          sign.artworks.length > 0 ||
          sign.cleanups.length > 0 ||
          sign.concepts.length > 0,
      )
      .map((sign) => sign.id),
  );
}

export type OptimisticMapPlacement = Readonly<{
  mapId: string;
  signId: string;
  signName: string;
  x: number;
  y: number;
}>;

export type SignMetadataIntent = Readonly<{
  id: string;
  name: string;
  color: string;
  shape: "MONUMENT" | "WALL" | "PYLON" | "DIAMOND";
  border: boolean;
  pinLabel: string;
}>;

export function recordSignMetadataIntent(
  intents: readonly SignMetadataIntent[],
  sign: SignMetadataIntent,
): readonly SignMetadataIntent[] {
  const { id, name, color, shape, border, pinLabel } = sign;
  return [
    ...intents.filter((intent) => intent.id !== id),
    { id, name, color, shape, border, pinLabel },
  ];
}

export function reconcileSignMetadataIntents(
  intents: readonly SignMetadataIntent[],
  serverSigns: readonly SignMetadataIntent[],
): readonly SignMetadataIntent[] {
  return intents.filter((intent) => {
    const server = serverSigns.find((sign) => sign.id === intent.id);
    return (
      !server ||
      server.name !== intent.name ||
      server.color !== intent.color ||
      server.shape !== intent.shape ||
      server.border !== intent.border ||
      server.pinLabel !== intent.pinLabel
    );
  });
}

export function applySignMetadataIntents<T extends SignMetadataIntent>(
  signs: readonly T[],
  intents: readonly SignMetadataIntent[],
): readonly T[] {
  return signs.map((sign) => {
    const intent = intents.find((item) => item.id === sign.id);
    return intent ? { ...sign, ...intent } : sign;
  });
}

export function reconcilePersistedSignIds(
  acknowledgedIds: ReadonlySet<string>,
  serverIds: readonly string[],
  deletedIds: ReadonlySet<string>,
): ReadonlySet<string> {
  return new Set(
    [...acknowledgedIds, ...serverIds].filter((id) => !deletedIds.has(id)),
  );
}

type DraftMapPlacements = Readonly<{
  id: string;
  name: string;
  placements: Readonly<Record<string, Readonly<{ x: number; y: number }>>>;
}>;

export function recordDraftMapPlacementChanges(
  optimistic: readonly OptimisticMapPlacement[],
  before: readonly DraftMapPlacements[],
  after: readonly DraftMapPlacements[],
): readonly OptimisticMapPlacement[] {
  let pending = optimistic;
  for (const sign of after) {
    const prior = before.find((item) => item.id === sign.id);
    if (!prior) continue;
    for (const [mapId, position] of Object.entries(sign.placements)) {
      const previous = prior.placements[mapId];
      if (
        previous &&
        sameCoordinate(previous.x, position.x) &&
        sameCoordinate(previous.y, position.y)
      )
        continue;
      pending = [
        ...pending.filter(
          (item) => item.signId !== sign.id || item.mapId !== mapId,
        ),
        { signId: sign.id, signName: sign.name, mapId, ...position },
      ];
    }
  }
  return pending;
}

type ServerSignPlacement = Readonly<{
  id: string;
  placements: readonly Readonly<{
    mapId: string;
    x: number;
    y: number;
  }>[];
}>;

export function reconcileOptimisticMapPlacements(
  optimistic: readonly OptimisticMapPlacement[],
  signs: readonly ServerSignPlacement[],
): readonly OptimisticMapPlacement[] {
  return optimistic.filter((pending) => {
    const sign = signs.find((candidate) => candidate.id === pending.signId);
    const confirmed = sign?.placements.find(
      (placement) =>
        placement.mapId === pending.mapId &&
        sameCoordinate(placement.x, pending.x) &&
        sameCoordinate(placement.y, pending.y),
    );
    return !confirmed;
  });
}

export function applyOptimisticMapPlacements<
  T extends Readonly<{
    id: string;
    placements: Readonly<Record<string, Readonly<{ x: number; y: number }>>>;
  }>,
>(
  signs: readonly T[],
  optimistic: readonly OptimisticMapPlacement[],
): readonly T[] {
  return signs.map((sign) => {
    const placements = optimistic.filter(
      (placement) => placement.signId === sign.id,
    );
    if (placements.length === 0) return sign;
    return {
      ...sign,
      placements: {
        ...sign.placements,
        ...Object.fromEntries(
          placements.map((placement) => [
            placement.mapId,
            { x: placement.x, y: placement.y },
          ]),
        ),
      },
    };
  });
}

function sameCoordinate(left: number, right: number): boolean {
  return Math.abs(left - right) <= 0.000001;
}

/** Count visible proposal drafts independently of eligibility for pricing. */
export function proposalReadyMockupCount(input: {
  pricingReadyConceptCount?: number;
  draftMockupCount?: number;
  proposalPublished: boolean;
}): number {
  const available = input.draftMockupCount ?? input.pricingReadyConceptCount ?? 0;
  const ready = Math.max(0, Math.floor(available) || 0);
  return input.proposalPublished ? Math.max(1, ready) : ready;
}

/** 概览页 Proposal 封面缩略图的数据，字段与真实 Proposal 封面保持一致。 */
export function proposalCoverPreview(input: Readonly<{
  clientName: string;
  projectName: string;
  address: string;
  dateLabel: string;
  logoUrl?: string | null;
  showLogo?: boolean;
  accentColor?: string;
  pageLabel?: string;
}>): Readonly<{
  title: string;
  kicker: string;
  preparedFor: string;
  address: string;
  date: string;
  logoUrl: string | null;
  showLogo: boolean;
  accentColor: string;
  footerContact: string;
  pageLabel: string;
}> {
  const title =
    input.clientName.trim() || input.projectName.trim() || "Project";
  return {
    title,
    kicker: "SIGN PROPOSAL",
    preparedFor: title,
    address: input.address.trim(),
    date: `Date: ${input.dateLabel}`,
    logoUrl: input.logoUrl?.trim() || null,
    showLogo: input.showLogo ?? Boolean(input.logoUrl?.trim()),
    accentColor:
      input.accentColor?.trim() || DEFAULT_PROPOSAL_EDITOR_DRAFT.accentColor,
    footerContact: "Signflow: support@signflow.app",
    pageLabel: input.pageLabel?.trim() || "Page 1 of 7",
  };
}

export function projectOverviewSummary(
  input: Readonly<{
    signCount: number;
    surveyorCount: number;
    surveySaved: boolean;
    surveyComplete?: boolean;
    surveyCard?: ProjectSurveyCardState | null;
    surveyPhotoCount: number;
    selectedConcept: string;
    renderedConceptCount: number;
    reviewConceptCount?: number;
    pricingReadyConceptCount?: number;
    mockupSignCoverage?: CurrentMockupSignCoverage;
    proposalPublished: boolean;
    agreementExecuted: boolean;
  }>,
): ProjectOverviewSummary {
  const surveyComplete = input.surveyCard?.complete ?? (input.surveyComplete === true);
  return {
    details:
      input.signCount > 0
        ? `${input.signCount} active ${input.signCount === 1 ? "location" : "locations"}`
        : "Add the first Sign",
    survey: input.surveyCard?.status ?? (surveyComplete
      ? "Survey complete"
      : input.surveyPhotoCount > 0 || input.surveySaved
        ? "Survey in progress"
        : input.signCount > 0
          ? "Ready for survey"
          : "Not started"),
    mockups: !surveyComplete
      ? "Complete survey first"
      : (input.reviewConceptCount ?? 0) > 0
        ? `${input.renderedConceptCount} generated · ${input.reviewConceptCount} needs review`
        : input.renderedConceptCount > 0
          ? `${input.renderedConceptCount} ready`
          : input.selectedConcept
            ? "Concept selected"
            : "No concepts yet",
    proposal: input.agreementExecuted
      ? "Agreement executed"
      : input.proposalPublished
        ? "Awaiting signatures"
        : surveyComplete &&
            input.mockupSignCoverage?.complete !== false &&
            input.selectedConcept &&
            (input.pricingReadyConceptCount ?? 0) > 0
          ? "Ready to build"
          : input.mockupSignCoverage?.complete
            ? surveyComplete
              ? "Ready to prepare"
              : "Complete survey first"
            : "Needs mockup",
  };
}
