import { createHash } from "node:crypto";
import sharp from "sharp";
import { createMockupQualityRetry } from "./mockup-quality-retry";
import { NIGHT_TO_DAY_SCENE_PROMPT } from "./mockup-scene-prompts";
import {
  validateMockupTextComposition,
  mockupTextLineSpec,
  type MockupTextComposition,
  type MockupPromptPlacement,
  type MockupPromptSpec,
} from "@signflow/vertical-signage";
import {
  generateMockupImage,
  generateSceneRelightImage,
  mockupProviderTransportDiagnostics,
  mockupProviderHttpStatus,
  type MockupModelProfile,
  type MockupProviderImage,
  type MockupProviderAttempt,
} from "./mockup-generation-provider";
import { logMockupGenerationStage } from "./mockup-generation-http";
import type { MockupCardUpdate } from "./mockup-card-update";
import type { SignRegion } from "./mockup-sign-region";
import {
  changedMockupRegion,
  mergeMockupCard,
  restoreMockupCardUnderlay,
  validRegion,
  regionsOverlap,
} from "./mockup-card-composite";
import { verifyGeneratedFaceColor } from "./mockup-generated-color-qa";
import {
  reviewMockupCandidate,
  type MockupVisualReviewProfile,
  type MockupVisualReviewResult,
} from "./mockup-visual-review-provider";
import {
  mergeGeneratedDaySignRegion,
  mergeGeneratedNightSignRegion,
  prepareNightSourceSignRegion,
  prepareNightOnlySignRegion,
  promptForIndependentNightSignRegion,
  promptForDayFromNightSignRegion,
  promptForLocalSignRegion,
  promptForControlledNightSignRegion,
  promptForLocalComposition,
} from "./mockup-night-sign-region";

export type MockupGenerationClaim = Readonly<{
  jobId: string;
  leaseToken: string;
  organizationId: string;
  projectId: string;
  signId: string;
  photoVersionId: string;
  cleanupVersionId: string | null;
  artworkVersionId: string;
  cleanPlate: Readonly<{ path: string; hash: string; mimeType: string }>;
  approvedDayScene?: Readonly<{
    path: string;
    hash: string;
    mimeType: "image/png";
    widthPixels: number;
    heightPixels: number;
    sourceHash: string;
  }> | null;
  artwork: Readonly<{ path: string; hash: string; mimeType: string }>;
  spec: MockupPromptSpec;
  placement: MockupPromptPlacement;
  dayPrompt: string;
  nightPrompt: string | null;
  profile: MockupModelProfile;
  cardUpdate?: MockupCardUpdate;
  cardBase?: Readonly<{
    jobId: string;
    artworkVersionId: string;
    placement?: MockupPromptPlacement;
    spec: MockupPromptSpec;
    day: StoredMockupResult;
    night: StoredMockupResult | null;
  }> | null;
}>;

type CardLayer = Readonly<{
  kind: MockupCardUpdate["kind"];
  id: string;
  artworkVersionId: string;
  region: SignRegion;
  underlayHash?: string;
  textLine?: MockupTextComposition["textLines"][number];
}>;

type CardFrame = Readonly<{
  base: MockupProviderImage;
  layers: readonly CardLayer[];
}>;

export type StoredMockupResult = Readonly<{
  hash: string;
  path: string;
  mimeType: "image/png";
  widthPixels: number;
  heightPixels: number;
  usage: Readonly<Record<string, number>>;
  elapsedMs: number;
  providerAttempts?: readonly (MockupProviderAttempt &
    Readonly<{
      mode: "DAY" | "NIGHT";
      stage: "SCENE" | "SIGN";
    }>)[];
  cardLayers?: readonly CardLayer[];
}>;

export interface MockupGenerationWorkerDependencies {
  claimJob(jobId: string): Promise<MockupGenerationClaim | null>;
  resolvePhotoScene?(photoVersionId: string): Promise<"DAY" | "NIGHT" | null>;
  loadBlob(path: string): Promise<Uint8Array>;
  storeBlob(path: string, bytes: Uint8Array): Promise<void>;
  loadReviewProfile?(
    jobId: string,
    leaseToken: string,
  ): Promise<MockupVisualReviewProfile>;
  completeReviewedJob?(
    input: Readonly<{
      jobId: string;
      leaseToken: string;
      day: StoredMockupResult;
      night: StoredMockupResult | null;
      review: MockupVisualReviewResult;
      traceId: string;
    }>,
  ): Promise<"SUCCEEDED" | "MANUAL_REVIEW">;
  claimExistingReview?(
    jobId: string,
  ): Promise<ExistingMockupReviewClaim | ExistingMockupReviewState>;
  beginExistingReview?(
    jobId: string,
    claimToken: string,
  ): Promise<void>;
  completeExistingReview?(
    input: Readonly<{
      jobId: string;
      claimToken: string;
      review: MockupVisualReviewResult;
      traceId: string;
    }>,
  ): Promise<"SUCCEEDED" | "MANUAL_REVIEW">;
  completeJob(
    input: Readonly<{
      jobId: string;
      leaseToken: string;
      status: "SUCCEEDED" | "FAILED" | "MANUAL_REVIEW";
      day: StoredMockupResult | null;
      night: StoredMockupResult | null;
      errorCode: string | null;
      traceId: string;
    }>,
  ): Promise<void>;
  apiKey: string;
  fetcher?: typeof fetch;
}

export type ExistingMockupReviewAsset = Readonly<{
  path: string;
  hash: string;
  mimeType: string;
}>;

export type ExistingMockupReviewClaim = Readonly<{
  state: "CLAIMED";
  claimToken: string;
  jobId: string;
  organizationId: string;
  projectId: string;
  signId: string;
  photoVersionId: string;
  cleanPlate: ExistingMockupReviewAsset;
  artwork: ExistingMockupReviewAsset;
  day: ExistingMockupReviewAsset;
  night: ExistingMockupReviewAsset | null;
  spec: MockupPromptSpec;
  placement: MockupPromptPlacement;
  profile: MockupVisualReviewProfile;
}>;

export type ExistingMockupReviewState = Readonly<{
  state: "COMPLETE" | "AMBIGUOUS" | "IN_PROGRESS";
  jobId: string;
}>;

export interface ExistingMockupReviewWorkerDependencies {
  apiKey: string;
  fetcher?: typeof fetch;
  claimExistingReview(
    jobId: string,
  ): Promise<ExistingMockupReviewClaim | ExistingMockupReviewState>;
  beginExistingReview(jobId: string, claimToken: string): Promise<void>;
  completeExistingReview(input: Readonly<{
    jobId: string;
    claimToken: string;
    review: MockupVisualReviewResult;
    traceId: string;
  }>): Promise<"SUCCEEDED" | "MANUAL_REVIEW">;
  loadBlob(path: string): Promise<Uint8Array>;
}

/**
 * Reviews an already frozen DAY/NIGHT candidate. No generation call is made;
 * an ambiguous, in-progress or completed claim never invokes the paid model.
 */
export async function reviewExistingMockupJob(
  jobId: string,
  traceId: string,
  d: ExistingMockupReviewWorkerDependencies,
): Promise<
  | "SUCCEEDED"
  | "MANUAL_REVIEW"
  | "COMPLETE"
  | "AMBIGUOUS"
  | "IN_PROGRESS"
> {
  const claim = await d.claimExistingReview(jobId);
  if (claim.state !== "CLAIMED") return claim.state;
  const startedAt = Date.now();
  try {
    await d.beginExistingReview(jobId, claim.claimToken);
    const [cleanPlate, artwork, day, night] = await Promise.all([
      d.loadBlob(claim.cleanPlate.path),
      d.loadBlob(claim.artwork.path),
      d.loadBlob(claim.day.path),
      claim.night ? d.loadBlob(claim.night.path) : Promise.resolve(null),
    ]);
    const review = await reviewMockupCandidate({
      profile: claim.profile,
      apiKey: d.apiKey,
      cleanPlate,
      artwork,
      day,
      night,
      hashes: {
        cleanPlate: claim.cleanPlate.hash,
        artwork: claim.artwork.hash,
        day: claim.day.hash,
        night: claim.night?.hash ?? null,
      },
      spec: claim.spec,
      placement: claim.placement,
      fetcher: d.fetcher,
    });
    return await d.completeExistingReview({
      jobId,
      claimToken: claim.claimToken,
      review,
      traceId,
    });
  } catch (error) {
    // The claim stays CALL_STARTED: a reload must not retry the model call.
    logMockupGenerationStage({
      traceId,
      jobId,
      stage: "existing_ai_review_fallback",
      status: "failed",
      startedAt,
      code: safeErrorCode(error),
    });
    return "MANUAL_REVIEW";
  }
}

const SHA = /^[a-f0-9]{64}$/;
const PATH = /^([1-9]\d{0,18})\/project-assets\/([a-f0-9]{64})$/;
const MAX_ASSET_BYTES = 12 * 1024 * 1024;
const WORKER_DEADLINE_MS = 270_000;
const PROVIDER_HEADROOM_MS = 20_000;

type PlacementBounds = Readonly<{
  left: number;
  top: number;
  right: number;
  bottom: number;
}>;

type SceneBounds = PlacementBounds | readonly PlacementBounds[];

type PlacedArtwork = Readonly<{
  bytes: Uint8Array;
  left: number;
  top: number;
  width: number;
  height: number;
}>;

type CompositionElement = Readonly<{
  label: string;
  spec: Omit<MockupPromptSpec, "composition">;
  placedArtwork: PlacedArtwork;
}>;

