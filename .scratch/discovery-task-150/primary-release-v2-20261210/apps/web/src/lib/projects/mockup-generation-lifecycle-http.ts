export type MockupGenerationLifecycleCommandInput = Readonly<{
  actorUserId: string;
  projectId: string;
  signId: string;
  photoVersionId: string;
  jobId: string;
  idempotencyKey: string;
  traceId: string;
}>;

export type MockupGenerationRestoreCommandInput =
  MockupGenerationLifecycleCommandInput &
    Readonly<{
      expectedCurrentGenerationId: string | null;
      expectedCurrentArtworkVersionIds: readonly string[];
    }>;

export type MockupGenerationReviewAcceptCommandInput =
  MockupGenerationLifecycleCommandInput &
    Readonly<{ expectedCurrentGenerationId: string | null }>;

export interface MockupGenerationLifecycleHttpDependencies {
  verifiedActorUserId(): Promise<string | null>;
  archiveCurrentJob(
    input: MockupGenerationLifecycleCommandInput,
  ): Promise<Readonly<{ jobId: string; archived: true; replayed: boolean }>>;
  restoreArchivedJob(input: MockupGenerationRestoreCommandInput): Promise<
    Readonly<{
      jobId: string;
      artworkVersionId: string;
      restored: true;
      replayed: boolean;
    }>
  >;
  acceptReviewedJob(
    input: MockupGenerationReviewAcceptCommandInput,
  ): Promise<Readonly<{ jobId: string; accepted: true; replayed: boolean }>>;
  traceId?(): string;
}

const isId = (value: unknown): value is string =>
  typeof value === "string" && /^[1-9]\d{0,18}$/.test(value);

function isSortedPositiveIdList(value: unknown): value is readonly string[] {
  if (!Array.isArray(value)) return false;
  let previous: bigint | null = null;
  for (const candidate of value) {
    if (!isId(candidate)) return false;
    const current = BigInt(candidate);
    if (previous !== null && current <= previous) return false;
    previous = current;
  }
  return true;
}

type LifecycleOperation = "ARCHIVE" | "RESTORE" | "ACCEPT_REVIEW";

