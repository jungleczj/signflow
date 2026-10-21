import type { ActiveProjectMembership } from "./project-http";
import type { ImageCleanupCapability } from "./image-cleanup-provider";
import { mockupWorkspaceFromApi } from "./mockup-read-model";
import { projectAssetObjectPath } from "./project-assets";
import type {
  MockupCommandInput,
  MockupCommandResult,
} from "./supabase-mockup-port";

export interface CleanupJobDependencies {
  traceId?: () => string;
  capability: () => ImageCleanupCapability;
  verifiedActorUserId: () => Promise<string | null>;
  findActiveMembership: (
    actorUserId: string,
  ) => Promise<ActiveProjectMembership | null>;
  loadWorkspace: (actorUserId: string, projectId: string) => Promise<unknown>;
  requestCleanup: (input: MockupCommandInput) => Promise<MockupCommandResult>;
  loadPhotoBytes: (
    input: Readonly<{ organizationId: string; assetHash: string }>,
  ) => Promise<Uint8Array>;
  executeProvider: (
    input: Readonly<{ imageBytes: Uint8Array; maskBytes: Uint8Array }>,
  ) => Promise<Uint8Array>;
  verifyOutput: (
    input: Readonly<{
      sourceBytes: Uint8Array;
      outputBytes: Uint8Array;
      maskBytes: Uint8Array;
    }>,
  ) => Promise<boolean>;
  hashBytes: (bytes: Uint8Array) => Promise<string>;
  storeResult: (
    input: Readonly<{
      organizationId: string;
      objectPath: string;
      contentType: string;
      bytes: Uint8Array;
    }>,
  ) => Promise<"CREATED" | "REPLAYED">;
  completeCleanup: (
    input: Readonly<{
      cleanupVersionId: string;
      status: "RUNNING" | "QA_PENDING" | "SUCCEEDED" | "REJECTED" | "FAILED";
      cleanPlateHash: string | null;
      objectPath: string | null;
      traceId: string;
    }>,
  ) => Promise<void>;
}

