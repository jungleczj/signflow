import { currentCleanupBackground } from "./cleanup-background";

export type MockupAsset = Readonly<{
  id: string;
  photoVersionId?: string | null;
  originalPhotoVersionId?: string;
  stateVersion?: number;
  cleanupSessionId?: string | null;
  cleanupSessionStatus?: string | null;
  activeCleanupVersionId?: string | null;
  hash: string;
  contentType: string;
  widthPixels: number | null;
  heightPixels: number | null;
  createdAt: string;
  assetUrl: string;
  fallbackAssetUrl?: string;
  thumbnailUrl?: string;
}>;

export type MockupMeasurement = Readonly<{
  id: string;
  photoVersionId: string;
  accuracy:
    | "VISUAL_ONLY"
    | "FIELD_CALIBRATED"
    | "CALIBRATION_REVIEW_REQUIRED"
    | "CALIBRATION_BLOCKED";
  pixelsPerInch: number;
  realLengthInches: number;
  verificationErrorPercent: number | null;
  dimensionKind: "WIDTH" | "HEIGHT" | null;
  coreMeasurement: boolean;
  createdAt: string;
}>;

export type MockupRenderAsset = MockupAsset &
  Readonly<{
    kind: "BEFORE" | "DAY" | "NIGHT" | "DIMENSIONS";
  }>;

export type MockupConcept = Readonly<{
  id: string;
  photoVersionId: string;
  artworkVersionId: string;
  measurementVersionId: string | null;
  cleanupVersionId: string | null;
  artworkHash: string;
  accuracy: MockupMeasurement["accuracy"];
  adjustments: Readonly<{ brightness: number; shadow: number; bloom: number }>;
  spec: Readonly<{ signType: string; raceway: boolean; faceColor: string }>;
  placement: Readonly<{
    anchorX: number;
    anchorY: number;
    widthRatio: number;
    widthInches: number | null;
    rotationDegrees: number;
  }>;
  renderJobs: readonly Readonly<{
    id: string;
    status: string;
    assets: readonly MockupRenderAsset[];
  }>[];
  decision: "ACCEPTED" | "REVISE" | null;
  createdAt: string;
}>;

export type MockupGenerationStatus =
  | "QUEUED"
  | "RUNNING"
  | "SUCCEEDED"
  | "FAILED"
  | "MANUAL_REVIEW";

export type GeneratedMockupAsset = Readonly<{
  hash: string;
  contentType: string;
  widthPixels: number;
  heightPixels: number;
  createdAt: string;
  assetUrl: string;
  fallbackAssetUrl?: string;
}>;

export type GeneratedMockupGeneration = Readonly<{
  photoVersionId: string;
  activeCleanupVersionId: string | null;
  latestJobId: string | null;
  latestStatus: MockupGenerationStatus | null;
  latestCreatedAt: string | null;
  currentJobId: string | null;
  currentCleanupVersionId: string | null;
  currentAt: string | null;
  /** Persisted custom face colour from the frozen generation spec, or null
   * when the sign uses its original artwork colour. Optional for compatibility
   * with older workspaces / test fixtures that predate this projection. */
  faceColor?: string | null;
  dayAsset: GeneratedMockupAsset | null;
  nightAsset: GeneratedMockupAsset | null;
  /** Saved display output; never implies a system-QA/current approval. */
  available?: Readonly<{
    jobId: string;
    status: "SUCCEEDED" | "MANUAL_REVIEW";
    cleanupVersionId: string | null;
    createdAt: string;
    faceColor: string | null;
    dayAsset: GeneratedMockupAsset;
    nightAsset: GeneratedMockupAsset | null;
  }> | null;
}>;

