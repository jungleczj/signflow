import "server-only";
import { readMockupReviewNotes } from "./mockup-visual-review-provider";
import { readMockupCardElements } from "./mockup-generation-client";
import { verifyMockupTextGeneration } from "./mockup-text-generation-verify";
import {
  readMockupCardTextArtworkVersionIds,
  readMockupCardTextLines,
} from "./mockup-card-update";
import { readMockupCardTextGeometry } from "./mockup-card-text-geometry";
import {
  readRenderedArtworkVersionIds,
  readRenderedTextLineIds,
} from "./mockup-rendered-elements";
import { createMockupTextPreparationDependencies } from "./mockup-text-prepare-server";

import { createHash } from "node:crypto";
import { after } from "next/server";
import { createServerSupabaseClient } from "../supabase/server";
import { createServerSecretSupabaseClient } from "../supabase/server-secret";
import { PROJECT_ASSET_BUCKET, projectAssetObjectPath } from "./project-assets";
import { safeMockupDbCode } from "./mockup-generation-errors";
import type {
  MockupPromptPlacement,
  MockupPromptSpec,
} from "@signflow/vertical-signage";
import type {
  MockupGenerationHttpDependencies,
  MockupGenerationStatus,
} from "./mockup-generation-http";
import {
  executeMockupGenerationJob,
  type ExistingMockupReviewClaim,
  type ExistingMockupReviewState,
  type MockupGenerationClaim,
  type MockupGenerationWorkerDependencies,
  type MockupRetryContext,
} from "./mockup-generation-worker";
import { logMockupGenerationStage } from "./mockup-generation-http";
import { ensurePhotoSceneClassification } from "./photo-scene-classification";
import { runMockupWithLocalContinuation } from "./mockup-local-continuation";
import type {
  MockupVisualReviewProfile,
  MockupVisualReviewResult,
} from "./mockup-visual-review-provider";
import type {
  MockupGenerationSelfAssessment,
  MockupModelProfile,
} from "./mockup-generation-provider";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function string(value: unknown): string {
  return typeof value === "string" ? value : "";
}

const REVIEW_CHECKS = [
  "artworkIdentity",
  "frontFaceShape",
  "oldSignRemoved",
  "dayLightsOff",
  "nightSignPresent",
  "sceneConsistency",
  "returnAppearance",
] as const;

const PREVIOUS_QA_FAILURES = new Set([
  "MOCKUP_OUTPUT_ASPECT_INVALID",
  "MOCKUP_OUTPUT_INVALID",
  "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
  "MOCKUP_DAY_SCENE_NOT_TRANSFORMED",
  "MOCKUP_NIGHT_SCENE_UNCHANGED",
  "MOCKUP_NIGHT_SIGN_NOT_LIT",
  "MOCKUP_NIGHT_LIGHT_NOT_LOCALIZED",
  "MOCKUP_NIGHT_BACKER_INVENTED",
  "MOCKUP_SIGN_FACE_COLOR_MISMATCH",
]);

function previousQaFailure(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || !PREVIOUS_QA_FAILURES.has(value))
    throw new Error("MOCKUP_ATTEMPT_PREPARE_INVALID");
  return value;
}

function storageHttpStatus(error: unknown): number | null {
  const value = record(error);
  const status = value.status;
  return typeof status === "number" &&
    Number.isInteger(status) &&
    status >= 100 &&
    status <= 599
    ? status
    : null;
}

function retryableStorageRead(error: unknown): boolean {
  const value = record(error);
  const status = storageHttpStatus(error) ?? Number(value.statusCode);
  if (Number.isFinite(status))
    return status === 408 || (status >= 500 && status < 600);
  const original = record(value.originalError ?? error);
  const cause = record(original.cause ?? original);
  return [
    "ECONNRESET",
    "ETIMEDOUT",
    "EAI_AGAIN",
    "UND_ERR_SOCKET",
    "UND_ERR_CONNECT_TIMEOUT",
  ].includes(String(cause.code));
}

function retryableStorageUpload(error: unknown): boolean {
  const status = storageHttpStatus(error);
  if (status !== null) return status === 429 || status >= 500;
  const value = record(error);
  const cause = record(value.originalError ?? value.cause ?? error);
  // Only known pre-connection errors qualify. An ambiguous timeout or reset
  // may have reached Storage; it must not trigger an automatic second upload.
  return ["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED"].includes(
    String(cause.code),
  );
}

function previousGeneratorFeedback(
  value: unknown,
): MockupGenerationSelfAssessment | null {
  if (value === null || value === undefined) return null;
  const row = record(value);
  const checks = record(row.checks);
  const failedChecks = Array.isArray(row.failedChecks)
    ? row.failedChecks
    : null;
  const failures = Array.isArray(row.failures) ? row.failures : null;
  if (
    !["PASS", "REJECT", "UNCERTAIN"].includes(String(row.verdict)) ||
    typeof row.confidence !== "number" ||
    !Number.isFinite(row.confidence) ||
    row.confidence < 0 ||
    row.confidence > 1 ||
    Object.keys(checks).length !== REVIEW_CHECKS.length ||
    REVIEW_CHECKS.some(
      (name) => !["PASS", "FAIL", "UNCERTAIN"].includes(String(checks[name])),
    ) ||
    !failedChecks ||
    !failures ||
    failedChecks.some(
      (name) => !REVIEW_CHECKS.includes(name as (typeof REVIEW_CHECKS)[number]),
    ) ||
    failures.some((item) => {
      const failure = record(item);
      return (
        !REVIEW_CHECKS.includes(
          failure.check as (typeof REVIEW_CHECKS)[number],
        ) ||
        typeof failure.reason !== "string" ||
        failure.reason.trim().length < 1 ||
        failure.reason.length > 1024 ||
        typeof failure.fix !== "string" ||
        failure.fix.trim().length < 1 ||
        failure.fix.length > 1024
      );
    }) ||
    typeof row.optimizationNotes !== "string" ||
    row.optimizationNotes.length > 2048
  )
    return null;
  return {
    verdict: row.verdict as MockupGenerationSelfAssessment["verdict"],
    confidence: row.confidence,
    checks: Object.fromEntries(
      REVIEW_CHECKS.map((name) => [name, checks[name]]),
    ) as MockupGenerationSelfAssessment["checks"],
    failedChecks:
      failedChecks as MockupGenerationSelfAssessment["failedChecks"],
    failures: failures as MockupGenerationSelfAssessment["failures"],
    optimizationNotes: row.optimizationNotes,
  };
}