export async function executeMockupGenerationJob(
  jobId: string,
  traceId: string,
  d: MockupGenerationWorkerDependencies,
): Promise<"SKIPPED" | "SUCCEEDED" | "FAILED" | "MANUAL_REVIEW"> {
  const runStage = async <T>(
    stage: string,
    action: () => Promise<T>,
    mode?: "DAY" | "NIGHT",
  ): Promise<T> => {
    const startedAt = Date.now();
    try {
      const value = await action();
      logMockupGenerationStage({
        traceId,
        jobId,
        stage,
        status: "ok",
        startedAt,
        mode,
      });
      return value;
    } catch (error) {
      const transportDiagnostic =
        stage === "provider" || stage === "scene_provider"
          ? mockupProviderTransportDiagnostics(error)
          : null;
      const providerHttpStatus =
        stage === "provider" || stage === "scene_provider"
          ? mockupProviderHttpStatus(error)
          : null;
      logMockupGenerationStage({
        traceId,
        jobId,
        stage,
        status: "failed",
        ...(providerHttpStatus !== null ? { providerHttpStatus } : {}),
        startedAt,
        code: safeErrorCode(error),
        ...(transportDiagnostic ?? {}),
        mode,
      });
      throw error;
    }
  };
  const claim = await runStage("claim", () => d.claimJob(jobId));
  if (!claim) return "SKIPPED";
  const workerStartedAt = Date.now();
  const deadlineAt = Date.now() + WORKER_DEADLINE_MS;
  const routingState = { rateLimitedModelIds: new Set<string>() };
  const costByMode = {
    DAY: { estimatedCostMicros: 0, hasUnknownCost: false },
    NIGHT: { estimatedCostMicros: 0, hasUnknownCost: false },
  };
  const providerAttempts: NonNullable<
    StoredMockupResult["providerAttempts"]
  >[number][] = [];
  const retryCostCeilings: Partial<Record<"DAY" | "NIGHT", number>> = {};
  const providerRouting = (
    mode: "DAY" | "NIGHT",
    stage: "SCENE" | "SIGN" = "SIGN",
  ) => ({
    routingState,
    costState: costByMode[mode],
    ...(retryCostCeilings[mode] === undefined
      ? {}
      : { costCeilingMicros: retryCostCeilings[mode] }),
    onAttempt: (attempt: MockupProviderAttempt) => {
      const entry = { ...attempt, mode, stage };
      providerAttempts.push(entry);
      console.info("mockup.generation.provider_attempt", {
        traceId,
        jobId,
        ...entry,
      });
    },
  });
  let day: StoredMockupResult | null = null;
  let night: StoredMockupResult | null = null;
  let requiresVisualReview = false;
  let reviewErrorCode: string | null = null;
  const qualityRetry = createMockupQualityRetry({
    profile: claim.profile,
    deadlineAt,
    costByMode,
    onRetry: ({ mode, code }) =>
      console.info("mockup.generation.quality_retry", {
        traceId,
        jobId,
        mode,
        code,
        attempt: 2,
      }),
  });
  const retryStage = <T>(
    mode: "DAY" | "NIGHT",
    action: () => Promise<T>,
    reserveRequests = 0,
  ): Promise<T> => {
    const previousReview = requiresVisualReview;
    const previousCode = reviewErrorCode;
    let attempts = 0;
    return qualityRetry.run(
      mode,
      async () => {
        // A retry route may fall back on quota. Keep its fallback spend from
        // consuming the reserve for the next mandatory DAY sign request.
        if (attempts++ > 0)
          retryCostCeilings[mode] =
            claim.profile.fallbackMaxUnitCostMicros! -
            reserveRequests * claim.profile.unitCostMicros!;
        // Rejected pixels must not leave review flags on their replacement.
        // Flags from earlier, accepted stages remain intact.
        requiresVisualReview = previousReview;
        reviewErrorCode = previousCode;
        try {
          return await action();
        } finally {
          delete retryCostCeilings[mode];
        }
      },
      reserveRequests,
    );
  };
  const usageForMode = (mode: "DAY" | "NIGHT") =>
    providerAttempts
      .filter(
        (attempt) => attempt.mode === mode && attempt.status === "SUCCEEDED",
      )
      .reduce(
        (usage, attempt) => combineProviderUsage(usage, attempt.usage),
        {} as Readonly<Record<string, number>>,
      );
  try {
    if (
      claim.jobId !== jobId ||
      !d.apiKey ||
      !claim.dayPrompt ||
      (claim.nightPrompt !== null && !claim.nightPrompt) ||
      !validSource(claim.cleanPlate, claim.organizationId) ||
      !validSource(claim.artwork, claim.organizationId)
    ) {
      throw new Error("MOCKUP_CLAIM_INVALID");
    }
    const composition =
      claim.spec.composition === undefined
        ? null
        : validateMockupTextComposition(claim.spec.composition);
    if (composition && composition.artworkHash !== claim.artwork.hash)
      throw new Error("MOCKUP_TEXT_COMPOSITION_ARTWORK_MISMATCH");
    // The editor currently has no rotation control. A rotated union needs
    // transformed per-element masks rather than axis-aligned QA rectangles.
    if (composition && claim.placement.rotationDegrees !== 0)
      throw new Error("MOCKUP_TEXT_COMPOSITION_ROTATION_UNSUPPORTED");
    const elementSpecifications = composition
      ? compositionSpecifications(composition)
      : [{ label: "", spec: claim.spec }];
    if (
      elementSpecifications.some(
        ({ spec }) =>
          spec.led.enabled &&
          spec.lighting !== "Non-illuminated" &&
          spec.led.color.source === "CUSTOM" &&
          Math.max(...hexRgb(spec.led.color.srgb)) < 8,
      )
    ) {
      throw new Error("MOCKUP_LED_COLOR_UNEMISSIVE");
    }
    // Production resolves the persisted AI label for the original photo. The
    // resolver also classifies legacy photos before either paid render call.
    const sourceScene = d.resolvePhotoScene
      ? await runStage("source_scene", () =>
          d.resolvePhotoScene!(claim.photoVersionId),
        )
      : null;
    if (
      sourceScene !== null &&
      sourceScene !== "DAY" &&
      sourceScene !== "NIGHT"
    )
      throw new Error("PHOTO_SCENE_CONTEXT_INVALID");
    const [cleanBytes, artworkBytes] = await runStage("blob_load", () =>
      Promise.all([
        d.loadBlob(claim.cleanPlate.path),
        d.loadBlob(claim.artwork.path),
      ]),
    );
    if (
      !validBytes(cleanBytes, claim.cleanPlate.hash) ||
      !validBytes(artworkBytes, claim.artwork.hash)
    ) {
      throw new Error("MOCKUP_ASSET_INVALID");
    }
    const { cleanPlate, artwork } = await runStage("canonicalize", async () => {
      const cleanPlate = await canonicalImage(cleanBytes);
      // Published text SVG dimensions are already frozen in CSS pixels.
      const artwork = await canonicalImage(
        artworkBytes,
        composition ? 72 : 144,
      );
      if (composition) {
        const dimensions = await imageSize(artwork.bytes);
        if (
          dimensions.width !== composition.widthPixels ||
          dimensions.height !== composition.heightPixels
        )
          throw new Error("MOCKUP_TEXT_COMPOSITION_DIMENSIONS_MISMATCH");
      }
      return { cleanPlate, artwork };
    });
    const modelArtwork = await runStage("color_reference", async () => {
      if (composition) {
        return claim.artwork.mimeType === "image/svg+xml"
          ? colorizeCompositionArtworkFaces(artworkBytes, artwork, composition)
          : artwork;
      }
      return claim.spec.face.enabled
        ? colorizeCustomFaceArtwork(artwork, claim.spec.face.color)
        : artwork;
    });
    const dimensionalType = (type: string) =>
      [
        "Channel Letters",
        "Channel Shape (Beta)",
        "Cabinet/Lightbox Sign",
        "Dimensional Letters",
      ].includes(type);
    const layoutOnly = elementSpecifications.some(({ spec }) =>
      dimensionalType(spec.signType),
    );
    const {
      image: placementReference,
      bounds: placementBounds,
      placedArtwork,
    } = await runStage("placement_reference", () =>
      buildPlacementReference(
        cleanPlate,
        composition && layoutOnly ? artwork : modelArtwork,
        claim.placement,
        layoutOnly,
      ),
    );
    const compositionElements = composition
      ? await placedCompositionElements(composition, placedArtwork)
      : null;
    const lightingElements: readonly CompositionElement[] =
      compositionElements ?? [
        {
          label: "",
          spec: claim.spec,
          placedArtwork,
        },
      ];
    const card = claim.cardUpdate;
    const parent = claim.cardBase;
    if (
      card &&
      (claim.approvedDayScene ||
        claim.cardBase === undefined ||
        (parent?.jobId ?? null) !== card.expectedCurrentJobId ||
        (parent && Boolean(parent.night) !== Boolean(claim.nightPrompt)))
    ) {
      throw new Error("MOCKUP_CARD_BASE_INVALID");
    }
    const cardDimensions = await imageSize(cleanPlate.bytes);
    const sceneBounds: SceneBounds = compositionElements
      ? compositionElements.map(({ placedArtwork: element }) => ({
          left: element.left / cardDimensions.width,
          top: element.top / cardDimensions.height,
          right: (element.left + element.width) / cardDimensions.width,
          bottom: (element.top + element.height) / cardDimensions.height,
        }))
      : placementBounds;
    const cardFrames = new Map<"DAY" | "NIGHT", CardFrame>();
    if (card && parent) {
      const nightBaseline = parent.night
        ? await applyNightExposure(cleanPlate)
        : null;
      // The original clean DAY plate and its deterministic NIGHT exposure
      // can reconstruct the underlay of a legacy single-Artwork render.
      const legacyPlacement =
        sourceScene === "DAY" &&
        claim.cleanupVersionId !== null &&
        card.kind === "artwork" &&
        card.id === parent.artworkVersionId &&
        claim.artworkVersionId === parent.artworkVersionId &&
        !parent.spec.composition &&
        (!parent.day.cardLayers || (parent.night && !parent.night.cardLayers))
          ? parent.placement
          : undefined;
      const legacyPlacementBounds = legacyPlacement
        ? (await buildPlacementReference(cleanPlate, artwork, legacyPlacement))
            .bounds
        : undefined;
      for (const mode of ["DAY", "NIGHT"] as const) {
        const result = mode === "DAY" ? parent.day : parent.night;
        if (!result) continue;
        const legacyBase = mode === "DAY" ? cleanPlate : nightBaseline!;
        const frame = await loadCardFrame({
          claim,
          card,
          parent,
          result,
          legacyBase,
          legacyPlacementBounds,
          dimensions: cardDimensions,
          loadBlob: d.loadBlob,
        });
        const region = frameBound(placementBounds, cardDimensions);
        if (
          frame.layers.some((layer) => regionsOverlap(region, layer.region))
        ) {
          throw new Error("MOCKUP_CARD_REGION_OVERLAP");
        }
        cardFrames.set(mode, frame);
      }
    }
    const finishCard = async (
      mode: "DAY" | "NIGHT",
      rendered: MockupProviderImage,
      background: MockupProviderImage,
    ): Promise<{
      image: MockupProviderImage;
      cardLayers?: readonly CardLayer[];
    }> => {
      if (!card) return { image: rendered };
      const { width, height } = cardDimensions;
      const layers = cardFrames.get(mode)?.layers ?? [];
      const region = await changedMockupRegion(
        rendered.bytes,
        background.bytes,
        width,
        height,
      );
      const merged = await mergeMockupCard({
        width,
        height,
        previous: background.bytes,
        rendered: rendered.bytes,
        nextRegion: region,
        protectedRegions: layers.map((layer) => layer.region),
      });
      const underlayHash = createHash("sha256")
        .update(merged.underlay)
        .digest("hex");
      await runStage(
        "storage",
        () =>
          d.storeBlob(
            `${claim.organizationId}/project-assets/${underlayHash}`,
            merged.underlay,
          ),
        mode,
      );
      return {
        image: { bytes: merged.image, mimeType: "image/png" },
        cardLayers: [
          ...layers,
          {
            kind: card.kind,
            id: card.id,
            artworkVersionId: claim.artworkVersionId,
            region,
            underlayHash,
            ...(card.kind === "text" && composition?.textLines[0]
              ? { textLine: composition.textLines[0] }
              : {}),
          },
        ],
      };
    };
    const hasHalo = lightingElements.some(
      ({ spec }) => spec.led.enabled && spec.lighting === "Halo",
    );
    const applySelectedNightGlow = async (image: MockupProviderImage) => {
      let output = image;
      for (const element of lightingElements) {
        output = await addNightSignGlow({
          image: output,
          artwork: composition
            ? { bytes: element.placedArtwork.bytes, mimeType: "image/png" }
            : artwork,
          placedArtwork: element.placedArtwork,
          spec: element.spec,
        });
      }
      return output;
    };
    const markLightingReview = () => {
      requiresVisualReview = true;
      reviewErrorCode ??= "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED";
    };
    const assessSelectedNightLight = async (
      before: MockupProviderImage,
      output: MockupProviderImage,
    ) => {
      for (const { spec, placedArtwork: elementArtwork } of lightingElements) {
        if (
          !spec.led.enabled ||
          spec.lighting === "Non-illuminated" ||
          spec.lighting === "Halo"
        )
          continue;
        const emitter = await hasVisibleSignEmitter(
          before.bytes,
          output.bytes,
          elementArtwork,
        );
        const localized = await hasLocalizedNightSignLight(
          before.bytes,
          output.bytes,
          elementArtwork,
          spec.led.color,
          spec.lighting,
        );
        if (composition) {
          if (!emitter || !localized) markLightingReview();
        } else {
          if (!emitter) throw new Error("MOCKUP_NIGHT_SIGN_NOT_LIT");
          if (!localized) throw new Error("MOCKUP_NIGHT_LIGHT_NOT_LOCALIZED");
        }
      }
      // Without independent 3D emitter segmentation, reflected light cannot
      // certify that an adjacent non-illuminated element remained passive.
      if (
        composition &&
        lightingElements.some(
          ({ spec }) =>
            !spec.led.enabled || spec.lighting === "Non-illuminated",
        ) &&
        lightingElements.some(
          ({ spec }) => spec.led.enabled && spec.lighting !== "Non-illuminated",
        )
      )
        markLightingReview();
    };
    const sceneGray = await sceneGrayscale(cleanPlate.bytes);
    const ambientSamples = sceneSamples(placementBounds);
    const sourceStats = sceneBrightnessStats(sceneGray, ambientSamples);
    const sourceSceneHint =
      sourceScene === null && looksLikeNightScene(sourceStats) ? "NIGHT" : null;
    // A sign-only photo of a uniformly lit midtone wall has no exterior
    // day/night reference. The model can label it NIGHT, but forcing a
    // full-scene relight only invents architecture and fails daylight QA.
    const neutralWallWithNightLabel =
      sourceScene === "NIGHT" &&
      isUniformMidtoneSurface(sceneGray, ambientSamples, sourceStats);
    const effectiveSourceScene = neutralWallWithNightLabel
      ? "DAY"
      : sourceScene;
    const componentColorReference = await runStage("color_reference", () =>
      buildComponentColorReference(
        claim.spec,
        compositionElements ?? undefined,
      ),
    );
    let approvedDayBase: MockupProviderImage | undefined;
    if (claim.approvedDayScene) {
      const approved = claim.approvedDayScene;
      approvedDayBase = await runStage(
        "approved_day_scene",
        async () => {
          if (
            !validSource(approved, claim.organizationId) ||
            approved.mimeType !== "image/png" ||
            approved.sourceHash !== claim.cleanPlate.hash
          )
            throw new Error("MOCKUP_APPROVED_DAY_SCENE_INVALID");
          const bytes = await d.loadBlob(approved.path);
          if (!validBytes(bytes, approved.hash))
            throw new Error("MOCKUP_APPROVED_DAY_SCENE_INVALID");
          const dimensions = await imageSize(bytes);
          const sourceDimensions = await imageSize(cleanPlate.bytes);
          if (
            dimensions.width !== approved.widthPixels ||
            dimensions.height !== approved.heightPixels ||
            dimensions.width !== sourceDimensions.width ||
            dimensions.height !== sourceDimensions.height
          )
            throw new Error("MOCKUP_APPROVED_DAY_SCENE_INVALID");
          const candidate = await canonicalImage(bytes);
          if (
            !(await preservesEnvironmentStructure(
              cleanPlate.bytes,
              candidate.bytes,
              sceneBounds,
            ))
          )
            throw new Error("MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT");
          return candidate;
        },
        "DAY",
      );
    }
    // The new multi-call branch requires the persisted image-model label.
    // A visual hint must not silently authorize an extra paid model call.
    const sourceWasNight =
      sourceScene === "NIGHT" && !neutralWallWithNightLabel;
    if (neutralWallWithNightLabel) {
      requiresVisualReview = true;
      reviewErrorCode ??= "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED";
    }
    // A 2D artwork mask cannot identify a generated return, mounting contact
    // or receiving wall. Never draw Halo from that mask and then certify the
    // drawn pixels. The image model owns the complete installed light transport.
    const assessHaloWallLight = async (output: MockupProviderImage) => {
      if (!hasHalo) return;
      markLightingReview();
      // Only an original NIGHT scene is a comparable exposure baseline. DAY
      // source relighting, old sign glow and unsegmented sidewalls need review.
      const measuredWallFalloffs = sourceWasNight
        ? await Promise.all(
            lightingElements
              .filter(
                ({ spec }) => spec.led.enabled && spec.lighting === "Halo",
              )
              .map(({ spec, placedArtwork: elementArtwork }) =>
                hasLocalizedNightSignLight(
                  cleanPlate.bytes,
                  output.bytes,
                  elementArtwork,
                  spec.led.color,
                  "Halo",
                ),
              ),
          )
        : null;
      const measuredWallFalloff = composition
        ? measuredWallFalloffs
        : (measuredWallFalloffs?.[0] ?? null);
      console.info("mockup.generation.visual_review_required", {
        traceId,
        jobId,
        reason: "HALO_INSTALLATION_REQUIRES_VISUAL_REVIEW",
        measuredWallFalloff,
      });
    };
    const finalizeNightCandidate = async (input: {
      original: { width: number; height: number };
      region: { left: number; top: number; width: number; height: number };
      localNightImage: MockupProviderImage;
      usage: Readonly<Record<string, number>>;
      startedAt: number;
    }): Promise<StoredMockupResult> => {
      const { original, region, localNightImage, startedAt } = input;
      const mergedNight = await runStage(
        "sign_region_merge",
        () =>
          mergeGeneratedNightSignRegion({
            sourceWidth: original.width,
            sourceHeight: original.height,
            region: region,
            nightBase: cleanPlate.bytes,
            localNightPatch: localNightImage.bytes,
            editBounds: sceneBounds,
            nightBaseSignFree: claim.cleanupVersionId !== null,
            preserveHaloWallLight: hasHalo,
          }),
        "NIGHT",
      );
      const nightOutput = await runStage(
        "qa",
        async () => {
          const output = await applySelectedNightGlow(mergedNight.night);
          if (
            !(await hasNightEnvironment(
              cleanPlate.bytes,
              output.bytes,
              sceneBounds,
              effectiveSourceScene,
            ))
          )
            throw new Error("MOCKUP_NIGHT_SCENE_UNCHANGED");
          await assessSelectedNightLight(mergedNight.night, output);
          await assessHaloWallLight(output);
          if (
            !(await preservesEnvironmentStructure(
              cleanPlate.bytes,
              output.bytes,
              sceneBounds,
            ))
          )
            throw new Error("MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT");
          return output;
        },
        "NIGHT",
      );
      if (mergedNight.nightRequiresReview) {
        console.info("mockup.generation.visual_review_required", {
          traceId,
          jobId,
          reason: "ORIGINAL_NIGHT_SIGN_REPLACEMENT_UNVERIFIED",
        });
      }
      const { image: nightDisplay, cardLayers } = await finishCard(
        "NIGHT",
        await applyNightExposure(nightOutput),
        card ? await applyNightExposure(cleanPlate) : cleanPlate,
      );
      const nightHash = createHash("sha256")
        .update(nightDisplay.bytes)
        .digest("hex");
      const nightPath = `${claim.organizationId}/project-assets/${nightHash}`;
      await runStage(
        "storage",
        () => d.storeBlob(nightPath, nightDisplay.bytes),
        "NIGHT",
      );
      return {
        hash: nightHash,
        path: nightPath,
        mimeType: "image/png",
        widthPixels: original.width,
        heightPixels: original.height,
        usage: usageForMode("NIGHT"),
        elapsedMs: Date.now() - startedAt,
        providerAttempts: providerAttempts.filter(
          (attempt) => attempt.mode === "NIGHT",
        ),
        ...(cardLayers ? { cardLayers } : {}),
      };
    };
    let nightGeometryReference: MockupProviderImage | undefined;
    // Without a trusted DAY base, keep NIGHT independent from a possibly
    // failing scene relight. With an approved DAY base, establish the installed
    // unlit sign first so NIGHT relights real depth and contact geometry.
    if (sourceWasNight && claim.nightPrompt && !approvedDayBase && !parent) {
      const original = await imageSize(cleanPlate.bytes);
      const prepared = await runStage("sign_region", () =>
        prepareNightOnlySignRegion({
          sourceWidth: original.width,
          sourceHeight: original.height,
          bounds: placementBounds,
          nightBase: cleanPlate.bytes,
          nightPlacementReference: placementReference.bytes,
        }),
      );
      const nightStartedAt = Date.now();
      await retryStage("NIGHT", async () => {
        const remainingMs = deadlineAt - Date.now() - PROVIDER_HEADROOM_MS;
        if (remainingMs < 1_000) throw new Error("MOCKUP_WORKER_DEADLINE");
        const localNightResult = await runStage(
          "provider",
          () =>
            generateMockupImage({
              ...providerRouting("NIGHT"),
              profile: {
                ...claim.profile,
                timeoutMs: Math.min(
                  claim.profile.timeoutMs,
                  120_000,
                  remainingMs,
                ),
              },
              apiKey: d.apiKey,
              prompt: composition
                ? promptForLocalComposition(
                    claim.nightPrompt!,
                    composition,
                    original.width,
                    original.height,
                    prepared.region,
                    "INDEPENDENT_NIGHT",
                  )
                : promptForIndependentNightSignRegion(
                    claim.nightPrompt!,
                    claim.placement,
                    original.width,
                    original.height,
                    prepared.region,
                  ),
              cleanPlate: prepared.nightBase,
              artwork: modelArtwork,
              placementReference: prepared.nightPlacementReference,
              componentColorReference,
              fetcher: d.fetcher,
            }),
          "NIGHT",
        );
        const localNightImage = await runStage(
          "sign_region_qa",
          () =>
            normalizeProviderImage(localNightResult.bytes, prepared.nightBase),
          "NIGHT",
        );
        nightGeometryReference = localNightImage;
        night = await finalizeNightCandidate({
          original,
          region: prepared.region,
          localNightImage,
          usage: localNightResult.usage,
          startedAt: nightStartedAt,
        });
      });
    }
    const assessGeneratedDayColors = async (
      generated: MockupProviderImage,
      baseline: MockupProviderImage,
    ): Promise<void> => {
      if (compositionElements) {
        for (const {
          spec,
          placedArtwork: elementArtwork,
        } of compositionElements) {
          if (
            !(await hasGeneratedSignAtPlacement(
              baseline.bytes,
              generated.bytes,
              elementArtwork,
            ))
          ) {
            requiresVisualReview = true;
            reviewErrorCode ??= "MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED";
          }
          if (spec.return.enabled && spec.return.color.source === "CUSTOM") {
            requiresVisualReview = true;
            reviewErrorCode ??= "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED";
          }
          if (!spec.face.enabled || spec.face.color.source !== "CUSTOM")
            continue;
          const face = await verifyGeneratedFaceColor({
            generated: generated.bytes,
            artwork: elementArtwork.bytes,
            placement: {
              left: elementArtwork.left,
              top: elementArtwork.top,
              width: elementArtwork.width,
              height: elementArtwork.height,
            },
            faceSrgb: spec.face.color.srgb,
          });
          if (face.status === "FAIL" && face.reason === "FACE_COLOR_MISMATCH")
            throw new Error("MOCKUP_SIGN_FACE_COLOR_MISMATCH");
          if (face.status !== "PASS") {
            requiresVisualReview = true;
            // A known mismatched face must not be hidden by an earlier presence
            // uncertainty from another element of the composition.
            reviewErrorCode = "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED";
          }
        }
        return;
      }
      if (
        !(await hasGeneratedSignAtPlacement(
          baseline.bytes,
          generated.bytes,
          placedArtwork,
        ))
      ) {
        requiresVisualReview = true;
        reviewErrorCode ??= "MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED";
      }
      // The 3D return has no independently trusted segmentation mask. A
      // selected custom return therefore needs a person to inspect its hue.
      if (
        claim.spec.return.enabled &&
        claim.spec.return.color.source === "CUSTOM"
      ) {
        requiresVisualReview = true;
        reviewErrorCode ??= "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED";
      }
      if (!claim.spec.face.enabled || claim.spec.face.color.source !== "CUSTOM")
        return;
      const face = await verifyGeneratedFaceColor({
        generated: generated.bytes,
        artwork: placedArtwork.bytes,
        placement: {
          left: placedArtwork.left,
          top: placedArtwork.top,
          width: placedArtwork.width,
          height: placedArtwork.height,
        },
        faceSrgb: claim.spec.face.color.srgb,
      });
      if (face.status === "FAIL" && face.reason === "FACE_COLOR_MISMATCH")
        throw new Error("MOCKUP_SIGN_FACE_COLOR_MISMATCH");
      if (face.status !== "PASS") {
        requiresVisualReview = true;
        reviewErrorCode ??= "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED";
      }
    };
    let dayBase = approvedDayBase ?? cleanPlate;
    let dayPlacementReference = placementReference;
    let sceneElapsedMs = 0;
    if (sourceWasNight && !claim.approvedDayScene && !parent) {
      const sceneStartedAt = Date.now();
      dayBase = await retryStage(
        "DAY",
        async () => {
          const remainingMs = deadlineAt - Date.now() - PROVIDER_HEADROOM_MS;
          if (remainingMs < 1_000) throw new Error("MOCKUP_WORKER_DEADLINE");
          const sceneResult = await runStage(
            "scene_provider",
            () =>
              generateSceneRelightImage({
                ...providerRouting("DAY", "SCENE"),
                profile: {
                  ...claim.profile,
                  timeoutMs: Math.min(
                    claim.profile.timeoutMs,
                    100_000,
                    remainingMs,
                  ),
                },
                apiKey: d.apiKey,
                prompt: NIGHT_TO_DAY_SCENE_PROMPT,
                cleanPlate,
                fetcher: d.fetcher,
              }),
            "DAY",
          );
          return await runStage(
            "scene_qa",
            async () => {
              const candidate = await normalizeProviderImage(
                sceneResult.bytes,
                cleanPlate,
              );
              if (
                !(await hasDaylightEnvironment(
                  cleanPlate.bytes,
                  candidate.bytes,
                  sceneBounds,
                  sourceScene,
                ))
              )
                throw new Error("MOCKUP_DAY_SCENE_NOT_TRANSFORMED");
              if (
                !(await preservesEnvironmentStructure(
                  cleanPlate.bytes,
                  candidate.bytes,
                  sceneBounds,
                ))
              )
                throw new Error("MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT");
              return candidate;
            },
            "DAY",
          );
        },
        1,
      );
      dayPlacementReference = (
        await runStage("placement_reference", () =>
          buildPlacementReference(
            dayBase,
            modelArtwork,
            claim.placement,
            layoutOnly,
          ),
        )
      ).image;
      sceneElapsedMs = Date.now() - sceneStartedAt;
    }
    if (claim.approvedDayScene) {
      dayPlacementReference = (
        await buildPlacementReference(
          dayBase,
          modelArtwork,
          claim.placement,
          layoutOnly,
        )
      ).image;
    }
    const generateOnce = async (
      mode: "DAY" | "NIGHT",
      prompt: string,
      currentRender?: MockupProviderImage,
    ): Promise<{
      stored: StoredMockupResult;
      image: MockupProviderImage;
    }> => {
      const startedAt = Date.now();
      const remainingMs = deadlineAt - startedAt - PROVIDER_HEADROOM_MS;
      if (remainingMs < 1_000) throw new Error("MOCKUP_WORKER_DEADLINE");
      // The owner-approved exposure transform creates the NIGHT environment
      // deterministically. The model edits only the sign and nearby wall light.
      const controlledNight =
        mode === "NIGHT" && effectiveSourceScene === "DAY";
      const priorFrame = cardFrames.get(mode);
      const generationBase =
        priorFrame?.base ??
        (mode === "DAY"
          ? dayBase
          : controlledNight
            ? await applyNightExposure(cleanPlate)
            : cleanPlate);
      const generationPlacementReference = priorFrame
        ? (
            await buildPlacementReference(
              generationBase,
              modelArtwork,
              claim.placement,
              layoutOnly,
            )
          ).image
        : mode === "DAY"
          ? dayPlacementReference
          : controlledNight
            ? (
                await buildPlacementReference(
                  generationBase,
                  modelArtwork,
                  claim.placement,
                  layoutOnly,
                )
              ).image
            : placementReference;
      const originalDimensions = await imageSize(cleanPlate.bytes);
      const localInput =
        effectiveSourceScene === "DAY" || card
          ? await runStage(
              "sign_region",
              () =>
                prepareNightSourceSignRegion({
                  sourceWidth: originalDimensions.width,
                  sourceHeight: originalDimensions.height,
                  bounds: placementBounds,
                  nightBase: generationBase.bytes,
                  dayScene: currentRender?.bytes ?? generationBase.bytes,
                  nightPlacementReference: generationPlacementReference.bytes,
                  dayPlacementReference: generationPlacementReference.bytes,
                }),
              mode,
            )
          : null;
      const result = await runStage(
        "provider",
        () =>
          generateMockupImage({
            ...providerRouting(mode),
            profile: {
              ...claim.profile,
              timeoutMs: Math.min(
                claim.profile.timeoutMs,
                sourceWasNight
                  ? claim.nightPrompt
                    ? 90_000
                    : 150_000
                  : claim.nightPrompt
                    ? 120_000
                    : 180_000,
                remainingMs,
              ),
            },
            apiKey: d.apiKey,
            prompt: localInput
              ? composition
                ? promptForLocalComposition(
                    prompt,
                    composition,
                    originalDimensions.width,
                    originalDimensions.height,
                    localInput.region,
                    mode === "NIGHT"
                      ? sourceWasNight
                        ? "PAIRED_NIGHT"
                        : "CONTROLLED_NIGHT"
                      : "DAY",
                  )
                : mode === "NIGHT"
                  ? promptForControlledNightSignRegion(
                      prompt,
                      claim.placement,
                      originalDimensions.width,
                      originalDimensions.height,
                      localInput.region,
                    )
                  : `${promptForLocalSignRegion(prompt, claim.placement, originalDimensions.width, originalDimensions.height, localInput.region, "DAY")}\nSOURCE_SCENE_LABEL: DAY. This is the original daytime crop; preserve its daylight and replace only the selected sign.`
              : sourceWasNight && mode === "DAY"
                ? `${prompt}\nSTAGE_INPUT: CLEAN_PLATE has already been converted from the original NIGHT photograph into an accepted DAY base. Keep its daylight exposure and unlit practical lights; this stage replaces only the target sign at PLACEMENT_REFERENCE. Do not relight the whole scene again.`
                : effectiveSourceScene
                  ? `${prompt}\nSOURCE_SCENE_LABEL: ${effectiveSourceScene}. Apply the requested output mode using the ${effectiveSourceScene} source branch; do not reclassify CLEAN_PLATE.`
                  : sourceSceneHint === "NIGHT"
                    ? `${prompt}\nSOURCE_SCENE_VISUAL_HINT: NIGHT. The original photo has dark ambient exposure and illuminated practical lights. For DAY, make the whole scene naturally sunlit and switch off every existing night light and its glow. For NIGHT, preserve those surrounding lights while replacing or adding only the selected 3D sign.`
                    : prompt,
            cleanPlate: localInput?.nightBase ?? generationBase,
            artwork: modelArtwork,
            placementReference:
              localInput?.nightPlacementReference ??
              generationPlacementReference,
            componentColorReference,
            currentRender:
              localInput && currentRender ? localInput.dayScene : currentRender,
            fetcher: d.fetcher,
          }),
        mode,
      );
      const { output, dimensions } = await runStage(
        "qa",
        async () => {
          const original = await imageSize(cleanPlate.bytes);
          const providerOutput = await normalizeProviderImage(
            result.bytes,
            localInput?.nightBase ?? cleanPlate,
          );
          const normalizedOutput = localInput
            ? mode === "DAY"
              ? (
                  await mergeGeneratedDaySignRegion({
                    sourceWidth: original.width,
                    sourceHeight: original.height,
                    region: localInput.region,
                    dayScene: generationBase.bytes,
                    localDayPatch: providerOutput.bytes,
                    editBounds: sceneBounds,
                  })
                ).day
              : (
                  await mergeGeneratedNightSignRegion({
                    sourceWidth: original.width,
                    sourceHeight: original.height,
                    region: localInput.region,
                    nightBase: generationBase.bytes,
                    localNightPatch: providerOutput.bytes,
                    editBounds: sceneBounds,
                    nightBaseSignFree: claim.cleanupVersionId !== null,
                    preserveHaloWallLight: hasHalo,
                  })
                ).night
            : providerOutput;
          const output =
            mode === "NIGHT"
              ? await applySelectedNightGlow(normalizedOutput)
              : normalizedOutput;
          const dimensions = original;
          if (mode === "DAY") {
            if (
              !(await hasDaylightEnvironment(
                cleanPlate.bytes,
                output.bytes,
                sceneBounds,
                effectiveSourceScene,
              ))
            ) {
              throw new Error("MOCKUP_DAY_SCENE_NOT_TRANSFORMED");
            }
          }
          if (
            mode === "NIGHT" &&
            !(await hasNightEnvironment(
              cleanPlate.bytes,
              output.bytes,
              sceneBounds,
              effectiveSourceScene,
            ))
          ) {
            throw new Error("MOCKUP_NIGHT_SCENE_UNCHANGED");
          }
          if (mode === "NIGHT") {
            await assessSelectedNightLight(normalizedOutput, output);
            await assessHaloWallLight(output);
          }
          if (
            !(await preservesEnvironmentStructure(
              generationBase.bytes,
              output.bytes,
              sceneBounds,
            ))
          ) {
            throw new Error("MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT");
          }
          if (mode === "DAY")
            await assessGeneratedDayColors(output, generationBase);
          return {
            output:
              mode === "NIGHT" && !controlledNight && !priorFrame
                ? await applyNightExposure(output)
                : output,
            dimensions,
          };
        },
        mode,
      );
      const published = await finishCard(
        mode,
        output,
        card && mode === "NIGHT" && !controlledNight && !priorFrame
          ? await applyNightExposure(generationBase)
          : generationBase,
      );
      const hash = createHash("sha256")
        .update(published.image.bytes)
        .digest("hex");
      const path = `${claim.organizationId}/project-assets/${hash}`;
      await runStage(
        "storage",
        () => d.storeBlob(path, published.image.bytes),
        mode,
      );
      return {
        stored: {
          hash,
          path,
          mimeType: "image/png",
          widthPixels: dimensions.width,
          heightPixels: dimensions.height,
          usage: usageForMode(mode),
          elapsedMs:
            Date.now() - startedAt + (mode === "DAY" ? sceneElapsedMs : 0),
          providerAttempts: providerAttempts.filter(
            (attempt) => attempt.mode === mode,
          ),
          ...(published.cardLayers ? { cardLayers: published.cardLayers } : {}),
        },
        image: published.image,
      };
    };
    const generate = async (...args: Parameters<typeof generateOnce>) => {
      const startedAt = Date.now();
      const result = await retryStage(args[0], () => generateOnce(...args));
      return {
        ...result,
        stored: {
          ...result.stored,
          elapsedMs:
            Date.now() - startedAt + (args[0] === "DAY" ? sceneElapsedMs : 0),
        },
      };
    };
    if (sourceWasNight && !parent) {
      // Brightness and structural checks cannot prove that every original
      // electric light was switched off in DAY, or that the old sign was
      // replaced cleanly in both modes. Keep the prior saved mockup until a
      // person checks the paired candidates, even when Cleanup exists.
      requiresVisualReview = true;
      reviewErrorCode = "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED";
      const original = await imageSize(cleanPlate.bytes);
      const prepared = await runStage("sign_region", () =>
        prepareNightSourceSignRegion({
          sourceWidth: original.width,
          sourceHeight: original.height,
          bounds: placementBounds,
          nightBase: cleanPlate.bytes,
          dayScene: dayBase.bytes,
          nightPlacementReference: placementReference.bytes,
          dayPlacementReference: dayPlacementReference.bytes,
        }),
      );
      const requestLocal = (
        mode: "DAY" | "NIGHT",
        prompt: string,
        currentRender?: MockupProviderImage,
      ) => {
        const remainingMs = deadlineAt - Date.now() - PROVIDER_HEADROOM_MS;
        if (remainingMs < 1_000) throw new Error("MOCKUP_WORKER_DEADLINE");
        return runStage(
          "provider",
          () =>
            generateMockupImage({
              ...providerRouting(mode),
              profile: {
                ...claim.profile,
                timeoutMs: Math.min(
                  claim.profile.timeoutMs,
                  80_000,
                  remainingMs,
                ),
              },
              apiKey: d.apiKey,
              prompt: composition
                ? promptForLocalComposition(
                    prompt,
                    composition,
                    original.width,
                    original.height,
                    prepared.region,
                    mode === "NIGHT"
                      ? "PAIRED_NIGHT"
                      : nightGeometryReference
                        ? "DAY_FROM_NIGHT"
                        : "DAY",
                  )
                : mode === "DAY" && nightGeometryReference
                  ? promptForDayFromNightSignRegion(
                      prompt,
                      claim.placement,
                      original.width,
                      original.height,
                      prepared.region,
                    )
                  : promptForLocalSignRegion(
                      prompt,
                      claim.placement,
                      original.width,
                      original.height,
                      prepared.region,
                      mode,
                    ),
              cleanPlate:
                mode === "DAY" ? prepared.dayScene : prepared.nightBase,
              artwork: modelArtwork,
              placementReference:
                mode === "DAY"
                  ? prepared.dayPlacementReference
                  : prepared.nightPlacementReference,
              componentColorReference,
              currentRender,
              fetcher: d.fetcher,
            }),
          mode,
        );
      };
      const dayStartedAt = Date.now();
      const savedDayImage = await retryStage("DAY", async () => {
        const localDayResult = await requestLocal(
          "DAY",
          claim.dayPrompt,
          nightGeometryReference,
        );
        const localDayImage = await runStage(
          "sign_region_qa",
          () => normalizeProviderImage(localDayResult.bytes, prepared.dayScene),
          "DAY",
        );
        const mergedDay = await runStage(
          "sign_region_merge",
          () =>
            mergeGeneratedDaySignRegion({
              sourceWidth: original.width,
              sourceHeight: original.height,
              region: prepared.region,
              dayScene: dayBase.bytes,
              localDayPatch: localDayImage.bytes,
              editBounds: sceneBounds,
            }),
          "DAY",
        );
        await runStage(
          "qa",
          async () => {
            if (
              !claim.approvedDayScene &&
              !(await hasDaylightEnvironment(
                cleanPlate.bytes,
                mergedDay.day.bytes,
                sceneBounds,
                effectiveSourceScene,
              ))
            )
              throw new Error("MOCKUP_DAY_SCENE_NOT_TRANSFORMED");
            if (
              !(await preservesEnvironmentStructure(
                cleanPlate.bytes,
                mergedDay.day.bytes,
                sceneBounds,
              ))
            )
              throw new Error("MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT");
            await assessGeneratedDayColors(mergedDay.day, dayBase);
          },
          "DAY",
        );
        const publishedDay = await finishCard("DAY", mergedDay.day, dayBase);
        const dayHash = createHash("sha256")
          .update(publishedDay.image.bytes)
          .digest("hex");
        const dayPath = `${claim.organizationId}/project-assets/${dayHash}`;
        await runStage(
          "storage",
          () => d.storeBlob(dayPath, publishedDay.image.bytes),
          "DAY",
        );
        day = {
          hash: dayHash,
          path: dayPath,
          mimeType: "image/png",
          widthPixels: original.width,
          heightPixels: original.height,
          usage: usageForMode("DAY"),
          elapsedMs: sceneElapsedMs + Date.now() - dayStartedAt,
          providerAttempts: providerAttempts.filter(
            (attempt) => attempt.mode === "DAY",
          ),
          ...(publishedDay.cardLayers
            ? { cardLayers: publishedDay.cardLayers }
            : {}),
        };
        return mergedDay.day;
      });
      if (claim.nightPrompt && !night) {
        const nightStartedAt = Date.now();
        // NIGHT must reference the exact DAY image the user can review. The
        // raw provider patch may contain geometry or wall changes discarded
        // by the protected-region merge.
        const savedDayReference: MockupProviderImage = {
          bytes: new Uint8Array(
            await sharp(savedDayImage.bytes)
              .extract(prepared.region)
              .png()
              .toBuffer(),
          ),
          mimeType: "image/png",
        };
        await retryStage("NIGHT", async () => {
          const localNightResult = await requestLocal(
            "NIGHT",
            claim.nightPrompt!,
            savedDayReference,
          );
          const localNightImage = await runStage(
            "sign_region_qa",
            () =>
              normalizeProviderImage(
                localNightResult.bytes,
                prepared.nightBase,
              ),
            "NIGHT",
          );
          night = await finalizeNightCandidate({
            original,
            region: prepared.region,
            localNightImage,
            usage: localNightResult.usage,
            startedAt: nightStartedAt,
          });
        });
      }
    } else {
      const dayResult = await generate("DAY", claim.dayPrompt);
      day = dayResult.stored;
      if (claim.nightPrompt) {
        // Use the accepted DAY render as a geometry reference so NIGHT retains
        // the same sign, placement and building while relighting the scene.
        const nightResult = await generate(
          "NIGHT",
          claim.nightPrompt,
          dayResult.image,
        );
        night = nightResult.stored;
      }
    }
    if (
      requiresVisualReview &&
      day &&
      (claim.nightPrompt === null || night) &&
      !composition &&
      !claim.cardUpdate &&
      d.loadReviewProfile &&
      d.completeReviewedJob
    ) {
      try {
        const profile = await runStage("review_profile", () =>
          d.loadReviewProfile!(jobId, claim.leaseToken),
        );
        const remainingMs = deadlineAt - Date.now() - PROVIDER_HEADROOM_MS;
        if (remainingMs < 1_000) throw new Error("MOCKUP_REVIEW_DEADLINE");
        const [dayBytes, nightBytes] = await runStage("review_load", () =>
          Promise.all([
            d.loadBlob(day!.path),
            night ? d.loadBlob(night.path) : Promise.resolve(null),
          ]),
        );
        const review = await runStage("ai_review", () =>
          reviewMockupCandidate({
            profile: {
              ...profile,
              timeoutMs: Math.min(profile.timeoutMs, remainingMs),
            },
            apiKey: d.apiKey,
            cleanPlate: cleanBytes,
            artwork: artworkBytes,
            day: dayBytes,
            night: nightBytes,
            hashes: {
              cleanPlate: claim.cleanPlate.hash,
              artwork: claim.artwork.hash,
              day: day!.hash,
              night: night?.hash ?? null,
            },
            spec: claim.spec,
            placement: claim.placement,
            fetcher: d.fetcher,
          }),
        );
        const reviewedStatus = await runStage("complete_ai_review", () =>
          d.completeReviewedJob!({
            jobId,
            leaseToken: claim.leaseToken,
            day: day!,
            night,
            review,
            traceId,
          }),
        );
        return reviewedStatus;
      } catch (error) {
        // A missing/unevaluated route, uncertain model transport or exhausted
        // deadline cannot promote a candidate. Keep the prior saved pointer.
        logMockupGenerationStage({
          traceId,
          jobId,
          stage: "ai_review_fallback",
          status: "failed",
          startedAt: workerStartedAt,
          code: safeErrorCode(error),
        });
      }
    }
    await runStage("complete", () =>
      d.completeJob({
        jobId,
        leaseToken: claim.leaseToken,
        status: requiresVisualReview ? "MANUAL_REVIEW" : "SUCCEEDED",
        day,
        night,
        errorCode: requiresVisualReview ? reviewErrorCode : null,
        traceId,
      }),
    );
    return requiresVisualReview ? "MANUAL_REVIEW" : "SUCCEEDED";
  } catch (error) {
    const errorCode = safeErrorCode(error);
    logMockupGenerationStage({
      traceId,
      jobId,
      stage: "job",
      status: "failed",
      startedAt: workerStartedAt,
      code: errorCode,
    });
    const retainNightCandidate = night !== null && day === null;
    const partialNightErrorCode = `MOCKUP_DAY_FAILED_${errorCode.replace(/^MOCKUP_/, "")}`;
    const failureStatus =
      retainNightCandidate || errorCode === "MOCKUP_PROVIDER_RATE_LIMITED"
        ? "MANUAL_REVIEW"
        : "FAILED";
    try {
      await runStage("complete", () =>
        d.completeJob({
          jobId,
          leaseToken: claim.leaseToken,
          status: failureStatus,
          day,
          night,
          errorCode: retainNightCandidate
            ? /^MOCKUP_[A-Z0-9_]{1,80}$/.test(partialNightErrorCode)
              ? partialNightErrorCode
              : "MOCKUP_DAY_FAILED_NIGHT_REVIEW_REQUIRED"
            : errorCode,
          traceId,
        }),
      );
    } catch {
      // A lost DB response may follow a committed completion. Do not run the
      // paid model again; leave the claimed task for a read-only diagnosis.
      // The failed `complete` stage above contains the safe error code.
    }
    return failureStatus;
  }
}

