import "server-only";

import { createServerSupabaseClient } from "../supabase/server";
import { safeMockupDbCode } from "./mockup-generation-errors";
import type {
  MockupGenerationLifecycleCommandInput,
  MockupGenerationLifecycleHttpDependencies,
  MockupGenerationReviewAcceptCommandInput,
  MockupGenerationRestoreCommandInput,
} from "./mockup-generation-lifecycle-http";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function string(value: unknown): string {
  return typeof value === "string" ? value : "";
}

async function invokeLifecycleCommand(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
  name:
    | "archive_mockup_generation"
    | "restore_mockup_generation_with_artwork"
    | "accept_reviewed_mockup_generation",
  input: MockupGenerationLifecycleCommandInput,
  expectation?: Pick<
    | MockupGenerationRestoreCommandInput
    | MockupGenerationReviewAcceptCommandInput,
    "expectedCurrentGenerationId"
  > &
    Partial<
      Pick<
        MockupGenerationRestoreCommandInput,
        "expectedCurrentArtworkVersionIds"
      >
    >,
): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.rpc(name, {
    p_project_id: input.projectId,
    p_sign_id: input.signId,
    p_photo_version_id: input.photoVersionId,
    p_job_id: input.jobId,
    p_idempotency_key: input.idempotencyKey,
    p_trace_id: input.traceId,
    ...(expectation
      ? {
          p_expected_current_job_id: expectation.expectedCurrentGenerationId,
          ...(expectation.expectedCurrentArtworkVersionIds
            ? {
                p_expected_current_artwork_version_ids:
                  expectation.expectedCurrentArtworkVersionIds,
              }
            : {}),
        }
      : {}),
  });
  if (error) {
    const details = error as { code?: unknown; message?: unknown };
    if (
      details.code === "42501" &&
      details.message === "PROJECT_ACCESS_DENIED"
    ) {
      throw new Error("MOCKUP_ACCESS_DENIED");
    }
    if (
      details.code === "42501" &&
      details.message === "AUTHENTICATION_REQUIRED"
    ) {
      throw new Error("MOCKUP_AUTH_REQUIRED");
    }
    if (
      details.code === "23505" &&
      details.message === "IDEMPOTENCY_CONFLICT"
    ) {
      throw new Error("IDEMPOTENCY_CONFLICT");
    }
    throw new Error(safeMockupDbCode(error));
  }
  const result = record(data);
  if (
    string(result.jobId) !== input.jobId ||
    typeof result.replayed !== "boolean"
  )
    throw new Error("MOCKUP_LIFECYCLE_RESPONSE_INVALID");
  return result;
}

export async function createMockupGenerationLifecycleServerDependencies(): Promise<MockupGenerationLifecycleHttpDependencies> {
  const supabase = await createServerSupabaseClient();
  return {
    async verifiedActorUserId() {
      const { data, error } = await supabase.auth.getClaims();
      return error || typeof data?.claims?.sub !== "string"
        ? null
        : data.claims.sub;
    },
    async archiveCurrentJob(input) {
      const result = await invokeLifecycleCommand(
        supabase,
        "archive_mockup_generation",
        input,
      );
      if (result.archived !== true)
        throw new Error("MOCKUP_LIFECYCLE_RESPONSE_INVALID");
      return {
        jobId: input.jobId,
        archived: true,
        replayed: result.replayed as boolean,
      };
    },
    async restoreArchivedJob(input) {
      const result = await invokeLifecycleCommand(
        supabase,
        "restore_mockup_generation_with_artwork",
        input,
        input,
      );
      if (
        result.restored !== true ||
        !/^([1-9]\d{0,18})$/.test(string(result.artworkVersionId))
      )
        throw new Error("MOCKUP_LIFECYCLE_RESPONSE_INVALID");
      return {
        jobId: input.jobId,
        artworkVersionId: string(result.artworkVersionId),
        restored: true,
        replayed: result.replayed as boolean,
      };
    },
    async acceptReviewedJob(input) {
      const result = await invokeLifecycleCommand(
        supabase,
        "accept_reviewed_mockup_generation",
        input,
        input,
      );
      if (result.accepted !== true)
        throw new Error("MOCKUP_LIFECYCLE_RESPONSE_INVALID");
      return {
        jobId: input.jobId,
        accepted: true,
        replayed: result.replayed as boolean,
      };
    },
  };
}
