import { createHash } from "node:crypto";
import type { ActiveProjectMembership } from "./project-http";
import {
  CLEANUP_PREVIEW_GOALS,
  CleanupPreviewError,
  type CleanupPreviewContinuation,
  type CleanupPreviewGoal,
  type GeminiCleanupPreviewResult,
} from "./cleanup-preview";
import {
  createCleanupPreviewContinuationStore,
  type CleanupPreviewContinuationOwner,
  type StoredCleanupPreviewContinuation,
} from "./cleanup-preview-continuation";

const MAX_INPUT_BYTES = 12 * 1024 * 1024;
const requestInFlight = new Set<string>();
const defaultContinuationStore = createCleanupPreviewContinuationStore();

export type CleanupPreviewHttpDependencies = {
  previewAvailable: boolean;
  verifiedActorUserId: () => Promise<string | null>;
  findActiveMembership: (
    actorUserId: string,
  ) => Promise<ActiveProjectMembership | null>;
  loadWorkspace: (
    actorUserId: string,
    projectId: string,
    signId: string,
    photoVersionId: string,
  ) => Promise<unknown>;
  runPreview: (
    image: Uint8Array,
    mimeType: string,
    signal: AbortSignal,
  ) => Promise<GeminiCleanupPreviewResult>;
  runRefine: (
    image: Uint8Array,
    mimeType: string,
    continuation: CleanupPreviewContinuation,
    goal: CleanupPreviewGoal,
    signal: AbortSignal,
  ) => Promise<GeminiCleanupPreviewResult>;
  continuationStore?: ReturnType<typeof createCleanupPreviewContinuationStore>;
  traceId?: () => string;
};