function compositionSpecifications(composition: MockupTextComposition) {
  return [
    ...composition.textLines.map((line, index) => ({
      label: `text-${index + 1}`,
      spec: mockupTextLineSpec(line),
      bounds: line.bounds,
    })),
    ...composition.artworkElements.map((element, index) => ({
      label: `artwork-${index + 1}`,
      spec: element.spec,
      bounds: element.bounds,
    })),
  ];
}

async function placedCompositionElements(
  composition: MockupTextComposition,
  union: PlacedArtwork,
): Promise<readonly CompositionElement[]> {
  return Promise.all(
    compositionSpecifications(composition).map(
      async ({ label, spec, bounds }) => {
        // Bounds are normalized within the frozen composite, not physical sizes.
        // Crop the exact resized union so every QA mask follows the same rounding
        // and aspect fit as the image sent to the provider.
        const left = Math.max(0, Math.floor(bounds.x * union.width));
        const top = Math.max(0, Math.floor(bounds.y * union.height));
        const right = Math.min(
          union.width,
          Math.ceil((bounds.x + bounds.width) * union.width),
        );
        const bottom = Math.min(
          union.height,
          Math.ceil((bounds.y + bounds.height) * union.height),
        );
        const width = right - left;
        const height = bottom - top;
        if (width < 1 || height < 1)
          throw new Error("MOCKUP_TEXT_COMPOSITION_BOUNDS_INVALID");
        const bytes = new Uint8Array(
          await sharp(union.bytes)
            .extract({ left, top, width, height })
            .png()
            .toBuffer(),
        );
        return {
          label,
          spec,
          placedArtwork: {
            bytes,
            left: union.left + left,
            top: union.top + top,
            width,
            height,
          },
        };
      },
    ),
  );
}