/** Use the same saved image in the editor, overview and proposal draft. */
export function visibleMockupGeneration(
  generation: GeneratedMockupGeneration,
  activeCleanupVersionId: string | null = generation.activeCleanupVersionId,
) {
  if (generation.activeCleanupVersionId !== activeCleanupVersionId) return null;
  if (
    generation.available?.cleanupVersionId === activeCleanupVersionId &&
    generation.available.dayAsset
  )
    return generation.available;
  if (
    !generation.currentJobId ||
    !generation.dayAsset ||
    generation.currentCleanupVersionId !== activeCleanupVersionId
  )
    return null;
  return {
    jobId: generation.currentJobId,
    status: "SUCCEEDED" as const,
    cleanupVersionId: generation.currentCleanupVersionId,
    createdAt: generation.currentAt ?? generation.dayAsset.createdAt,
    faceColor: generation.faceColor ?? null,
    dayAsset: generation.dayAsset,
    nightAsset: generation.nightAsset,
  };
}

export type MockupSign = Readonly<{
  id: string;
  name: string;
  cleanupSessionId?: string | null;
  cleanupSessionStatus?: string | null;
  activeCleanupVersionId?: string | null;
  photos: readonly MockupAsset[];
  measurements: readonly MockupMeasurement[];
  artworks: readonly MockupAsset[];
  cleanups: readonly Readonly<{
    id: string;
    photoVersionId?: string | null;
    status: string;
    cleanPlateHash: string | null;
    assetUrl: string | null;
    fallbackAssetUrl?: string | null;
    createdAt: string;
    sessionOwned?: boolean;
  }>[];
  concepts: readonly MockupConcept[];
  generatedMockups?: readonly GeneratedMockupGeneration[];
}>;

export type SurveyPhotoCounts = Readonly<{
  activePhotos: number;
  measuredPhotos: number;
  coreMeasuredPhotos: number;
}>;

export type MockupWorkspace = Readonly<{
  canGenerateMockups?: boolean;
  projectId: string;
  organizationId: string;
  signs: readonly MockupSign[];
  surveyPhotoCounts: SurveyPhotoCounts | null;
  imageCleanup: Readonly<{
    available: boolean;
    code: string;
  }> | null;
}>;

export function mockupWorkspaceFromApi(value: unknown): MockupWorkspace {
  try {
    const root = object(value);
    const projectId = positiveId(root.projectId);
    const organizationId = positiveId(root.organizationId);
    const displayAssetUrls = displayAssetUrlsFromApi(root.assetDisplayUrls);
    const thumbnailAssetUrls = displayAssetUrlsFromApi(root.assetThumbnailUrls);
    const signs = array(root.signs).map((entry) =>
      signFromApi(entry, projectId, displayAssetUrls, thumbnailAssetUrls),
    );
    const surveyPhotoCounts =
      root.surveyPhotoCounts === undefined
        ? null
        : surveyPhotoCountsFromApi(root.surveyPhotoCounts);
    return {
      projectId,
      organizationId,
      signs,
      surveyPhotoCounts,
      imageCleanup: null,
    };
  } catch {
    throw new Error("MOCKUP_WORKSPACE_INVALID");
  }
}

function surveyPhotoCountsFromApi(value: unknown): SurveyPhotoCounts {
  const counts = object(value);
  return {
    activePhotos: nonNegativeInteger(counts.activePhotos),
    measuredPhotos: nonNegativeInteger(counts.measuredPhotos),
    coreMeasuredPhotos: nonNegativeInteger(counts.coreMeasuredPhotos),
  };
}