async function handleLifecycleCommand(
  request: Request,
  projectId: string,
  dependencies: MockupGenerationLifecycleHttpDependencies,
  operation: LifecycleOperation,
): Promise<Response> {
  const traceId = dependencies.traceId?.() ?? crypto.randomUUID();
  const startedAt = Date.now();
  const response = (body: Record<string, unknown>, status = 200) =>
    Response.json(
      { ...body, traceId },
      { status, headers: { "cache-control": "private, no-store" } },
    );

  try {
    const actorUserId = await dependencies.verifiedActorUserId();
    if (!actorUserId) return response({ code: "AUTHENTICATION_REQUIRED" }, 401);

    const idempotencyKey = request.headers.get("idempotency-key")?.trim();
    if (!idempotencyKey || idempotencyKey.length > 200)
      return response({ code: "IDEMPOTENCY_KEY_REQUIRED" }, 400);
    if (!isId(projectId)) return response({ code: "MOCKUP_BODY_INVALID" }, 400);

    const raw = await request.text();
    if (raw.length > 2_000)
      return response({ code: "MOCKUP_BODY_INVALID" }, 400);
    let body: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
        return response({ code: "MOCKUP_BODY_INVALID" }, 400);
      body = parsed as Record<string, unknown>;
    } catch {
      return response({ code: "MOCKUP_BODY_INVALID" }, 400);
    }

    if (!isId(body.signId) || !isId(body.photoVersionId) || !isId(body.jobId))
      return response({ code: "MOCKUP_BODY_INVALID" }, 400);

    const input: MockupGenerationLifecycleCommandInput = {
      actorUserId,
      projectId,
      signId: body.signId,
      photoVersionId: body.photoVersionId,
      jobId: body.jobId,
      idempotencyKey,
      traceId,
    };

    let result:
      | Readonly<{ jobId: string; archived: true; replayed: boolean }>
      | Readonly<{
          jobId: string;
          artworkVersionId: string;
          restored: true;
          replayed: boolean;
        }>
      | Readonly<{ jobId: string; accepted: true; replayed: boolean }>;
    if (operation === "ARCHIVE") {
      result = await dependencies.archiveCurrentJob(input);
    } else {
      const expectedCurrentGenerationId =
        body.expectedCurrentGenerationId === null
          ? null
          : isId(body.expectedCurrentGenerationId)
            ? body.expectedCurrentGenerationId
            : undefined;
      if (expectedCurrentGenerationId === undefined)
        return response({ code: "MOCKUP_BODY_INVALID" }, 400);
      if (operation === "ACCEPT_REVIEW") {
        result = await dependencies.acceptReviewedJob({
          ...input,
          expectedCurrentGenerationId,
        });
      } else {
        const expectedCurrentArtworkVersionIds = isSortedPositiveIdList(
          body.expectedCurrentArtworkVersionIds,
        )
          ? body.expectedCurrentArtworkVersionIds
          : undefined;
        if (expectedCurrentArtworkVersionIds === undefined)
          return response({ code: "MOCKUP_BODY_INVALID" }, 400);
        result = await dependencies.restoreArchivedJob({
          ...input,
          expectedCurrentGenerationId,
          expectedCurrentArtworkVersionIds,
        });
      }
    }
    if (
      result.jobId !== input.jobId ||
      (operation === "RESTORE" &&
        (!isId((result as { artworkVersionId?: unknown }).artworkVersionId) ||
          (result as { restored?: unknown }).restored !== true)) ||
      (operation === "ACCEPT_REVIEW" &&
        (result as { accepted?: unknown }).accepted !== true)
    )
      return response({ code: "MOCKUP_LIFECYCLE_RESPONSE_INVALID" }, 500);

    console.info("mockup.generation.lifecycle", {
      traceId,
      jobId: input.jobId,
      operation,
      status: "ok",
      durationMs: Math.max(0, Date.now() - startedAt),
    });
    return response({ ...result });
  } catch (error) {
    const code = safeLifecycleCode(error);
    console.warn("mockup.generation.lifecycle", {
      traceId,
      operation,
      status: "failed",
      durationMs: Math.max(0, Date.now() - startedAt),
      code,
    });
    if (code === "MOCKUP_SCHEMA_NOT_DEPLOYED") return response({ code }, 503);
    if (
      code === "MOCKUP_GENERATION_JOB_NOT_FOUND" ||
      code === "MOCKUP_ARTWORK_VERSION_NOT_FOUND"
    )
      return response({ code }, 404);
    if (code === "MOCKUP_AUTH_REQUIRED") return response({ code }, 401);
    if (code === "MOCKUP_ACCESS_DENIED") return response({ code }, 403);
    if (code === "MOCKUP_LIFECYCLE_COMMAND_INVALID")
      return response({ code }, 400);
    if (code === "MOCKUP_REVIEW_COMMAND_INVALID")
      return response({ code }, 400);
    if (
      code === "MOCKUP_GENERATION_NOT_CURRENT" ||
      code === "MOCKUP_GENERATION_CURRENT_CONFLICT" ||
      code === "MOCKUP_ARTWORK_ASSIGNMENT_CONFLICT" ||
      code === "MOCKUP_ARTWORK_ASSIGNMENT_STALE" ||
      code === "MOCKUP_GENERATION_NOT_READY" ||
      code === "MOCKUP_SOURCE_STALE" ||
      code === "MOCKUP_REVIEW_NOT_READY" ||
      code === "MOCKUP_REVIEW_STALE" ||
      code === "MOCKUP_JOB_ALREADY_RUNNING" ||
      code === "IDEMPOTENCY_CONFLICT"
    )
      return response({ code }, 409);
    return response({ code: "MOCKUP_LIFECYCLE_FAILED" }, 500);
  }
}

export function handleMockupGenerationArchive(
  request: Request,
  projectId: string,
  dependencies: MockupGenerationLifecycleHttpDependencies,
): Promise<Response> {
  return handleLifecycleCommand(request, projectId, dependencies, "ARCHIVE");
}

export function handleMockupGenerationRestore(
  request: Request,
  projectId: string,
  dependencies: MockupGenerationLifecycleHttpDependencies,
): Promise<Response> {
  return handleLifecycleCommand(request, projectId, dependencies, "RESTORE");
}

export function handleMockupGenerationReviewAccept(
  request: Request,
  projectId: string,
  dependencies: MockupGenerationLifecycleHttpDependencies,
): Promise<Response> {
  return handleLifecycleCommand(
    request,
    projectId,
    dependencies,
    "ACCEPT_REVIEW",
  );
}

function safeLifecycleCode(error: unknown): string {
  if (
    error instanceof Error &&
    (/^MOCKUP_[A-Z0-9_]{1,80}$/.test(error.message) ||
      error.message === "IDEMPOTENCY_CONFLICT")
  )
    return error.message;
  return "MOCKUP_INTERNAL_ERROR";
}