function frameBound(
  bounds: PlacementBounds,
  size: { width: number; height: number },
): SignRegion {
  const left = Math.max(0, Math.floor(bounds.left * size.width));
  const top = Math.max(0, Math.floor(bounds.top * size.height));
  return {
    left,
    top,
    width: Math.min(size.width, Math.ceil(bounds.right * size.width)) - left,
    height: Math.min(size.height, Math.ceil(bounds.bottom * size.height)) - top,
  };
}

async function loadCardFrame(
  input: Readonly<{
    claim: MockupGenerationClaim;
    card: MockupCardUpdate;
    parent: NonNullable<MockupGenerationClaim["cardBase"]>;
    result: StoredMockupResult;
    legacyBase: MockupProviderImage;
    legacyPlacementBounds?: PlacementBounds;
    dimensions: { width: number; height: number };
    loadBlob: MockupGenerationWorkerDependencies["loadBlob"];
  }>,
): Promise<CardFrame> {
  const { claim, card, parent, result, legacyBase, loadBlob } = input;
  const { width, height } = input.dimensions;
  if (
    !validSource(result, claim.organizationId) ||
    result.mimeType !== "image/png" ||
    result.widthPixels !== width ||
    result.heightPixels !== height
  ) {
    throw new Error("MOCKUP_CARD_BASE_INVALID");
  }
  const bytes = await loadBlob(result.path);
  if (!validBytes(bytes, result.hash))
    throw new Error("MOCKUP_CARD_BASE_INVALID");
  const size = await imageSize(bytes);
  if (size.width !== width || size.height !== height)
    throw new Error("MOCKUP_CARD_BASE_INVALID");

  let layers = result.cardLayers;
  if (layers === undefined) {
    const region = await changedMockupRegion(
      bytes,
      legacyBase.bytes,
      width,
      height,
    );
    const old = parent.spec.composition;
    layers = old
      ? [
          ...old.textLines.map((textLine) => ({
            kind: "text" as const,
            id: textLine.id,
            artworkVersionId: parent.artworkVersionId,
            region,
            textLine,
          })),
          ...old.artworkElements.map((element) => ({
            kind: "artwork" as const,
            id: element.artworkVersionId,
            artworkVersionId: element.artworkVersionId,
            region,
          })),
        ]
      : [
          {
            kind: "artwork",
            id: parent.artworkVersionId,
            artworkVersionId: parent.artworkVersionId,
            region,
          },
        ];
  }
  if (
    !Array.isArray(layers) ||
    layers.length === 0 ||
    layers.length > 40 ||
    new Set(layers.map((layer) => `${layer.kind}:${layer.id}`)).size !==
      layers.length ||
    layers.some(
      (layer) =>
        !layer.region ||
        !validRegion(layer.region, width, height) ||
        (layer.kind !== "artwork" && layer.kind !== "text") ||
        !/^[A-Za-z0-9._:-]{1,100}$/.test(layer.id) ||
        !/^[1-9]\d{0,18}$/.test(layer.artworkVersionId) ||
        (layer.underlayHash !== undefined && !SHA.test(layer.underlayHash)),
    )
  ) {
    throw new Error("MOCKUP_CARD_LAYERS_INVALID");
  }
  const replaces = layers.find(
    (layer) => layer.kind === card.kind && layer.id === card.id,
  );
  if (!replaces) return { base: { bytes, mimeType: "image/png" }, layers };
  let underlay: Uint8Array;
  if (replaces.underlayHash) {
    underlay = await loadBlob(
      `${claim.organizationId}/project-assets/${replaces.underlayHash}`,
    );
    if (!validBytes(underlay, replaces.underlayHash))
      throw new Error("MOCKUP_CARD_BASE_INVALID");
  } else {
    const bounds = input.legacyPlacementBounds;
    if (result.cardLayers !== undefined || !bounds)
      throw new Error("MOCKUP_CARD_LEGACY_UPDATE_UNSUPPORTED");
    const footprint = frameBound(bounds, { width, height });
    const { region } = replaces;
    // Only adopt a localized delta attributable to the frozen artwork. A
    // relit scene or unrelated edits must not be erased to recover an underlay.
    const halo = parent.spec.led.enabled && parent.spec.lighting === "Halo";
    const margin = Math.min(
      halo ? 64 : 32,
      Math.max(
        3,
        Math.round(
          Math.min(footprint.width, footprint.height) * (halo ? 0.6 : 0.14),
        ),
      ),
    );
    if (
      !regionsOverlap(region, footprint) ||
      region.left < footprint.left - margin ||
      region.top < footprint.top - margin ||
      region.left + region.width > footprint.left + footprint.width + margin ||
      region.top + region.height > footprint.top + footprint.height + margin
    )
      throw new Error("MOCKUP_CARD_LEGACY_UPDATE_UNSUPPORTED");
    underlay = await sharp(legacyBase.bytes).extract(region).png().toBuffer();
  }
  const restored = await restoreMockupCardUnderlay(
    bytes,
    width,
    height,
    replaces.region,
    underlay,
  );
  return {
    base: { bytes: restored, mimeType: "image/png" },
    layers: layers.filter((layer) => layer !== replaces),
  };
}