function signFromApi(
  value: unknown,
  projectId: string,
  displayAssetUrls: ReadonlyMap<string, string>,
  thumbnailAssetUrls: ReadonlyMap<string, string>,
): MockupSign {
  const sign = object(value);
  const photos = array(sign.photos).map((asset) => {
    const photo = assetFromApi(asset, projectId, displayAssetUrls, true);
    const thumbnailUrl = thumbnailAssetUrls.get(photo.hash);
    return thumbnailUrl ? { ...photo, thumbnailUrl } : photo;
  });
  const cleanupEntries = array(sign.cleanups).map((entry) => {
    const cleanup = object(entry);
    const cleanPlateHash = nullableHash(cleanup.clean_plate_hash);
    return {
      id: positiveId(cleanup.id),
      ...(cleanup.photo_version_id !== undefined
        ? {
            photoVersionId:
              cleanup.photo_version_id === null
                ? null
                : positiveId(cleanup.photo_version_id),
          }
        : {}),
      status: requiredText(cleanup.status),
      cleanPlateHash,
      assetUrl: cleanPlateHash
        ? (displayAssetUrls.get(cleanPlateHash) ??
          `/api/projects/${encodeURIComponent(projectId)}/assets/${cleanPlateHash}`)
        : null,
      createdAt: iso(cleanup.created_at),
      ...(cleanup.sessionOwned !== undefined
        ? { sessionOwned: boolean(cleanup.sessionOwned) }
        : {}),
    };
  });
  const activeCleanupIds = new Set(
    photos.flatMap((photo) => {
      const active = currentCleanupBackground({
        photoVersionId: photo.id,
        cleanupSessionId: photo.cleanupSessionId,
        cleanupSessionStatus: photo.cleanupSessionStatus,
        activeCleanupVersionId: photo.activeCleanupVersionId,
        cleanups: cleanupEntries,
      });
      return active ? [active.id] : [];
    }),
  );
  return {
    id: positiveId(sign.id),
    name: requiredText(sign.name),
    ...(sign.cleanupSessionId !== undefined
      ? {
          cleanupSessionId:
            sign.cleanupSessionId === null
              ? null
              : positiveId(sign.cleanupSessionId),
          activeCleanupVersionId:
            sign.activeCleanupVersionId == null
              ? null
              : positiveId(sign.activeCleanupVersionId),
          ...(sign.cleanupSessionStatus !== undefined
            ? {
                cleanupSessionStatus:
                  sign.cleanupSessionStatus === null
                    ? null
                    : requiredText(sign.cleanupSessionStatus),
              }
            : {}),
        }
      : {}),
    photos,
    measurements: array(sign.measurements).map(measurementFromApi),
    artworks: array(sign.artworks).map((asset) =>
      assetFromApi(asset, projectId),
    ),
    cleanups: cleanupEntries.map((cleanup) => ({
      ...cleanup,
      fallbackAssetUrl:
        cleanup.cleanPlateHash && activeCleanupIds.has(cleanup.id)
          ? projectAssetDisplayFallbackUrl(projectId, cleanup.cleanPlateHash)
          : null,
    })),
    concepts: array(sign.concepts).map((concept) =>
      conceptFromApi(concept, projectId),
    ),
    generatedMockups: array(sign.generatedMockups ?? []).map((generation) =>
      generatedMockupFromApi(generation, projectId, displayAssetUrls),
    ),
  };
}

