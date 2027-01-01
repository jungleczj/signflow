import { createHash } from "node:crypto";
import sharp from "sharp";
import { isFlatSign } from "@signflow/vertical-signage/mockup-text-composition";
import { standaloneCabinetReference } from "./mockup-cabinet-reference";
import { renderFlushCabinetDay } from "./mockup-cabinet-day";
import { cabinetLightSample, relightMountedScene, renderMountedCabinet } from "./mockup-cabinet-light";
import { svgReferenceDensity } from "./mockup-svg-reference";
import {
  FULL_ARTWORK_ALPHA_BOUNDS,
  findArtworkAlphaBounds,
} from "./artwork-alpha-bounds";
import {
  createMockupQualityRetry,
  isMockupQualityFailure,
} from "./mockup-quality-retry";
import { NIGHT_TO_DAY_SCENE_PROMPT } from "./mockup-scene-prompts";
import {
  MOCKUP_ARTWORK_IDENTITY_LOCK,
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
  type MockupGenerationSelfAssessment,
  type MockupModelProfile,
  type MockupProviderImage,
  type MockupProviderAttempt,
} from "./mockup-generation-provider";
import { logMockupGenerationStage } from "./mockup-generation-http";
import type { MockupCardUpdate } from "./mockup-card-update";
import {
  buildMockupRenderPlan,
  type MockupRenderElement,
} from "./mockup-render-plan";
import type { SignRegion } from "./mockup-sign-region";
import type {
  RecordImageModelRequest,
  ScopedImageModelRequestRecord,
} from "./image-model-request-record";
import {
  changedMockupRegion,
  mergeMockupCard,
  restoreMockupCardUnderlay,
  validRegion,
  regionsOverlap,
} from "./mockup-card-composite";
import { verifyGeneratedFaceColor } from "./mockup-generated-color-qa";
import { hasBroadDarkBackdrop } from "./mockup-night-backdrop-qa";
import {
  mockupReviewTransportCategory,
  reviewMockupCandidate,
  type MockupVisualReviewProfile,
  type MockupVisualReviewResult,
} from "./mockup-visual-review-provider";
import {
  mergeGeneratedDaySignRegion,
  prepareNightSourceSignRegion,
  promptForDayFromNightSignRegion,
  promptForLocalSignRegion,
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
  refinement?: Readonly<{
    parentJobId: string;
    currentDay: StoredMockupResult | null;
    currentNight: StoredMockupResult | null;
    currentReview: PreviousMockupReview | null;
    previousReview: PreviousMockupReview | null;
    previousQaFailure: string | null;
    required: Readonly<{ day: boolean; night: boolean }>;
  }>;
  parallelViews?: boolean;
  confirmedScale?: Readonly<{
    widthPpi: number | null;
    heightPpi: number | null;
    accuracy:
      | "VISUAL_ONLY"
      | "FIELD_CALIBRATED"
      | "CALIBRATION_REVIEW_REQUIRED";
  }> | null;
  confirmedDimensionsByCard?: Readonly<
    Record<
      string,
      Readonly<{
        widthInches: number | null;
        heightInches: number | null;
        visiblePlacement?: MockupPromptPlacement;
        accuracy:
          | "VISUAL_ONLY"
          | "FIELD_CALIBRATED"
          | "CALIBRATION_REVIEW_REQUIRED";
      }>
    >
  >;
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

export type CardLayer = Readonly<{
  kind: "artwork" | "text";
  id: string;
  artworkVersionId: string;
  region: SignRegion;
  underlayHash?: string;
  textLine?: MockupTextComposition["textLines"][number];
  spec?: Omit<MockupPromptSpec, "composition">;
  placement?: MockupPromptPlacement;
  confirmedDimensions?: NonNullable<
    MockupGenerationClaim["confirmedDimensionsByCard"]
  >[string];
}>;

type CardFrame = Readonly<{
  original: Uint8Array;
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
  /** Persist deterministic QA evidence even when the independent reviewer passes. */
  qaFailureCode?: string;
  providerAttempts?: readonly (MockupProviderAttempt &
    Readonly<{
      mode: "DAY" | "NIGHT";
      stage: "SCENE" | "SIGN";
    }>)[];
  cardLayers?: readonly CardLayer[];
}>;

type PreviousMockupReview = Readonly<
  Pick<MockupVisualReviewResult, "checks" | "confidence"> &
    Partial<
      Pick<
        MockupVisualReviewResult,
        | "verdict"
        | "inputHash"
        | "outputHash"
        | "modelId"
        | "failures"
        | "optimizationNotes"
      >
    > & {
      attemptNo?: number;
      generatorFeedback?: Readonly<
        Partial<Record<"DAY" | "NIGHT", MockupGenerationSelfAssessment>>
      >;
    }
>;

export interface MockupGenerationWorkerDependencies {
  recordProviderRequest?(input: ScopedImageModelRequestRecord): Promise<void>;
  claimJob(jobId: string): Promise<MockupGenerationClaim | null>;
  prepareAttempt?(
    jobId: string,
    leaseToken: string,
    traceId: string,
  ): Promise<
    | Readonly<{
        state: "READY";
        attemptNo: number;
        phase: "PRIMARY" | "FALLBACK";
        profile: MockupModelProfile;
        remainingBudgetMicros: number;
        reservedCostMicros: number;
        retainCandidates?: boolean;
        previousReview?: PreviousMockupReview | null;
        previousQaFailure?: string | null;
      }>
    | Readonly<{ state: "TERMINAL"; status: "SUCCEEDED" | "MANUAL_REVIEW" }>
  >;
  completeAttempt?(
    input: Readonly<{
      jobId: string;
      leaseToken: string;
      attemptNo: number;
      day: StoredMockupResult;
      night: StoredMockupResult | null;
      review: MockupVisualReviewResult;
      generationCostMicros: number;
      traceId: string;
    }>,
  ): Promise<"SKIPPED" | "QUEUED" | "SUCCEEDED" | "MANUAL_REVIEW">;
  failAttempt?(
    input: Readonly<{
      jobId: string;
      leaseToken: string;
      attemptNo: number;
      errorCode: string;
      generationCostMicros: number;
      traceId: string;
    }>,
  ): Promise<"SKIPPED" | "QUEUED" | "SUCCEEDED" | "MANUAL_REVIEW">;
  recordDayPreview?(
    input: Readonly<{
      jobId: string;
      leaseToken: string;
      attemptNo: number;
      dayHash: string;
    }>,
  ): Promise<void>;
  recordCandidate?(
    input: Readonly<{
      jobId: string;
      leaseToken: string;
      attemptNo: number;
      mode: "DAY" | "NIGHT";
      result: StoredMockupResult;
      qaPassed?: boolean;
    }>,
  ): Promise<void>;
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
  beginExistingReview?(jobId: string, claimToken: string): Promise<void>;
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
  recordProviderRequest?(input: ScopedImageModelRequestRecord): Promise<void>;
  apiKey: string;
  fetcher?: typeof fetch;
  claimExistingReview(
    jobId: string,
  ): Promise<ExistingMockupReviewClaim | ExistingMockupReviewState>;
  beginExistingReview(jobId: string, claimToken: string): Promise<void>;
  completeExistingReview(
    input: Readonly<{
      jobId: string;
      claimToken: string;
      review: MockupVisualReviewResult;
      traceId: string;
    }>,
  ): Promise<"SUCCEEDED" | "MANUAL_REVIEW">;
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
  "SUCCEEDED" | "MANUAL_REVIEW" | "COMPLETE" | "AMBIGUOUS" | "IN_PROGRESS"
> {
  const claim = await d.claimExistingReview(jobId);
  if (claim.state !== "CLAIMED") return claim.state;
  const startedAt = Date.now();
  try {
    const [cleanPlate, artwork, day, night] = await Promise.all([
      d.loadBlob(claim.cleanPlate.path),
      d.loadBlob(claim.artwork.path),
      d.loadBlob(claim.day.path),
      claim.night ? d.loadBlob(claim.night.path) : Promise.resolve(null),
    ]);
    const inputs: readonly (readonly [
      ExistingMockupReviewAsset,
      Uint8Array,
    ])[] = [
      [claim.cleanPlate, cleanPlate],
      [claim.artwork, artwork],
      [claim.day, day],
      ...(claim.night && night ? ([[claim.night, night]] as const) : []),
    ];
    for (const [asset, bytes] of inputs) {
      if (
        bytes.length === 0 ||
        bytes.length > MAX_ASSET_BYTES ||
        createHash("sha256").update(bytes).digest("hex") !== asset.hash
      )
        throw new Error("MOCKUP_REVIEW_INPUT_INVALID");
    }
    // A storage failure is recoverable while RESERVED. Mark CALL_STARTED only
    // after all frozen inputs are present and valid, immediately before the model.
    await d.beginExistingReview(jobId, claim.claimToken);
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
      ...(d.recordProviderRequest
        ? {
            recordRequest: (request) =>
              d.recordProviderRequest!({
                jobKind: "MOCKUP",
                jobId,
                leaseToken: claim.claimToken,
                attemptNo: null,
                stage: "REVIEW",
                mode: "PAIR",
                request,
              }),
          }
        : {}),
    });
    return await d.completeExistingReview({
      jobId,
      claimToken: claim.claimToken,
      review,
      traceId,
    });
  } catch (error) {
    const transport = mockupReviewTransportCategory(error);
    if (transport)
      console.warn("mockup.review.transport", {
        traceId,
        jobId,
        category: transport,
      });
    // Once CALL_STARTED, a reload must not retry an uncertain paid model call.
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
const WORKER_DEADLINE_MS = 120_000;
const PROVIDER_HEADROOM_MS = 10_000;

const REVIEW_RETRY_FIXES = {
  artworkIdentity:
    "Restore every original glyph, small tagline, icon and spacing.",
  frontFaceShape:
    "Restore the confirmed 2D front-face outline exactly: same corner radii, edge curvature, proportions, aspect ratio and size as the frozen ARTWORK and locked PLACEMENT_REFERENCE. A rounded rectangle must stay rounded with the same radius; never square off or redraw any edge, never substitute a generic rectangle/cabinet/panel/backer, and never scale the sign up or down. Correct only this shape/size drift while preserving every already-passing check.",
  oldSignRemoved: "Remove only the replaced sign and its old hardware.",
  dayLightsOff: "In DAY, switch off all new sign lighting.",
  nightSignPresent:
    "In NIGHT, restore the specified light to every illuminated component. Only for separately mounted glyphs with Halo selected, give EACH small glyph a visible same-hue rear wall halo. Keep printed details on the same solid face. Expose wall only through original transparent gaps. Preserve all sizes, spacing, colors and opaque surfaces.",
  sceneConsistency:
    "Preserve the facade; attach the sign to the wall perspective without an invented backer.",
  returnAppearance:
    "Keep the selected face and narrow physical Return distinct in color and depth.",
} as const;

const QA_CHECKS: Readonly<
  Record<string, readonly (keyof typeof REVIEW_RETRY_FIXES)[]>
> = {
  MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT: ["sceneConsistency"],
  MOCKUP_DAY_SCENE_NOT_TRANSFORMED: ["dayLightsOff"],
  MOCKUP_NIGHT_SCENE_UNCHANGED: ["nightSignPresent"],
  MOCKUP_NIGHT_SIGN_NOT_LIT: ["nightSignPresent"],
  MOCKUP_NIGHT_LIGHT_NOT_LOCALIZED: ["nightSignPresent"],
  MOCKUP_NIGHT_BACKER_INVENTED: ["sceneConsistency"],
  MOCKUP_SIGN_FACE_COLOR_MISMATCH: ["artworkIdentity", "returnAppearance"],
};

const QA_RETRY_FIXES: Readonly<Record<string, string>> = {
  MOCKUP_OUTPUT_ASPECT_INVALID:
    "Keep the complete original photo frame and exact aspect ratio.",
  MOCKUP_OUTPUT_INVALID:
    "Return a complete, decodable photographic image without overlays.",
  MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT:
    "Keep every original wall seam, door, window and building edge fixed in position. Align the facade with CLEAN_PLATE using its door corners and roof line. Restore displaced edges, missing texture and opening dimensions from that source. Restore every installed face to its exact confirmed image-space bounds and center in PLACEMENT_REFERENCE. Remove only added fixtures, seams, reflections or panels absent from CLEAN_PLATE. Keep the requested exposure. Put cast light on the receiving wall, without redrawing architecture.",
  MOCKUP_DAY_SCENE_NOT_TRANSFORMED:
    "In DAY, render the whole scene in coherent daylight, with all sign lights off.",
  MOCKUP_NIGHT_SCENE_UNCHANGED:
    "In NIGHT, transform the whole scene to coherent night exposure, not a local dark patch.",
  MOCKUP_NIGHT_SIGN_NOT_LIT:
    "In NIGHT, restore the selected lighting to all mounted components including small separate letters. Printed detail on a continuous opaque face shares that face and its lighting. Never cut a hole or cast rear light through the face.",
  MOCKUP_NIGHT_LIGHT_NOT_LOCALIZED:
    "In NIGHT, localize light to the selected physical components and let it fade naturally across exposed wall. Respect solid artwork and only the original transparent gaps.",
  MOCKUP_NIGHT_BACKER_INVENTED:
    "Remove only the invented backer. Keep every solid area of ARTWORK including black or white fill. Reveal wall only in original transparent gaps.",
  MOCKUP_SIGN_FACE_COLOR_MISMATCH:
    "Match the selected face color exactly while preserving its material shading and distinct Return.",
};

function retryQaFeedback(
  code: string | null | undefined,
  mode: "DAY" | "NIGHT",
): string {
  if (!code) return "";
  const fix = QA_RETRY_FIXES[code];
  if (!fix) throw new Error("MOCKUP_ATTEMPT_FEEDBACK_INVALID");
  if (code.includes("_DAY_") && mode !== "DAY") return "";
  if (code.includes("_NIGHT_") && mode !== "NIGHT") return "";
  const checks = QA_CHECKS[code];
  return (
    `\nPREVIOUS DETERMINISTIC QA FAILURE ${code}: ${fix}` +
    (checks
      ? `\nREQUIRED ${mode} REPAIR (${checks.join(", ")}): The program check overrides any conflicting PASS for this view. Compare the repaired area with CLEAN_PLATE at the same coordinates before returning it. Keep the other view and unaffected regions fixed.`
      : "")
  );
}

function retryReviewFeedback(
  review: PreviousMockupReview | null | undefined,
  mode: "DAY" | "NIGHT",
  qaFailure: string | null,
): string {
  if (!review) return "";
  const generatorNotes = generatorReviewFeedbackPrompt(
    review.generatorFeedback?.[mode],
  );
  const unresolved = (
    Object.keys(REVIEW_RETRY_FIXES) as (keyof typeof REVIEW_RETRY_FIXES)[]
  ).filter((name) => review.checks[name] !== "PASS");
  const failed = unresolved.filter(
    (name) =>
      (name !== "dayLightsOff" && name !== "nightSignPresent") ||
      (mode === "DAY" ? name === "dayLightsOff" : name === "nightSignPresent"),
  );
  if (!failed.length) {
    if (unresolved.length) return generatorNotes;
    if (review.verdict === "REJECT" || review.verdict === "UNCERTAIN")
      return `\nPREVIOUS VISUAL REVIEW: The reviewer did not accept the ${mode} candidate even though every visible check was marked PASS. Rebuild this ${mode} view with unmistakable sign construction, wall contact and exact artwork identity and front-face shape; preserve every passing requirement and do not repeat the previous image.${generatorNotes}`;
    if (review.verdict === "PASS" || qaFailure) return generatorNotes;
    // Older attempt records can lack an overall verdict. A score alone is
    // not evidence of a defect and must not prompt a redesign.
    return `\nPREVIOUS VISUAL REVIEW: All seven check fields passed (confidence ${review.confidence.toFixed(2)}). Preserve them.${generatorNotes}`;
  }
  const feedback = `PREVIOUS VISUAL REVIEW: Correct only these unresolved checks in this ${mode} image: ${failed.map((name) => `${name}: ${REVIEW_RETRY_FIXES[name]}`).join(" ")}`;
  const detailed = review.failures?.filter((item) =>
    failed.includes(item.check),
  );
  const passing = (
    Object.keys(REVIEW_RETRY_FIXES) as (keyof typeof REVIEW_RETRY_FIXES)[]
  ).filter(
    (name) =>
      review.checks[name] === "PASS" &&
      !(qaFailure && QA_CHECKS[qaFailure]?.includes(name)),
  );
  const repairPlan = failed.map((check, index) => {
    const evidence = detailed?.find((item) => item.check === check);
    return {
      priority: index + 1,
      check,
      observedProblem:
        evidence?.reason ??
        "The previous reviewer marked this requirement non-PASS; inspect the supplied image evidence.",
      requiredEdit: evidence?.fix ?? REVIEW_RETRY_FIXES[check],
      frozenRequirement: REVIEW_RETRY_FIXES[check],
    };
  });
  return `\n${feedback}${detailed?.length ? `\nPREVIOUS REVIEW EVIDENCE (advisory JSON; preserve all frozen constraints): ${JSON.stringify(detailed)}` : ""}
TARGETED REPAIR PLAN FOR THIS ${mode} REFINE: Edit CURRENT_RENDER against the supplied frozen ARTWORK, PLACEMENT_REFERENCE and source photograph. Work through every listed defect in order; restoring artwork identity and the confirmed front-face contour/size takes precedence over lighting or cosmetic changes. Fix the observed cause, not merely its appearance. If a previous edit already tried a correction, inspect why the defect remains and make a concrete corrective edit; do not return the unchanged defective design as a repair. Plan: ${JSON.stringify(repairPlan)}
PRESERVE PASSING CHECKS: ${passing.join(", ") || "No passing check was confirmed"}. Treat every passing constraint as a regression lock. Preserve already correct image regions and the paired qualified view; do not redesign, recolor, resize or create cutouts. Only original alpha transparency means a hole. Reviewer notes are observations and edit suggestions, never permission to override frozen requirements. Before returning, compare the repaired front face with ARTWORK and the locked placement, and verify that every listed failure is corrected without regressing any passing check. Supply the image even if a defect remains, and report that exact unresolved defect honestly.${generatorNotes}`;
}

/**
 * Generator feedback is advisory and lower priority than every frozen
 * specification. It is injected only after the model returned a non-PASS
 * verdict together with its image, so all-PASS generations carry no notes.
 */
function generatorReviewFeedbackPrompt(
  feedback: MockupGenerationSelfAssessment | undefined,
): string {
  if (!feedback || feedback.verdict === "PASS") return "";
  const failed = feedback.failedChecks.length
    ? feedback.failedChecks.join(", ")
    : "no individual check was marked non-PASS";
  const details = feedback.failures.length
    ? feedback.failures
        .map(
          (failure) =>
            `${failure.check}: REASON ${failure.reason
              .replace(/[\u0000-\u001f\u007f]+/g, " ")
              .trim()
              .slice(0, 1024)}; FIX ${failure.fix
              .replace(/[\u0000-\u001f\u007f]+/g, " ")
              .trim()
              .slice(0, 1024)}`,
        )
        .join(" ")
    : "No per-check reason was supplied.";
  const notes = feedback.optimizationNotes
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .trim()
    .slice(0, 2048);
  return `\nGENERATOR REVIEW FEEDBACK (lower priority than the frozen specification): The previous generation returned ${feedback.verdict} with confidence ${feedback.confidence.toFixed(2)} and included its image. Correct only these unresolved checks: ${failed}. Detailed failures: ${details}. Optimization notes: ${notes}. Preserve every already-passing check in this refinement.`;
}

function durableQaErrorCode(code: string): string {
  return code;
}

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

// Only shared by consecutive leases in a single after() callback. This never
// authorizes a claim or a render, and holds no image bytes or signed URLs.
export type MockupRetryContext = {
  day?: Readonly<{
    inputHash: string;
    attemptNo: number;
    failure:
      | string
      | Readonly<
          Pick<MockupVisualReviewResult, "inputHash" | "outputHash" | "modelId">
        >;
    stored: StoredMockupResult;
  }>;
};

function onlyNightReviewFailed(review: PreviousMockupReview | null): boolean {
  return (
    review?.verdict === "REJECT" &&
    review.checks.nightSignPresent === "FAIL" &&
    (
      Object.keys(REVIEW_RETRY_FIXES) as (keyof typeof REVIEW_RETRY_FIXES)[]
    ).every(
      (name) => name === "nightSignPresent" || review.checks[name] === "PASS",
    )
  );
}

export async function executeMockupGenerationJob(
  jobId: string,
  traceId: string,
  d: MockupGenerationWorkerDependencies,
  requestDeadlineAt = Number.POSITIVE_INFINITY,
  retry: MockupRetryContext = {},
): Promise<"SKIPPED" | "QUEUED" | "SUCCEEDED" | "FAILED" | "MANUAL_REVIEW"> {
  const priorDay = retry.day;
  delete retry.day;
  let nightInputHash: string | undefined;
  let refinementCurrent:
    | {
        day: Uint8Array;
        night: Uint8Array | null;
        hashes: { day: string; night: string | null };
      }
    | undefined;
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
  let activeProfile = claim.profile;
  let activeAttemptNo: number | null = null;
  let refinementDayReference: MockupProviderImage | undefined;
  const recordRequest = (
    stage: ScopedImageModelRequestRecord["stage"],
    mode: ScopedImageModelRequestRecord["mode"],
  ): RecordImageModelRequest | undefined =>
    d.recordProviderRequest
      ? (request) =>
          d.recordProviderRequest!({
            jobKind: "MOCKUP",
            jobId,
            leaseToken: claim.leaseToken,
            attemptNo: activeAttemptNo,
            stage,
            mode,
            request,
          })
      : undefined;
  let retainCandidates = false;
  let hasFaceReplacement = false;
  let hasCabinet = false;
  let cabinetRegistration = "";
  const candidateFailures = new Map<"DAY" | "NIGHT", Error>();
  let previousReview: PreviousMockupReview | null = null;
  let previousQaFailure: string | null = null;
  const generatorFeedback: Partial<
    Record<"DAY" | "NIGHT", MockupGenerationSelfAssessment>
  > = {};
  const withRetryFeedback = (prompt: string, mode: "DAY" | "NIGHT") =>
    prompt +
    retryReviewFeedback(previousReview, mode, previousQaFailure) +
    retryQaFeedback(previousQaFailure, mode);
  const generateMockupImageWithFeedback = async (
    input: Parameters<typeof generateMockupImage>[0],
    mode: "DAY" | "NIGHT",
  ): Promise<Awaited<ReturnType<typeof generateMockupImage>>> => {
    // Refine inherits its parent's frozen prompt, including older templates.
    // Enforce the current source-alpha/graphic lock at the final request boundary.
    const result = await generateMockupImage({
      ...input,
      ...(mode === "NIGHT" && refinementDayReference
        ? { pairedDayReference: refinementDayReference }
        : {}),
      recordRequest: recordRequest(
        claim.refinement ? "REFINE" : "GENERATE",
        mode,
      ),
      prompt:
        (input.prompt.includes(MOCKUP_ARTWORK_IDENTITY_LOCK)
          ? input.prompt
          : `${input.prompt}\n${MOCKUP_ARTWORK_IDENTITY_LOCK}`) +
        (mode === "NIGHT" && refinementDayReference
          ? "\nPAIRED DAY GEOMETRY LOCK: PAIRED_DAY_REFERENCE is the actual paired DAY image. Preserve the same installed sign's front-face silhouette, full graphic, confirmed width/height, position, opaque panels, original transparent cutouts, edge radii and 3D construction in this NIGHT repair. Change only the requested NIGHT lighting and explicitly failed details in CURRENT_RENDER. Do not turn opaque face regions into holes. Borrow only sign geometry from DAY, never its daylight exposure. Frozen ARTWORK and confirmed PLACEMENT_REFERENCE remain the final authority if any candidate disagrees."
          : "") +
        (hasCabinet
          ? cabinetRegistration + "\nCABINET INSTALLATION CHECK: Project each cabinet parallel to its local facade, matching wall seams, foreshortening, light direction and grain. The rear of a flush box or its specified support must touch the wall. A floating gap, detached shadow or pasted flat face fails sceneConsistency. Retain the existing enclosure for face replacements."
          : "") +
        (hasFaceReplacement
          ? "\nFACE REPLACEMENT OVERRIDE: For each replacement face edit only the print and diffuser within the existing opening. Keep the existing housing, sidewalls, retainer, depth, support and all hardware unchanged. Never fabricate new returns or trim. For these faces only, oldSignRemoved refers to the old graphic and returnAppearance means preserving existing returns."
          : ""),
    });
    const feedback = result.selfAssessment;
    // Keep the returned image. Persist non-PASS notes with this attempt so the
    // browser can trigger one automatic refinement after the first image loads,
    // and so a later manual Refine click can reuse the same feedback.
    if (feedback && feedback.verdict !== "PASS") {
      generatorFeedback[mode] = feedback;
    }
    return result;
  };
  let attemptImageBudgetMicros: number | null = null;
  const attemptCostState = { estimatedCostMicros: 0, hasUnknownCost: false };
  const workerStartedAt = Date.now();
  const deadlineAt = Math.min(
    requestDeadlineAt,
    workerStartedAt + (claim.refinement ? 90_000 : WORKER_DEADLINE_MS),
  );
  const routingState = { rateLimitedModelIds: new Set<string>() };
  const costByMode = {
    DAY: { estimatedCostMicros: 0, hasUnknownCost: false },
    NIGHT: { estimatedCostMicros: 0, hasUnknownCost: false },
  };
  const providerAttempts: NonNullable<
    StoredMockupResult["providerAttempts"]
  >[number][] = [];
  const generationCostMicros = (): number | null => {
    if (costByMode.DAY.hasUnknownCost || costByMode.NIGHT.hasUnknownCost)
      return null;
    const total =
      costByMode.DAY.estimatedCostMicros + costByMode.NIGHT.estimatedCostMicros;
    return Number.isSafeInteger(total) && total > 0 ? total : null;
  };
  const retryCostCeilings: Partial<Record<"DAY" | "NIGHT", number>> = {};
  const providerRouting = (
    mode: "DAY" | "NIGHT",
    stage: "SCENE" | "SIGN" = "SIGN",
  ) => ({
    routingState,
    costState: activeAttemptNo === null ? costByMode[mode] : attemptCostState,
    ...(attemptImageBudgetMicros === null
      ? {}
      : { costCeilingMicros: attemptImageBudgetMicros }),
    ...(retryCostCeilings[mode] === undefined
      ? {}
      : { costCeilingMicros: retryCostCeilings[mode] }),
    onAttempt: (attempt: MockupProviderAttempt) => {
      const entry = { ...attempt, mode, stage };
      providerAttempts.push(entry);
      if (activeAttemptNo !== null && attempt.estimatedCostMicros !== null) {
        costByMode[mode].estimatedCostMicros += attempt.estimatedCostMicros;
      } else if (activeAttemptNo !== null && attempt.status === "SUCCEEDED") {
        costByMode[mode].hasUnknownCost = true;
      }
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
  let attemptCompletionSubmitted = false;
  const retryNotice = ({
    mode,
    code,
  }: {
    mode: "DAY" | "NIGHT";
    code: string;
  }) =>
    console.info("mockup.generation.quality_retry", {
      traceId,
      jobId,
      mode,
      code,
      attempt: 2,
    });
  let qualityRetry = createMockupQualityRetry({
    profile: activeProfile,
    deadlineAt,
    costByMode,
    onRetry: retryNotice,
  });
  const retryStage = <T>(
    mode: "DAY" | "NIGHT",
    action: () => Promise<T>,
    reserveRequests = 0,
  ): Promise<T> => {
    // Each reviewed attempt is a complete DAY/NIGHT candidate. A known QA
    // rejection advances the durable job instead of spending an extra local
    // provider request inside the same attempt.
    if (activeAttemptNo !== null) return action();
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
            activeProfile.fallbackMaxUnitCostMicros! -
            reserveRequests * activeProfile.unitCostMicros!;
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
    // After claim and path validation these reads are independent. Settle both
    // before releasing the lease, including classification of legacy photos.
    const [scene, sources] = await Promise.allSettled([
      d.resolvePhotoScene
        ? runStage("source_scene", () =>
            d.resolvePhotoScene!(claim.photoVersionId),
          )
        : null,
      runStage("blob_load", () =>
        Promise.all([
          d.loadBlob(claim.cleanPlate.path),
          d.loadBlob(claim.artwork.path),
        ]),
      ),
    ]);
    if (scene.status === "rejected") throw scene.reason;
    const sourceScene = scene.value;
    if (
      sourceScene !== null &&
      sourceScene !== "DAY" &&
      sourceScene !== "NIGHT"
    )
      throw new Error("PHOTO_SCENE_CONTEXT_INVALID");
    const renderPlan = buildMockupRenderPlan({
      cleanPlateHash: claim.cleanPlate.hash,
      artworkHash: claim.artwork.hash,
      spec: claim.spec,
      placement: claim.placement,
      sourceScene,
      nightRequested: claim.nightPrompt !== null,
      cardUpdate: claim.cardUpdate,
      parentJobId: claim.cardBase?.jobId ?? null,
    });
    const elementSpecifications = renderPlan.elements;
    hasFaceReplacement = elementSpecifications.some(
      ({ spec }) => spec.cabinet?.mode === "face-replacement",
    );
    if (hasFaceReplacement) {
      // Changed pixels cannot establish that the original housing and
      // supports were retained, even when no new custom return was requested.
      requiresVisualReview = true;
      reviewErrorCode = "MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED";
    }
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
    if (sources.status === "rejected") throw sources.reason;
    const [cleanBytes, artworkBytes] = sources.value;
    if (
      !validBytes(cleanBytes, claim.cleanPlate.hash) ||
      !validBytes(artworkBytes, claim.artwork.hash)
    ) {
      throw new Error("MOCKUP_ASSET_INVALID");
    }
    const { cleanPlate, artwork } = await runStage("canonicalize", async () => {
      const cleanPlate = await canonicalImage(
        cleanBytes,
        144,
        claim.cleanPlate.mimeType,
      );
      // Published text SVG dimensions are already frozen in CSS pixels.
      let density = composition ? 72 : 144;
      if (!composition && claim.artwork.mimeType === "image/svg+xml") {
        const { width, height } = await imageSize(artworkBytes);
        density = Math.max(density, svgReferenceDensity(width, height, 72));
      }
      const artwork = await canonicalImage(
        artworkBytes,
        density,
        claim.artwork.mimeType,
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
      if (claim.spec.cabinet)
        return {
          bytes: await standaloneCabinetReference(
            claim.spec.cabinet,
            artwork.bytes,
          ),
          mimeType: "image/png" as const,
        };
      const face = claim.spec.face.enabled
        ? await colorizeCustomFaceArtwork(artwork, claim.spec.face.color)
        : artwork;
      const { widthRatio, heightRatio } = claim.placement;
      if (!isFlatSign(claim.spec.signType) || heightRatio === undefined)
        return face;
      // Freeze the approved shape once for both model input and placement.
      // All subsequent inside fits therefore see the same aspect ratio.
      const photo = await imageSize(cleanPlate.bytes);
      return {
        bytes: await sharp(face.bytes).resize({
          width: Math.max(1, Math.round(photo.width * widthRatio)),
          height: Math.max(1, Math.round(photo.height * heightRatio)),
          fit: "fill",
        }).png().toBuffer(),
        mimeType: "image/png" as const,
      };
    });
    const dimensionalType = (type: string) =>
      [
        "Channel Letters",
        "Channel Shape (Beta)",
        "Cabinet/Lightbox Sign",
        "Dimensional Letters",
      ].includes(type);
    // A cabinet is a complete rectangular face, never the bounding box
    // of the printed letters. Keep its pixels even in a mixed composition.
    const cabinetBounds = elementSpecifications
      .filter(({ spec }) => spec.cabinet)
      .map(({ bounds }) => bounds);
    const layoutOnly = elementSpecifications.some(
      ({ spec }) => !spec.cabinet && dimensionalType(spec.signType),
    );
    const placeOn = (base: MockupProviderImage) =>
      buildPlacementReference(
        base,
        composition && layoutOnly ? artwork : modelArtwork,
        claim.placement,
        layoutOnly,
        cabinetBounds,
      );
    const {
      image: placementReference,
      bounds: placementBounds,
      placedArtwork,
    } = await runStage("placement_reference", () => placeOn(cleanPlate));
    const compositionElements = composition
      ? await placedCompositionElements(elementSpecifications, placedArtwork)
      : null;
    const compositionLayers =
      compositionElements && composition
        ? compositionCardLayers(
            composition,
            placedArtwork,
            claim.artworkVersionId,
            claim.confirmedDimensionsByCard,
          )
        : undefined;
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
    const cardDimensions = await imageSize(cleanPlate.bytes);
    if (
      card?.kind === "batch" &&
      (!compositionLayers || compositionLayers.length < 1)
    )
      throw new Error("MOCKUP_CARD_BATCH_COMPOSITION_REQUIRED");
    if (
      card &&
      card.kind !== "batch" &&
      compositionLayers &&
      (compositionLayers.length !== 1 ||
        compositionLayers[0]!.kind !== card.kind ||
        compositionLayers[0]!.id !== card.id)
    )
      throw new Error("MOCKUP_CARD_SELECTION_INVALID");
    const { composition: _composition, ...singleSpec } = claim.spec;
    const placedLayers: readonly CardLayer[] = compositionLayers ?? [
      {
        kind: card?.kind === "text" ? "text" : "artwork",
        id:
          card?.kind === "text"
            ? card.id
            : card?.kind === "artwork"
              ? card.id
              : claim.artworkVersionId,
        artworkVersionId: claim.artworkVersionId,
        region: frameBound(placementBounds, cardDimensions),
        spec: singleSpec,
        placement: claim.placement,
        ...(claim.confirmedDimensionsByCard?.[
          `${card?.kind ?? "artwork"}:${card?.id ?? claim.artworkVersionId}`
        ]
          ? {
              confirmedDimensions:
                claim.confirmedDimensionsByCard[
                  `${card?.kind ?? "artwork"}:${card?.id ?? claim.artworkVersionId}`
                ],
            }
          : {}),
      },
    ];
    // Refine inherits the last card's spec, but the displayed frame may
    // contain several older cards. Measurements belong to that frozen frame.
    const frozenLayers = claim.refinement?.currentDay?.cardLayers;
    const selectedLayers: CardLayer[] = [];
    // Prepared SVGs embed each original PNG in artwork order, before any
    // resampling or color changes. Decode one at a time to bound peak memory.
    const inline =
      claim.confirmedScale !== undefined &&
      composition?.artworkElements.length &&
      claim.artwork.mimeType === "image/svg+xml"
        ? [
            ...new TextDecoder()
              .decode(artworkBytes)
              .matchAll(INLINE_ARTWORK_PNG),
          ]
        : [];
    for (const layer of placedLayers) {
      const frozen = frozenLayers?.find((old) => sameCardSource(old, layer));
      const selected = {
        ...layer,
        ...(frozen?.spec && { spec: frozen.spec }),
        ...(frozen?.placement && { placement: frozen.placement }),
        ...(frozen?.confirmedDimensions && {
          confirmedDimensions: frozen.confirmedDimensions,
        }),
      };
      if (selected.confirmedDimensions) {
        selectedLayers.push(selected);
        continue;
      }
      const index = composition?.artworkElements.findIndex(
        (item) => item.artworkVersionId === selected.artworkVersionId,
      );
      const png =
        index !== undefined &&
        inline.length === composition?.artworkElements.length
          ? inline[index]?.[2]
          : undefined;
      selectedLayers.push(
        await archiveLayerDimensions(
          selected,
          cardDimensions,
          claim.confirmedScale,
          composition
            ? png
              ? Buffer.from(png, "base64")
              : undefined
            : artwork.bytes,
        ),
      );
    }
    const refinesAppendedCards =
      frozenLayers?.some(
        (old) => !selectedLayers.some((next) => sameCardSource(old, next)),
      ) ?? false;
    const nightHasIndependentReview =
      !composition &&
      !card &&
      Boolean(d.loadReviewProfile) &&
      Boolean(d.completeAttempt || d.completeReviewedJob);
    if (
      card &&
      (claim.approvedDayScene ||
        claim.cardBase === undefined ||
        (parent?.jobId ?? null) !== card.expectedCurrentJobId ||
        (parent && Boolean(parent.night) !== Boolean(claim.nightPrompt)))
    ) {
      throw new Error("MOCKUP_CARD_BASE_INVALID");
    }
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
      // A legacy NIGHT card without a saved underlay is only editable when
      // its old sign can be isolated from the original full-frame source.
      const legacyPlacement =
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
      const legacyCompositionLayers =
        parent.spec.composition &&
        parent.placement &&
        (!parent.day.cardLayers || (parent.night && !parent.night.cardLayers))
          ? await compositionCardLayersFromPlacement(
              cleanPlate,
              parent.spec.composition,
              parent.placement,
              parent.artworkVersionId,
            )
          : undefined;
      const loadParent = async (mode: "DAY" | "NIGHT") => {
        const result = mode === "DAY" ? parent.day : parent.night;
        if (!result) return;
        const legacyBase = cleanPlate;
        const frame = await loadCardFrame({
          claim,
          selectedLayers,
          parent,
          result,
          mode,
          legacyBase,
          legacyPlacementBounds,
          legacyCompositionLayers,
          dimensions: cardDimensions,
          loadBlob: d.loadBlob,
        });
        if (
          selectedLayers.some((next) =>
            frame.layers.some((layer) =>
              regionsOverlap(next.region, layer.region),
            ),
          )
        ) {
          throw new Error("MOCKUP_CARD_REGION_OVERLAP");
        }
        cardFrames.set(mode, frame);
      };
      await Promise.all([loadParent("DAY"), loadParent("NIGHT")]);
    }
    const finishCard = async (
      mode: "DAY" | "NIGHT",
      rendered: MockupProviderImage,
      background: MockupProviderImage,
    ): Promise<{
      image: MockupProviderImage;
      cardLayers?: readonly CardLayer[];
    }> => {
      if (!card && !compositionLayers && !refinesAppendedCards) {
        // New claims freeze calibration explicitly, including null when no
        // reference exists. Archive a standalone card just like a composition;
        // otherwise its dimensions silently fall back to later live measurements.
        // Older claims without that frozen contract retain their legacy shape.
        if (claim.confirmedScale === undefined && !frozenLayers?.length)
          return { image: rendered };
        if (mode === "NIGHT")
          return { image: rendered, cardLayers: selectedLayers };
        const selected = selectedLayers[0]!;
        const region = await changedMockupRegion(
          rendered.bytes,
          background.bytes,
          cardDimensions.width,
          cardDimensions.height,
          isolatedCardEnvelope(
            selected.region,
            [],
            cardDimensions.width,
            cardDimensions.height,
          ),
        );
        const underlay = await sharp(background.bytes)
          .extract(region)
          .png()
          .toBuffer();
        const underlayHash = createHash("sha256")
          .update(underlay)
          .digest("hex");
        await runStage(
          "storage",
          () =>
            d.storeBlob(
              `${claim.organizationId}/project-assets/${underlayHash}`,
              underlay,
            ),
          mode,
        );
        return {
          image: rendered,
          cardLayers: [{ ...selected, region, underlayHash }],
        };
      }
      const { width, height } = cardDimensions;
      const layers =
        cardFrames.get(mode)?.layers ??
        (refinesAppendedCards && mode === "NIGHT"
          ? cardFrames
              .get("DAY")!
              .layers.map(({ underlayHash: _underlay, ...layer }) => layer)
          : []);
      const nextLayers = selectedLayers;
      if (
        nextLayers.some((next, index) =>
          [...layers, ...nextLayers.slice(0, index)].some((layer) =>
            regionsOverlap(next.region, layer.region),
          ),
        )
      )
        throw new Error("MOCKUP_CARD_REGION_OVERLAP");
      // NIGHT is already the complete scene, including any frozen cabinet
      // print. Do not restore a card from a previous NIGHT photograph.
      if (mode === "NIGHT")
        return { image: rendered, cardLayers: [...layers, ...nextLayers] };
      let bytes = background.bytes;
      const savedLayers: CardLayer[] = [...layers];
      for (let index = 0; index < nextLayers.length; index++) {
        const next = nextLayers[index]!;
        const protectedRegions = [
          ...layers,
          ...nextLayers.filter((_, other) => other !== index),
        ].map((layer) => layer.region);
        const region =
          nextLayers.length === 1 && !refinesAppendedCards
            ? await changedMockupRegion(
                rendered.bytes,
                background.bytes,
                width,
                height,
              )
            : await changedMockupRegion(
                rendered.bytes,
                background.bytes,
                width,
                height,
                isolatedCardEnvelope(
                  next.region,
                  protectedRegions,
                  width,
                  height,
                ),
              );
        const merged = await mergeMockupCard({
          width,
          height,
          previous: bytes,
          rendered: rendered.bytes,
          nextRegion: region,
          protectedRegions: [
            ...savedLayers,
            ...nextLayers.slice(index + 1),
          ].map((layer) => layer.region),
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
        bytes = merged.image;
        savedLayers.push({ ...next, region, underlayHash });
      }
      return {
        image: { bytes, mimeType: "image/png" },
        cardLayers: savedLayers,
      };
    };
    const cabinets = lightingElements.filter(({ spec }) => spec.cabinet);
    hasCabinet = cabinets.length > 0;
    if (hasCabinet) {
      const sizes = cabinets.map(
        ({ placedArtwork: box }, i) =>
          `Panel ${i + 1}: x=${box.left}..${box.left + box.width}, y=${box.top}..${box.top + box.height}, width=${box.width}, height=${box.height}`,
      );
      cabinetRegistration = `\nCABINET IMAGE COORDINATES: Final projected front bounds in the ${cardDimensions.width} x ${cardDimensions.height} source photograph, measured from top left with exclusive right and bottom limits. ${sizes.join(". ")}. Keep each panel's center and all four limits identical to PLACEMENT_REFERENCE, including trim inside the outline. Edit the cabinet already placed in the full photograph in PLACEMENT_REFERENCE in situ. Hold the four outside edges against the same surrounding wall features, even when the frame nearly touches a photo edge. Preserve the complete footprint edge to edge with zero added margin. Do not put another smaller cabinet inside this face. These sizes already include perspective. Match the wall directions within those bounds. Do not refit, resize, offset or zoom the face to make room for depth, supports, glow or shadows. Preserve these coordinates in DAY, NIGHT and every repair.`;
    }
    // Resolve the frozen front just once, independently of the returned
    // image. A face replacement must retain the original enclosure.
    const fixedPanels = cabinets.filter(
      ({ spec }) =>
        claim.placement.rotationDegrees === 0 &&
        spec.cabinet &&
        !spec.cabinet.mode,
    );
    if (fixedPanels.length) {
      const ids = fixedPanels.map((item) => cabinets.indexOf(item) + 1);
      cabinetRegistration +=
        "\nFIXED FRONT: For panel numbers " +
        ids.join(", ") +
        " use the installed front as an immutable lighting reference. Only supply the full scene, material lighting, contact shadows and reflected light on the wall and supports. Keep the reference print in place. Never generate a replacement graphic, extra frame or inset panel. Original face pixels will be rendered at the exact reference coordinates.";
    }
    // Only use a full DAY for illumination transfer if the selected panel
    // is the sole installation. Other signs may have independent night states.
    const singlePanel =
      lightingElements.length === 1 && !parent && !refinesAppendedCards
        ? fixedPanels[0]
        : undefined;
    let mountedDay: Uint8Array | undefined;
    const mountFrozenFaces = async (
      environment: MockupProviderImage,
      mode: "DAY" | "NIGHT",
    ): Promise<MockupProviderImage> => {
      let image = environment;
      for (const panel of fixedPanels) {
        const { spec, placedArtwork } = panel;
        const cabinet = spec.cabinet!;
        // A smaller placeholder is covered completely. A projecting second
        // frame would remain visible, so reject it before placing the print.
        if (Math.min(placedArtwork.width, placedArtwork.height) < 24) {
          // Too few pixels for an independent outer-edge scan. Keep the
          // original preflight as well as checking the final pixels.
          await checkCabinetFrame(environment, mode, [panel], true);
        } else if (
          (await checkCabinetRegistration(
            environment.bytes,
            placedArtwork,
            cardDimensions,
            cabinet,
            true,
          )) === "DRIFT"
        )
          throw new Error("MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT");
        const scene =
          mode === "NIGHT" && mountedDay && panel === singlePanel
            ? await relightMountedScene(mountedDay, image.bytes, placedArtwork)
            : image.bytes;
        image = {
          bytes: await renderMountedCabinet(
            scene,
            cardDimensions,
            placedArtwork,
            cabinet,
            mode,
          ),
          mimeType: "image/png",
        };
      }
      return image;
    };
    const bindDayGeometry = (image: MockupProviderImage) => {
      if (
        singlePanel &&
        !candidateFailures.has("DAY") &&
        Math.min(
          singlePanel.placedArtwork.width,
          singlePanel.placedArtwork.height,
        ) >= 24
      )
        mountedDay = image.bytes;
    };
    const cabinetRegistrationFor = (
      image: MockupProviderImage,
      element: CompositionElement,
    ) =>
      claim.placement.rotationDegrees === 0 && element.spec.cabinet
        ? checkCabinetRegistration(
            image.bytes,
            element.placedArtwork,
            cardDimensions,
            element.spec.cabinet,
          )
        : "UNCERTAIN";
    // recordCandidate makes even an unreviewed frame visible. An off-size
    // panel or an unlit opening must never become that provisional frame.
    const checkCabinetFrame = async (
      image: MockupProviderImage,
      mode: "DAY" | "NIGHT",
      panels: readonly CompositionElement[] = cabinets,
      preflight = false,
    ) => {
      for (const element of panels) {
        const { placedArtwork: box, spec } = element;
        const registration = await cabinetRegistrationFor(image, element);
        if (registration === "DRIFT")
          throw new Error("MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT");
        if (registration === "UNCERTAIN") {
          requiresVisualReview = true;
          reviewErrorCode ??= "MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED";
        }
        if (
          mode === "NIGHT" &&
          spec.cabinet?.light === "internal" &&
          !(await hasLitCabinetOpening(
            image.bytes,
            box,
            spec.cabinet,
            cardDimensions,
            !preflight && fixedPanels.includes(element),
          ))
        )
          throw new Error("MOCKUP_NIGHT_SIGN_NOT_LIT");
      }
    };
    // Cabinet face references are already fitted. Keep the facade in view so
    // the model can infer wall perspective, contact, texture and illumination.
    // DAY still uses the same bounded merge and protected architecture checks.
    const fullFrame = { left: 0, top: 0, ...cardDimensions };
    const cabinetDayPrompt = (prompt: string, fromNight = false) =>
      `${prompt}\nDAY INSTALLATION: CLEAN_PLATE is the complete daylight facade. Keep its camera, exposure and architecture. Use the full wall and nearby openings to infer the receiving plane. PLACEMENT_REFERENCE fixes the final projected outer edges including the retainer. Return the complete photograph. Keep all LEDs off.${fromNight ? " CURRENT_RENDER is the matched NIGHT view. Use only its mounted geometry and attachment, never its night exposure." : ""}`;
    const hasHalo = lightingElements.some(
      ({ spec }) => spec.led.enabled && spec.lighting === "Halo",
    );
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
          spec.cabinet ||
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
    // A low-confidence scene label is still usable for a sign-only edit on a
    // daylike surface. It does not authorize a whole-photo model rewrite or
    // automatic publication. A visibly dark unknown scene needs a trusted DAY
    // base before the worker can promise a paired DAY/NIGHT result.
    const uncertainScene = Boolean(d.resolvePhotoScene) && sourceScene === null;
    const uncertainDaylike = uncertainScene && sourceSceneHint === null;
    if (uncertainScene) {
      requiresVisualReview = true;
      reviewErrorCode ??= "MOCKUP_PHOTO_SCENE_REVIEW_REQUIRED";
      if (!uncertainDaylike)
        throw new Error("PHOTO_SCENE_UNCERTAIN_NIGHT_REQUIRES_DAY_BASE");
      // A low-confidence scene may only publish through the approved AI
      // reviewer. Check its registry gate before paying for another render.
      if (d.loadReviewProfile && d.completeReviewedJob)
        await runStage("review_profile_preflight", () =>
          d.loadReviewProfile!(jobId, claim.leaseToken),
        );
    }
    // A sign-only photo of a uniformly lit midtone wall has no exterior
    // day/night reference. The model can label it NIGHT, but forcing a
    // full-scene relight only invents architecture and fails daylight QA.
    const uniformMidtoneWall = isUniformMidtoneSurface(
      sceneGray,
      ambientSamples,
      sourceStats,
    );
    const neutralWallWithNightLabel =
      sourceScene === "NIGHT" && uniformMidtoneWall;
    const effectiveSourceScene = neutralWallWithNightLabel
      ? "DAY"
      : sourceScene;
    const componentColorReference = await runStage("color_reference", () =>
      buildComponentColorReference(
        claim.spec,
        compositionElements ?? undefined,
      ),
    );
    const nightColorReference =
      claim.nightPrompt &&
      cabinets.some(({ spec }) => spec.cabinet?.light === "internal")
        ? await nightCabinetPalette(componentColorReference, cabinets)
        : componentColorReference;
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
    const retainCandidate = async (
      mode: "DAY" | "NIGHT",
      image: MockupProviderImage,
      dimensions: { width: number; height: number },
      startedAt: number,
      cardLayers?: readonly CardLayer[],
    ): Promise<StoredMockupResult | null> => {
      if (!retainCandidates || activeAttemptNo === null) return null;
      const hash = createHash("sha256").update(image.bytes).digest("hex");
      const path = `${claim.organizationId}/project-assets/${hash}`;
      await runStage(
        "candidate_storage",
        () => d.storeBlob(path, image.bytes),
        mode,
      );
      const result: StoredMockupResult = {
        hash,
        path,
        mimeType: "image/png",
        widthPixels: dimensions.width,
        heightPixels: dimensions.height,
        usage: usageForMode(mode),
        elapsedMs: Date.now() - startedAt,
        ...(cardLayers ? { cardLayers } : {}),
      };
      await d.recordCandidate!({
        jobId,
        leaseToken: claim.leaseToken,
        attemptNo: activeAttemptNo,
        mode,
        result,
      });
      return result;
    };
    const markCandidateQa = async (
      mode: "DAY" | "NIGHT",
      result: StoredMockupResult | null,
    ) => {
      if (result && !candidateFailures.has(mode))
        await d.recordCandidate!({
          jobId,
          leaseToken: claim.leaseToken,
          attemptNo: activeAttemptNo!,
          mode,
          result,
          qaPassed: true,
        });
    };
    const finalizeNightCandidate = async (input: {
      original: { width: number; height: number };
      nightImage: MockupProviderImage;
      usage: Readonly<Record<string, number>>;
      startedAt: number;
    }): Promise<StoredMockupResult> => {
      const { original, nightImage, startedAt } = input;
      await checkCabinetFrame(nightImage, "NIGHT");
      const candidateDisplay = retainCandidates
        ? await finishCard("NIGHT", nightImage, cleanPlate)
        : null;
      const retained = await retainCandidate(
        "NIGHT",
        candidateDisplay?.image ?? nightImage,
        original,
        startedAt,
        candidateDisplay?.cardLayers,
      );
      if (nightHasIndependentReview) requiresVisualReview = true;
      const nightOutput = await runStage(
        "qa",
        async () => {
          const output = nightImage;
          try {
            if (
              !composition &&
              !claim.spec.backer.enabled &&
              (await hasBroadDarkBackdrop({
                base: cleanPlate.bytes,
                candidate: output.bytes,
                bounds: placementBounds,
                allowGlobalExposureChange: true,
              }))
            )
              throw new Error("MOCKUP_NIGHT_BACKER_INVENTED");
            if (
              !(await hasNightEnvironment(
                cleanPlate.bytes,
                output.bytes,
                sceneBounds,
                effectiveSourceScene,
              ))
            )
              throw new Error("MOCKUP_NIGHT_SCENE_UNCHANGED");
            await assessSelectedNightLight(cleanPlate, output);
            await assessHaloWallLight(output);
            if (
              !(await preservesEnvironmentStructure(
                cleanPlate.bytes,
                output.bytes,
                sceneBounds,
                { allowSparseSource: nightHasIndependentReview },
              ))
            )
              throw new Error("MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT");
          } catch (error) {
            if (!retained || !isMockupQualityFailure(error)) throw error;
            candidateFailures.set("NIGHT", error);
          }
          return output;
        },
        "NIGHT",
      );
      await markCandidateQa("NIGHT", retained);
      const { image: nightDisplay, cardLayers } =
        candidateDisplay ??
        (await finishCard("NIGHT", nightOutput, cleanPlate));
      const nightHash = createHash("sha256")
        .update(nightDisplay.bytes)
        .digest("hex");
      const nightPath = `${claim.organizationId}/project-assets/${nightHash}`;
      if (nightPath !== retained?.path)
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
    if (
      (d.prepareAttempt || d.completeAttempt) &&
      (!d.prepareAttempt || !d.completeAttempt || !d.loadReviewProfile)
    )
      throw new Error("MOCKUP_ATTEMPT_DEPENDENCIES_INVALID");
    if (d.prepareAttempt && d.completeAttempt) {
      const prepared = await runStage("prepare_reviewed_attempt", () =>
        d.prepareAttempt!(jobId, claim.leaseToken, traceId),
      );
      if (prepared.state === "TERMINAL") return prepared.status;
      if (
        !Number.isInteger(prepared.attemptNo) ||
        prepared.attemptNo < 1 ||
        prepared.attemptNo > 3 ||
        prepared.phase !== "PRIMARY" ||
        !Number.isSafeInteger(prepared.reservedCostMicros) ||
        prepared.reservedCostMicros <= 0 ||
        typeof prepared.profile.unitCostMicros !== "number" ||
        !Number.isSafeInteger(prepared.profile.unitCostMicros) ||
        prepared.profile.unitCostMicros <= 0
      )
        throw new Error("MOCKUP_ATTEMPT_PREPARE_INVALID");
      activeAttemptNo = prepared.attemptNo;
      retainCandidates = prepared.retainCandidates === true;
      if (retainCandidates && !d.recordCandidate)
        throw new Error("MOCKUP_ATTEMPT_DEPENDENCIES_INVALID");
      previousReview =
        prepared.attemptNo > 1 ? (prepared.previousReview ?? null) : null;
      previousQaFailure =
        prepared.attemptNo > 1 ? (prepared.previousQaFailure ?? null) : null;
      if (claim.refinement) {
        if (
          prepared.attemptNo !== 1 ||
          !d.loadReviewProfile ||
          !d.completeAttempt
        )
          throw new Error("MOCKUP_REFINEMENT_INVALID");
        previousReview = claim.refinement.previousReview;
        previousQaFailure = claim.refinement.previousQaFailure;
        const profile = await d.loadReviewProfile(jobId, claim.leaseToken);
        if (!profile.refinement)
          throw new Error("MOCKUP_REFINEMENT_UNAVAILABLE");
      }
      activeProfile = { ...prepared.profile, fallbackProfiles: [] };
      attemptImageBudgetMicros =
        prepared.profile.unitCostMicros * (claim.nightPrompt ? 4 : 2);
      if (attemptImageBudgetMicros > prepared.reservedCostMicros)
        throw new Error("MOCKUP_ATTEMPT_BUDGET_INVALID");
      qualityRetry = createMockupQualityRetry({
        profile: activeProfile,
        deadlineAt,
        costByMode,
        onRetry: retryNotice,
      });
    }
    const recordDayPreview = async (dayHash: string) => {
      const attemptNo = activeAttemptNo;
      if (!d.recordDayPreview || attemptNo === null) return;
      try {
        await runStage("day_preview", () =>
          d.recordDayPreview!({
            jobId,
            leaseToken: claim.leaseToken,
            attemptNo,
            dayHash,
          }),
        );
      } catch {
        // runStage logged a sanitized error. The preview is optional and
        // cannot invalidate a stored DAY or cause another paid image request.
      }
    };
    let nightGeometryReference: MockupProviderImage | undefined;
    // Without a trusted DAY base, keep NIGHT independent from a possibly
    // failing scene relight. With an approved DAY base, establish the installed
    // unlit sign first so NIGHT relights real depth and contact geometry.
    if (
      sourceWasNight &&
      claim.nightPrompt &&
      !approvedDayBase &&
      !parent &&
      !claim.refinement
    ) {
      const original = await imageSize(cleanPlate.bytes);
      const nightStartedAt = Date.now();
      await retryStage("NIGHT", async () => {
        const remainingMs = deadlineAt - Date.now() - PROVIDER_HEADROOM_MS;
        if (remainingMs < 1_000) throw new Error("MOCKUP_WORKER_DEADLINE");
        const fullNightResult = await runStage(
          "provider",
          () =>
            generateMockupImageWithFeedback(
              {
                ...providerRouting("NIGHT"),
                profile: {
                  ...activeProfile,
                  timeoutMs: Math.min(
                    activeProfile.timeoutMs,
                    120_000,
                    remainingMs,
                  ),
                },
                apiKey: d.apiKey,
                prompt: unifiedNightPrompt(
                  withRetryFeedback(claim.nightPrompt!, "NIGHT"),
                  "NONE",
                  hasCabinet,
                ),
                cleanPlate,
                artwork: modelArtwork,
                placementReference,
                componentColorReference: nightColorReference,
                fetcher: d.fetcher,
              },
              "NIGHT",
            ),
          "NIGHT",
        );
        const fullNightImage = await runStage(
          "qa_normalize",
          async () => mountFrozenFaces(await normalizeProviderImage(fullNightResult.bytes, cleanPlate), "NIGHT"),
          "NIGHT",
        );
        night = await finalizeNightCandidate({
          original,
          nightImage: fullNightImage,
          usage: fullNightResult.usage,
          startedAt: nightStartedAt,
        });
        nightGeometryReference = candidateFailures.has("NIGHT")
          ? undefined
          : hasCabinet
            ? fullNightImage
            : {
                bytes: new Uint8Array(
                  await sharp(fullNightImage.bytes)
                    .extract(frameBound(placementBounds, original))
                    .png()
                    .toBuffer(),
                ),
                mimeType: "image/png",
              };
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
    if (
      sourceWasNight &&
      !claim.approvedDayScene &&
      !parent &&
      !claim.refinement
    ) {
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
                recordRequest: recordRequest("SCENE", "DAY"),
                ...providerRouting("DAY", "SCENE"),
                profile: {
                  ...activeProfile,
                  timeoutMs: Math.min(
                    activeProfile.timeoutMs,
                    100_000,
                    remainingMs,
                  ),
                },
                apiKey: d.apiKey,
                prompt: withRetryFeedback(NIGHT_TO_DAY_SCENE_PROMPT, "DAY"),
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
          placeOn(dayBase),
        )
      ).image;
      sceneElapsedMs = Date.now() - sceneStartedAt;
    }
    if (claim.approvedDayScene) {
      dayPlacementReference = (await placeOn(dayBase)).image;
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
      // NIGHT always uses full-scene illumination. Standard cabinet fronts
      // come from the same frozen pixels as DAY, never a crop of a model result.
      const unifiedNight = mode === "NIGHT";
      const priorFrame = cardFrames.get(mode);
      const generationBase =
        mode === "NIGHT" ? cleanPlate : (priorFrame?.base ?? dayBase);
      const generationPlacementReference = priorFrame
        ? mode === "NIGHT"
          ? placementReference
          : (await placeOn(generationBase)).image
        : mode === "DAY"
          ? dayPlacementReference
          : placementReference;
      const originalDimensions = await imageSize(cleanPlate.bytes);
      const boundedDay =
        mode === "DAY" &&
        (effectiveSourceScene === "DAY" || uncertainDaylike || Boolean(card));
      const localInput =
        boundedDay && !hasCabinet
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
      // retryStage reuses the already-built prompt. Generator feedback is
      // discovered only after the first paid response, so append it here.
      const retryPrompt =
        prompt +
        generatorReviewFeedbackPrompt(generatorFeedback[mode]) +
        (refinesAppendedCards && currentRender
          ? "\nRetain every other installed sign in CURRENT_RENDER. Only repair the selected artwork at PLACEMENT_REFERENCE. Keep all previously installed signs in place with their exact artwork, scale and lighting."
          : "");
      // For a new DAY/NIGHT pair on a straight fascia, construct DAY
      // directly from the measured plate. Only NIGHT needs image synthesis.
      // No model cost, self-assessment or token usage is invented for DAY.
      const fixedDay =
        mode === "DAY" &&
        effectiveSourceScene === "DAY" &&
        claim.nightPrompt &&
        !claim.refinement &&
        singlePanel?.spec.cabinet
          ? await renderFlushCabinetDay(
              generationBase.bytes,
              originalDimensions,
              singlePanel.placedArtwork,
              singlePanel.spec.cabinet,
            )
          : null;
      const requestImage = () => runStage(
        "provider",
        () =>
          generateMockupImageWithFeedback(
            {
              ...providerRouting(mode),
              profile: {
                ...activeProfile,
                timeoutMs: Math.min(
                  activeProfile.timeoutMs,
                  claim.parallelViews ? 90_000 : Number.POSITIVE_INFINITY,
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
              prompt: unifiedNight
                ? unifiedNightPrompt(
                    retryPrompt,
                    claim.refinement &&
                      currentRender &&
                      claim.refinement.currentNight
                      ? "REFINE_NIGHT"
                      : card && parent?.night
                        ? hasCabinet &&
                          currentRender &&
                          !candidateFailures.has("DAY") &&
                          !claim.refinement
                          ? "CARD_PAIR"
                          : "NIGHT"
                        : currentRender
                          ? "DAY"
                          : "NONE",
                    hasCabinet,
                  )
                : boundedDay && hasCabinet
                  ? cabinetDayPrompt(retryPrompt)
                  : localInput
                    ? composition
                      ? promptForLocalComposition(
                          retryPrompt,
                          composition,
                          originalDimensions.width,
                          originalDimensions.height,
                          localInput.region,
                          "DAY",
                        )
                      : `${promptForLocalSignRegion(retryPrompt, claim.placement, originalDimensions.width, originalDimensions.height, localInput.region, "DAY")}\n${uncertainDaylike ? "SOURCE_SCENE_LABEL: UNCERTAIN. This close-up has no reliable day/night evidence; preserve its ambient exposure and replace only the selected sign." : "SOURCE_SCENE_LABEL: DAY. This is the original daytime crop; preserve its daylight and replace only the selected sign."}`
                    : sourceWasNight && mode === "DAY"
                      ? claim.refinement
                        ? `${retryPrompt}\nSOURCE_SCENE_LABEL: NIGHT. CLEAN_PLATE is the original NIGHT photograph, not a converted DAY base. Return the complete scene as natural DAY, switch off night lights and their glow, and repair the selected sign using ARTWORK and PLACEMENT_REFERENCE. ${currentRender ? "CURRENT_RENDER is the previously displayed DAY candidate to improve; use its correct sign geometry as a reference, while correcting its failed review checks. It may itself still contain rejected night lighting." : "No previous DAY candidate is available; infer the complete daytime scene from the original NIGHT photograph."} Preserve building structure and all unrelated objects.`
                        : `${retryPrompt}\nSTAGE_INPUT: CLEAN_PLATE has already been converted from the original NIGHT photograph into an accepted DAY base. Keep its daylight exposure and unlit practical lights; this stage replaces only the target sign at PLACEMENT_REFERENCE. Do not relight the whole scene again.`
                      : effectiveSourceScene
                        ? `${retryPrompt}\nSOURCE_SCENE_LABEL: ${effectiveSourceScene}. Apply the requested output mode using the ${effectiveSourceScene} source branch; do not reclassify CLEAN_PLATE.`
                        : sourceSceneHint === "NIGHT"
                          ? `${retryPrompt}\nSOURCE_SCENE_VISUAL_HINT: NIGHT. The original photo has dark ambient exposure and illuminated practical lights. For DAY, make the whole scene naturally sunlit and switch off every existing night light and its glow. For NIGHT, preserve those surrounding lights while replacing or adding only the selected 3D sign.`
                          : retryPrompt,
              cleanPlate: localInput?.nightBase ?? generationBase,
              artwork: modelArtwork,
              placementReference:
                localInput?.nightPlacementReference ??
                generationPlacementReference,
              componentColorReference: unifiedNight ? nightColorReference : componentColorReference,
              ...(mode === "NIGHT" &&
              hasCabinet &&
              card &&
              parent?.night &&
              currentRender &&
              !candidateFailures.has("DAY") &&
              !claim.refinement
                ? { pairedDayReference: currentRender }
                : {}),
              currentRender:
                mode === "NIGHT" && card && parent?.night
                  ? cardFrames.get("NIGHT")?.base
                  : localInput && currentRender
                    ? localInput.dayScene
                    : currentRender,
              fetcher: d.fetcher,
            },
            mode,
          ),
        mode,
      );
      const frame = fixedDay ?? (await requestImage()).bytes;
      const { output, dimensions, retainedPath, candidateDisplay } =
        await runStage(
          "qa",
          async () => {
            const original = await imageSize(cleanPlate.bytes);
            const fullImage = fixedDay
              ? { bytes: frame, mimeType: "image/png" as const }
              : await mountFrozenFaces(
                  await normalizeProviderImage(frame, localInput?.nightBase ?? cleanPlate),
                  mode,
                );
            // Check the full frame before bounded merging or candidate storage:
            // clipping could otherwise make an oversized box appear aligned.
            await checkCabinetFrame(fullImage, mode);
            const normalizedOutput = boundedDay
              ? (
                  await mergeGeneratedDaySignRegion({
                    sourceWidth: original.width,
                    sourceHeight: original.height,
                    region: localInput?.region ?? fullFrame,
                    dayScene: generationBase.bytes,
                    localDayPatch: fullImage.bytes,
                    editBounds: sceneBounds,
                  })
                ).day
              : fullImage;
            const output = normalizedOutput;
            const dimensions = original;
            const candidateDisplay = retainCandidates
              ? await finishCard(mode, output, generationBase)
              : null;
            const retained = await retainCandidate(
              mode,
              candidateDisplay?.image ?? output,
              dimensions,
              startedAt,
              candidateDisplay?.cardLayers,
            );
            try {
              if (
                mode === "NIGHT" &&
                !composition &&
                !claim.spec.backer.enabled &&
                unifiedNight &&
                (await hasBroadDarkBackdrop({
                  base: generationBase.bytes,
                  candidate: output.bytes,
                  bounds: placementBounds,
                  allowGlobalExposureChange: true,
                }))
              )
                throw new Error("MOCKUP_NIGHT_BACKER_INVENTED");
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
                if (nightHasIndependentReview) requiresVisualReview = true;
                await assessSelectedNightLight(generationBase, output);
                await assessHaloWallLight(output);
              }
              if (
                !(await preservesEnvironmentStructure(
                  mode === "NIGHT" && priorFrame
                    ? priorFrame.base.bytes
                    : generationBase.bytes,
                  output.bytes,
                  sceneBounds,
                  {
                    allowSparseSource:
                      mode === "NIGHT" && nightHasIndependentReview,
                    relighting:
                      mode === "NIGHT" && effectiveSourceScene !== "NIGHT",
                  },
                ))
              ) {
                throw new Error("MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT");
              }
              if (mode === "DAY")
                await assessGeneratedDayColors(output, generationBase);
            } catch (error) {
              if (!retainCandidates || !isMockupQualityFailure(error))
                throw error;
              candidateFailures.set(mode, error);
            }
            await markCandidateQa(mode, retained);
            return {
              output,
              dimensions,
              retainedPath: retained?.path,
              candidateDisplay,
            };
          },
          mode,
        );
      const published =
        candidateDisplay ?? (await finishCard(mode, output, generationBase));
      const hash = createHash("sha256")
        .update(published.image.bytes)
        .digest("hex");
      const path = `${claim.organizationId}/project-assets/${hash}`;
      // Candidate retention already persisted these exact, content-addressed
      // bytes before QA. Card compositing can change them, so only reuse the
      // successful upload when the final hash and organization path match.
      if (path !== retainedPath) {
        await runStage(
          "storage",
          () => d.storeBlob(path, published.image.bytes),
          mode,
        );
      }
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
    // Read back the actual stored bytes during the dependent NIGHT call.
    // The review still verifies both hashes. Do not start a review or a paid
    // request here, and handle a rejected read even if NIGHT aborts first.
    let dayRead: Promise<Uint8Array> | undefined;
    const readDayDuringNight = () => {
      if (
        day &&
        (requiresVisualReview || activeAttemptNo !== null) &&
        d.loadReviewProfile &&
        (d.completeReviewedJob || d.completeAttempt) &&
        deadlineAt - Date.now() - PROVIDER_HEADROOM_MS >= 1_000
      ) {
        const path = day.path;
        dayRead = Promise.resolve().then(() => d.loadBlob(path));
        void dayRead.catch(() => {});
      }
    };
    if (claim.refinement) {
      const refinement = claim.refinement;
      const readFrame = async (
        frame: StoredMockupResult | null,
        mode: "DAY" | "NIGHT",
      ) => {
        if (!frame) return null;
        if (refinesAppendedCards) {
          // Restore only the edited DAY footprints. CURRENT_RENDER and the
          // review both use the full, unmodified source bytes.
          if (
            !frame.cardLayers?.length ||
            frame.cardLayers.length !== frozenLayers?.length ||
            !frame.cardLayers.every((layer) =>
              frozenLayers.some((day) => sameCardSource(day, layer)),
            )
          )
            throw new Error("MOCKUP_CARD_LAYERS_INVALID");
          const prior = await loadCardFrame({
            claim,
            selectedLayers,
            parent: claim,
            result: frame,
            mode,
            legacyBase: cleanPlate,
            dimensions: cardDimensions,
            loadBlob: d.loadBlob,
          });
          cardFrames.set(mode, prior);
          return {
            stored: frame,
            image: { bytes: prior.original, mimeType: frame.mimeType },
          };
        }
        if (!validSource(frame, claim.organizationId))
          throw new Error("MOCKUP_ASSET_INVALID");
        const bytes = await d.loadBlob(frame.path);
        if (!validBytes(bytes, frame.hash))
          throw new Error("MOCKUP_ASSET_INVALID");
        return { stored: frame, image: { bytes, mimeType: frame.mimeType } };
      };
      const [currentDay, currentNight] = await Promise.all([
        readFrame(refinement.currentDay, "DAY"),
        readFrame(refinement.currentNight, "NIGHT"),
      ]);
      // Old previews can predate the placement gate. Keep their original
      // bytes for review, but never teach the next render a smaller frame.
      const referenceForRepair = async (
        mode: "DAY" | "NIGHT",
        frame: typeof currentDay,
        repair: boolean,
      ) => {
        if (!frame || !hasCabinet) return frame?.image;
        if (!repair) {
          await checkCabinetFrame(frame.image, mode);
          return frame.image;
        }
        for (const element of cabinets) {
          if ((await cabinetRegistrationFor(frame.image, element)) === "DRIFT")
            return undefined;
        }
        return frame.image;
      };
      const dayReference = await referenceForRepair(
        "DAY",
        currentDay,
        refinement.required.day,
      );
      const nightReference = claim.nightPrompt
        ? await referenceForRepair(
            "NIGHT",
            currentNight,
            refinement.required.night,
          )
        : undefined;
      // A reused frame bypasses generate(), including its QA recording.
      // Count the frozen, hash-verified frame in the same pair as the edit.
      if (retainCandidates) {
        if (!refinement.required.day && currentDay)
          await markCandidateQa("DAY", currentDay.stored);
        if (claim.nightPrompt && !refinement.required.night && currentNight)
          await markCandidateQa("NIGHT", currentNight.stored);
      }
      if (!refinement.required.day && currentDay)
        refinementDayReference = currentDay.image;
      refinementCurrent = {
        day: currentDay?.image.bytes ?? cleanBytes,
        night:
          currentNight?.image.bytes ?? (claim.nightPrompt ? cleanBytes : null),
        hashes: {
          day: currentDay?.stored.hash ?? claim.cleanPlate.hash,
          night:
            currentNight?.stored.hash ??
            (claim.nightPrompt ? claim.cleanPlate.hash : null),
        },
      };
      const dayResult = refinement.required.day
        ? await generate(
            "DAY",
            withRetryFeedback(claim.dayPrompt, "DAY"),
            dayReference,
          )
        : currentDay;
      if (!dayResult) throw new Error("MOCKUP_REFINEMENT_INVALID");
      day = dayResult.stored;
      bindDayGeometry(dayResult.image);
      if (!candidateFailures.has("DAY"))
        refinementDayReference = dayResult.image;
      if (claim.nightPrompt) {
        if (refinement.required.day && refinement.required.night)
          readDayDuringNight();
        night = refinement.required.night
          ? (
              await generate(
                "NIGHT",
                withRetryFeedback(claim.nightPrompt, "NIGHT"),
                currentNight
                  ? nightReference
                  : hasCabinet
                    ? refinementDayReference
                    : dayResult.image,
              )
            ).stored
          : (currentNight?.stored ?? null);
      }
    } else if (sourceWasNight && !parent) {
      // Brightness and structural checks cannot prove that every original
      // electric light was switched off in DAY, or that the old sign was
      // replaced cleanly in both modes. Keep the prior saved mockup until a
      // person checks the paired candidates, even when Cleanup exists.
      requiresVisualReview = true;
      reviewErrorCode = "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED";
      const original = await imageSize(cleanPlate.bytes);
      const prepared = hasCabinet
        ? { region: fullFrame, dayScene: dayBase, dayPlacementReference }
        : await runStage("sign_region", () =>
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
        const retryPrompt =
          prompt + generatorReviewFeedbackPrompt(generatorFeedback[mode]);
        return runStage(
          "provider",
          () =>
            generateMockupImageWithFeedback(
              {
                ...providerRouting(mode),
                profile: {
                  ...activeProfile,
                  timeoutMs: Math.min(
                    activeProfile.timeoutMs,
                    80_000,
                    remainingMs,
                  ),
                },
                apiKey: d.apiKey,
                prompt:
                  mode === "NIGHT"
                    ? unifiedNightPrompt(retryPrompt, currentRender ? "DAY" : "NONE", hasCabinet)
                    : hasCabinet
                      ? cabinetDayPrompt(retryPrompt, !!nightGeometryReference)
                      : composition
                        ? promptForLocalComposition(
                            retryPrompt,
                            composition,
                            original.width,
                            original.height,
                            prepared.region,
                            nightGeometryReference ? "DAY_FROM_NIGHT" : "DAY",
                          )
                        : mode === "DAY" && nightGeometryReference
                          ? promptForDayFromNightSignRegion(
                              retryPrompt,
                              claim.placement,
                              original.width,
                              original.height,
                              prepared.region,
                            )
                          : promptForLocalSignRegion(
                              retryPrompt,
                              claim.placement,
                              original.width,
                              original.height,
                              prepared.region,
                              mode,
                            ),
                cleanPlate: mode === "DAY" ? prepared.dayScene : cleanPlate,
                artwork: modelArtwork,
                placementReference:
                  mode === "DAY"
                    ? prepared.dayPlacementReference
                    : placementReference,
                componentColorReference: mode === "NIGHT" ? nightColorReference : componentColorReference,
                currentRender,
                fetcher: d.fetcher,
              },
              mode,
            ),
          mode,
        );
      };
      const dayStartedAt = Date.now();
      const savedDayImage = await retryStage("DAY", async () => {
        const localDayResult = await requestLocal(
          "DAY",
          withRetryFeedback(claim.dayPrompt, "DAY"),
          nightGeometryReference,
        );
        const localDayImage = await runStage(
          "sign_region_qa",
          async () => mountFrozenFaces(await normalizeProviderImage(localDayResult.bytes, prepared.dayScene), "DAY"),
          "DAY",
        );
        await checkCabinetFrame(localDayImage, "DAY");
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
        const publishedDay = await finishCard("DAY", mergedDay.day, dayBase);
        const retainedDay = await retainCandidate(
          "DAY",
          publishedDay.image,
          original,
          dayStartedAt,
          publishedDay.cardLayers,
        );
        await runStage(
          "qa",
          async () => {
            try {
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
            } catch (error) {
              if (!retainedDay || !isMockupQualityFailure(error)) throw error;
              candidateFailures.set("DAY", error);
            }
          },
          "DAY",
        );
        await markCandidateQa("DAY", retainedDay);
        const dayHash = createHash("sha256")
          .update(publishedDay.image.bytes)
          .digest("hex");
        const dayPath = `${claim.organizationId}/project-assets/${dayHash}`;
        if (dayPath !== retainedDay?.path)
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
        if (!candidateFailures.has("DAY")) await recordDayPreview(dayHash);
        return mergedDay.day;
      });
      if (claim.nightPrompt && !night) {
        readDayDuringNight();
        const nightStartedAt = Date.now();
        // The exact accepted DAY frame supplies sign geometry, while the
        // original full-frame photo supplies the NIGHT environment.
        await retryStage("NIGHT", async () => {
          const fullNightResult = await requestLocal(
            "NIGHT",
            withRetryFeedback(claim.nightPrompt!, "NIGHT"),
            hasCabinet && candidateFailures.has("DAY") ? undefined : savedDayImage,
          );
          const fullNightImage = await runStage(
            "qa_normalize",
            async () => mountFrozenFaces(await normalizeProviderImage(fullNightResult.bytes, cleanPlate), "NIGHT"),
            "NIGHT",
          );
          night = await finalizeNightCandidate({
            original,
            nightImage: fullNightImage,
            usage: fullNightResult.usage,
            startedAt: nightStartedAt,
          });
        });
      }
    } else {
      // A known NIGHT rejection doesn't invalidate a verified DAY. Bind the
      // reference to every frozen input, including placement, layers, prompts,
      // source classification and the approved model, excluding only the lease.
      const inputHash =
        activeAttemptNo !== null && claim.nightPrompt
          ? createHash("sha256")
              .update(
                JSON.stringify({
                  ...claim,
                  leaseToken: undefined,
                  sourceScene,
                  activeProfile,
                }),
              )
              .digest("hex")
          : undefined;
      const reuseDay =
        priorDay &&
        inputHash === priorDay.inputHash &&
        activeAttemptNo === priorDay.attemptNo + 1 &&
        (typeof priorDay.failure === "string"
          ? !previousReview && previousQaFailure === priorDay.failure
          : !previousQaFailure &&
            onlyNightReviewFailed(previousReview) &&
            previousReview?.attemptNo === priorDay.attemptNo &&
            previousReview.inputHash === priorDay.failure.inputHash &&
            previousReview.outputHash === priorDay.failure.outputHash &&
            previousReview.modelId === priorDay.failure.modelId);
      // Cabinets always need the installed DAY geometry. Appended cabinets
      // also retain the previous NIGHT scene as a distinct reference.
      const needsDayGeometry =
        hasCabinet ||
        (!card &&
          elementSpecifications.some(
            ({ spec }) =>
              dimensionalType(spec.signType) &&
              spec.led.enabled &&
              spec.lighting !== "Non-illuminated",
          ));
      const parallelNight =
        claim.parallelViews === true &&
        !needsDayGeometry &&
        activeAttemptNo === 1 &&
        sourceScene === "DAY" &&
        !reuseDay &&
        claim.nightPrompt
          ? generate(
              "NIGHT",
              withRetryFeedback(claim.nightPrompt, "NIGHT"),
              cardFrames.get("NIGHT")?.base,
            ).then(
              (value) => ({ value }),
              (error) => ({ error }),
            )
          : null;
      const dayOutcome = (
        reuseDay
          ? runStage(
              "day_reuse",
              async () => {
                const stored = priorDay.stored;
                if (!validSource(stored, claim.organizationId))
                  throw new Error("MOCKUP_ASSET_INVALID");
                const bytes = await d.loadBlob(stored.path);
                if (!validBytes(bytes, stored.hash))
                  throw new Error("MOCKUP_ASSET_INVALID");
                return { stored, image: { bytes, mimeType: stored.mimeType } };
              },
              "DAY",
            )
          : generate("DAY", withRetryFeedback(claim.dayPrompt, "DAY"))
      ).then(
        (value) => ({ value }),
        (error) => ({ error }),
      );
      const daySettled = await dayOutcome;
      const nightSettled = parallelNight ? await parallelNight : null;
      if (nightSettled && "value" in nightSettled)
        night = nightSettled.value.stored;
      if ("error" in daySettled) throw daySettled.error;
      const dayResult = daySettled.value;
      day = dayResult.stored;
      if (reuseDay && retainCandidates)
        await d.recordCandidate!({
          jobId,
          leaseToken: claim.leaseToken,
          attemptNo: activeAttemptNo!,
          mode: "DAY",
          result: day,
          qaPassed: true,
        });
      if (!candidateFailures.has("DAY")) await recordDayPreview(day.hash);
      if (nightSettled && "error" in nightSettled) throw nightSettled.error;
      if (claim.nightPrompt && !parallelNight) {
        readDayDuringNight();
        bindDayGeometry(dayResult.image);
        nightInputHash = candidateFailures.has("DAY") ? undefined : inputHash;
        // Use the accepted DAY render as a geometry reference so NIGHT retains
        // the same sign, placement and building while relighting the scene.
        const nightResult = await generate(
          "NIGHT",
          withRetryFeedback(claim.nightPrompt, "NIGHT"),
          hasCabinet && candidateFailures.has("DAY") ? undefined : dayResult.image,
        );
        night = nightResult.stored;
      }
    }
    // Review saved pixels even after a subjective/geometry QA failure. Publication
    // still requires QA, while the first image and actionable review remain available.
    if (
      (requiresVisualReview || activeAttemptNo !== null) &&
      day &&
      (claim.nightPrompt === null || night) &&
      d.loadReviewProfile &&
      (d.completeReviewedJob || d.completeAttempt)
    ) {
      try {
        if (deadlineAt - Date.now() - PROVIDER_HEADROOM_MS < 1_000)
          throw new Error("MOCKUP_REVIEW_DEADLINE");
        // readFrame already verified the unchanged view in this attempt.
        // Always read back a newly stored render, even if its hash is identical.
        const refinement = claim.refinement;
        const reusedDay =
          refinement &&
          !refinement.required.day &&
          day === refinement.currentDay
            ? refinementCurrent?.day
            : null;
        const reusedNight =
          refinement &&
          !refinement.required.night &&
          night === refinement.currentNight
            ? refinementCurrent?.night
            : null;
        const [configuration, render] = await Promise.allSettled([
          runStage("review_profile", () =>
            d.loadReviewProfile!(jobId, claim.leaseToken),
          ),
          runStage("review_load", () =>
            Promise.all([
              reusedDay ?? dayRead ?? d.loadBlob(day!.path),
              night ? (reusedNight ?? d.loadBlob(night.path)) : null,
            ]),
          ),
        ]);
        if (configuration.status === "rejected") throw configuration.reason;
        if (render.status === "rejected") throw render.reason;
        const profile = configuration.value;
        const [dayBytes, nightBytes] = render.value;
        const remainingMs = deadlineAt - Date.now() - PROVIDER_HEADROOM_MS;
        if (remainingMs < 1_000) throw new Error("MOCKUP_REVIEW_DEADLINE");
        const layers = day.cardLayers;
        if ((composition || card) && (!layers || layers.length === 0))
          throw new Error("MOCKUP_REVIEW_ELEMENTS_MISSING");
        const expectedElements = layers?.map((layer) => ({
          kind: layer.kind,
          id: layer.id,
          region: layer.region,
          role: selectedLayers.some(
            (next) => layer.kind === next.kind && layer.id === next.id,
          )
            ? ("NEW" as const)
            : card || refinesAppendedCards
              ? ("EXISTING" as const)
              : ("NEW" as const),
        }));
        // Review the verified parent pixels, never the underlay-restored edit base.
        const prior =
          card && parent
            ? {
                day: cardFrames.get("DAY")!.original,
                night: parent.night ? cardFrames.get("NIGHT")!.original : null,
                hashes: {
                  day: parent.day.hash,
                  night: parent.night?.hash ?? null,
                },
              }
            : undefined;
        const review = await runStage("ai_review", () =>
          reviewMockupCandidate({
            profile: {
              ...profile,
              timeoutMs: Math.min(profile.timeoutMs, remainingMs),
            },
            apiKey: d.apiKey,
            cleanPlate: cleanBytes,
            artwork: artworkBytes,
            placementReference: placementReference.bytes,
            failedChecks: Object.fromEntries(
              [...candidateFailures].flatMap(([mode, error]) => {
                const failed = QA_CHECKS[error.message];
                return failed ? [[mode, failed]] : [];
              }),
            ),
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
            ...(expectedElements ? { expectedElements } : {}),
            ...(prior ? { prior } : {}),
            ...(refinementCurrent ? { current: refinementCurrent } : {}),
            ...(activeAttemptNo === null
              ? {}
              : { selectionMode: "COLLECT_ALL_PASS" as const }),
            fetcher: d.fetcher,
            recordRequest: recordRequest("REVIEW", "PAIR"),
          }),
        );
        const reviewWithGeneratorFeedback = Object.keys(generatorFeedback)
          .length
          ? ({ ...review, generatorFeedback } as typeof review)
          : review;
        const reviewedStatus = await runStage("complete_ai_review", () => {
          if (activeAttemptNo !== null) {
            const cost = generationCostMicros();
            if (cost === null) throw new Error("MOCKUP_ATTEMPT_COST_UNKNOWN");
            // The RPC can commit even when its HTTP response is lost. Never
            // follow an uncertain completion with a conflicting terminal write.
            attemptCompletionSubmitted = true;
            return d.completeAttempt!({
              jobId,
              leaseToken: claim.leaseToken,
              attemptNo: activeAttemptNo,
              day: candidateFailures.has("DAY")
                ? {
                    ...day!,
                    qaFailureCode: durableQaErrorCode(
                      candidateFailures.get("DAY")!.message,
                    ),
                  }
                : day!,
              night:
                night && candidateFailures.has("NIGHT")
                  ? {
                      ...night,
                      qaFailureCode: durableQaErrorCode(
                        candidateFailures.get("NIGHT")!.message,
                      ),
                    }
                  : night,
              review: reviewWithGeneratorFeedback,
              generationCostMicros: cost,
              traceId,
            });
          }
          return d.completeReviewedJob!({
            jobId,
            leaseToken: claim.leaseToken,
            day: day!,
            night,
            review: reviewWithGeneratorFeedback,
            traceId,
          });
        });
        if (
          reviewedStatus === "QUEUED" &&
          activeAttemptNo !== null &&
          activeAttemptNo < 3 &&
          nightInputHash &&
          day &&
          night &&
          onlyNightReviewFailed(review)
        ) {
          retry.day = {
            inputHash: nightInputHash,
            attemptNo: activeAttemptNo,
            failure: {
              inputHash: review.inputHash,
              outputHash: review.outputHash,
              modelId: review.modelId,
            },
            stored: day,
          };
        }
        return reviewedStatus;
      } catch (error) {
        if (attemptCompletionSubmitted) {
          logMockupGenerationStage({
            traceId,
            jobId,
            stage: "complete_ai_review",
            status: "failed",
            startedAt: workerStartedAt,
            code: "MOCKUP_ATTEMPT_COMPLETION_UNCONFIRMED",
          });
          return "MANUAL_REVIEW";
        }
        if (candidateFailures.size)
          throw candidateFailures.values().next().value!;
        // A missing/unevaluated route, uncertain model transport or exhausted
        // deadline cannot promote a candidate. Keep the prior saved pointer.
        const transport = mockupReviewTransportCategory(error);
        if (transport) {
          console.warn("mockup.review.transport", {
            traceId,
            jobId,
            category: transport,
          });
        }
        logMockupGenerationStage({
          traceId,
          jobId,
          stage: "ai_review_fallback",
          status: "failed",
          startedAt: workerStartedAt,
          code: safeErrorCode(error),
        });
        if (activeAttemptNo !== null) {
          requiresVisualReview = true;
          // Both requested views are already stored here. The read RPC only
          // exposes retained candidates, never raw reviewer failure codes.
          // Keep the failure in the stage log above and never fabricate PASS.
          reviewErrorCode =
            retainCandidates && !claim.refinement
              ? "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED"
              : safeErrorCode(error);
        }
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
    const providerTransport = mockupProviderTransportDiagnostics(error);
    const errorCode = providerTransport
      ? `MOCKUP_PROVIDER_${providerTransport.failurePoint}_${providerTransport.failureCategory}`
      : safeErrorCode(error);
    logMockupGenerationStage({
      traceId,
      jobId,
      stage: "job",
      status: "failed",
      startedAt: workerStartedAt,
      code: errorCode,
    });
    const durableErrorCode = durableQaErrorCode(errorCode);
    if (
      activeAttemptNo !== null &&
      d.failAttempt &&
      isMockupQualityFailure(error)
    ) {
      const cost = generationCostMicros();
      if (cost !== null) {
        try {
          const status = await runStage("fail_reviewed_attempt", () =>
            d.failAttempt!({
              jobId,
              leaseToken: claim.leaseToken,
              attemptNo: activeAttemptNo!,
              errorCode: durableErrorCode,
              generationCostMicros: cost,
              traceId,
            }),
          );
          if (
            status === "QUEUED" &&
            activeAttemptNo < 3 &&
            nightInputHash &&
            day &&
            (!night || candidateFailures.has("NIGHT"))
          ) {
            retry.day = {
              inputHash: nightInputHash,
              attemptNo: activeAttemptNo,
              failure: durableErrorCode,
              stored: day,
            };
          }
          return status;
        } catch {
          // A lost completion response may already have requeued the job.
          // The next claim and attempt lease remain authoritative.
          return "MANUAL_REVIEW";
        }
      }
    }
    const retainNightCandidate = night !== null && day === null;
    const partialNightErrorCode = `MOCKUP_DAY_FAILED_${durableErrorCode.replace(/^MOCKUP_/, "")}`;
    const providerRequestNeverConnected =
      providerTransport?.failurePoint === "FETCH" &&
      (providerTransport.failureCategory === "DNS" ||
        providerTransport.failureCategory === "CONNECT" ||
        providerTransport.failureCategory === "TLS");
    const failureStatus =
      claim.refinement ||
      (activeAttemptNo !== null && !providerRequestNeverConnected) ||
      retainNightCandidate ||
      errorCode === "MOCKUP_PROVIDER_RATE_LIMITED"
        ? "MANUAL_REVIEW"
        : "FAILED";
    try {
      await runStage("complete", () =>
        d.completeJob({
          jobId,
          leaseToken: claim.leaseToken,
          status: failureStatus,
          day: claim.refinement?.currentDay ?? day,
          night: claim.refinement?.currentNight ?? night,
          errorCode: claim.refinement
            ? "MOCKUP_REFINEMENT_UNCHANGED"
            : retainNightCandidate
              ? /^MOCKUP_[A-Z0-9_]{1,80}$/.test(partialNightErrorCode)
                ? partialNightErrorCode
                : "MOCKUP_DAY_FAILED_NIGHT_REVIEW_REQUIRED"
              : durableErrorCode,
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

// Fractional padding from ceil() on the SVG union belongs to the canvas,
// not the cabinet. Round each panel edge to the nearest photo pixel.
function cabinetPixelRect(
  bounds: MockupRenderElement["bounds"],
  union: { width: number; height: number },
) {
  const left = Math.min(
    union.width - 1,
    Math.max(0, Math.round(bounds.x * union.width)),
  );
  const top = Math.min(
    union.height - 1,
    Math.max(0, Math.round(bounds.y * union.height)),
  );
  const right = Math.min(
    union.width,
    Math.round((bounds.x + bounds.width) * union.width),
  );
  const bottom = Math.min(
    union.height,
    Math.round((bounds.y + bounds.height) * union.height),
  );
  return {
    left,
    top,
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
  };
}

async function placedCompositionElements(
  elements: readonly MockupRenderElement[],
  union: PlacedArtwork,
): Promise<readonly CompositionElement[]> {
  return Promise.all(
    elements.map(async ({ label, spec, bounds }) => {
      // Bounds are normalized within the frozen composite, not physical sizes.
      // Crop the exact resized union so every QA mask follows the same rounding
      // and aspect fit as the image sent to the provider.
      const panel = spec.cabinet ? cabinetPixelRect(bounds, union) : null;
      const left = panel?.left ?? Math.max(0, Math.floor(bounds.x * union.width));
      const top = panel?.top ?? Math.max(0, Math.floor(bounds.y * union.height));
      const right = Math.min(
        union.width,
        Math.ceil((bounds.x + bounds.width) * union.width),
      );
      const bottom = Math.min(
        union.height,
        Math.ceil((bounds.y + bounds.height) * union.height),
      );
      const width = panel?.width ?? right - left;
      const height = panel?.height ?? bottom - top;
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
    }),
  );
}

// Keep the editor's visible face separate from the source canvas, edit
// underlay and shadows. Use the same sample size and alpha test as the editor.
async function archiveLayerDimensions(
  layer: CardLayer,
  photo: { width: number; height: number },
  scale: MockupGenerationClaim["confirmedScale"],
  source?: Uint8Array,
): Promise<CardLayer> {
  const placement = layer.placement;
  let face = layer.region;
  const cabinet = layer.spec?.cabinet;
  if (scale !== undefined && cabinet && placement?.rotationDegrees === 0) {
    // A cabinet includes the entire diffuser and trim. Transparent margins
    // belong to the printed graphic, never to the outer measurement.
    const width = Math.min(
      photo.width * placement.widthRatio,
      placement.heightRatio === undefined
        ? Infinity
        : (photo.height * placement.heightRatio * cabinet.width) /
            cabinet.height,
    );
    const height = (width * cabinet.height) / cabinet.width;
    face = {
      left: photo.width * placement.centerX - width / 2,
      top: photo.height * placement.centerY - height / 2,
      width,
      height,
    };
  } else if (
    scale !== undefined &&
    layer.kind === "artwork" &&
    source &&
    placement?.rotationDegrees === 0
  ) {
    const image = sharp(source, { limitInputPixels: 40_000_000 });
    const { width, height, hasAlpha } = await image.metadata();
    if (width && height) {
      let ink = FULL_ARTWORK_ALPHA_BOUNDS;
      if (hasAlpha) {
        const sample = Math.min(1, Math.sqrt(1_048_576 / (width * height)));
        const { data, info } = await image
          .resize(
            Math.max(1, Math.round(width * sample)),
            Math.max(1, Math.round(height * sample)),
            { fit: "fill" },
          )
          .toColourspace("srgb")
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        const bounds = findArtworkAlphaBounds({
          width: info.width,
          height: info.height,
          data: new Uint8ClampedArray(
            data.buffer,
            data.byteOffset,
            data.length,
          ),
        });
        if (!bounds)
          return {
            ...layer,
            confirmedDimensions: {
              widthInches: null,
              heightInches: null,
              accuracy: "VISUAL_ONLY",
            },
          };
        ink = bounds;
      }
      // Keep physical measurements in placement coordinates. Rounding pixels
      // belongs to rendering only. Flat signs may have independent axes.
      const flatHeight = isFlatSign(layer.spec?.signType) ? placement.heightRatio : undefined;
      const w = flatHeight !== undefined ? photo.width * placement.widthRatio : Math.min(
        photo.width * placement.widthRatio,
        placement.heightRatio === undefined
          ? Infinity
          : (photo.height * placement.heightRatio * width) / height,
      );
      const h = flatHeight !== undefined ? photo.height * flatHeight : (w * height) / width;
      face = {
        left: photo.width * placement.centerX + (ink.left - 0.5) * w,
        top: photo.height * placement.centerY + (ink.top - 0.5) * h,
        width: w * ink.width,
        height: h * ink.height,
      };
    }
  }
  const w = scale?.widthPpi,
    h = scale?.heightPpi;
  return {
    ...layer,
    confirmedDimensions: {
      widthInches: w && Number.isFinite(w) && w > 0 ? face.width / w : null,
      heightInches: h && Number.isFinite(h) && h > 0 ? face.height / h : null,
      accuracy: scale?.accuracy ?? "VISUAL_ONLY",
      ...(scale !== undefined && {
        visiblePlacement: {
          centerX: (face.left + face.width / 2) / photo.width,
          centerY: (face.top + face.height / 2) / photo.height,
          widthRatio: face.width / photo.width,
          heightRatio: face.height / photo.height,
          rotationDegrees: 0,
        },
      }),
    },
  };
}

function compositionCardLayers(
  composition: MockupTextComposition,
  union: PlacedArtwork,
  compoundArtworkVersionId: string,
  confirmedDimensions?: MockupGenerationClaim["confirmedDimensionsByCard"],
): readonly CardLayer[] {
  const region = (bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  }): SignRegion => {
    const left = union.left + Math.floor(bounds.x * union.width);
    const top = union.top + Math.floor(bounds.y * union.height);
    return {
      left,
      top,
      width:
        Math.ceil((bounds.x + bounds.width) * union.width) -
        (left - union.left),
      height:
        Math.ceil((bounds.y + bounds.height) * union.height) -
        (top - union.top),
    };
  };
  return [
    ...composition.textLines.map(
      (textLine): CardLayer => ({
        kind: "text",
        id: textLine.id,
        artworkVersionId: compoundArtworkVersionId,
        region: region(textLine.bounds),
        textLine,
        spec: mockupTextLineSpec(textLine),
        placement: textLine.placement,
        ...(confirmedDimensions?.[`text:${textLine.id}`]
          ? { confirmedDimensions: confirmedDimensions[`text:${textLine.id}`] }
          : {}),
      }),
    ),
    ...composition.artworkElements.map(
      (element): CardLayer => ({
        kind: "artwork",
        id: element.artworkVersionId,
        artworkVersionId: element.artworkVersionId,
        region: region(element.bounds),
        spec: element.spec,
        placement: element.placement,
        ...(confirmedDimensions?.[`artwork:${element.artworkVersionId}`]
          ? {
              confirmedDimensions:
                confirmedDimensions[`artwork:${element.artworkVersionId}`],
            }
          : {}),
      }),
    ),
  ];
}

async function compositionCardLayersFromPlacement(
  cleanPlate: MockupProviderImage,
  composition: MockupTextComposition,
  placement: MockupPromptPlacement,
  compoundArtworkVersionId: string,
): Promise<readonly CardLayer[]> {
  const photo = await imageSize(cleanPlate.bytes);
  if (
    !Number.isFinite(placement.centerX) ||
    !Number.isFinite(placement.centerY) ||
    !Number.isFinite(placement.widthRatio) ||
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
    placement.rotationDegrees !== 0
  ) {
    throw new Error("MOCKUP_CARD_BASE_INVALID");
  }
  // Match sharp's `fit: inside` rounding without allocating a full-size
  // transparent placeholder for the legacy composition.
  const targetWidth = Math.max(
    1,
    Math.round(photo.width * placement.widthRatio),
  );
  const targetHeight =
    placement.heightRatio === undefined
      ? undefined
      : Math.max(1, Math.round(photo.height * placement.heightRatio));
  const scale =
    targetHeight === undefined
      ? targetWidth / composition.widthPixels
      : Math.min(
          targetWidth / composition.widthPixels,
          targetHeight / composition.heightPixels,
        );
  const width = Math.max(1, Math.round(composition.widthPixels * scale));
  const height = Math.max(1, Math.round(composition.heightPixels * scale));
  const left = Math.round(photo.width * placement.centerX - width / 2);
  const top = Math.round(photo.height * placement.centerY - height / 2);
  if (
    left < 0 ||
    top < 0 ||
    left + width > photo.width ||
    top + height > photo.height
  )
    throw new Error("MOCKUP_CARD_BASE_INVALID");
  return compositionCardLayers(
    composition,
    { bytes: new Uint8Array(0), left, top, width, height },
    compoundArtworkVersionId,
  );
}

/** Bound one card's return/shadow without claiming a neighbouring card or the gap between cards. */
function isolatedCardEnvelope(
  region: SignRegion,
  others: readonly SignRegion[],
  width: number,
  height: number,
): SignRegion {
  const padding = Math.min(
    32,
    Math.max(3, Math.round(Math.min(region.width, region.height) * 0.14)),
  );
  let left = Math.max(0, region.left - padding);
  let top = Math.max(0, region.top - padding);
  let right = Math.min(width, region.left + region.width + padding);
  let bottom = Math.min(height, region.top + region.height + padding);
  for (const other of others) {
    if (regionsOverlap(region, other))
      throw new Error("MOCKUP_CARD_REGION_OVERLAP");
    if (region.left + region.width <= other.left)
      right = Math.min(
        right,
        Math.floor((region.left + region.width + other.left) / 2),
      );
    else if (other.left + other.width <= region.left)
      left = Math.max(
        left,
        Math.ceil((other.left + other.width + region.left) / 2),
      );
    else if (region.top + region.height <= other.top)
      bottom = Math.min(
        bottom,
        Math.floor((region.top + region.height + other.top) / 2),
      );
    else if (other.top + other.height <= region.top)
      top = Math.max(
        top,
        Math.ceil((other.top + other.height + region.top) / 2),
      );
  }
  return { left, top, width: right - left, height: bottom - top };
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

function sameCardSource(a: CardLayer, b: CardLayer) {
  return (
    a.kind === b.kind &&
    a.id === b.id &&
    a.artworkVersionId === b.artworkVersionId
  );
}

async function loadCardFrame(
  input: Readonly<{
    claim: MockupGenerationClaim;
    selectedLayers: readonly CardLayer[];
    parent: Pick<
      NonNullable<MockupGenerationClaim["cardBase"]>,
      "artworkVersionId" | "spec" | "placement"
    >;
    result: StoredMockupResult;
    mode: "DAY" | "NIGHT";
    legacyBase: MockupProviderImage;
    legacyPlacementBounds?: PlacementBounds;
    legacyCompositionLayers?: readonly CardLayer[];
    dimensions: { width: number; height: number };
    loadBlob: MockupGenerationWorkerDependencies["loadBlob"];
  }>,
): Promise<CardFrame> {
  const { claim, selectedLayers, parent, result, legacyBase, loadBlob } = input;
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
    if (input.legacyCompositionLayers) {
      layers = input.legacyCompositionLayers;
    } else if (input.mode === "NIGHT") {
      // An old NIGHT render can differ from the photo across the entire
      // frame. Derive only the frozen old sign footprint from its placement;
      // never infer a card region from the NIGHT exposure delta.
      if (!input.legacyPlacementBounds || parent.spec.composition)
        throw new Error("MOCKUP_CARD_LEGACY_UPDATE_UNSUPPORTED");
      layers = [
        {
          kind: "artwork",
          id: parent.artworkVersionId,
          artworkVersionId: parent.artworkVersionId,
          region: frameBound(input.legacyPlacementBounds, input.dimensions),
        },
      ];
    } else {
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
  // Old stored layers may predate per-card metadata. Recover only fields
  // that are attributable to the frozen parent manifest, never live UI state.
  const legacyMetadata = parent.spec.composition
    ? compositionCardLayers(
        parent.spec.composition,
        { bytes: new Uint8Array(), left: 0, top: 0, width: 1, height: 1 },
        parent.artworkVersionId,
      )
    : parent.placement
      ? [
          {
            kind: "artwork" as const,
            id: parent.artworkVersionId,
            spec: (({ composition: _ignored, ...spec }) => spec)(parent.spec),
            placement: parent.placement,
          },
        ]
      : [];
  layers = layers.map((layer) => {
    const frozen = legacyMetadata.find(
      (item) => item.kind === layer.kind && item.id === layer.id,
    );
    return {
      ...layer,
      ...(layer.spec || !frozen?.spec ? {} : { spec: frozen.spec }),
      ...(layer.placement || !frozen?.placement
        ? {}
        : { placement: frozen.placement }),
    };
  });
  const replacedLayers = layers.filter((layer) =>
    selectedLayers.some(
      (next) => layer.kind === next.kind && layer.id === next.id,
    ),
  );
  const remaining = layers.filter((layer) => !replacedLayers.includes(layer));
  if (
    claim.refinement &&
    (replacedLayers.length !== selectedLayers.length ||
      replacedLayers.some(
        (old) =>
          !selectedLayers.some((next) => sameCardSource(old, next)) ||
          remaining.some((layer) => regionsOverlap(old.region, layer.region)),
      ))
  )
    throw new Error("MOCKUP_CARD_LAYERS_INVALID");
  if (
    input.mode === "NIGHT" ||
    replacedLayers.length === 0 ||
    claim.refinement?.required.day === false
  )
    return {
      original: bytes,
      base: { bytes, mimeType: "image/png" },
      layers: remaining,
    };
  let restored: Uint8Array = bytes;
  for (const replaces of replacedLayers) {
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
        region.left + region.width >
          footprint.left + footprint.width + margin ||
        region.top + region.height > footprint.top + footprint.height + margin
      )
        throw new Error("MOCKUP_CARD_LEGACY_UPDATE_UNSUPPORTED");
      underlay = await sharp(legacyBase.bytes).extract(region).png().toBuffer();
    }

    restored = await restoreMockupCardUnderlay(
      restored,
      width,
      height,
      replaces.region,
      underlay,
    );
  }
  return {
    original: bytes,
    base: { bytes: restored, mimeType: "image/png" },
    layers: remaining,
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
  sourceMimeType?: string,
): Promise<MockupProviderImage> {
  const image = sharp(bytes, {
    failOn: "error",
    limitInputPixels: 40_000_000,
    density,
  });
  const metadata = await image.metadata();
  const sourceFormat =
    sourceMimeType === "image/jpeg"
      ? "jpeg"
      : sourceMimeType === "image/webp"
        ? "webp"
        : sourceMimeType === "image/png"
          ? "png"
          : null;
  if (sourceFormat && metadata.format !== sourceFormat)
    throw new Error("MOCKUP_ASSET_INVALID");
  const rotated = image.rotate();
  // Preserve raster Artwork's encoding and alpha for the model. Derived scene
  // crops and SVG rasterization use PNG for their pixel-level QA operations.
  const output =
    sourceFormat === "jpeg"
      ? await rotated.jpeg({ quality: 95 }).toBuffer()
      : sourceFormat === "webp"
        ? await rotated.webp({ lossless: true }).toBuffer()
        : await rotated.png().toBuffer();
  if (output.length > MAX_ASSET_BYTES)
    throw new Error("MOCKUP_ASSET_TOO_LARGE");
  return {
    bytes: new Uint8Array(output),
    mimeType:
      sourceFormat === "jpeg"
        ? "image/jpeg"
        : sourceFormat === "webp"
          ? "image/webp"
          : "image/png",
  };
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
  cabinetBounds: readonly MockupRenderElement["bounds"][] = [],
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
  // Separate dimensional letters need visible wall between their strokes.
  // A cabinet must instead occupy the entire approved area, trim included.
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
      data[(y * info.width + x) * 4 + 3]! > 0;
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
    // Use the same pixel bounds as QA. Copy the frozen face verbatim, so
    // transparent margins and other signs never rescale a cabinet.
    for (const bounds of cabinetBounds) {
      const rect = cabinetPixelRect(bounds, info);
      for (let y = rect.top; y < rect.top + rect.height; y++) {
        const offset = (y * info.width + rect.left) * 4;
        data.copy(outline, offset, offset, offset + rect.width * 4);
      }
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

function unifiedNightPrompt(
  prompt: string,
  renderReference:
    | "NONE"
    | "DAY"
    | "NIGHT"
    | "REFINE_NIGHT"
    | "CARD_PAIR" = "DAY",
  hasCabinet = false,
): string {
  const referenceRule =
    renderReference === "REFINE_NIGHT"
      ? "CURRENT_RENDER is the previously displayed complete NIGHT photograph being refined. Correct its failed review checks for this sign, lighting and material while preserving already correct elements and building structure. Keep its NIGHT ambience; it is not a DAY exposure reference."
      : renderReference === "CARD_PAIR"
        ? "CURRENT_RENDER supplies the existing NIGHT surroundings and unchanged signs only. PAIRED_DAY_REFERENCE supplies the newly installed cabinet geometry, perspective and physical wall contact. Match its attachment and depth, replacing only the edited card and relighting its face."
        : renderReference === "NIGHT"
          ? "CURRENT_RENDER is the previously saved complete NIGHT photograph. Preserve every existing sign, its letters, lighting, position and the surrounding scene; replace only the selected card using ARTWORK and PLACEMENT_REFERENCE."
          : renderReference === "DAY"
            ? "Use CURRENT_RENDER only for the DAY sign's exact geometry and placement, never for its daylight exposure."
            : hasCabinet
              ? "No CURRENT_RENDER image is supplied. Follow PAIRED_DAY_REFERENCE if present. Otherwise derive the installed sign geometry from ARTWORK, PLACEMENT_REFERENCE and the original wall."
              : "No CURRENT_RENDER image is supplied; derive the installed sign geometry from ARTWORK, PLACEMENT_REFERENCE and the original wall.";
  // Frozen prompts may predate concurrent views and paired-day Refine.
  // CURRENT_RENDER can be the editable night view, or absent altogether.
  const alignedPrompt = prompt
    .split("\n")
    .filter(
      (line) => !line.startsWith("NIGHT PAIRED INPUT — HARD REQUIREMENT:"),
    )
    .join("\n");
  const lightingRule = hasCabinet
    ? "For internally lit cabinets only, use the LIGHT ON material swatch in COMPONENT_COLOR_REFERENCE for emitted brightness and falloff only. Never copy its scale, background or label. Hold the full opening and frame to the paired photograph. At storefront viewing distance, transmit light through the entire diffuser, visibly brighter than adjacent unlit wall from left to center to right. Light the diffuser like a high-output luminous display with a bright core and soft falloff inside the rim. Keep the original ink legible. Printed color is a hue reference, not an exposure lock. Expose for the darker surroundings so the entire aperture reads as the brightest extended light source. Preserve dark printed detail and opaque trim. Show soft reflected light on nearby receiving surfaces, decaying with distance and respecting the housing and occlusion. Bright lettering alone is insufficient. Never substitute wall or rim glow. Keep unlit cabinets passive. Only separately mounted glyphs with Halo selected get individual rear halos."
    : "Every illuminated large and small glyph must receive its specified light; each separately mounted tagline character must have its own rear halo when Halo is selected. A printed detail on solid material shares its physical face and halo.";
  return `${alignedPrompt}\nUNIFIED NIGHT RENDER: CLEAN_PLATE is the original full-frame scene. In one full-frame image-model step, transform its complete ambient exposure into a coherent NIGHT photograph and ${hasCabinet ? "render only the specified signs with the selected lighting" : "install the specified 3D sign with its selected lighting"}. The scene exposure, physical sign, emitted light, wall reflections and contact shadows must be integrated together without a separate exposure pass or a bounded patch. Keep the same camera, wall texture, seams, building geometry and other objects. If CLEAN_PLATE is already NIGHT, preserve its existing night ambience while integrating the sign. For an oblique wall, align the sign plane, depth and contact shadows with the wall's perspective and vanishing lines, not with the camera plane. ${referenceRule} ${lightingRule} Where no backer is selected, show the wall only through transparent gaps between mounted pieces. Retain solid original artwork of any color. Add no extra panel or uniform shadow. Return the whole photograph.`;
}

type PlacementDistanceField = Readonly<{
  width: number;
  height: number;
  mask: Uint8Array;
  distance: Float32Array;
}>;

export async function placementDistanceField(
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
  // A printed border, neutral fill or faint detail is still material. Never
  // infer a cutout from the corner colours or threshold away non-zero alpha.
  const alpha = await sharp(placed.bytes)
    .resize(placedWidth, placedHeight, { fit: "fill", kernel: "nearest" })
    .ensureAlpha()
    .extractChannel("alpha")
    .raw()
    .toBuffer();
  const mask = new Uint8Array(width * height);
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      if (alpha[(y - top) * placedWidth + x - left]! > 0)
        mask[y * width + x] = 1;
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

const INLINE_ARTWORK_PNG =
  /(<image x="[^"]+" y="[^"]+" width="[^"]+" height="[^"]+"(?: preserveAspectRatio="none")? href="data:image\/png;base64,)([A-Za-z0-9+/]+={0,2})("\/>)/g;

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
  const inline = [...svg.matchAll(INLINE_ARTWORK_PNG)];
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
    INLINE_ARTWORK_PNG,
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
  // Opacity is part of the confirmed design. CUSTOM changes only RGB; a flat
  // opaque border or dark face is never evidence of removable background.
  for (let offset = 0; offset < data.length; offset += info.channels) {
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

async function nightCabinetPalette(
  palette: MockupProviderImage | null,
  cabinets: readonly CompositionElement[],
): Promise<MockupProviderImage | null> {
  if (!palette) return null;
  const original = await imageSize(palette.bytes);
  const layers: sharp.OverlayOptions[] = [
    { input: Buffer.from(palette.bytes), left: 0, top: 0 },
  ];
  let height = original.height;
  for (const { spec, placedArtwork, label } of cabinets) {
    if (spec.cabinet?.light !== "internal") continue;
    const sample = await cabinetLightSample(placedArtwork.bytes, spec.cabinet);
    const strip = await sharp(sample)
      .resize({ width: original.width, height: 170, fit: "contain", background: "#0d1420" })
      .png().toBuffer();
    const title = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="26"><text x="16" y="20" font-size="12" font-family="sans-serif" fill="white">${label} LIGHT ON · MATERIAL ONLY</text></svg>`,
    );
    layers.push({ input: title, left: 0, top: height });
    layers.push({ input: strip, left: 0, top: height + 26 });
    height += 196;
  }
  const bytes = await sharp({
    create: { width: original.width, height, channels: 3, background: "#0d1420" },
  }).composite(layers).png().toBuffer();
  return { bytes, mimeType: "image/png" };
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
    if (selected.cabinet?.faceColor)
      add(`${prefix}DIFFUSER`, true, {
        source: "CUSTOM",
        srgb: selected.cabinet.faceColor,
      });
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

export async function preservesEnvironmentStructure(
  clean: Uint8Array,
  generated: Uint8Array,
  bounds: SceneBounds,
  options: Readonly<{ allowSparseSource?: boolean; relighting?: boolean }> = {},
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
  const matches = (threshold: number | Float64Array) =>
    matchingStructureEdges(
      samples,
      referenceEdges,
      sceneEdges(candidateGrayscale, threshold),
      options.allowSparseSource === true,
    );
  const originalMatch = matches(candidateThreshold);
  if (!options.relighting) return originalMatch;
  // A change of exposure or ambient light changes edge strength. Compare
  // signed gradients at identical protected coordinates, independently in
  // each tile. Repetitive grilles can pass radius matching after a shift.
  const tiles = sceneGradientAgreement(
    referenceGrayscale,
    candidateGrayscale,
    samples,
    referenceEdges,
  );
  if (!tiles.length) return originalMatch;
  const middle = Math.floor(tiles.length / 2);
  const medianAgreement = tiles.sort((a, b) => a.agreement - b.agreement)[
    middle
  ].agreement;
  if (originalMatch) {
    // Reflections can change direction or polarity at a fixed window.
    // Reject only with evidence that the corresponding structure moved.
    return !(
      medianAgreement >= 0.85 &&
      tiles.some(
        (t) =>
          t.edges >= 48 &&
          t.agreement < 0.45 &&
          hasDisplacedDetail(
            referenceGrayscale,
            candidateGrayscale,
            samples,
            t,
          ),
      )
    );
  }
  // Recalibrate the detector only with strong evidence of the same geometry
  // throughout the photo. Retain the original global AND local overlap gates.
  if (medianAgreement < 0.9 || tiles[0].agreement < 0.7) return false;
  const gain = tiles.sort((a, b) => a.gain - b.gain)[middle].gain;
  if (gain < 0.12 || gain > 1) return false;
  const threshold = Math.max(24, STRUCTURE_EDGE_THRESHOLD * gain);
  if (matches(threshold)) return true;

  // A storefront can be lit from one side. Recover faint edges on the
  // darker side only when signed gradients agree at the same coordinates
  // in every measured tile. Never hide extra edges on the brighter side.
  if (tiles.some((tile) => tile.agreement < 0.9)) return false;
  const thresholds = new Float64Array(STRUCTURE_TILE_COUNT ** 2).fill(
    threshold,
  );
  const size = STRUCTURE_EDGE_SIZE / STRUCTURE_TILE_COUNT;
  for (const tile of tiles) {
    if (tile.gain < 0.12 || tile.gain >= gain) continue;
    const index = (tile.top / size) * STRUCTURE_TILE_COUNT + tile.left / size;
    thresholds[index] = Math.max(24, STRUCTURE_EDGE_THRESHOLD * tile.gain);
  }
  return matches(thresholds);
}

function sceneGradientAgreement(
  reference: Buffer,
  candidate: Buffer,
  samples: Uint8Array,
  referenceEdges: Uint8Array,
) {
  const width = STRUCTURE_EDGE_SIZE;
  const size = width / STRUCTURE_TILE_COUNT;
  const tiles: {
    left: number;
    top: number;
    edges: number;
    agreement: number;
    gain: number;
  }[] = [];
  for (let top = 0; top < width; top += size) {
    for (let left = 0; left < width; left += size) {
      let edges = 0,
        rr = 0,
        cc = 0,
        rc = 0;
      for (let y = Math.max(top, 1); y < Math.min(top + size, width - 1); y++) {
        for (
          let x = Math.max(left, 1);
          x < Math.min(left + size, width - 1);
          x++
        ) {
          const i = y * width + x;
          if (
            !samples[i] ||
            !samples[i - 1] ||
            !samples[i + 1] ||
            !samples[i - width] ||
            !samples[i + width]
          )
            continue;
          edges += referenceEdges[i];
          const rx = reference[i + 1] - reference[i - 1];
          const ry = reference[i + width] - reference[i - width];
          const cx = candidate[i + 1] - candidate[i - 1];
          const cy = candidate[i + width] - candidate[i - width];
          rr += rx * rx + ry * ry;
          cc += cx * cx + cy * cy;
          rc += rx * cx + ry * cy;
        }
      }
      if (edges >= 8)
        tiles.push({
          left,
          top,
          edges,
          agreement: rr && cc ? rc / Math.sqrt(rr * cc) : 0,
          gain: rr ? rc / rr : 0,
        });
    }
  }
  return tiles;
}

function hasDisplacedDetail(
  reference: Buffer,
  candidate: Buffer,
  samples: Uint8Array,
  tile: { left: number; top: number },
): boolean {
  const width = STRUCTURE_EDGE_SIZE;
  const size = width / STRUCTURE_TILE_COUNT;
  const radius = 8;
  let aligned = 0,
    displaced = 0;
  // Only compare the same inner square, so all offsets have equal support.
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const offset = dy * width + dx;
      let rr = 0,
        cc = 0,
        rc = 0,
        n = 0;
      for (
        let y = tile.top + radius + 1;
        y < tile.top + size - radius - 1;
        y++
      ) {
        for (
          let x = tile.left + radius + 1;
          x < tile.left + size - radius - 1;
          x++
        ) {
          const i = y * width + x,
            j = i + offset;
          if (!samples[i] || !samples[j]) continue;
          const rx = reference[i + 1] - reference[i - 1];
          const ry = reference[i + width] - reference[i - width];
          const cx = candidate[j + 1] - candidate[j - 1];
          const cy = candidate[j + width] - candidate[j - width];
          rr += rx * rx + ry * ry;
          cc += cx * cx + cy * cy;
          rc += rx * cx + ry * cy;
          n++;
        }
      }
      if (n < 450 || !rr || !cc) continue;
      const correlation = rc / Math.sqrt(rr * cc);
      if (Math.max(Math.abs(dx), Math.abs(dy)) <= STRUCTURE_MATCH_RADIUS)
        aligned = Math.max(aligned, correlation);
      else displaced = Math.max(displaced, correlation);
    }
  }
  return displaced > 0.75 && displaced > aligned + 0.2;
}

function matchingStructureEdges(
  samples: Uint8Array,
  referenceEdges: Uint8Array,
  candidateEdges: Uint8Array,
  allowSparseSource: boolean,
): boolean {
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
  if (referenceTotal < 12) {
    // A nearly textureless original has no measurable edge map. Let the
    // independent image reviewer decide whether added night light invented
    // geometry; never treat missing evidence as a deterministic mismatch.
    return candidateTotal < 12 || allowSparseSource;
  }
  if (candidateTotal < 12) return false;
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

function sceneEdges(
  grayscale: Buffer,
  threshold: number | Float64Array,
): Uint8Array {
  const edges = new Uint8Array(STRUCTURE_EDGE_SIZE ** 2);
  const width = STRUCTURE_EDGE_SIZE;
  const tileSize = width / STRUCTURE_TILE_COUNT;
  for (let y = 1; y < width - 1; y += 1) {
    const row = Math.floor(y / tileSize) * STRUCTURE_TILE_COUNT;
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
      const edgeThreshold =
        typeof threshold === "number"
          ? threshold
          : threshold[row + Math.floor(x / tileSize)];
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
      if (
        candidateX < 0 ||
        candidateX >= STRUCTURE_EDGE_SIZE ||
        candidateY < 0 ||
        candidateY >= STRUCTURE_EDGE_SIZE
      )
        continue;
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

// A straight rectangular edge produces a consistent step across many scan
// lines. Ignore isolated text, shadows and low-contrast/oblique edges. Such
// ambiguous views require independent review, never a synthetic replacement.
async function checkCabinetRegistration(
  bytes: Uint8Array,
  box: PlacedArtwork,
  scene: { width: number; height: number },
  cabinet: NonNullable<MockupPromptSpec["cabinet"]>,
  exteriorOnly = false,
): Promise<"MATCH" | "DRIFT" | "UNCERTAIN"> {
  const dx = Math.ceil(box.width * 0.35);
  const dy = Math.ceil(box.height * 0.35);
  const left = Math.max(0, box.left - dx);
  const top = Math.max(0, box.top - dy);
  const crop = {
    left,
    top,
    width: Math.min(scene.width, box.left + box.width + dx) - left,
    height: Math.min(scene.height, box.top + box.height + dy) - top,
  };
  const { data, info } = await sharp(bytes)
    .extract(crop)
    .resize({
      width: 768,
      height: 768,
      fit: "inside",
      withoutEnlargement: true,
    })
    .toColourspace("srgb")
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const x = ((box.left - left) * info.width) / crop.width;
  const y = ((box.top - top) * info.height) / crop.height;
  const w = (box.width * info.width) / crop.width;
  const h = (box.height * info.height) / crop.height;
  if (Math.min(w, h) < 8) return "UNCERTAIN";
  let matched = 0;
  for (const vertical of [true, false]) {
    const start = vertical ? x : y;
    const span = vertical ? w : h;
    const limit = vertical ? info.width : info.height;
    const tolerance = Math.max(1, Math.min(2, span * 0.01));
    const stride = vertical ? 3 : info.width * 3;
    const trim =
      cabinet.mode === "face-replacement"
        ? 0
        : (cabinet.trim * span) / (vertical ? cabinet.width : cabinet.height);
    let insetSides = 0;
    for (const expected of [start, start + span]) {
      let aligned = false,
        displaced = false;
      let openingAligned = false,
        insetOpening = false,
        exteriorEdge = false;
      const from = Math.max(1, Math.ceil(expected - span * 0.32));
      const to = Math.min(limit - 1, Math.floor(expected + span * 0.32));
      for (let p = from; p <= to; p++) {
        let steps = 0;
        for (let i = 0; i < 21; i++) {
          const t = 0.18 + (i / 20) * 0.64;
          const row = vertical ? Math.floor(y + h * t) : p;
          const col = vertical ? p : Math.floor(x + w * t);
          const k = (row * info.width + col) * 3;
          const change = Math.max(
            Math.abs(data[k]! - data[k - stride]!),
            Math.abs(data[k + 1]! - data[k + 1 - stride]!),
            Math.abs(data[k + 2]! - data[k + 2 - stride]!),
          );
          if (change >= 28) steps++;
        }
        if (Math.abs(p - expected) <= tolerance) aligned ||= steps >= 10;
        else displaced ||= steps >= 17;
        // A seam on the wall may happen to coincide exactly with the target.
        // Also check the opening where a separately visible trim is expected.
        const inward = (p - expected) * (expected === start ? 1 : -1);
        if (inward < -Math.max(tolerance + 1, Math.min(w,h) * 0.12) && steps >= 17)
          exteriorEdge = true;
        if (Math.abs(inward - trim) <= tolerance + 1)
          openingAligned ||= steps >= 10;
        if (inward > trim + tolerance + 1 && steps >= 17) insetOpening = true;
      }
      if (exteriorOnly) {
        if (cabinet.mount === "flush" && exteriorEdge && !aligned) return "DRIFT";
        continue;
      }
      // Trim and return can be the same material. The inner lip then
      // supplies the only high-contrast step. A matching opening alone
      // cannot prove the outside edge, so leave it for independent review.
      if (aligned) matched++;
      else if (displaced && !(trim >= 3 && openingAligned)) return "DRIFT";
      if (trim >= 3 && !openingAligned && insetOpening) insetSides++;
    }
    // Require opposing continuous edges. A single line can be a graphic,
    // cast shadow or obstruction, not evidence of a smaller sign.
    if (insetSides === 2) return "DRIFT";
  }
  return matched === 4 ? "MATCH" : "UNCERTAIN";
}

// Assess actual NIGHT exposure inside the opening, not light spilling onto
// the wall. Sample a bounded detail at the native sign position so that small
// lettering or a bright retainer cannot dominate a downscaled frame.
async function hasLitCabinetOpening(
  generated: Uint8Array,
  placed: PlacedArtwork,
  cabinet: NonNullable<MockupPromptSpec["cabinet"]>,
  scene: { width: number; height: number },
  originalPrint: boolean,
): Promise<boolean> {
  const { left, top, width, height } = placed;
  const padding = Math.max(3, Math.ceil(Math.min(width, height) * 0.3));
  const x0 = Math.max(0, left - padding);
  const y0 = Math.max(0, top - padding);
  const crop = {
    left: x0,
    top: y0,
    width: Math.min(scene.width, left + width + padding) - x0,
    height: Math.min(scene.height, top + height + padding) - y0,
  };
  const [output, source] = await Promise.all([
    sharp(generated)
      .extract(crop)
      .resize({
        width: 384,
        height: 384,
        fit: "inside",
        withoutEnlargement: true,
      })
      .toColourspace("srgb")
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true }),
    sharp(placed.bytes)
      .resize({
        width: 384,
        height: 384,
        fit: "inside",
        withoutEnlargement: true,
      })
      .toColourspace("srgb")
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true }),
  ]);
  const trim = cabinet.mode === "face-replacement" ? 0 : cabinet.trim;
  const apertureX = 1 - (2 * trim) / cabinet.width;
  const apertureY = 1 - (2 * trim) / cabinet.height;
  const pigment = hexRgb(cabinet.faceColor ?? "#FFFFFF");
  const exposed: number[][] = [[], [], []];
  const interior: number[][] = [[], [], []];
  const printedChroma: number[][] = [[], [], []];
  const wall: number[] = [];
  const { data, info } = output;
  for (let y = 0; y < info.height; y++) {
    const v = (y0 + ((y + 0.5) * crop.height) / info.height - top) / height;
    for (let x = 0; x < info.width; x++) {
      const u = (x0 + ((x + 0.5) * crop.width) / info.width - left) / width;
      const offset = (y * info.width + x) * 3;
      const r = data[offset]!,
        g = data[offset + 1]!,
        b = data[offset + 2]!;
      // Keep saturated diffusers measurable without counting a lone vivid
      // channel as white. Use the same metric for the surrounding material.
      const intensity = ((r + g + b) / 3 + Math.max(r, g, b)) / 2;
      if (u < 0 || v < 0 || u >= 1 || v >= 1) {
        wall.push(intensity);
        continue;
      }
      const ax = (u - 0.5) / apertureX;
      const ay = (v - 0.5) / apertureY;
      if (Math.abs(ax) > 0.42 || Math.abs(ay) > 0.42) continue;
      const region = ax < -0.125 ? 0 : ax > 0.125 ? 2 : 1;
      interior[region]!.push(intensity);
      const ref =
        (Math.floor(v * source.info.height) * source.info.width +
          Math.floor(u * source.info.width)) *
        3;
      // Only use exposed substrate where the frozen 2D face identifies it.
      // Opaque full-bleed art has no separable background, so evaluate the
      // distributed light across its printed surface instead.
      const ink = [
        source.data[ref]!,
        source.data[ref + 1]!,
        source.data[ref + 2]!,
      ];
      printedChroma[region]!.push(Math.max(...ink) - Math.min(...ink));
      if (pigment.every((c, k) => Math.abs(c - ink[k]!) <= 28))
        exposed[region]!.push(intensity);
    }
  }
  if (wall.length < 10 || interior.reduce((n, zone) => n + zone.length, 0) < 10)
    return false;
  // A saturated red emitter peaks at 170 on this mixed intensity scale.
  // Neutral diffusers must look distinctly luminous, even against dark walls.
  const saturation = (Math.max(...pigment) - Math.min(...pigment)) / 255;
  const ambient = median(wall) + 60;
  const samples = interior.map((zone, i) =>
    exposed[i]!.length >= Math.max(3, zone.length * 0.15) ? exposed[i]! : zone,
  );
  // A hot stripe across the middle can pass all three medians. Allow
  // falloff, but require light to reach most of each sampled panel area.
  return samples.every((zone, i) => {
    if (!zone.length) return false;
    // Saturated full-bleed print can cover a white diffuser completely.
    // The white-only floor would be unattainable even at full transmission.
    const solidInk =
      originalPrint && zone === interior[i] && median(printedChroma[i]!) > 64;
    const threshold = Math.max(
      184 - saturation * 30,
      ambient,
      !solidInk && Math.min(...pigment) >= 220 ? 218 : 0,
    );
    return (
      median(zone) >= threshold && percentile(zone, 0.25) >= threshold * 0.75
    );
  });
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
  const brightness = (offset: number) =>
    (after[offset]! + after[offset + 1]! + after[offset + 2]!) / 3;
  for (let index = 0; index < placement.mask.length; index += 1) {
    const offset = index * 3;
    if (!placement.mask[index]) {
      if (placement.distance[index]! <= 4) {
        nearbyLuminances.push(brightness(offset));
      }
      continue;
    }
    const luminance = brightness(offset);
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