function validSource(
  source: Readonly<{ path: string; hash: string; mimeType: string }>,
  organizationId: string,
): boolean {
  const match = PATH.exec(source.path);
  return Boolean(
    match &&
      match[1] === organizationId &&
      match[2] === source.hash &&
      SHA.test(source.hash) &&
      ["image/png", "image/jpeg", "image/webp", "image/svg+xml"].includes(
        source.mimeType,
      ),
  );
}

function validBytes(bytes: Uint8Array, expectedHash: string): boolean {
  return (
    bytes.length > 0 &&
    bytes.length <= MAX_ASSET_BYTES &&
    createHash("sha256").update(bytes).digest("hex") === expectedHash
  );
}

async function canonicalImage(
  bytes: Uint8Array,
  density = 144,
): Promise<MockupProviderImage> {
  const output = await sharp(bytes, {
    failOn: "error",
    limitInputPixels: 40_000_000,
    density,
  })
    .rotate()
    .png()
    .toBuffer();
  if (output.length > MAX_ASSET_BYTES)
    throw new Error("MOCKUP_ASSET_TOO_LARGE");
  return { bytes: new Uint8Array(output), mimeType: "image/png" };
}

async function imageSize(
  bytes: Uint8Array,
): Promise<Readonly<{ width: number; height: number }>> {
  const meta = await sharp(bytes).metadata();
  if (!meta.width || !meta.height) throw new Error("MOCKUP_IMAGE_INVALID");
  return { width: meta.width, height: meta.height };
}

async function normalizeProviderImage(
  bytes: Uint8Array,
  expected: MockupProviderImage,
): Promise<MockupProviderImage> {
  const providerOutput = await canonicalImage(bytes);
  const providerDimensions = await imageSize(providerOutput.bytes);
  const original = await imageSize(expected.bytes);
  const originalRatio = original.width / original.height;
  const edgeCropPixels = Math.max(
    providerDimensions.width - providerDimensions.height * originalRatio,
    providerDimensions.height - providerDimensions.width / originalRatio,
  );
  const edgeCropFraction = Math.max(
    (providerDimensions.width - providerDimensions.height * originalRatio) /
      providerDimensions.width,
    (providerDimensions.height - providerDimensions.width / originalRatio) /
      providerDimensions.height,
  );
  // Gemini's nominal 3:2 output can be 1264×848, requiring a 0.63% edge
  // crop to match a true 3:2 photo. Keep the stricter guard for other ratios.
  const allowCanonicalThreeTwoCrop =
    Math.abs(originalRatio / 1.5 - 1) <= 0.001 && edgeCropFraction <= 0.007;
  if (edgeCropPixels > 1 && !allowCanonicalThreeTwoCrop) {
    console.info("mockup.generation.aspect_rejected", {
      expectedWidth: original.width,
      expectedHeight: original.height,
      outputWidth: providerDimensions.width,
      outputHeight: providerDimensions.height,
      edgeCropFraction,
    });
    throw new Error("MOCKUP_OUTPUT_ASPECT_INVALID");
  }
  if (
    providerDimensions.width === original.width &&
    providerDimensions.height === original.height
  )
    return providerOutput;
  return canonicalImage(
    new Uint8Array(
      await sharp(providerOutput.bytes)
        .resize(original.width, original.height, { fit: "cover" })
        .png()
        .toBuffer(),
    ),
  );
}

function combineProviderUsage(
  first: Readonly<Record<string, number>>,
  second: Readonly<Record<string, number>>,
): Readonly<Record<string, number>> {
  const combined: Record<string, number> = { ...first };
  for (const [key, value] of Object.entries(second)) {
    combined[key] = (combined[key] ?? 0) + value;
  }
  return combined;
}

export async function makePlacementReference(
  cleanPlate: MockupProviderImage,
  artwork: MockupProviderImage,
  placement: MockupPromptPlacement,
  layoutOnly = false,
): Promise<MockupProviderImage> {
  return (
    await buildPlacementReference(cleanPlate, artwork, placement, layoutOnly)
  ).image;
}

async function buildPlacementReference(
  cleanPlate: MockupProviderImage,
  artwork: MockupProviderImage,
  placement: MockupPromptPlacement,
  layoutOnly = false,
): Promise<
  Readonly<{
    image: MockupProviderImage;
    bounds: PlacementBounds;
    placedArtwork: PlacedArtwork;
  }>
> {
  const { width, height } = await imageSize(cleanPlate.bytes);
  if (
    !Number.isFinite(placement.centerX) ||
    !Number.isFinite(placement.centerY) ||
    !Number.isFinite(placement.widthRatio) ||
    !Number.isFinite(placement.rotationDegrees) ||
    placement.centerX < 0 ||
    placement.centerX > 1 ||
    placement.centerY < 0 ||
    placement.centerY > 1 ||
    placement.widthRatio <= 0 ||
    placement.widthRatio > 1 ||
    (placement.heightRatio !== undefined &&
      (!Number.isFinite(placement.heightRatio) ||
        placement.heightRatio <= 0 ||
        placement.heightRatio > 1)) ||
    placement.rotationDegrees < -180 ||
    placement.rotationDegrees > 180
  ) {
    throw new Error("MOCKUP_PLACEMENT_INVALID");
  }
  const targetWidth = Math.max(1, Math.round(width * placement.widthRatio));
  const resized = await sharp(artwork.bytes)
    .resize({
      width: targetWidth,
      ...(placement.heightRatio === undefined
        ? {}
        : { height: Math.max(1, Math.round(height * placement.heightRatio)) }),
      // Width and optional height are footprint bounds; never stretch ARTWORK.
      fit: "inside",
      withoutEnlargement: false,
    })
    .rotate(placement.rotationDegrees, { background: "#00000000" })
    .png()
    .toBuffer();
  const artworkSize = await imageSize(resized);
  const left = Math.round(width * placement.centerX - artworkSize.width / 2);
  const top = Math.round(height * placement.centerY - artworkSize.height / 2);
  if (
    left < 0 ||
    top < 0 ||
    left + artworkSize.width > width ||
    top + artworkSize.height > height
  ) {
    throw new Error("MOCKUP_PLACEMENT_OUTSIDE_PHOTO");
  }
  // Model-only location guide: a prepainted, fully saturated face can be
  // copied as a flat sticker. Keep interior wall pixels visible; ARTWORK and
  // the labeled color reference supply shape and material separately.
  let referenceArtwork = resized;
  if (layoutOnly) {
    const { data, info } = await sharp(resized)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const outline = Buffer.alloc(info.width * info.height * 4);
    const visible = (x: number, y: number) =>
      x >= 0 &&
      y >= 0 &&
      x < info.width &&
      y < info.height &&
      data[(y * info.width + x) * 4 + 3]! > 16;
    for (let y = 0; y < info.height; y++)
      for (let x = 0; x < info.width; x++) {
        if (
          !visible(x, y) ||
          (visible(x - 1, y) &&
            visible(x + 1, y) &&
            visible(x, y - 1) &&
            visible(x, y + 1))
        )
          continue;
        const offset = (y * info.width + x) * 4;
        const neutral = (x + y) % 6 < 3 ? 224 : 64;
        outline.set([neutral, neutral, neutral, 220], offset);
      }
    referenceArtwork = await sharp(outline, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .png()
      .toBuffer();
  }
  const bytes = await sharp(cleanPlate.bytes)
    .composite([{ input: referenceArtwork, left, top }])
    .png()
    .toBuffer();
  const placedArtwork = {
    bytes: new Uint8Array(resized),
    left,
    top,
    width: artworkSize.width,
    height: artworkSize.height,
  } satisfies PlacedArtwork;
  return {
    image: { bytes: new Uint8Array(bytes), mimeType: "image/png" },
    bounds: {
      left: left / width,
      top: top / height,
      right: (left + artworkSize.width) / width,
      bottom: (top + artworkSize.height) / height,
    },
    placedArtwork,
  };
}

export async function applyNightExposure(
  image: MockupProviderImage,
): Promise<MockupProviderImage> {
  const { data, info } = await sharp(image.bytes)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let offset = 0; offset < data.length; offset += info.channels) {
    const luminance =
      0.2126 * data[offset]! +
      0.7152 * data[offset + 1]! +
      0.0722 * data[offset + 2]!;
    const t = Math.max(0, Math.min(1, (luminance - 150) / 85));
    const exposure = 0.6 + 0.34 * t * t * (3 - 2 * t);
    for (let channel = 0; channel < 3; channel++)
      data[offset + channel] = Math.round(data[offset + channel]! * exposure);
  }
  return {
    bytes: new Uint8Array(
      await sharp(data, {
        raw: {
          width: info.width,
          height: info.height,
          channels: info.channels,
        },
      })
        .png()
        .toBuffer(),
    ),
    mimeType: "image/png",
  };
}