function generatedMockupFromApi(
  value: unknown,
  projectId: string,
  displayAssetUrls: ReadonlyMap<string, string>,
): GeneratedMockupGeneration {
  const generation = object(value);
  const available =
    generation.available == null ? null : object(generation.available);
  if (
    available &&
    available.status !== "SUCCEEDED" &&
    available.status !== "MANUAL_REVIEW"
  )
    throw new Error();
  const availableDay = available
    ? nullableGeneratedAsset(available.dayAsset, projectId, displayAssetUrls)
    : null;
  if (available && !availableDay) throw new Error();
  return {
    photoVersionId: positiveId(generation.photoVersionId),
    activeCleanupVersionId: nullableId(generation.activeCleanupVersionId),
    latestJobId: nullableId(generation.latestJobId),
    latestStatus: nullableGenerationStatus(generation.latestStatus),
    latestCreatedAt: nullableIso(generation.latestCreatedAt),
    currentJobId: nullableId(generation.currentJobId),
    currentCleanupVersionId: nullableId(generation.currentCleanupVersionId),
    currentAt: nullableIso(generation.currentAt),
    faceColor:
      typeof generation.faceColor === "string" &&
      /^#[0-9a-f]{6}$/i.test(generation.faceColor)
        ? generation.faceColor.toUpperCase()
        : null,
    dayAsset: nullableGeneratedAsset(
      generation.dayAsset,
      projectId,
      displayAssetUrls,
    ),
    nightAsset: nullableGeneratedAsset(
      generation.nightAsset,
      projectId,
      displayAssetUrls,
    ),
    ...(available && availableDay
      ? {
          available: {
            jobId: positiveId(available.jobId),
            status: available.status as "SUCCEEDED" | "MANUAL_REVIEW",
            cleanupVersionId: nullableId(available.cleanupVersionId),
            createdAt: iso(available.createdAt),
            faceColor:
              typeof available.faceColor === "string" &&
              /^#[0-9a-f]{6}$/i.test(available.faceColor)
                ? available.faceColor.toUpperCase()
                : null,
            dayAsset: availableDay,
            nightAsset: nullableGeneratedAsset(
              available.nightAsset,
              projectId,
              displayAssetUrls,
            ),
          },
        }
      : {}),
  };
}

function nullableGeneratedAsset(
  value: unknown,
  projectId: string,
  displayAssetUrls: ReadonlyMap<string, string>,
): GeneratedMockupAsset | null {
  if (value === null) return null;
  const asset = object(value);
  const hash = sha256(asset.contentHash);
  return {
    hash,
    contentType: requiredText(asset.mimeType),
    widthPixels: positiveNumber(asset.widthPixels),
    heightPixels: positiveNumber(asset.heightPixels),
    createdAt: iso(asset.createdAt),
    assetUrl:
      displayAssetUrls.get(hash) ??
      `/api/projects/${encodeURIComponent(projectId)}/assets/${hash}`,
    ...(displayAssetUrls.has(hash)
      ? { fallbackAssetUrl: projectAssetDisplayFallbackUrl(projectId, hash) }
      : {}),
  };
}

function assetFromApi(
  value: unknown,
  projectId: string,
  displayAssetUrls: ReadonlyMap<string, string> = new Map(),
  includeDisplayFallback = false,
): MockupAsset {
  const asset = object(value);
  const hash = sha256(asset.content_hash);
  return {
    id: positiveId(asset.id),
    ...(asset.photo_version_id !== undefined
      ? {
          photoVersionId:
            asset.photo_version_id === null
              ? null
              : positiveId(asset.photo_version_id),
        }
      : {}),
    ...(asset.cleanupSessionId !== undefined
      ? {
          cleanupSessionId:
            asset.cleanupSessionId === null
              ? null
              : positiveId(asset.cleanupSessionId),
          activeCleanupVersionId:
            asset.activeCleanupVersionId == null
              ? null
              : positiveId(asset.activeCleanupVersionId),
          ...(asset.cleanupSessionStatus !== undefined
            ? {
                cleanupSessionStatus:
                  asset.cleanupSessionStatus === null
                    ? null
                    : requiredText(asset.cleanupSessionStatus),
              }
            : {}),
        }
      : {}),
    ...(asset.originalPhotoVersionId !== undefined
      ? { originalPhotoVersionId: positiveId(asset.originalPhotoVersionId) }
      : {}),
    ...(asset.stateVersion !== undefined || asset.state_version !== undefined
      ? { stateVersion: nonNegativeInteger(asset.stateVersion ?? asset.state_version) }
      : {}),
    hash,
    contentType: requiredText(asset.mime_type),
    widthPixels: nullablePositiveNumber(asset.width_pixels),
    heightPixels: nullablePositiveNumber(asset.height_pixels),
    createdAt: iso(asset.created_at),
    assetUrl:
      displayAssetUrls.get(hash) ??
      `/api/projects/${encodeURIComponent(projectId)}/assets/${hash}`,
    ...(includeDisplayFallback
      ? { fallbackAssetUrl: projectAssetDisplayFallbackUrl(projectId, hash) }
      : {}),
  };
}