export async function handleCleanupJob(
  request: Request,
  projectId: string,
  dependencies: CleanupJobDependencies,
): Promise<Response> {
  const traceId = dependencies.traceId?.() ?? crypto.randomUUID();
  const headers = {
    "cache-control": "private, no-store",
    "x-trace-id": traceId,
  };
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey || idempotencyKey.length > 200) {
    return json("IDEMPOTENCY_KEY_REQUIRED", 400, traceId, headers);
  }
  if (!/^[1-9]\d*$/.test(projectId)) {
    return json("MOCKUP_PROJECT_INVALID", 400, traceId, headers);
  }
  const actorUserId = await dependencies.verifiedActorUserId();
  if (!actorUserId) {
    return json("AUTHENTICATION_REQUIRED", 401, traceId, headers);
  }
  const membership = await dependencies.findActiveMembership(actorUserId);
  if (!membership || membership.actorUserId !== actorUserId) {
    return json("PROJECT_ACCESS_DENIED", 403, traceId, headers);
  }
  const capability = dependencies.capability();
  if (!capability.available) {
    return json(capability.code, 503, traceId, headers);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json("CLEANUP_BODY_INVALID", 400, traceId, headers);
  }
  const signId = positiveId(form.get("signId"));
  const photoVersionId = positiveId(form.get("photoVersionId"));
  const removeMask = jsonObject(form.get("removeMask"));
  const keepMask = jsonObject(form.get("keepMask"));
  const maskFile = form.get("mask");
  if (
    !signId ||
    !photoVersionId ||
    !removeMask ||
    !normalizedRectangle(removeMask) ||
    !keepMask ||
    !(maskFile instanceof File) ||
    maskFile.type !== "image/png" ||
    maskFile.size === 0
  ) {
    return json("CLEANUP_BODY_INVALID", 400, traceId, headers);
  }

  let workspace: ReturnType<typeof mockupWorkspaceFromApi>;
  try {
    workspace = mockupWorkspaceFromApi(
      await dependencies.loadWorkspace(actorUserId, projectId),
    );
  } catch {
    return json("CLEANUP_WORKSPACE_FAILED", 500, traceId, headers);
  }
  if (workspace.organizationId !== membership.organizationId) {
    return json("PROJECT_ACCESS_DENIED", 403, traceId, headers);
  }
  const sign = workspace.signs.find((candidate) => candidate.id === signId);
  const photo = sign?.photos.find(
    (candidate) => candidate.id === photoVersionId,
  );
  if (!sign || !photo) {
    return json("PHOTO_VERSION_NOT_FOUND", 404, traceId, headers);
  }
  const maskBytes = new Uint8Array(await maskFile.arrayBuffer());
  const maskDimensions = pngDimensions(maskBytes);
  if (
    !maskDimensions ||
    maskDimensions.width !== photo.widthPixels ||
    maskDimensions.height !== photo.heightPixels
  ) {
    return json("CLEANUP_MASK_DIMENSIONS_INVALID", 400, traceId, headers);
  }

  const commandHash = await sha256Text(
    JSON.stringify({
      organizationId: membership.organizationId,
      actorUserId,
      projectId,
      signId,
      photoVersionId,
      removeMask,
      keepMask,
    }),
  );
  let cleanup: MockupCommandResult;
  try {
    cleanup = await dependencies.requestCleanup({
      projectId,
      signId,
      command: "REQUEST_CLEANUP",
      payload: { photoVersionId, removeMask, keepMask },
      idempotencyKey,
      commandHash,
      traceId,
    });
  } catch {
    return json("CLEANUP_JOB_CREATE_FAILED", 500, traceId, headers);
  }

  try {
    await dependencies.completeCleanup({
      cleanupVersionId: cleanup.artifactId,
      status: "RUNNING",
      cleanPlateHash: null,
      objectPath: null,
      traceId,
    });
    const imageBytes = await dependencies.loadPhotoBytes({
      organizationId: membership.organizationId,
      assetHash: photo.hash,
    });
    const outputBytes = await dependencies.executeProvider({
      imageBytes,
      maskBytes,
    });
    await dependencies.completeCleanup({
      cleanupVersionId: cleanup.artifactId,
      status: "QA_PENDING",
      cleanPlateHash: null,
      objectPath: null,
      traceId,
    });
    const accepted = await dependencies.verifyOutput({
      sourceBytes: imageBytes,
      outputBytes,
      maskBytes,
    });
    if (!accepted) {
      await dependencies.completeCleanup({
        cleanupVersionId: cleanup.artifactId,
        status: "REJECTED",
        cleanPlateHash: null,
        objectPath: null,
        traceId,
      });
      return json("CLEANUP_QA_REJECTED", 422, traceId, headers);
    }
    const cleanPlateHash = await dependencies.hashBytes(outputBytes);
    const objectPath = projectAssetObjectPath(
      membership.organizationId,
      cleanPlateHash,
    );
    await dependencies.storeResult({
      organizationId: membership.organizationId,
      objectPath,
      contentType: "image/png",
      bytes: outputBytes,
    });
    await dependencies.completeCleanup({
      cleanupVersionId: cleanup.artifactId,
      status: "SUCCEEDED",
      cleanPlateHash,
      objectPath,
      traceId,
    });
    return Response.json(
      { cleanupVersionId: cleanup.artifactId, status: "SUCCEEDED", traceId },
      { status: cleanup.replayed ? 200 : 201, headers },
    );
  } catch {
    try {
      await dependencies.completeCleanup({
        cleanupVersionId: cleanup.artifactId,
        status: "FAILED",
        cleanPlateHash: null,
        objectPath: null,
        traceId,
      });
    } catch {
      return json("CLEANUP_FINALIZATION_FAILED", 500, traceId, headers);
    }
    return json("CLEANUP_PROVIDER_FAILED", 502, traceId, headers);
  }
}

function positiveId(value: FormDataEntryValue | null): string | null {
  return typeof value === "string" && /^[1-9]\d*$/.test(value) ? value : null;
}

function jsonObject(
  value: FormDataEntryValue | null,
): Record<string, unknown> | null {
  if (typeof value !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function normalizedRectangle(value: Record<string, unknown>): boolean {
  const x = finite(value.x);
  const y = finite(value.y);
  const width = finite(value.width);
  const height = finite(value.height);
  return (
    x !== null &&
    y !== null &&
    width !== null &&
    height !== null &&
    x >= 0 &&
    y >= 0 &&
    width > 0 &&
    height > 0 &&
    x + width <= 1 &&
    y + height <= 1
  );
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function pngDimensions(
  bytes: Uint8Array,
): Readonly<{ width: number; height: number }> | null {
  if (
    bytes.length < 24 ||
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47 ||
    bytes[12] !== 0x49 ||
    bytes[13] !== 0x48 ||
    bytes[14] !== 0x44 ||
    bytes[15] !== 0x52
  ) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

async function sha256Text(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function json(
  code: string,
  status: number,
  traceId: string,
  headers: HeadersInit,
): Response {
  return Response.json({ code, traceId }, { status, headers });
}