export async function addNightSignGlow(
  input: Readonly<{
    image: MockupProviderImage;
    artwork: MockupProviderImage;
    placedArtwork: PlacedArtwork;
    spec: MockupPromptSpec;
  }>,
): Promise<MockupProviderImage> {
  const { image, artwork, placedArtwork, spec } = input;
  if (
    !spec.led.enabled ||
    spec.lighting === "Non-illuminated" ||
    spec.lighting === "Halo"
  )
    return image;
  const { width, height } = await imageSize(image.bytes);
  const distance = await placementDistanceField(placedArtwork, width, height);
  if (!distance) throw new Error("MOCKUP_LIGHT_MASK_INVALID");
  const [red, green, blue] =
    spec.led.color.source === "CUSTOM"
      ? hexRgb(spec.led.color.srgb)
      : emissiveArtworkColor(await averageArtworkColor(artwork.bytes));
  const faceChannels =
    spec.face.enabled && spec.face.color.source === "CUSTOM"
      ? hexRgb(spec.face.color.srgb)
      : emissiveArtworkColor(await averageArtworkColor(artwork.bytes));
  const scene = await sharp(image.bytes)
    .resize(distance.width, distance.height, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer();
  const maskSamples: number[] = [];
  for (let index = 0; index < distance.mask.length; index += 1) {
    if (
      distance.mask[index] ||
      distance.distance[index]! < 4 ||
      distance.distance[index]! > 22
    ) {
      continue;
    }
    const offset = index * 3;
    maskSamples.push(
      (scene[offset]! + scene[offset + 1]! + scene[offset + 2]!) / 3,
    );
  }
  const ambient = median(maskSamples);
  const sceneFactor = Math.max(0.62, Math.min(1.05, 1.05 - ambient / 300));
  const baseOpacity = spec.lighting === "Combination" ? 0.56 : 0.34;
  const opacity = baseOpacity * sceneFactor;
  const signWidth = (placedArtwork.width * distance.width) / width;
  const signHeight = (placedArtwork.height * distance.height) / height;
  const sigma = Math.max(
    2,
    spec.lighting === "Front-lit"
      ? Math.min(signWidth * 0.16, signHeight * 0.5, 20)
      : Math.min(signWidth * 0.25, signHeight * 0.75, 28),
  );
  const { data: scenePixels, info } = await sharp(image.bytes)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const resultPixels = Buffer.from(scenePixels);
  const channels = [red, green, blue] as const;
  const radiusX = Math.ceil((4 * sigma * width) / distance.width);
  const radiusY = Math.ceil((4 * sigma * height) / distance.height);
  const left = Math.max(0, placedArtwork.left - radiusX);
  const top = Math.max(0, placedArtwork.top - radiusY);
  const right = Math.min(
    width,
    placedArtwork.left + placedArtwork.width + radiusX,
  );
  const bottom = Math.min(
    height,
    placedArtwork.top + placedArtwork.height + radiusY,
  );
  for (let y = top; y < bottom; y += 1) {
    const fieldY = Math.max(
      0,
      Math.min(
        distance.height - 1,
        ((y + 0.5) * distance.height) / height - 0.5,
      ),
    );
    const y0 = Math.floor(fieldY);
    const y1 = Math.min(distance.height - 1, y0 + 1);
    const yWeight = fieldY - y0;
    for (let x = left; x < right; x += 1) {
      const fieldX = Math.max(
        0,
        Math.min(
          distance.width - 1,
          ((x + 0.5) * distance.width) / width - 0.5,
        ),
      );
      const x0 = Math.floor(fieldX);
      const x1 = Math.min(distance.width - 1, x0 + 1);
      const maskX = Math.round(fieldX);
      const maskY = Math.round(fieldY);
      const maskIndex = maskY * distance.width + maskX;
      if (distance.mask[maskIndex]) {
        const edge =
          maskX === 0 ||
          maskX === distance.width - 1 ||
          maskY === 0 ||
          maskY === distance.height - 1 ||
          !distance.mask[maskIndex - 1] ||
          !distance.mask[maskIndex + 1] ||
          !distance.mask[maskIndex - distance.width] ||
          !distance.mask[maskIndex + distance.width];
        const emitterColor = edge ? channels : faceChannels;
        const emitterOpacity =
          (edge ? (spec.lighting === "Combination" ? 0.34 : 0.28) : 0.3) *
          sceneFactor;
        const offset = (y * width + x) * info.channels;
        for (let channel = 0; channel < 3; channel += 1) {
          const base = scenePixels[offset + channel]!;
          resultPixels[offset + channel] = Math.round(
            base +
              (255 - base) * (emitterColor[channel]! / 255) * emitterOpacity,
          );
        }
        continue;
      }
      const xWeight = fieldX - x0;
      const topDistance =
        distance.distance[y0 * distance.width + x0]! * (1 - xWeight) +
        distance.distance[y0 * distance.width + x1]! * xWeight;
      const bottomDistance =
        distance.distance[y1 * distance.width + x0]! * (1 - xWeight) +
        distance.distance[y1 * distance.width + x1]! * xWeight;
      const pixels = topDistance * (1 - yWeight) + bottomDistance * yWeight;
      const fade = Math.exp(-(pixels * pixels) / (2 * sigma * sigma));
      if (fade < 0.001) continue;
      const intensity = opacity * fade;
      const offset = (y * width + x) * info.channels;
      for (let channel = 0; channel < 3; channel += 1) {
        const base = scenePixels[offset + channel]!;
        resultPixels[offset + channel] = Math.round(
          base + (255 - base) * (channels[channel]! / 255) * intensity,
        );
      }
    }
  }
  const composited = await sharp(resultPixels, {
    raw: { width, height, channels: info.channels },
  })
    .png()
    .toBuffer();
  return { bytes: new Uint8Array(composited), mimeType: "image/png" };
}

type PlacementDistanceField = Readonly<{
  width: number;
  height: number;
  mask: Uint8Array;
  distance: Float32Array;
}>;

async function placementDistanceField(
  placed: PlacedArtwork,
  photoWidth: number,
  photoHeight: number,
): Promise<PlacementDistanceField | null> {
  const width = 256;
  const height = 256;
  const scaleX = width / photoWidth;
  const scaleY = height / photoHeight;
  const placedWidth = Math.max(1, Math.round(placed.width * scaleX));
  const placedHeight = Math.max(1, Math.round(placed.height * scaleY));
  const left = Math.max(0, Math.round(placed.left * scaleX));
  const top = Math.max(0, Math.round(placed.top * scaleY));
  const right = Math.min(width, left + placedWidth);
  const bottom = Math.min(height, top + placedHeight);
  if (right <= left || bottom <= top) return null;
  const { data, info } = await sharp(placed.bytes)
    .resize(placedWidth, placedHeight, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const alphaMask = new Uint8Array(placedWidth * placedHeight);
  let hasTransparentPixels = false;
  for (let pixel = 0, offset = 0; pixel < alphaMask.length; pixel += 1) {
    const alpha = data[offset + 3]!;
    alphaMask[pixel] = alpha >= 24 ? 1 : 0;
    if (alpha < 245) hasTransparentPixels = true;
    offset += info.channels;
  }
  if (!hasTransparentPixels) {
    const cornerOffsets = [
      0,
      (placedWidth - 1) * 4,
      (placedHeight - 1) * placedWidth * 4,
      (alphaMask.length - 1) * 4,
    ];
    const background = [0, 1, 2].map((channel) =>
      Math.round(
        cornerOffsets.reduce(
          (sum, offset) => sum + data[offset + channel]!,
          0,
        ) / cornerOffsets.length,
      ),
    );
    let foreground = 0;
    for (let pixel = 0, offset = 0; pixel < alphaMask.length; pixel += 1) {
      const difference =
        Math.abs(data[offset]! - background[0]!) +
        Math.abs(data[offset + 1]! - background[1]!) +
        Math.abs(data[offset + 2]! - background[2]!);
      if (difference >= 42) {
        alphaMask[pixel] = 1;
        foreground += 1;
      } else {
        alphaMask[pixel] = 0;
      }
      offset += info.channels;
    }
    if (foreground === 0) alphaMask.fill(1);
  }
  const mask = new Uint8Array(width * height);
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const sourceX = Math.min(placedWidth - 1, x - left);
      const sourceY = Math.min(placedHeight - 1, y - top);
      if (alphaMask[sourceY * placedWidth + sourceX]) mask[y * width + x] = 1;
    }
  }
  if (!mask.some(Boolean)) return null;
  const distance = new Float32Array(width * height);
  const diagonal = Math.SQRT2;
  const infinity = width + height;
  for (let index = 0; index < distance.length; index += 1) {
    distance[index] = mask[index] ? 0 : infinity;
  }
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      let value = distance[index]!;
      if (x > 0) value = Math.min(value, distance[index - 1]! + 1);
      if (y > 0) {
        value = Math.min(value, distance[index - width]! + 1);
        if (x > 0)
          value = Math.min(value, distance[index - width - 1]! + diagonal);
        if (x + 1 < width)
          value = Math.min(value, distance[index - width + 1]! + diagonal);
      }
      distance[index] = value;
    }
  }
  for (let y = height - 1; y >= 0; y -= 1) {
    for (let x = width - 1; x >= 0; x -= 1) {
      const index = y * width + x;
      let value = distance[index]!;
      if (x + 1 < width) value = Math.min(value, distance[index + 1]! + 1);
      if (y + 1 < height) {
        value = Math.min(value, distance[index + width]! + 1);
        if (x + 1 < width)
          value = Math.min(value, distance[index + width + 1]! + diagonal);
        if (x > 0)
          value = Math.min(value, distance[index + width - 1]! + diagonal);
      }
      distance[index] = value;
    }
  }
  return { width, height, mask, distance };
}