function projectAssetDisplayFallbackUrl(
  projectId: string,
  hash: string,
): string {
  return `/api/projects/${encodeURIComponent(projectId)}/assets/${hash}?variant=display`;
}

function displayAssetUrlsFromApi(value: unknown): ReadonlyMap<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return new Map();
  const urls = new Map<string, string>();
  for (const [candidateHash, candidateUrl] of Object.entries(value)) {
    if (!/^[0-9a-f]{64}$/.test(candidateHash)) continue;
    if (typeof candidateUrl !== "string") continue;
    try {
      const url = new URL(candidateUrl);
      const isSignedStorageUrl =
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        (/\/storage\/v1\/render\/image\/sign\//.test(url.pathname) ||
          /\/storage\/v1\/object\/sign\//.test(url.pathname));
      if (isSignedStorageUrl) urls.set(candidateHash, candidateUrl);
    } catch {
      // A missing or malformed short-lived URL keeps the authorized proxy URL.
    }
  }
  return urls;
}

function measurementFromApi(value: unknown): MockupMeasurement {
  const measurement = object(value);
  const accuracy = requiredText(measurement.accuracy);
  if (!ACCURACY.has(accuracy)) throw new Error();
  const hasDimensionKind = Object.hasOwn(measurement, "dimensionKind");
  const hasCoreMeasurement = Object.hasOwn(measurement, "coreMeasurement");
  if (hasDimensionKind !== hasCoreMeasurement) throw new Error();
  let dimensionKind: MockupMeasurement["dimensionKind"] = null;
  let coreMeasurement = false;
  if (hasDimensionKind) {
    if (
      measurement.dimensionKind !== "WIDTH" &&
      measurement.dimensionKind !== "HEIGHT"
    )
      throw new Error();
    if (typeof measurement.coreMeasurement !== "boolean") throw new Error();
    dimensionKind = measurement.dimensionKind;
    coreMeasurement = measurement.coreMeasurement;
  }
  return {
    id: positiveId(measurement.id),
    photoVersionId: positiveId(measurement.photo_version_id),
    accuracy: accuracy as MockupMeasurement["accuracy"],
    pixelsPerInch: positiveNumber(measurement.pixels_per_inch),
    realLengthInches: positiveNumber(measurement.real_length_inches),
    verificationErrorPercent:
      measurement.verification_error_percent === null
        ? null
        : nonNegativeNumber(measurement.verification_error_percent),
    dimensionKind,
    coreMeasurement,
    createdAt: iso(measurement.created_at),
  };
}