function previousAttemptReview(value: unknown):
  | (Pick<MockupVisualReviewResult, "checks" | "confidence"> &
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
      > &
      Readonly<{
        attemptNo?: number;
        generatorFeedback?: Readonly<
          Partial<Record<"DAY" | "NIGHT", MockupGenerationSelfAssessment>>
        >;
      }>)
  | null {
  if (value === null || value === undefined) return null;
  const row = record(value);
  const checks = record(row.checks);
  if (
    typeof row.confidence !== "number" ||
    !Number.isFinite(row.confidence) ||
    row.confidence < 0 ||
    row.confidence > 1 ||
    Object.keys(checks).length !== REVIEW_CHECKS.length ||
    REVIEW_CHECKS.some(
      (name) => !["PASS", "FAIL", "UNCERTAIN"].includes(String(checks[name])),
    ) ||
    (row.verdict != null &&
      !["PASS", "REJECT", "UNCERTAIN"].includes(String(row.verdict))) ||
    (row.inputHash != null &&
      (typeof row.inputHash !== "string" ||
        !/^[a-f0-9]{64}$/.test(row.inputHash))) ||
    (row.outputHash != null &&
      (typeof row.outputHash !== "string" ||
        !/^[a-f0-9]{64}$/.test(row.outputHash))) ||
    (row.modelId != null &&
      (typeof row.modelId !== "string" ||
        !/^[A-Za-z0-9._:/-]{1,160}$/.test(row.modelId))) ||
    (row.attemptNo != null &&
      (typeof row.attemptNo !== "number" ||
        !Number.isInteger(row.attemptNo) ||
        row.attemptNo < 1 ||
        row.attemptNo > 4))
  )
    throw new Error("MOCKUP_ATTEMPT_PREPARE_INVALID");
  return {
    ...readMockupReviewNotes(row),
    confidence: row.confidence,
    checks: Object.fromEntries(
      REVIEW_CHECKS.map((name) => [name, checks[name]]),
    ) as MockupVisualReviewResult["checks"],
    ...(row.verdict != null
      ? { verdict: row.verdict as MockupVisualReviewResult["verdict"] }
      : {}),
    ...(row.inputHash != null ? { inputHash: row.inputHash as string } : {}),
    ...(row.outputHash != null ? { outputHash: row.outputHash as string } : {}),
    ...(row.modelId != null ? { modelId: row.modelId as string } : {}),
    ...(row.attemptNo != null ? { attemptNo: row.attemptNo as number } : {}),
    ...(() => {
      const raw = record(row.generatorFeedback);
      const day = previousGeneratorFeedback(raw.DAY);
      const night = previousGeneratorFeedback(raw.NIGHT);
      return day || night
        ? {
            generatorFeedback: {
              ...(day ? { DAY: day } : {}),
              ...(night ? { NIGHT: night } : {}),
            },
          }
        : {};
    })(),
  };
}

function existingReviewAsset(value: unknown): {
  path: string;
  hash: string;
  mimeType: string;
} {
  const row = record(value);
  const path = string(row.path);
  const hash = string(row.hash);
  if (
    !/^[1-9]\d{0,18}\/project-assets\/[a-f0-9]{64}$/.test(path) ||
    !/^[a-f0-9]{64}$/.test(hash) ||
    string(row.mimeType) !== "image/png"
  )
    throw new Error("MOCKUP_REVIEW_CLAIM_INVALID");
  return { path, hash, mimeType: "image/png" };
}

function mockupPlacement(value: unknown): MockupPromptPlacement | null {
  if (value === null || value === undefined) return null;
  const row = record(value);
  const { centerX, centerY, widthRatio, heightRatio, rotationDegrees } = row;
  if (
    typeof centerX !== "number" ||
    !Number.isFinite(centerX) ||
    centerX < 0 ||
    centerX > 1 ||
    typeof centerY !== "number" ||
    !Number.isFinite(centerY) ||
    centerY < 0 ||
    centerY > 1 ||
    typeof widthRatio !== "number" ||
    !Number.isFinite(widthRatio) ||
    widthRatio < 0.01 ||
    widthRatio > 1 ||
    (heightRatio !== undefined &&
      (typeof heightRatio !== "number" ||
        !Number.isFinite(heightRatio) ||
        heightRatio <= 0 ||
        heightRatio > 1)) ||
    typeof rotationDegrees !== "number" ||
    !Number.isFinite(rotationDegrees) ||
    rotationDegrees < -180 ||
    rotationDegrees > 180
  ) {
    throw new Error("MOCKUP_JOB_INVALID");
  }
  return {
    centerX,
    centerY,
    widthRatio,
    ...(typeof heightRatio === "number" ? { heightRatio } : {}),
    rotationDegrees,
  };
}