async function averageArtworkColor(
  artwork: Uint8Array,
): Promise<readonly [number, number, number]> {
  const { data, info } = await sharp(artwork)
    .ensureAlpha()
    .resize(64, 64, { fit: "inside" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const sums = [0, 0, 0];
  let count = 0;
  for (let offset = 0; offset < data.length; offset += info.channels) {
    if (data[offset + 3]! < 32) continue;
    for (let channel = 0; channel < 3; channel += 1) {
      sums[channel] += data[offset + channel]!;
    }
    count += 1;
  }
  return count
    ? (sums.map((sum) => Math.round(sum / count)) as [number, number, number])
    : [255, 255, 255];
}

function emissiveArtworkColor(
  color: readonly [number, number, number],
): readonly [number, number, number] {
  const brightest = Math.max(...color);
  // A nearly black printed logo has no reliable hue and cannot emit black
  // light. Use a warm neutral LED so the selected Halo remains visible.
  if (brightest < 32) return [255, 235, 210];
  const scale = 255 / brightest;
  return color.map((channel) => Math.min(255, Math.round(channel * scale))) as [
    number,
    number,
    number,
  ];
}

/** Derive a model reference from the validated, content-addressed composition.
 * Its inline PNGs use the same order as the frozen Artwork specifications.
 * Recolor before rasterization so overlap and text stacking stay intact.
 */
async function colorizeCompositionArtworkFaces(
  bytes: Uint8Array,
  artwork: MockupProviderImage,
  composition: MockupTextComposition,
): Promise<MockupProviderImage> {
  if (
    !composition.artworkElements.some(
      ({ spec }) => spec.face.enabled && spec.face.color.source === "CUSTOM",
    )
  )
    return artwork;

  const svg = new TextDecoder().decode(bytes);
  const images =
    /(<image x="[^"]+" y="[^"]+" width="[^"]+" height="[^"]+" href="data:image\/png;base64,)([A-Za-z0-9+/]+={0,2})("\/>)/g;
  const inline = [...svg.matchAll(images)];
  if (inline.length !== composition.artworkElements.length) return artwork;

  const colors: string[] = [];
  for (const [index, match] of inline.entries()) {
    const { face } = composition.artworkElements[index]!.spec;
    const original = match[2]!;
    if (!face.enabled || face.color.source !== "CUSTOM") {
      colors.push(original);
      continue;
    }
    const source = {
      bytes: Buffer.from(original, "base64"),
      mimeType: "image/png",
    } as const;
    const tinted = await colorizeCustomFaceArtwork(source, face.color);
    colors.push(
      tinted === source
        ? original
        : Buffer.from(tinted.bytes).toString("base64"),
    );
  }
  let index = 0;
  const reference = svg.replace(
    images,
    (_, prefix, _data, suffix) => `${prefix}${colors[index++]}${suffix}`,
  );
  return reference === svg
    ? artwork
    : canonicalImage(Buffer.from(reference), 72);
}

async function colorizeCustomFaceArtwork(
  artwork: MockupProviderImage,
  color: MockupPromptSpec["face"]["color"],
): Promise<MockupProviderImage> {
  if (color.source !== "CUSTOM" || !/^#[0-9a-f]{6}$/i.test(color.srgb)) {
    return artwork;
  }
  const { data, info } = await sharp(artwork.bytes, {
    limitInputPixels: 40_000_000,
  })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const [red, green, blue] = hexRgb(color.srgb);
  let transparentPixels = 0;
  for (let offset = 3; offset < data.length; offset += info.channels) {
    if (data[offset]! < 24) transparentPixels += 1;
  }
  const corners = [
    0,
    (info.width - 1) * info.channels,
    (info.height - 1) * info.width * info.channels,
    (info.width * info.height - 1) * info.channels,
  ];
  const borderOffsets: number[] = [];
  for (let x = 0; x < info.width; x += 1) {
    borderOffsets.push(x * info.channels);
    borderOffsets.push(((info.height - 1) * info.width + x) * info.channels);
  }
  for (let y = 0; y < info.height; y += 1) {
    borderOffsets.push(y * info.width * info.channels);
    borderOffsets.push((y * info.width + info.width - 1) * info.channels);
  }
  // A tightly cropped logo can touch the edges. A significant transparent
  // region still defines its silhouette, even when its corners are opaque.
  const transparentBackground =
    transparentPixels / (info.width * info.height) >= 0.01;
  let opaqueBackground: readonly number[] | null = null;
  if (!transparentBackground) {
    const background = [0, 1, 2].map((channel) =>
      Math.round(
        corners.reduce((sum, offset) => sum + data[offset + channel]!, 0) /
          corners.length,
      ),
    );
    const cornersAgree = corners.every(
      (offset) =>
        background.reduce(
          (difference, channel, index) =>
            difference + Math.abs(data[offset + index]! - channel),
          0,
        ) <= 24,
    );
    if (!cornersAgree) return artwork;
    const flatBorder =
      borderOffsets.filter(
        (offset) =>
          data[offset + 3]! >= 245 &&
          background.reduce(
            (difference, channel, index) =>
              difference + Math.abs(data[offset + index]! - channel),
            0,
          ) <= 24,
      ).length / borderOffsets.length;
    if (flatBorder < 0.95) return artwork;
    let foreground = 0;
    for (let offset = 0; offset < data.length; offset += info.channels) {
      const difference = background.reduce(
        (sum, channel, index) =>
          sum + Math.abs(data[offset + index]! - channel),
        0,
      );
      if (difference >= 42) foreground += 1;
    }
    const coverage = foreground / (info.width * info.height);
    if (coverage < 0.01 || coverage > 0.7) return artwork;
    opaqueBackground = background;
  }
  for (let offset = 0; offset < data.length; offset += info.channels) {
    if (opaqueBackground) {
      const difference = opaqueBackground.reduce(
        (sum, channel, index) =>
          sum + Math.abs(data[offset + index]! - channel),
        0,
      );
      // Remove only a verified flat background; keep antialiased logo edges.
      const coverage = Math.max(0, Math.min(1, (difference - 8) / 34));
      data[offset + 3] = Math.round(data[offset + 3]! * coverage);
    }
    if (data[offset + 3] === 0) continue;
    data[offset] = red;
    data[offset + 1] = green;
    data[offset + 2] = blue;
  }
  const bytes = await sharp(data, {
    raw: { width: info.width, height: info.height, channels: info.channels },
  })
    .png()
    .toBuffer();
  return { bytes: new Uint8Array(bytes), mimeType: "image/png" };
}

async function buildComponentColorReference(
  spec: MockupPromptSpec,
  elements?: readonly CompositionElement[],
): Promise<MockupProviderImage | null> {
  const rows: Array<Readonly<{ label: string; color: string }>> = [];
  const add = (
    label: string,
    enabled: boolean,
    color: MockupPromptSpec["face"]["color"],
  ) => {
    if (
      enabled &&
      color.source === "CUSTOM" &&
      /^#[0-9a-f]{6}$/i.test(color.srgb)
    ) {
      rows.push({ label, color: color.srgb.toUpperCase() });
    }
  };
  for (const element of elements ?? [{ label: "", spec }]) {
    const prefix = element.label ? `${element.label} ` : "";
    const selected = element.spec;
    add(`${prefix}FACE`, selected.face.enabled, selected.face.color);
    add(`${prefix}RETURN`, selected.return.enabled, selected.return.color);
    if (selected.trim)
      add(`${prefix}TRIM`, selected.trim.enabled, selected.trim.color);
    if (selected.backer.enabled)
      add(`${prefix}BACKER`, true, selected.backer.color);
    add(`${prefix}LED`, selected.led.enabled, selected.led.color);
  }
  if (rows.length === 0) return null;

  const rowHeight = 72;
  const height = 24 + rows.length * rowHeight;
  const swatches = rows
    .map(
      ({ label, color }, index) =>
        `<g transform="translate(16 ${16 + index * rowHeight})"><rect width="96" height="48" rx="8" fill="${color}"/><text x="112" y="20" fill="#111827" font-family="Arial,sans-serif" font-size="16" font-weight="700">${label}</text><text x="112" y="42" fill="#374151" font-family="Arial,sans-serif" font-size="14">${color} sRGB</text></g>`,
    )
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="${height}" viewBox="0 0 360 ${height}"><rect width="100%" height="100%" fill="#f3f4f6"/>${swatches}</svg>`;
  const bytes = await sharp(Buffer.from(svg)).png().toBuffer();
  return { bytes: new Uint8Array(bytes), mimeType: "image/png" };
}

function hexRgb(color: string): readonly [number, number, number] {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  if (!match) throw new Error("MOCKUP_COLOR_INVALID");
  return [
    Number.parseInt(match[1]!, 16),
    Number.parseInt(match[2]!, 16),
    Number.parseInt(match[3]!, 16),
  ];
}

export async function hasDaylightEnvironment(
  clean: Uint8Array,
  generated: Uint8Array,
  bounds: SceneBounds,
  sourceScene: "DAY" | "NIGHT" | null = null,
): Promise<boolean> {
  const samples = sceneSamples(bounds);
  const [source, day] = await Promise.all([
    sceneGrayscale(clean),
    sceneGrayscale(generated),
  ]);
  const sourceStats = sceneBrightnessStats(source, samples);
  const dayStats = sceneBrightnessStats(day, samples);
  // A night source has many dark pixels even when individual windows or
  // streetlights push its average brightness upward. DAY must lift that
  // ambient distribution; geometry QA separately protects physical fixtures.
  if (
    sourceScene === "NIGHT" ||
    (sourceScene === null && looksLikeNightScene(sourceStats))
  ) {
    return (
      dayStats.mean >= 105 &&
      dayStats.median - sourceStats.median >= 20 &&
      sourceStats.darkFraction - dayStats.darkFraction >= 0.12
    );
  }
  // A trusted DAY label may describe a dark-painted or tightly cropped facade.
  // Preserve its actual daylight exposure instead of requiring every material
  // to exceed a universal gray-value floor.
  if (sourceScene === "DAY") {
    return (
      dayStats.mean >= Math.max(8, sourceStats.mean * 0.82) &&
      dayStats.median >= sourceStats.median * 0.75 &&
      dayStats.darkFraction <= sourceStats.darkFraction + 0.1
    );
  }
  return dayStats.mean >= 92;
}

const STRUCTURE_EDGE_SIZE = 384;
const STRUCTURE_EDGE_THRESHOLD = 150;
const STRUCTURE_MATCH_RADIUS = 2;
const STRUCTURE_TILE_COUNT = 8;

async function preservesEnvironmentStructure(
  clean: Uint8Array,
  generated: Uint8Array,
  bounds: SceneBounds,
): Promise<boolean> {
  const samples = sceneSamples(bounds);
  const [referenceGrayscale, candidateGrayscale] = await Promise.all([
    sceneGrayscale(clean),
    sceneGrayscale(generated),
  ]);
  const referenceBrightness = sceneBrightness(referenceGrayscale, samples);
  const candidateBrightness = sceneBrightness(candidateGrayscale, samples);
  const candidateThreshold = Math.max(
    24,
    STRUCTURE_EDGE_THRESHOLD *
      (candidateBrightness / Math.max(referenceBrightness, 1)),
  );
  const referenceEdges = sceneEdges(
    referenceGrayscale,
    STRUCTURE_EDGE_THRESHOLD,
  );
  const candidateEdges = sceneEdges(candidateGrayscale, candidateThreshold);
  const tileSize = STRUCTURE_EDGE_SIZE / STRUCTURE_TILE_COUNT;
  const referenceCounts = new Uint32Array(STRUCTURE_TILE_COUNT ** 2);
  const candidateCounts = new Uint32Array(STRUCTURE_TILE_COUNT ** 2);
  const referenceMatches = new Uint32Array(STRUCTURE_TILE_COUNT ** 2);
  const candidateMatches = new Uint32Array(STRUCTURE_TILE_COUNT ** 2);
  let referenceTotal = 0;
  let candidateTotal = 0;

  for (let y = 1; y < STRUCTURE_EDGE_SIZE - 1; y += 1) {
    for (let x = 1; x < STRUCTURE_EDGE_SIZE - 1; x += 1) {
      const offset = y * STRUCTURE_EDGE_SIZE + x;
      if (!samples[offset]) continue;
      const tile =
        Math.min(STRUCTURE_TILE_COUNT - 1, Math.floor(y / tileSize)) *
          STRUCTURE_TILE_COUNT +
        Math.min(STRUCTURE_TILE_COUNT - 1, Math.floor(x / tileSize));
      if (referenceEdges[offset]) {
        referenceCounts[tile] += 1;
        referenceTotal += 1;
        if (
          hasNearbyEdge(candidateEdges, samples, x, y, STRUCTURE_MATCH_RADIUS)
        ) {
          referenceMatches[tile] += 1;
        }
      }
      if (candidateEdges[offset]) {
        candidateCounts[tile] += 1;
        candidateTotal += 1;
        if (
          hasNearbyEdge(referenceEdges, samples, x, y, STRUCTURE_MATCH_RADIUS)
        ) {
          candidateMatches[tile] += 1;
        }
      }
    }
  }

  // Textureless images have no measurable geometry to compare. For images
  // with structure, require both global edge overlap and local coverage so a
  // small window/fixture cannot disappear inside an otherwise matching scene.
  if (referenceTotal < 12 && candidateTotal < 12) return true;
  if (referenceTotal < 12 || candidateTotal < 12) return false;
  if (
    sum(referenceMatches) / referenceTotal < 0.86 ||
    sum(candidateMatches) / candidateTotal < 0.86
  ) {
    return false;
  }

  for (let tile = 0; tile < referenceCounts.length; tile += 1) {
    const hasEnoughStructure =
      referenceCounts[tile] >= 8 || candidateCounts[tile] >= 8;
    if (!hasEnoughStructure) continue;
    if (
      (referenceCounts[tile] >= 8 &&
        referenceMatches[tile] / referenceCounts[tile] < 0.55) ||
      (candidateCounts[tile] >= 8 &&
        candidateMatches[tile] / candidateCounts[tile] < 0.55)
    ) {
      return false;
    }
  }
  return true;
}

function sceneEdges(grayscale: Buffer, edgeThreshold: number): Uint8Array {
  const edges = new Uint8Array(STRUCTURE_EDGE_SIZE ** 2);
  const width = STRUCTURE_EDGE_SIZE;
  for (let y = 1; y < width - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const topLeft = grayscale[(y - 1) * width + x - 1];
      const top = grayscale[(y - 1) * width + x];
      const topRight = grayscale[(y - 1) * width + x + 1];
      const left = grayscale[y * width + x - 1];
      const right = grayscale[y * width + x + 1];
      const bottomLeft = grayscale[(y + 1) * width + x - 1];
      const bottom = grayscale[(y + 1) * width + x];
      const bottomRight = grayscale[(y + 1) * width + x + 1];
      const horizontal =
        -topLeft + topRight - 2 * left + 2 * right - bottomLeft + bottomRight;
      const vertical =
        -topLeft - 2 * top - topRight + bottomLeft + 2 * bottom + bottomRight;
      if (Math.abs(horizontal) + Math.abs(vertical) >= edgeThreshold) {
        edges[y * width + x] = 1;
      }
    }
  }
  return edges;
}

async function sceneGrayscale(bytes: Uint8Array): Promise<Buffer> {
  return sharp(bytes)
    .resize(STRUCTURE_EDGE_SIZE, STRUCTURE_EDGE_SIZE, { fit: "fill" })
    .greyscale()
    .raw()
    .toBuffer();
}

function sceneBrightness(grayscale: Buffer, samples: Uint8Array): number {
  let total = 0;
  let count = 0;
  for (let offset = 0; offset < samples.length; offset += 1) {
    if (!samples[offset]) continue;
    total += grayscale[offset];
    count += 1;
  }
  return count ? total / count : 0;
}

type SceneBrightnessStats = Readonly<{
  mean: number;
  median: number;
  darkFraction: number;
}>;

function sceneBrightnessStats(
  grayscale: Buffer,
  samples: Uint8Array,
): SceneBrightnessStats {
  const values: number[] = [];
  let dark = 0;
  for (let offset = 0; offset < samples.length; offset += 1) {
    if (!samples[offset]) continue;
    const brightness = grayscale[offset]!;
    values.push(brightness);
    if (brightness < 72) dark += 1;
  }
  return {
    mean: values.length
      ? values.reduce((total, value) => total + value, 0) / values.length
      : 0,
    median: median(values),
    darkFraction: values.length ? dark / values.length : 1,
  };
}

function looksLikeNightScene(stats: SceneBrightnessStats): boolean {
  return stats.median < 100 && stats.darkFraction > 0.28;
}

function isUniformMidtoneSurface(
  grayscale: Buffer,
  samples: Uint8Array,
  stats: SceneBrightnessStats,
): boolean {
  if (
    stats.mean < 110 ||
    stats.mean > 205 ||
    stats.median < 110 ||
    stats.median > 205 ||
    stats.darkFraction > 0.03
  )
    return false;
  let variance = 0;
  let count = 0;
  for (let index = 0; index < samples.length; index += 1) {
    if (!samples[index]) continue;
    variance += (grayscale[index]! - stats.mean) ** 2;
    count += 1;
  }
  return count > 0 && Math.sqrt(variance / count) <= 22;
}

function sceneSamples(bounds: SceneBounds): Uint8Array {
  const targets = "left" in bounds ? [bounds] : bounds;
  const samples = new Uint8Array(STRUCTURE_EDGE_SIZE ** 2).fill(1);
  for (const target of targets) {
    const padding = 0.025;
    const left = Math.max(0, target.left - padding);
    const right = Math.min(1, target.right + padding);
    const top = Math.max(0, target.top - padding);
    const bottom = Math.min(1, target.bottom + padding);
    for (let y = 0; y < STRUCTURE_EDGE_SIZE; y += 1) {
      for (let x = 0; x < STRUCTURE_EDGE_SIZE; x += 1) {
        const nx = x / STRUCTURE_EDGE_SIZE;
        const ny = y / STRUCTURE_EDGE_SIZE;
        if (nx >= left && nx <= right && ny >= top && ny <= bottom) {
          samples[y * STRUCTURE_EDGE_SIZE + x] = 0;
        }
      }
    }
  }
  return samples;
}

function hasNearbyEdge(
  edges: Uint8Array,
  samples: Uint8Array,
  x: number,
  y: number,
  radius: number,
): boolean {
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      const candidateX = x + dx;
      const candidateY = y + dy;
      const offset = candidateY * STRUCTURE_EDGE_SIZE + candidateX;
      if (samples[offset] && edges[offset]) return true;
    }
  }
  return false;
}

function sum(values: Uint32Array): number {
  let total = 0;
  for (const value of values) total += value;
  return total;
}

async function hasNightEnvironment(
  clean: Uint8Array,
  generated: Uint8Array,
  bounds: SceneBounds,
  sourceScene: "DAY" | "NIGHT" | null = null,
): Promise<boolean> {
  const [original, night] = await Promise.all([
    sharp(clean)
      .resize(256, 256, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer(),
    sharp(generated)
      .resize(256, 256, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer(),
  ]);
  const targets = "left" in bounds ? [bounds] : bounds;
  const exclusions = targets.map((target) => ({
    left: target.left - Math.min(0.1, target.left / 2),
    right: target.right + Math.min(0.1, (1 - target.right) / 2),
    top: target.top - Math.min(0.1, target.top / 2),
    bottom: target.bottom + Math.min(0.1, (1 - target.bottom) / 2),
  }));
  let originalLight = 0;
  let nightLight = 0;
  let substantiallyDarker = 0;
  let sampled = 0;
  const sourceLuminances: number[] = [];
  const generatedLuminances: number[] = [];
  let darkSamples = 0;
  let generatedDarkSamples = 0;
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      const nx = x / 256;
      const ny = y / 256;
      if (
        exclusions.some(
          (target) =>
            nx >= target.left &&
            nx <= target.right &&
            ny >= target.top &&
            ny <= target.bottom,
        )
      )
        continue;
      const offset = (y * 256 + x) * 3;
      const source =
        (original[offset] + original[offset + 1] + original[offset + 2]) / 3;
      const result =
        (night[offset] + night[offset + 1] + night[offset + 2]) / 3;
      sourceLuminances.push(source);
      generatedLuminances.push(result);
      if (source < 72) darkSamples += 1;
      if (result < 72) generatedDarkSamples += 1;
      originalLight += source;
      nightLight += result;
      if (source - result > Math.max(12, source * 0.12)) substantiallyDarker++;
      sampled++;
    }
  }
  if (!sampled) return false;
  // A night source should retain its existing environment brightness pattern;
  // DAY conversion is paired separately and must not leak into NIGHT.
  if (
    sourceScene === "NIGHT" ||
    (sourceScene === null &&
      looksLikeNightScene({
        mean: originalLight / sampled,
        median: median(sourceLuminances),
        darkFraction: darkSamples / sampled,
      }))
  ) {
    const ratio = nightLight / Math.max(originalLight, 1);
    const medianRatio =
      median(generatedLuminances) / Math.max(median(sourceLuminances), 1);
    const darkFractionShift = Math.abs(
      generatedDarkSamples / sampled - darkSamples / sampled,
    );
    return (
      ratio >= 0.72 &&
      ratio <= 1.32 &&
      medianRatio >= 0.72 &&
      medianRatio <= 1.32 &&
      darkFractionShift <= 0.16
    );
  }
  return (
    nightLight / originalLight < 0.82 && substantiallyDarker / sampled > 0.35
  );
}

/** A glow overlay cannot prove the provider actually rendered a sign. */
async function hasGeneratedSignAtPlacement(
  baseline: Uint8Array,
  generated: Uint8Array,
  placedArtwork: PlacedArtwork,
): Promise<boolean> {
  const dimensions = await imageSize(baseline);
  const placement = await placementDistanceField(
    placedArtwork,
    dimensions.width,
    dimensions.height,
  );
  if (!placement) return false;
  const [before, after] = await Promise.all([
    sharp(baseline)
      .resize(placement.width, placement.height, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer(),
    sharp(generated)
      .resize(placement.width, placement.height, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer(),
  ]);
  const signChanges: number[] = [];
  const surroundings: number[] = [];
  for (let index = 0; index < placement.mask.length; index += 1) {
    const offset = index * 3;
    const change = Math.max(
      Math.abs(after[offset]! - before[offset]!),
      Math.abs(after[offset + 1]! - before[offset + 1]!),
      Math.abs(after[offset + 2]! - before[offset + 2]!),
    );
    if (placement.mask[index]) {
      signChanges.push(change);
    } else if (
      placement.distance[index]! >= 4 &&
      placement.distance[index]! <= 18
    ) {
      surroundings.push(change);
    }
  }
  if (signChanges.length < 10 || surroundings.length < 10) return false;
  const visiblyChanged = signChanges.filter((change) => change >= 18).length;
  return (
    visiblyChanged / signChanges.length >= 0.05 &&
    percentile(signChanges, 0.75) >=
      Math.max(14, percentile(surroundings, 0.75) + 6)
  );
}

async function hasVisibleSignEmitter(
  beforeGlow: Uint8Array,
  generated: Uint8Array,
  placedArtwork: PlacedArtwork,
): Promise<boolean> {
  const dimensions = await imageSize(beforeGlow);
  const placement = await placementDistanceField(
    placedArtwork,
    dimensions.width,
    dimensions.height,
  );
  if (!placement) return false;
  const [before, after] = await Promise.all([
    sharp(beforeGlow)
      .resize(256, 256, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer(),
    sharp(generated)
      .resize(256, 256, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer(),
  ]);
  const increases: number[] = [];
  const signLuminances: number[] = [];
  const nearbyLuminances: number[] = [];
  let visiblyLit = 0;
  let alreadyBright = 0;
  for (let index = 0; index < placement.mask.length; index += 1) {
    const offset = index * 3;
    if (!placement.mask[index]) {
      if (placement.distance[index]! <= 4) {
        nearbyLuminances.push(
          (after[offset]! + after[offset + 1]! + after[offset + 2]!) / 3,
        );
      }
      continue;
    }
    const luminance =
      (after[offset]! + after[offset + 1]! + after[offset + 2]!) / 3;
    signLuminances.push(luminance);
    if (luminance >= 190) alreadyBright += 1;
    const increase =
      (after[offset]! -
        before[offset]! +
        (after[offset + 1]! - before[offset + 1]!) +
        (after[offset + 2]! - before[offset + 2]!)) /
      3;
    increases.push(increase);
    if (increase >= 5) visiblyLit += 1;
  }
  if (increases.length < 10) return false;
  const litByPostprocess =
    percentile(increases, 0.95) >= 5 && visiblyLit / increases.length >= 0.03;
  // A provider-rendered sign can already be close to white, leaving no room
  // for an additional numeric increase. Compare its light to the local wall.
  const alreadyEmissive =
    nearbyLuminances.length >= 10 &&
    alreadyBright / signLuminances.length >= 0.03 &&
    percentile(signLuminances, 0.95) - median(nearbyLuminances) >= 30;
  return litByPostprocess || alreadyEmissive;
}

export async function hasLocalizedNightSignLight(
  beforeGlow: Uint8Array,
  generated: Uint8Array,
  placedArtwork: PlacedArtwork,
  ledColor: MockupPromptSpec["led"]["color"],
  lighting?: MockupPromptSpec["lighting"],
): Promise<boolean> {
  const dimensions = await imageSize(beforeGlow);
  const placement = await placementDistanceField(
    placedArtwork,
    dimensions.width,
    dimensions.height,
  );
  if (!placement) return false;
  const [original, night] = await Promise.all([
    sharp(beforeGlow)
      .resize(256, 256, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer(),
    sharp(generated)
      .resize(256, 256, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer(),
  ]);
  const glowRatios: number[] = [];
  const glowSignals: number[] = [];
  const ambientSignals: number[] = [];
  const nearChanges: number[] = [];
  const middleChanges: number[] = [];
  const middleFalloffBands: number[][] = [[], [], []];
  const normalizedBands: number[][] = [[], [], [], [], []];
  const farChanges: number[] = [];
  const farRatios: number[] = [];
  const glowColorSamples: Array<
    Readonly<{
      signal: number;
      added: readonly number[];
      headroom: readonly number[];
    }>
  > = [];
  const signWidth = (placedArtwork.width * placement.width) / dimensions.width;
  const signHeight =
    (placedArtwork.height * placement.height) / dimensions.height;
  const signScale = Math.max(1, Math.min(signWidth, signHeight));
  const contactDistance =
    lighting === "Halo" ? Math.max(0.6, signScale * 0.04) : 0;
  const colorDistance = Math.max(2, signScale * 0.12);
  const nearDistance = Math.max(2, signScale * 0.2);
  const farDistance = Math.max(nearDistance + 6, signScale * 0.85);
  const middleBandWidth =
    (farDistance - nearDistance) / middleFalloffBands.length;

  for (let y = 0; y < placement.height; y += 1) {
    for (let x = 0; x < placement.width; x += 1) {
      const index = y * placement.width + x;
      if (placement.mask[index]) continue;
      const distance = placement.distance[index]!;
      if (!Number.isFinite(distance) || distance <= contactDistance) continue;
      const offset = (y * 256 + x) * 3;
      const sourceLuminance =
        (original[offset] + original[offset + 1] + original[offset + 2]) / 3;
      const resultLuminance =
        (night[offset] + night[offset + 1] + night[offset + 2]) / 3;
      const lightChange = resultLuminance - sourceLuminance;
      const normalizedAdded = [0, 1, 2].map(
        (channel) =>
          Math.max(0, night[offset + channel]! - original[offset + channel]!) /
          Math.max(24, 255 - original[offset + channel]!),
      );
      const normalizedChange =
        normalizedAdded.reduce((total, value) => total + value, 0) * 85;
      const normalizedBand =
        distance <= nearDistance
          ? 0
          : distance < farDistance
            ? 1 +
              Math.min(
                2,
                Math.floor((distance - nearDistance) / middleBandWidth),
              )
            : distance < farDistance + middleBandWidth
              ? 4
              : -1;
      if (normalizedBand >= 0)
        normalizedBands[normalizedBand]!.push(normalizedChange);
      const ratio = resultLuminance / Math.max(sourceLuminance, 24);
      if (distance <= colorDistance) {
        glowRatios.push(ratio);
        glowSignals.push(normalizedChange / 255);
        const added = [
          Math.max(0, night[offset]! - original[offset]!),
          Math.max(0, night[offset + 1]! - original[offset + 1]!),
          Math.max(0, night[offset + 2]! - original[offset + 2]!),
        ];
        glowColorSamples.push({
          signal: added[0]! + added[1]! + added[2]!,
          added,
          headroom: [
            255 - original[offset]!,
            255 - original[offset + 1]!,
            255 - original[offset + 2]!,
          ],
        });
      }
      if (distance <= nearDistance) {
        nearChanges.push(lightChange);
      } else if (distance < farDistance) {
        middleChanges.push(lightChange);
        const middleBand = Math.min(
          middleFalloffBands.length - 1,
          Math.floor((distance - nearDistance) / middleBandWidth),
        );
        middleFalloffBands[middleBand]!.push(lightChange);
      } else if (distance < farDistance + middleBandWidth) {
        farChanges.push(lightChange);
      } else {
        farRatios.push(ratio);
        ambientSignals.push(normalizedChange / 255);
      }
    }
  }

  // Require visible light outside the sign and a gradual change relative to
  // the source scene, including when daylight is converted to night.
  const minimumSamples = 24;
  if (
    glowRatios.length < 12 ||
    nearChanges.length < minimumSamples ||
    middleChanges.length < minimumSamples ||
    farChanges.length < minimumSamples ||
    farRatios.length < minimumSamples ||
    middleFalloffBands.some((band) => band.length < minimumSamples)
  ) {
    return false;
  }
  const near = median(nearChanges);
  const middle = median(middleChanges);
  const far = median(farChanges);
  const glowPeak = percentile(glowRatios, 0.9);
  const farAmbientPeak = percentile(farRatios, 0.9);
  console.info("mockup.generation.light_metrics", {
    near,
    middle,
    far,
    glowPeak,
    farAmbientPeak,
    middleBands: middleFalloffBands.map((band) => median(band)),
    selectedColorMatches:
      ledColor.source !== "CUSTOM" ||
      matchesSelectedLedColor(glowColorSamples, ledColor.srgb),
    normalizedBands: normalizedBands.map((band) => median(band)),
  });
  // Relative luminance ratios also depend on the wall's initial brightness.
  // Compare recovered light at both distances, retaining a visible RGB gain.
  if (
    percentile(glowSignals, 0.9) - percentile(ambientSignals, 0.9) < 0.02 ||
    percentile(nearChanges, 0.9) < 4
  )
    return false;
  // Compare recovered added light, not absolute RGB changes. A bright surface
  // close to the sign has less channel headroom than a darker surface farther
  // away; raw pixel deltas can therefore rise even as light intensity falls.
  const normalizedNear = median(normalizedBands[0]!);
  const normalizedMiddle = median(normalizedBands.slice(1, 4).flat());
  const normalizedFar = median(normalizedBands[4]!);
  if (
    normalizedNear - normalizedFar < 12 ||
    normalizedNear - normalizedMiddle < 4 ||
    normalizedMiddle - normalizedFar < 4
  ) {
    return false;
  }

  const falloff = normalizedBands.map((band) => median(band));
  const totalFalloff = normalizedNear - normalizedFar;
  const stepDrops = falloff
    .slice(1)
    .map((value, index) => falloff[index]! - value);
  // A single abrupt step or a three-level staircase must not stand in for
  // gradual falloff. Allow small local texture noise across adjacent bands.
  const smoothFalloff =
    stepDrops.every((drop) => drop >= -0.015) &&
    stepDrops.filter((drop) => drop >= 1).length >= 3 &&
    Math.max(...stepDrops) <= totalFalloff * 0.45;
  if (!smoothFalloff) return false;
  if (ledColor.source === "CUSTOM") {
    return matchesSelectedLedColor(glowColorSamples, ledColor.srgb);
  }
  return true;
}

function matchesSelectedLedColor(
  samples: Array<
    Readonly<{
      signal: number;
      added: readonly number[];
      headroom: readonly number[];
    }>
  >,
  color: string,
): boolean {
  if (samples.length < 8) return false;
  const [expectedRed, expectedGreen, expectedBlue] = hexRgb(color);
  const expectedTotal = expectedRed + expectedGreen + expectedBlue;
  if (expectedTotal === 0) return false;
  const expected = [expectedRed, expectedGreen, expectedBlue].map(
    (channel) => channel / expectedTotal,
  );
  const sorted = [...samples].sort((a, b) => a.signal - b.signal);
  const brightest = sorted.slice(Math.floor(sorted.length * 0.6));
  const addedTotals = [0, 0, 0];
  const headroomTotals = [0, 0, 0];
  for (const sample of brightest) {
    for (let channel = 0; channel < 3; channel += 1) {
      addedTotals[channel] += sample.added[channel]!;
      headroomTotals[channel] += sample.headroom[channel]!;
    }
  }
  if (
    addedTotals.reduce((sum, value) => sum + value, 0) < brightest.length * 9 ||
    headroomTotals.some((value) => value < brightest.length * 16)
  )
    return false;
  // Normalize the added light by each channel's available headroom. The
  // wall's existing color must not make white spill pass a custom LED hue.
  const corrected = addedTotals.map(
    (value, channel) => value / headroomTotals[channel]!,
  );
  const correctedTotal = corrected.reduce((sum, value) => sum + value, 0);
  if (correctedTotal <= 0) return false;
  const difference = corrected.reduce(
    (sum, value, index) =>
      sum + Math.abs(value / correctedTotal - expected[index]!),
    0,
  );
  return difference <= 0.24;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function percentile(values: number[], percentileValue: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor(sorted.length * percentileValue)),
  );
  return sorted[index] ?? 0;
}

function safeErrorCode(error: unknown): string {
  if (
    error instanceof Error &&
    /^PHOTO_SCENE_[A-Z0-9_]{1,70}$/.test(error.message)
  )
    return `MOCKUP_${error.message}`;
  return error instanceof Error &&
    /^MOCKUP_[A-Z0-9_]{1,80}$/.test(error.message)
    ? error.message
    : "MOCKUP_GENERATION_FAILED";
}