function conceptFromApi(value: unknown, projectId: string): MockupConcept {
  const concept = object(value);
  const spec = object(concept.signSpec);
  const placement = object(concept.placement);
  const adjustments = object(concept.visual_adjustments);
  const accuracy = requiredText(concept.accuracy);
  if (!ACCURACY.has(accuracy)) throw new Error();
  const decisionValue =
    concept.decision === null
      ? null
      : requiredText(object(concept.decision).decision);
  if (
    decisionValue !== null &&
    decisionValue !== "ACCEPTED" &&
    decisionValue !== "REVISE"
  )
    throw new Error();
  return {
    id: positiveId(concept.id),
    photoVersionId: positiveId(concept.photo_version_id),
    artworkVersionId: positiveId(concept.artwork_version_id),
    measurementVersionId: nullableId(concept.measurement_version_id),
    cleanupVersionId:
      concept.cleanup_version_id === null ||
      concept.cleanup_version_id === undefined
        ? null
        : positiveId(concept.cleanup_version_id),
    artworkHash: sha256(concept.artwork_hash),
    accuracy: accuracy as MockupMeasurement["accuracy"],
    adjustments: {
      brightness: finiteNumber(adjustments.brightness),
      shadow: finiteNumber(adjustments.shadow),
      bloom: finiteNumber(adjustments.bloom),
    },
    spec: {
      signType: requiredText(spec.sign_type),
      raceway: boolean(spec.raceway),
      faceColor: requiredText(spec.face_color),
    },
    placement: {
      anchorX: normalizedNumber(placement.anchor_x),
      anchorY: normalizedNumber(placement.anchor_y),
      widthRatio: positiveNumber(placement.width_ratio),
      widthInches: nullablePositiveNumber(placement.width_inches),
      rotationDegrees: finiteNumber(placement.rotation_degrees),
    },
    renderJobs: array(concept.renderJobs).map((entry) => {
      const job = object(entry);
      return {
        id: positiveId(job.id),
        status: requiredText(job.status),
        assets: array(job.assets).map((asset) => {
          const row = object(asset);
          const normalized = assetFromApi(row, projectId);
          const kind = requiredText(row.asset_kind);
          if (!RENDER_KINDS.has(kind)) throw new Error();
          return { ...normalized, kind: kind as MockupRenderAsset["kind"] };
        }),
      };
    }),
    decision: decisionValue,
    createdAt: iso(concept.created_at),
  };
}

const ACCURACY = new Set([
  "VISUAL_ONLY",
  "FIELD_CALIBRATED",
  "CALIBRATION_REVIEW_REQUIRED",
  "CALIBRATION_BLOCKED",
]);
const RENDER_KINDS = new Set(["BEFORE", "DAY", "NIGHT", "DIMENSIONS"]);
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error();
  return value as Record<string, unknown>;
}
function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error();
  return value;
}
function requiredText(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) throw new Error();
  return value;
}
function positiveId(value: unknown): string {
  const result = String(value);
  if (!/^[1-9]\d*$/.test(result)) throw new Error();
  return result;
}
function nullableId(value: unknown): string | null {
  return value === null ? null : positiveId(value);
}
function nullableGenerationStatus(
  value: unknown,
): MockupGenerationStatus | null {
  if (value === null) return null;
  const status = requiredText(value);
  if (
    status !== "QUEUED" &&
    status !== "RUNNING" &&
    status !== "SUCCEEDED" &&
    status !== "FAILED" &&
    status !== "MANUAL_REVIEW"
  )
    throw new Error();
  return status;
}
function nullableIso(value: unknown): string | null {
  return value === null ? null : iso(value);
}
function sha256(value: unknown): string {
  const result = requiredText(value);
  if (!/^[0-9a-f]{64}$/.test(result)) throw new Error();
  return result;
}
function nullableHash(value: unknown): string | null {
  return value === null ? null : sha256(value);
}
function finiteNumber(value: unknown): number {
  const result = typeof value === "string" ? Number(value) : value;
  if (typeof result !== "number" || !Number.isFinite(result)) throw new Error();
  return result;
}
function positiveNumber(value: unknown): number {
  const result = finiteNumber(value);
  if (result <= 0) throw new Error();
  return result;
}
function nonNegativeNumber(value: unknown): number {
  const result = finiteNumber(value);
  if (result < 0) throw new Error();
  return result;
}
function nonNegativeInteger(value: unknown): number {
  const result = finiteNumber(value);
  if (!Number.isSafeInteger(result) || result < 0) throw new Error();
  return result;
}
function normalizedNumber(value: unknown): number {
  const result = finiteNumber(value);
  if (result < 0 || result > 1) throw new Error();
  return result;
}
function nullablePositiveNumber(value: unknown): number | null {
  return value === null ? null : positiveNumber(value);
}
function boolean(value: unknown): boolean {
  if (typeof value !== "boolean") throw new Error();
  return value;
}
function iso(value: unknown): string {
  const result = requiredText(value);
  if (Number.isNaN(Date.parse(result))) throw new Error();
  return result;
}