export async function createMockupGenerationServerDependencies(): Promise<MockupGenerationHttpDependencies> {
  const requestStartedAt = Date.now();
  const supabase = await createServerSupabaseClient();
  const workerSupabase = createServerSecretSupabaseClient();
  return {
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      return error || typeof data?.claims?.sub !== "string"
        ? null
        : data.claims.sub;
    },
    async cancelJob(input) {
      const { data, error } = await workerSupabase.rpc(
        "cancel_mockup_generation",
        {
          p_project_id: input.projectId,
          p_job_id: input.jobId,
          p_actor_user_id: input.actorUserId,
          p_candidate_id: input.candidateId,
          p_idempotency_key: input.idempotencyKey,
          p_trace_id: input.traceId,
        },
      );
      if (error)
        throw new Error(
          error.message === "PROJECT_ACCESS_DENIED"
            ? "MOCKUP_PROJECT_ACCESS_DENIED"
            : safeMockupDbCode(error),
        );
      const row = record(data);
      return {
        id: string(row.id),
        status: string(row.status),
        replayed: row.replayed === true,
      };
    },
    async startRefinement(input) {
      const { createAccessControlDeps } = await import(
        "../billing/access-control-server"
      );
      // The charge environment must follow the same billing_mode row as
      // checkout and webhook projections; a hard-coded label would read
      // sandbox entitlements after a switch to live.
      const { getPaddleEnvironment } = await import("../billing/paddle-runtime");
      const chargeEnvironment = await getPaddleEnvironment();
      const { data, error } = await workerSupabase.rpc(
        // No fallback to the old charging RPC if prompt storage is missing.
        "start_mockup_refinement_with_prompt_log",
        {
          p_automatic: input.automatic === true,
          p_project_id: input.projectId,
          p_actor_user_id: input.actorUserId,
          p_current_job_id: input.currentJobId,
          p_idempotency_key: input.idempotencyKey,
          p_trace_id: input.traceId,
          p_environment: chargeEnvironment,
          p_gate_mode: createAccessControlDeps().mode ?? "enforce_subscribers",
        },
      );
      if (error)
        throw new Error(
          error.message === "PROJECT_ACCESS_DENIED"
            ? "MOCKUP_PROJECT_ACCESS_DENIED"
            : safeMockupDbCode(error),
        );
      const row = record(data);
      return {
        id: string(row.id),
        status: string(row.status),
        replayed: row.replayed === true,
      };
    },
    async verifyTextComposition({ actorUserId, projectId, command }) {
      await verifyMockupTextGeneration(
        { actorUserId, projectId, ...command },
        await createMockupTextPreparationDependencies(),
      );
    },
    async startJob(input) {
      const approvedDayScene = input.command.approvedDayScene;
      if (input.command.cardUpdate && approvedDayScene) {
        throw new Error("MOCKUP_CARD_UPDATE_INVALID");
      }
      if (
        !!approvedDayScene !== !!input.approvedDaySceneBytes ||
        (approvedDayScene &&
          createHash("sha256")
            .update(input.approvedDaySceneBytes!)
            .digest("hex") !== approvedDayScene.hash)
      )
        throw new Error("MOCKUP_APPROVED_DAY_SCENE_INVALID");

      // AI credits quota gate: subscriber plans are hard-limited at the plan's
      // monthly credit cap; unsubscribed users keep the no-lockout behaviour.
      // Fail open on a billing outage so a healthy generation is never blocked
      // by telemetry. Imported lazily to avoid admin client on other paths.
      try {
        const { data: workspace, error: accessError } = await supabase.rpc(
          "project_workspace",
          { p_project_id: input.projectId, p_actor_user_id: input.actorUserId },
        );
        if (accessError) throw new Error("MOCKUP_PROJECT_ACCESS_DENIED");
        const org = Number(record(record(workspace).project).organization_id);
        if (Number.isSafeInteger(org) && org > 0) {
          const { createAccessControlDeps } = await import(
            "../billing/access-control-server"
          );
          const { checkAccess } = await import("../billing/access-control");
          const decision = await checkAccess(
            createAccessControlDeps(),
            { organizationId: org },
            { metric: "ai_image_credits_per_month", requested: 1 },
          );
          // Re-throw only the deliberate quota denial; swallow infra errors.
          if (!decision.allowed && decision.reason === "QUOTA_EXCEEDED")
            throw new Error("MOCKUP_CREDIT_QUOTA_EXCEEDED");
        }
      } catch (error) {
        if (
          error instanceof Error &&
          error.message === "MOCKUP_CREDIT_QUOTA_EXCEEDED"
        )
          throw error;
        console.warn("billing.mockup_quota_check_failed", {
          projectId: input.projectId,
          traceId: input.traceId,
        });
      }

      const { data, error } = await workerSupabase.rpc(
        input.command.cardUpdate
          ? "start_mockup_card_generation"
          : "start_mockup_generation",
        {
          p_actor_user_id: input.actorUserId,
          p_project_id: input.projectId,
          p_sign_id: input.command.signId,
          p_photo_version_id: input.command.photoVersionId,
          p_cleanup_version_id: input.command.cleanupVersionId,
          p_artwork_version_id: input.command.artworkVersionId,
          p_manifest: {
            spec: input.command.spec,
            placement: input.command.placement,
            nightView: input.command.nightView,
            promptVersion: input.promptVersion,
            ...(input.command.cardUpdate
              ? { cardUpdate: input.command.cardUpdate }
              : {}),
            ...(approvedDayScene ? { approvedDayScene } : {}),
          },
          p_day_prompt: input.dayPrompt,
          p_night_prompt: input.nightPrompt,
          p_prompt_version: input.promptVersion,
          p_idempotency_key: input.idempotencyKey,
          p_command_hash: input.commandHash,
          p_trace_id: input.traceId,
        },
      );
      if (error) throw new Error(safeMockupDbCode(error));
      const row = record(data);
      if (
        !/^[1-9]\d{0,18}$/.test(string(row.id)) ||
        !/^[1-9]\d{0,18}$/.test(string(row.organizationId))
      )
        throw new Error("MOCKUP_JOB_INVALID");
      if (
        approvedDayScene &&
        input.approvedDaySceneBytes &&
        (!row.replayed || row.status === "QUEUED")
      ) {
        // The RPC authorizes this project and binds the source before any write.
        const path = projectAssetObjectPath(
          string(row.organizationId),
          approvedDayScene.hash,
        );
        const bucket = workerSupabase.storage.from(PROJECT_ASSET_BUCKET);
        try {
          const upload = await bucket.upload(
            path,
            input.approvedDaySceneBytes,
            {
              contentType: "image/png",
              cacheControl: "31536000",
              upsert: false,
            },
          );
          if (upload.error) {
            // A lost response or replay may encounter this immutable hash path.
            const existing = await bucket.download(path);
            if (
              existing.error ||
              !existing.data ||
              existing.data.size > 12 * 1024 * 1024
            )
              throw new Error("MOCKUP_APPROVED_DAY_SCENE_STORE_FAILED");
            const hash = createHash("sha256")
              .update(new Uint8Array(await existing.data.arrayBuffer()))
              .digest("hex");
            if (hash !== approvedDayScene.hash)
              throw new Error("MOCKUP_APPROVED_DAY_SCENE_STORE_FAILED");
          }
        } catch {
          // No worker is scheduled until storage succeeds. QUEUED jobs expire.
          throw new Error("MOCKUP_APPROVED_DAY_SCENE_STORE_FAILED");
        }
      }
      if (row.status === "QUEUED") {
        // A durable dispatcher may only see a job after all external source
        // bytes have been stored. Replays can recover an interrupted upload.
        const ready = await workerSupabase.rpc("mark_mockup_generation_ready", {
          p_job_id: string(row.id),
          p_organization_id: string(row.organizationId),
          p_actor_user_id: input.actorUserId,
          p_idempotency_key: input.idempotencyKey,
          p_command_hash: input.commandHash,
        });
        if (ready.error) throw new Error(safeMockupDbCode(ready.error));
        if (ready.data !== true) throw new Error("MOCKUP_JOB_NOT_READY");
      }
      return {
        id: string(row.id),
        status: string(row.status),
        replayed: row.replayed === true,
        ...(approvedDayScene && row.replayed === true && row.status === "QUEUED"
          ? { scheduleRequired: true }
          : {}),
      };
    },
    async readJob(input): Promise<MockupGenerationStatus | null> {
      const readStartedAt = Date.now();
      const { data, error } = await supabase.rpc("read_mockup_generation", {
        p_project_id: input.projectId,
        p_job_id: input.jobId,
        p_sign_id: input.signId,
        p_photo_version_id: input.photoVersionId,
      });
      if (error) throw new Error(safeMockupDbCode(error));
      if (data === null) return null;
      const row = record(data);
      const status = string(row.status);
      if (
        !/^[1-9]\d{0,18}$/.test(string(row.id)) ||
        (row.cleanupVersionId !== null &&
          !/^[1-9]\d{0,18}$/.test(string(row.cleanupVersionId))) ||
        !/^[1-9]\d{0,18}$/.test(string(row.organizationId)) ||
        !["QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "MANUAL_REVIEW"].includes(
          status,
        )
      )
        throw new Error("MOCKUP_JOB_INVALID");
      if (input.statusOnly) {
        // The resume command only needs the authenticated lease eligibility.
        // Do not fetch or sign images again while trying to wake the worker.
        return {
          id: string(row.id),
          status: status as MockupGenerationStatus["status"],
          canResume: status === "QUEUED" && row.canResume === true,
          cleanupVersionId:
            row.cleanupVersionId === null ? null : string(row.cleanupVersionId),
          dayUrl: null,
          nightUrl: null,
          errorCode: null,
        };
      }
      const terminal = ["SUCCEEDED", "FAILED", "MANUAL_REVIEW"].includes(
        status,
      );
      if (terminal)
        logMockupGenerationStage({
          traceId: input.traceId,
          jobId: string(row.id),
          stage: "read_rpc",
          status: "ok",
          startedAt: readStartedAt,
        });
      const signStartedAt = Date.now();
      const retainedCandidate =
        status === "MANUAL_REVIEW" &&
        (row.errorCode === "MOCKUP_REFINEMENT_UNCHANGED" ||
          row.errorCode === "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED");
      const reviewCandidate =
        retainedCandidate ||
        (status === "MANUAL_REVIEW" &&
          (row.errorCode === "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED" ||
            row.errorCode === "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED" ||
            row.errorCode === "MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED"));
      // Only saved results with a DAY image can appear in the workspace.
      // Diagnostic candidates and transient previews have no such fallback.
      const canDownload =
        status === "SUCCEEDED" ||
        (retainedCandidate && typeof row.dayHash === "string");
      const partialNightCandidate =
        status === "MANUAL_REVIEW" &&
        typeof row.errorCode === "string" &&
        row.errorCode.startsWith("MOCKUP_DAY_FAILED_");
      let signingFailed = false;
      const sign = async (hash: unknown): Promise<string | null> => {
        if (
          (status !== "SUCCEEDED" &&
            !reviewCandidate &&
            !partialNightCandidate) ||
          typeof hash !== "string"
        )
          return null;
        if (!/^[a-f0-9]{64}$/.test(hash))
          throw new Error("MOCKUP_ASSET_INVALID");
        const path = projectAssetObjectPath(string(row.organizationId), hash);
        try {
          const signed = await supabase.storage
            .from(PROJECT_ASSET_BUCKET)
            .createSignedUrl(path, 600);
          if (signed.error || !signed.data?.signedUrl)
            throw new Error("MOCKUP_ASSET_SIGN_FAILED");
          return signed.data.signedUrl;
        } catch {
          signingFailed = true;
          // The project asset route rechecks membership and asset ownership.
          // Keep the terminal job readable even if Storage signing is down.
          return canDownload
            ? `/api/projects/${encodeURIComponent(input.projectId)}/assets/${hash}?download=1`
            : null;
        }
      };
      let dayUrl: string | null;
      let nightUrl: string | null;
      try {
        [dayUrl, nightUrl] = await Promise.all([
          partialNightCandidate ? Promise.resolve(null) : sign(row.dayHash),
          sign(row.nightHash),
        ]);
      } catch (error) {
        logMockupGenerationStage({
          traceId: input.traceId,
          jobId: string(row.id),
          stage: "read_sign",
          status: "failed",
          startedAt: signStartedAt,
          code: safeMockupDbCode(error),
        });
        throw error;
      }
      if (status === "SUCCEEDED" || reviewCandidate || partialNightCandidate)
        logMockupGenerationStage({
          traceId: input.traceId,
          jobId: string(row.id),
          stage: "read_sign",
          status: signingFailed ? "failed" : "ok",
          startedAt: signStartedAt,
          ...(signingFailed ? { code: "MOCKUP_ASSET_SIGN_FAILED" } : {}),
        });
      let preview: MockupGenerationStatus["preview"] = null;
      if (status === "QUEUED" || status === "RUNNING") {
        const previewStartedAt = Date.now();
        const candidate = await supabase.rpc("read_mockup_generation_preview", {
          p_project_id: input.projectId,
          p_job_id: input.jobId,
        });
        // The RPC may exist before its selector dependency is deployed. Keep
        // authenticated job status readable when only this optional view lacks
        // a function; permission and other database failures still propagate.
        if (candidate.error) {
          if (!["PGRST202", "42883"].includes(candidate.error.code))
            throw new Error(safeMockupDbCode(candidate.error));
          logMockupGenerationStage({
            traceId: input.traceId,
            jobId: string(row.id),
            stage: "read_preview",
            status: "skipped",
            startedAt: previewStartedAt,
            code: "MOCKUP_SCHEMA_NOT_DEPLOYED",
          });
        }
        const rawPreview = record(candidate.data);
        if (candidate.data && !candidate.error) {
          const dayHash = rawPreview.dayHash;
          const nightHash = rawPreview.nightHash;
          if (
            string(rawPreview.organizationId) !== string(row.organizationId) ||
            !/^[a-f0-9]{32}$/.test(string(rawPreview.candidateId)) ||
            (dayHash !== null &&
              (typeof dayHash !== "string" ||
                !/^[a-f0-9]{64}$/.test(dayHash))) ||
            (dayHash === null && nightHash === null) ||
            (nightHash !== null &&
              (typeof nightHash !== "string" ||
                !/^[a-f0-9]{64}$/.test(nightHash)))
          )
            throw new Error("MOCKUP_PREVIEW_INVALID");
          const signPreview = async (hash: string): Promise<string | null> => {
            const path = projectAssetObjectPath(
              string(row.organizationId),
              hash,
            );
            try {
              const signed = await supabase.storage
                .from(PROJECT_ASSET_BUCKET)
                .createSignedUrl(path, 600);
              return signed.error ? null : (signed.data?.signedUrl ?? null);
            } catch {
              // The next authorized poll can retry this optional preview.
              // Never let a signing outage hide a recoverable queue.
              return null;
            }
          };
          const [previewDayUrl, previewNightUrl] = await Promise.all([
            typeof dayHash === "string"
              ? signPreview(dayHash)
              : Promise.resolve(null),
            typeof nightHash === "string"
              ? signPreview(nightHash)
              : Promise.resolve(null),
          ]);
          if (previewDayUrl || previewNightUrl)
            preview = {
              candidateId: string(rawPreview.candidateId),
              dayUrl: previewDayUrl,
              nightUrl: previewNightUrl,
            };
        }
      }
      const cardTextLines = readMockupCardTextLines(row.cardTextLines);
      const cardTextGeometry = readMockupCardTextGeometry(row.cardTextLines);
      const cardTextArtworkVersionIds = readMockupCardTextArtworkVersionIds(
        row.cardTextArtworkVersionIds,
      );
      const renderedArtworkVersionIds = readRenderedArtworkVersionIds(
        row.renderedArtworkVersionIds,
      );
      const renderedTextLineIds = readRenderedTextLineIds(
        row.renderedTextLineIds,
      );
      return {
        id: string(row.id),
        cleanupVersionId:
          row.cleanupVersionId === null ? null : string(row.cleanupVersionId),
        status: status as MockupGenerationStatus["status"],
        dayUrl,
        nightUrl,
        ...(status === "QUEUED" && row.canResume === true
          ? { canResume: true }
          : {}),
        ...(row.canRefine === true ? { canRefine: true } : {}),
        ...(typeof row.autoRefine === "boolean"
          ? { autoRefine: row.autoRefine }
          : {}),
        ...(row.autoRefine === true &&
        typeof row.dayHash === "string" &&
        /^[a-f0-9]{64}$/.test(row.dayHash) &&
        (row.nightView !== true ||
          (typeof row.nightHash === "string" &&
            /^[a-f0-9]{64}$/.test(row.nightHash)))
          ? {
              cancelCandidateId: createHash("md5")
                .update(`${row.dayHash}:${row.nightHash ?? ""}`)
                .digest("hex"),
            }
          : {}),
        ...(readMockupCardElements(row.cardElements)
          ? { cardElements: readMockupCardElements(row.cardElements) }
          : {}),
        ...(typeof record(row.refinementRequired).day === "boolean" &&
        typeof record(row.refinementRequired).night === "boolean"
          ? {
              refinementRequired: row.refinementRequired as {
                day: boolean;
                night: boolean;
              },
            }
          : {}),
        ...(status === "QUEUED" || status === "RUNNING" ? { preview } : {}),
        placement: mockupPlacement(row.placement),
        ...(row.spec && typeof row.spec === "object" && !Array.isArray(row.spec)
          ? { spec: row.spec as MockupPromptSpec }
          : {}),
        ...(typeof row.nightView === "boolean"
          ? { nightView: row.nightView }
          : {}),
        ...(typeof row.artworkVersionId === "string" &&
        /^[1-9]\d{0,18}$/.test(row.artworkVersionId)
          ? { artworkVersionId: row.artworkVersionId }
          : {}),
        ...(cardTextLines ? { cardTextLines } : {}),
        ...(cardTextGeometry ? { cardTextGeometry } : {}),
        ...(cardTextArtworkVersionIds ? { cardTextArtworkVersionIds } : {}),
        ...(renderedArtworkVersionIds ? { renderedArtworkVersionIds } : {}),
        ...(renderedTextLineIds ? { renderedTextLineIds } : {}),
        errorCode: typeof row.errorCode === "string" ? row.errorCode : null,
      };
    },
    scheduleJob(jobId, traceId) {
      after(async () => {
        const startedAt = Date.now();
        try {
          const development = process.env.NODE_ENV === "development";
          const deadlineAt = development
            ? Number.POSITIVE_INFINITY
            : requestStartedAt + 270_000;
          const retry: MockupRetryContext = {};
          const status = await runMockupWithLocalContinuation({
            jobId,
            traceId,
            development,
            deadlineAt,
            execute: (queuedJobId, queuedTraceId) =>
              executeMockupGenerationJob(
                queuedJobId,
                queuedTraceId,
                createMockupGenerationWorkerDependencies(),
                deadlineAt,
                retry,
              ),
          });
          logMockupGenerationStage({
            traceId,
            jobId,
            stage: "scheduled_callback",
            status:
              status === "FAILED"
                ? "failed"
                : status === "SKIPPED"
                  ? "skipped"
                  : "ok",
            startedAt,
          });
        } catch (error) {
          logMockupGenerationStage({
            traceId,
            jobId,
            stage: "scheduled_callback",
            status: "failed",
            startedAt,
            code: safeMockupDbCode(error),
          });
        }
      });
    },
  };
}