export async function handleCleanupPreview(
  request: Request,
  projectId: string,
  dependencies: CleanupPreviewHttpDependencies,
): Promise<Response> {
  const traceId = dependencies.traceId?.() ?? crypto.randomUUID();
  if (!dependencies.previewAvailable)
    return json({ code: "CLEANUP_PREVIEW_DISABLED", traceId }, 404);
  if (!positiveId(projectId))
    return json({ code: "CLEANUP_BODY_INVALID", traceId }, 400);
  if (!sameOrigin(request))
    return json({ code: "CLEANUP_ORIGIN_INVALID", traceId }, 403);

  const actorUserId = await dependencies.verifiedActorUserId();
  if (!actorUserId)
    return json({ code: "AUTHENTICATION_REQUIRED", traceId }, 401);
  const membership = await dependencies.findActiveMembership(actorUserId);
  if (!membership || membership.actorUserId !== actorUserId)
    return json({ code: "PROJECT_ACCESS_DENIED", traceId }, 403);

  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey || idempotencyKey.length > 200)
    return json({ code: "IDEMPOTENCY_KEY_REQUIRED", traceId }, 400);

  let form: FormData;
  try {
    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (contentLength > MAX_INPUT_BYTES + 64 * 1024)
      return json({ code: "CLEANUP_IMAGE_INVALID", traceId }, 413);
    form = await request.formData();
  } catch {
    return json({ code: "CLEANUP_BODY_INVALID", traceId }, 400);
  }
  const signId = form.get("signId");
  const photoVersionId = form.get("photoVersionId");
  const image = form.get("image");
  const action = form.get("action") ?? "DETECT";
  const continuationId = form.get("continuationId");
  const goal = form.get("goal");
  if (
    !positiveId(signId) ||
    !positiveId(photoVersionId) ||
    !(image instanceof File) ||
    image.size <= 0 ||
    image.size > MAX_INPUT_BYTES ||
    !["image/jpeg", "image/png", "image/webp"].includes(image.type)
  ) {
    return json({ code: "CLEANUP_IMAGE_INVALID", traceId }, 400);
  }
  if (action !== "DETECT" && action !== "REFINE")
    return json({ code: "CLEANUP_BODY_INVALID", traceId }, 400);
  if (
    action === "REFINE" &&
    (typeof continuationId !== "string" ||
      typeof goal !== "string" ||
      !CLEANUP_PREVIEW_GOALS.includes(goal as CleanupPreviewGoal))
  ) {
    return json({ code: "CLEANUP_BODY_INVALID", traceId }, 400);
  }

  let workspace: Record<string, unknown>;
  try {
    const loaded = await dependencies.loadWorkspace(
      actorUserId,
      projectId,
      signId,
      photoVersionId,
    );
    if (!isRecord(loaded)) throw new Error();
    workspace = loaded;
  } catch {
    return json({ code: "CLEANUP_WORKSPACE_FAILED", traceId }, 500);
  }
  if (
    workspace.projectId !== projectId ||
    workspace.organizationId !== membership.organizationId ||
    workspace.signId !== signId ||
    workspace.photoVersionId !== photoVersionId
  ) {
    return json({ code: "PROJECT_ACCESS_DENIED", traceId }, 403);
  }
  if (workspace.sourceCurrent !== true)
    return json({ code: "CLEANUP_SOURCE_STALE", traceId }, 409);

  const owner: CleanupPreviewContinuationOwner = {
    actorUserId,
    organizationId: membership.organizationId,
    projectId,
    signId,
    photoVersionId,
  };
  const store = dependencies.continuationStore ?? defaultContinuationStore;
  let prior: StoredCleanupPreviewContinuation | null = null;
  let imageBytes: Uint8Array;
  try {
    imageBytes = new Uint8Array(await image.arrayBuffer());
  } catch {
    return json({ code: "CLEANUP_IMAGE_INVALID", traceId }, 400);
  }
  if (action === "REFINE") {
    prior = store.read(continuationId as string, owner);
    if (!prior)
      return json(
        { code: "CLEANUP_PREVIEW_CONTINUATION_EXPIRED", traceId },
        409,
      );
    if (prior.continuation.imageHash !== hashImage(imageBytes))
      return json({ code: "CLEANUP_SOURCE_STALE", traceId }, 409);
  }

  const flightKey = `${actorUserId}:${projectId}:${signId}:${photoVersionId}`;
  if (requestInFlight.has(flightKey))
    return json({ code: "CLEANUP_PREVIEW_IN_PROGRESS", traceId }, 409);
  requestInFlight.add(flightKey);
  try {
    const result =
      action === "REFINE"
        ? await dependencies.runRefine(
            imageBytes,
            image.type,
            prior!.continuation,
            goal as CleanupPreviewGoal,
            request.signal,
          )
        : await dependencies.runPreview(imageBytes, image.type, request.signal);
    const nextOwner: StoredCleanupPreviewContinuation = {
      ...owner,
      continuation: result.continuation,
    };
    const nextContinuationId =
      action === "REFINE"
        ? store.rotate(continuationId as string, owner, nextOwner)
        : store.issue(nextOwner);
    if (!nextContinuationId)
      return json(
        { code: "CLEANUP_PREVIEW_CONTINUATION_EXPIRED", traceId },
        409,
      );
    return json(
      {
        traceId,
        preview: {
          imageBase64: Buffer.from(result.png).toString("base64"),
          width: result.width,
          height: result.height,
          detection: result.detection,
          qa: result.qa,
          models: result.models,
          continuationId: nextContinuationId,
        },
      },
      200,
    );
  } catch (error) {
    const code =
      error instanceof CleanupPreviewError ? error.code : "DETECTION_FAILED";
    const reason =
      error instanceof CleanupPreviewError &&
      isSafeProviderReason(error.providerReason)
        ? error.providerReason
        : undefined;
    const status =
      code === "DETECTION_TIMEOUT"
        ? 504
        : code === "CLEANUP_SOURCE_STALE"
          ? 409
          : code === "DETECTION_EMPTY" || code === "DETECTION_AMBIGUOUS"
            ? 422
            : code === "CLEANUP_IMAGE_INVALID"
              ? 400
              : 502;
    return json({ code, ...(reason ? { reason } : {}), traceId }, status);
  } finally {
    requestInFlight.delete(flightKey);
  }
}

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function positiveId(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d{0,18}$/.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSafeProviderReason(value: unknown): value is string {
  return (
    typeof value === "string" &&
    (/^DETECT_HTTP_[1-5]\d\d$/.test(value) ||
      value === "DETECT_NETWORK_ERROR" ||
      value === "FILL_NETWORK_ERROR" ||
      value === "DETECT_BAD_JSON" ||
      value === "DETECT_EMPTY" ||
      value === "MODEL_TIMEOUT")
  );
}

function json(value: unknown, status: number) {
  return Response.json(value, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

function hashImage(image: Uint8Array): string {
  return createHash("sha256").update(image).digest("hex");
}
