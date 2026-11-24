import "server-only";
import { verifyMockupTextGeneration } from "./mockup-text-generation-verify";
import {
  readMockupCardTextArtworkVersionIds,
  readMockupCardTextLines,
} from "./mockup-card-update";
import { readMockupCardTextGeometry } from "./mockup-card-text-geometry";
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
} from "./mockup-generation-worker";
import { logMockupGenerationStage } from "./mockup-generation-http";
import { ensurePhotoSceneClassification } from "./photo-scene-classification";
import type { MockupVisualReviewProfile } from "./mockup-visual-review-provider";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function string(value: unknown): string {
  return typeof value === "string" ? value : "";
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
  const supabase = await createServerSupabaseClient();
  const workerSupabase = createServerSecretSupabaseClient();
  return {
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      return error || typeof data?.claims?.sub !== "string"
        ? null
        : data.claims.sub;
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
      const reviewCandidate =
        status === "MANUAL_REVIEW" &&
        (row.errorCode === "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED" ||
          row.errorCode === "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED" ||
          row.errorCode === "MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED");
      const partialNightCandidate =
        status === "MANUAL_REVIEW" &&
        typeof row.errorCode === "string" &&
        row.errorCode.startsWith("MOCKUP_DAY_FAILED_");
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
        const signed = await supabase.storage
          .from(PROJECT_ASSET_BUCKET)
          .createSignedUrl(path, 600);
        if (signed.error || !signed.data?.signedUrl)
          throw new Error("MOCKUP_ASSET_SIGN_FAILED");
        return signed.data.signedUrl;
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
          status: "ok",
          startedAt: signStartedAt,
        });
      const cardTextLines = readMockupCardTextLines(row.cardTextLines);
      const cardTextGeometry = readMockupCardTextGeometry(row.cardTextLines);
      const cardTextArtworkVersionIds = readMockupCardTextArtworkVersionIds(
        row.cardTextArtworkVersionIds,
      );
      return {
        id: string(row.id),
        cleanupVersionId:
          row.cleanupVersionId === null ? null : string(row.cleanupVersionId),
        status: status as MockupGenerationStatus["status"],
        dayUrl,
        nightUrl,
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
        errorCode: typeof row.errorCode === "string" ? row.errorCode : null,
      };
    },
    scheduleJob(jobId, traceId) {
      after(async () => {
        const startedAt = Date.now();
        try {
          const status = await executeMockupGenerationJob(
            jobId,
            traceId,
            createMockupGenerationWorkerDependencies(),
          );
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
  async function rpc(
    name: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    const { data, error } = await supabase.rpc(name, args);
    if (error) throw new Error(safeMockupDbCode(error));
    return data;
  }
  return {
    apiKey: process.env.GEMINI_API_KEY ?? "",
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
      return ensurePhotoSceneClassification(photoVersionId);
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
      return row as MockupGenerationClaim;
    },
    async loadBlob(path) {
      const { data, error } = await bucket.download(path);
      if (error || !data || data.size > 12 * 1024 * 1024)
        throw new Error("MOCKUP_ASSET_READ_FAILED");
      return new Uint8Array(await data.arrayBuffer());
    },
    async storeBlob(path, bytes) {
      const result = await bucket.upload(path, bytes, {
        contentType: "image/png",
        cacheControl: "31536000",
        upsert: false,
      });
      if (!result.error) return;
      // Content-addressed paths may already exist after a lost response.
      const existing = await bucket.download(path);
      if (
        existing.error ||
        !existing.data ||
        existing.data.size > 12 * 1024 * 1024
      )
        throw new Error("MOCKUP_ASSET_WRITE_FAILED");
      const hash = createHash("sha256")
        .update(new Uint8Array(await existing.data.arrayBuffer()))
        .digest("hex");
      if (!path.endsWith(`/${hash}`))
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
    },
  };
}