export function createMockupGenerationWorkerDependencies(): MockupGenerationWorkerDependencies {
  const supabase = createServerSecretSupabaseClient();
  const bucket = supabase.storage.from(PROJECT_ASSET_BUCKET);
  // The database lease is authoritative. Keep the local identity to check
  // completion replies and to scope best-effort credit settlement.
  const claims = new Map<
    string,
    { organizationId: string; leaseToken: string; refinement: boolean }
  >();
  const promptContexts = new Map<
    string,
    { jobId: string; leaseToken: string }
  >();
  async function rpc(
    name: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    const { data, error } = await supabase.rpc(name, args);
    if (error) throw new Error(safeMockupDbCode(error));
    return data;
  }
  async function attemptStatus(
    input: {
      jobId: string;
      leaseToken: string;
      attemptNo: number;
      traceId: string;
    },
    value: unknown,
  ): Promise<"SKIPPED" | "QUEUED" | "SUCCEEDED" | "MANUAL_REVIEW"> {
    const result = record(value);
    const status = result.status;
    if (status === "SUCCEEDED" || status === "MANUAL_REVIEW") return status;
    if (status !== "QUEUED") throw new Error("MOCKUP_ATTEMPT_COMPLETE_INVALID");
    if (input.attemptNo < 3) return status;
    // Until schema 180, both attempt RPCs requeue after three rejections
    // with no eligible candidate. Mirror publish_best's empty branch under
    // a new lease. Never reserve an attempt or run a provider in this path.
    // A recovery callback may start at attempt 3. Returning QUEUED here
    // would re-enter prepareAttempt on a stale or already claimed job.
    const previous = claims.get(input.jobId);
    if (
      input.attemptNo !== 3 ||
      result.jobId !== input.jobId ||
      result.selection !== "TRY_EVALUATED_FALLBACK" ||
      result.selectedAttemptNo !== null ||
      result.replayed !== false ||
      !previous ||
      previous.leaseToken !== input.leaseToken
    )
      return "SKIPPED";
    const next = record(
      await rpc("claim_mockup_generation", { p_job_id: input.jobId }),
    );
    if (
      next.jobId !== input.jobId ||
      next.organizationId !== previous.organizationId ||
      typeof next.leaseToken !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(next.leaseToken) ||
      next.leaseToken === previous.leaseToken
    )
      return "SKIPPED";
    await rpc("complete_mockup_generation", {
      p_job_id: input.jobId,
      p_lease_token: next.leaseToken,
      p_status: "MANUAL_REVIEW",
      p_day: null,
      p_night: null,
      p_error_code: "MOCKUP_AI_REVIEW_NO_ELIGIBLE_CANDIDATE",
      p_trace_id: input.traceId,
    });
    claims.delete(input.jobId);
    return "MANUAL_REVIEW";
  }
  return {
    apiKey: process.env.GEMINI_API_KEY ?? "",
    async prepareAttempt(jobId, leaseToken, traceId) {
      const value = await rpc("prepare_mockup_generation_attempt", {
        p_job_id: jobId,
        p_lease_token: leaseToken,
        p_trace_id: traceId,
      });
      const row = record(value);
      if (row.state === "TERMINAL") {
        if (row.status !== "SUCCEEDED" && row.status !== "MANUAL_REVIEW")
          throw new Error("MOCKUP_ATTEMPT_PREPARE_INVALID");
        return { state: "TERMINAL", status: row.status };
      }
      if (
        row.state !== "READY" ||
        !Number.isInteger(row.attemptNo) ||
        typeof row.attemptNo !== "number" ||
        row.attemptNo < 1 ||
        row.attemptNo > 3 ||
        row.phase !== "PRIMARY" ||
        !Number.isSafeInteger(row.remainingBudgetMicros) ||
        !Number.isSafeInteger(row.reservedCostMicros) ||
        !record(row.profile).modelId
      )
        throw new Error("MOCKUP_ATTEMPT_PREPARE_INVALID");
      const priorReview = previousAttemptReview(row.previousReview);
      const priorQaFailure = previousQaFailure(row.previousQaFailure);
      if (
        row.attemptNo === 1 &&
        (priorReview !== null || priorQaFailure !== null)
      )
        throw new Error("MOCKUP_ATTEMPT_PREPARE_INVALID");
      if (
        priorReview?.attemptNo !== undefined &&
        priorReview.attemptNo !== row.attemptNo - 1
      )
        throw new Error("MOCKUP_ATTEMPT_PREPARE_INVALID");
      return {
        state: "READY",
        attemptNo: row.attemptNo,
        phase: row.phase,
        profile: row.profile as MockupModelProfile,
        remainingBudgetMicros: row.remainingBudgetMicros as number,
        reservedCostMicros: row.reservedCostMicros as number,
        previousReview: priorReview,
        previousQaFailure: priorQaFailure,
        ...(row.retainCandidates === true ? { retainCandidates: true } : {}),
      };
    },
    async recordCandidate(input) {
      const recorded = await rpc("record_mockup_generation_candidate", {
        p_job_id: input.jobId,
        p_lease_token: input.leaseToken,
        p_attempt_no: input.attemptNo,
        p_mode: input.mode,
        p_result: input.result,
        p_qa_passed: input.qaPassed === true,
      });
      if (recorded !== true) throw new Error("MOCKUP_CANDIDATE_NOT_RECORDED");
    },
    async recordDayPreview(input) {
      const { data, error } = await supabase
        .rpc("record_mockup_day_preview", {
          p_job_id: input.jobId,
          p_lease_token: input.leaseToken,
          p_attempt_no: input.attemptNo,
          p_day_hash: input.dayHash,
        })
        .abortSignal(AbortSignal.timeout(1_500));
      if (error) throw new Error(safeMockupDbCode(error));
      if (data !== true) throw new Error("MOCKUP_PREVIEW_NOT_RECORDED");
    },
    async completeAttempt(input) {
      const { comparison, currentReview, ...review } = input.review;
      const refinement = claims.get(input.jobId)?.refinement === true;
      if (refinement && (!comparison || !currentReview))
        throw new Error("MOCKUP_ATTEMPT_REVIEW_INVALID");
      const value = await rpc(
        refinement
          ? "complete_mockup_refinement_attempt"
          : "complete_mockup_generation_attempt",
        {
          p_job_id: input.jobId,
          p_lease_token: input.leaseToken,
          p_attempt_no: input.attemptNo,
          p_day: input.day,
          p_night: input.night,
          p_review: review,
          p_generation_cost_micros: input.generationCostMicros,
          p_trace_id: input.traceId,
          ...(refinement
            ? { p_comparison: comparison, p_current_review: currentReview }
            : {}),
        },
      );
      return attemptStatus(input, value);
    },
    async failAttempt(input) {
      const value = await rpc("fail_mockup_generation_attempt", {
        p_job_id: input.jobId,
        p_lease_token: input.leaseToken,
        p_attempt_no: input.attemptNo,
        p_error_code: input.errorCode,
        p_generation_cost_micros: input.generationCostMicros,
        p_trace_id: input.traceId,
      });
      return attemptStatus(input, value);
    },
    async loadReviewProfile(jobId, leaseToken) {
      const value = await rpc("mockup_ai_review_profile", {
        p_job_id: jobId,
        p_lease_token: leaseToken,
      });
      return record(value) as MockupVisualReviewProfile;
    },
    async completeReviewedJob(input) {
      const value = await rpc("complete_mockup_ai_review", {
        p_job_id: input.jobId,
        p_lease_token: input.leaseToken,
        p_day: input.day,
        p_night: input.night,
        p_review: input.review,
        p_trace_id: input.traceId,
      });
      const status = string(record(value).status);
      if (status !== "SUCCEEDED" && status !== "MANUAL_REVIEW")
        throw new Error("MOCKUP_REVIEW_COMPLETE_INVALID");
      return status;
    },
    async claimExistingReview(jobId) {
      const value = await rpc("claim_existing_mockup_ai_review", {
        p_job_id: jobId,
      });
      const row = record(value);
      const state = string(row.state);
      const returnedJobId = string(row.jobId) || jobId;
      if (
        state === "COMPLETE" ||
        state === "AMBIGUOUS" ||
        state === "IN_PROGRESS"
      ) {
        return { state, jobId: returnedJobId } as ExistingMockupReviewState;
      }
      const claimToken = string(row.claimToken);
      if (
        state !== "CLAIMED" ||
        !/^[0-9a-f-]{36}$/i.test(claimToken) ||
        !record(row.profile).routeKey ||
        !record(row.spec).signType
      )
        throw new Error("MOCKUP_REVIEW_CLAIM_INVALID");
      const placement = mockupPlacement(row.placement);
      if (!placement) throw new Error("MOCKUP_REVIEW_CLAIM_INVALID");
      return {
        state: "CLAIMED",
        claimToken,
        jobId: returnedJobId,
        organizationId: string(row.organizationId),
        projectId: string(row.projectId),
        signId: string(row.signId),
        photoVersionId: string(row.photoVersionId),
        cleanPlate: existingReviewAsset(row.cleanPlate),
        artwork: existingReviewAsset(row.artwork),
        day: existingReviewAsset(row.day),
        night:
          row.night === null || row.night === undefined
            ? null
            : existingReviewAsset(row.night),
        spec: row.spec as MockupPromptSpec,
        placement,
        profile: row.profile as unknown as MockupVisualReviewProfile,
      } as ExistingMockupReviewClaim;
    },
    async beginExistingReview(jobId, claimToken) {
      await rpc("begin_existing_mockup_ai_review", {
        p_job_id: jobId,
        p_claim_token: claimToken,
      });
    },
    async completeExistingReview(input) {
      const value = await rpc("complete_existing_mockup_ai_review", {
        p_job_id: input.jobId,
        p_claim_token: input.claimToken,
        p_review: input.review,
        p_trace_id: input.traceId,
      });
      const status = string(record(value).status);
      if (status !== "SUCCEEDED" && status !== "MANUAL_REVIEW")
        throw new Error("MOCKUP_REVIEW_COMPLETE_INVALID");
      return status;
    },
    async resolvePhotoScene(photoVersionId) {
      // New renders require the original photo's image-model label. A missing
      // migration must stop before a paid render instead of taking the legacy
      // full-frame path for a NIGHT photograph.
      const context = promptContexts.get(photoVersionId);
      return ensurePhotoSceneClassification(
        photoVersionId,
        undefined,
        undefined,
        context
          ? async (request) => {
              const recorded = await rpc("record_ai_image_request_prompt", {
                p_job_kind: "MOCKUP",
                p_job_id: context.jobId,
                p_lease_token: context.leaseToken,
                p_attempt_no: null,
                p_stage: "CLASSIFY",
                p_mode: "SOURCE",
                p_request: request,
              });
              if (recorded !== request.requestId)
                throw new Error("AI_PROMPT_WRITE_UNCONFIRMED");
            }
          : undefined,
      );
    },
    async recordProviderRequest(input) {
      const recorded = await rpc("record_ai_image_request_prompt", {
        p_job_kind: input.jobKind,
        p_job_id: input.jobId,
        p_lease_token: input.leaseToken,
        p_attempt_no: input.attemptNo,
        p_stage: input.stage,
        p_mode: input.mode,
        p_request: input.request,
      });
      if (recorded !== input.request.requestId)
        throw new Error("AI_PROMPT_WRITE_UNCONFIRMED");
    },
    async claimJob(jobId): Promise<MockupGenerationClaim | null> {
      const value = await rpc("claim_mockup_generation", { p_job_id: jobId });
      if (value === null) return null;
      const row = record(value);
      if (
        row.jobId !== jobId ||
        typeof row.leaseToken !== "string" ||
        !/^[0-9a-f-]{36}$/i.test(row.leaseToken)
      )
        throw new Error("MOCKUP_CLAIM_INVALID");
      const claim = row as MockupGenerationClaim;
      promptContexts.set(claim.photoVersionId, {
        jobId,
        leaseToken: claim.leaseToken,
      });
      if (row.refinement != null) {
        const refine = record(row.refinement),
          required = record(refine.required);
        if (
          !/^[1-9]\d{0,18}$/.test(string(refine.parentJobId)) ||
          typeof required.day !== "boolean" ||
          typeof required.night !== "boolean"
        )
          throw new Error("MOCKUP_REFINEMENT_INVALID");
        for (const asset of [refine.currentDay, refine.currentNight])
          if (asset != null) existingReviewAsset(asset);
        previousAttemptReview(refine.previousReview);
        previousAttemptReview(refine.currentReview);
        previousQaFailure(refine.previousQaFailure);
      }
      if (
        typeof claim.organizationId === "string" &&
        /^[1-9]\d*$/.test(claim.organizationId)
      )
        claims.set(jobId, {
          organizationId: claim.organizationId,
          leaseToken: claim.leaseToken,
          refinement: Boolean(claim.refinement),
        });
      return claim;
    },
    async loadBlob(path) {
      // The key is immutable and the worker verifies its hash. A transient
      // read failure must not force another render of an already saved image.
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const { data, error } = await bucket.download(path);
          if (error) throw error;
          if (!data || data.size > 12 * 1024 * 1024) break;
          return new Uint8Array(await data.arrayBuffer());
        } catch (error) {
          if (attempt > 0 || !retryableStorageRead(error)) break;
        }
      }
      throw new Error("MOCKUP_ASSET_READ_FAILED");
    },
    async storeBlob(path, bytes) {
      const upload = async () => {
        try {
          return await bucket.upload(path, bytes, {
            contentType: "image/png",
            cacheControl: "31536000",
            upsert: false,
          });
        } catch (error) {
          return { error };
        }
      };
      const existingState = async (): Promise<
        "MATCH" | "ABSENT" | "UNKNOWN"
      > => {
        try {
          const existing = await bucket.download(path);
          if (existing.data && !existing.error) {
            if (existing.data.size > 12 * 1024 * 1024) return "UNKNOWN";
            const hash = createHash("sha256")
              .update(new Uint8Array(await existing.data.arrayBuffer()))
              .digest("hex");
            return path.endsWith(`/${hash}`) ? "MATCH" : "UNKNOWN";
          }
          return storageHttpStatus(existing.error) === 404
            ? "ABSENT"
            : "UNKNOWN";
        } catch {
          return "UNKNOWN";
        }
      };
      const first = await upload();
      if (!first.error) return;
      const firstRead = await existingState();
      if (firstRead === "MATCH") return;
      const retryable =
        firstRead === "ABSENT" && retryableStorageUpload(first.error);
      console.warn("mockup.storage.upload_failed", {
        status: storageHttpStatus(first.error),
        readback: firstRead,
        retryable,
      });
      if (!retryable) throw new Error("MOCKUP_ASSET_WRITE_FAILED");
      const second = await upload();
      if (!second.error || (await existingState()) === "MATCH") return;
      console.warn("mockup.storage.upload_failed", {
        status: storageHttpStatus(second.error),
        readback: "UNCONFIRMED",
        retryable: false,
      });
      throw new Error("MOCKUP_ASSET_WRITE_FAILED");
    },
    async completeJob(input) {
      await rpc("complete_mockup_generation", {
        p_job_id: input.jobId,
        p_lease_token: input.leaseToken,
        p_status: input.status,
        p_day: input.day,
        p_night: input.night,
        p_error_code: input.errorCode,
        p_trace_id: input.traceId,
      });
      // AI Image Credit accounting (ADR-0002): charge exactly one credit only
      // for a successfully saved & QA-passed result (SUCCEEDED). FAILED and
      // MANUAL_REVIEW are not accepted results and must not consume a credit.
      // Billing is best-effort: a ledger outage never fails a committed job.
      const paidRefinement = claims.get(input.jobId)?.refinement;
      const org = Number(claims.get(input.jobId)?.organizationId);
      claims.delete(input.jobId);
      if (
        !Number.isSafeInteger(org) ||
        org <= 0 ||
        input.status !== "SUCCEEDED" ||
        paidRefinement
      )
        return;
      try {
        const { createAccessControlDeps } = await import(
          "../billing/access-control-server"
        );
        const { recordActionUsage } = await import("../billing/access-control");
        await recordActionUsage(
          createAccessControlDeps(),
          { organizationId: org },
          {
            metric: "ai_image_credits_per_month",
            quantity: 1,
            idempotencyKey: `mockup:${input.jobId}:credit`,
            sourceObjectId: input.jobId,
            providerCostCents: 24, // $0.22 provider + $0.02 worker/storage (ADR-0002)
          },
        );
      } catch {
        console.warn("billing.mockup_credit_record_failed", {
          jobId: input.jobId,
          traceId: input.traceId,
        });
      }
    },
  };
}
