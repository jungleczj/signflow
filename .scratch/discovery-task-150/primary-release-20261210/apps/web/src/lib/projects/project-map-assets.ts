import {
  normalizeProjectWorkspace,
  ProjectProjectionInvalidError,
} from "./project-read-model";
import type { ActiveProjectMembership } from "./project-http";

export const PROJECT_MAP_ASSET_BUCKET = "project-maps";
export const PROJECT_MAP_ASSET_MAX_BYTES = 6 * 1024 * 1024;
export const PROJECT_MAP_ASSET_SIGNED_URL_SECONDS = 60;

const SUPPORTED_CONTENT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const SHA256_HEX = /^[0-9a-f]{64}$/;

export interface ProjectMapAssetHttpDependencies {
  verifiedActorUserId: () => Promise<string | null>;
  findActiveMembership: (
    actorUserId: string,
  ) => Promise<ActiveProjectMembership | null>;
  storeMapAsset: (
    input: Readonly<{
      organizationId: string;
      objectPath: string;
      contentType: string;
      bytes: Uint8Array;
    }>,
  ) => Promise<"CREATED" | "REPLAYED">;
  loadProjectWorkspace: (
    actorUserId: string,
    projectId: string,
  ) => Promise<unknown>;
  createSignedMapAssetUrl: (
    input: Readonly<{
      organizationId: string;
      assetHash: string;
      expiresIn: number;
    }>,
  ) => Promise<string>;
  traceId?: () => string;
}

export function projectMapAssetObjectPath(
  organizationId: string,
  assetHash: string,
): string {
  if (!/^[1-9]\d*$/.test(organizationId) || !SHA256_HEX.test(assetHash)) {
    throw new Error("PROJECT_MAP_ASSET_PATH_INVALID");
  }
  return `${organizationId}/project-maps/${assetHash}`;
}

export async function handleProjectMapAssetUpload(
  request: Request,
  dependencies: ProjectMapAssetHttpDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = responseHeaders(traceId);
  try {
    const context = await authenticatedContext(dependencies, traceId, headers);
    if (context instanceof Response) return context;

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return json("MAP_ASSET_BODY_INVALID", 400, traceId, headers);
    }
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return json("MAP_ASSET_FILE_REQUIRED", 400, traceId, headers);
    }
    if (!SUPPORTED_CONTENT_TYPES.has(file.type)) {
      return json("MAP_ASSET_TYPE_UNSUPPORTED", 400, traceId, headers);
    }
    if (file.size > PROJECT_MAP_ASSET_MAX_BYTES) {
      return json("MAP_ASSET_TOO_LARGE", 400, traceId, headers);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const assetHash = await sha256(bytes);
    const storageResult = await dependencies.storeMapAsset({
      organizationId: context.organizationId,
      objectPath: projectMapAssetObjectPath(context.organizationId, assetHash),
      contentType: file.type,
      bytes,
    });
    return Response.json(
      {
        assetHash,
        replayed: storageResult === "REPLAYED",
        traceId,
      },
      { status: storageResult === "REPLAYED" ? 200 : 201, headers },
    );
  } catch {
    return json("MAP_ASSET_UPLOAD_FAILED", 500, traceId, headers);
  }
}

export async function handleProjectMapAssetRead(
  _request: Request,
  projectId: string,
  mapId: string,
  dependencies: ProjectMapAssetHttpDependencies,
): Promise<Response> {
  const traceId = (dependencies.traceId ?? crypto.randomUUID)();
  const headers = responseHeaders(traceId);
  try {
    const context = await authenticatedContext(dependencies, traceId, headers);
    if (context instanceof Response) return context;
    const workspace = normalizeProjectWorkspace(
      context.organizationId,
      await dependencies.loadProjectWorkspace(context.actorUserId, projectId),
    );
    const map = workspace.maps.find(
      (candidate) => String(candidate.id) === mapId,
    );
    const assetHash = map?.asset_hash;
    if (
      !map ||
      map.map_type === "SATELLITE" ||
      typeof assetHash !== "string" ||
      !SHA256_HEX.test(assetHash)
    ) {
      return json("PROJECT_MAP_ASSET_NOT_FOUND", 404, traceId, headers);
    }
    const signedUrl = await dependencies.createSignedMapAssetUrl({
      organizationId: context.organizationId,
      assetHash,
      expiresIn: PROJECT_MAP_ASSET_SIGNED_URL_SECONDS,
    });
    return new Response(null, {
      status: 307,
      headers: { ...headers, location: signedUrl },
    });
  } catch (error) {
    if (error instanceof ProjectProjectionInvalidError) {
      return json("PROJECT_MAP_ASSET_NOT_FOUND", 404, traceId, headers);
    }
    return json("PROJECT_MAP_ASSET_READ_FAILED", 500, traceId, headers);
  }
}

async function authenticatedContext(
  dependencies: ProjectMapAssetHttpDependencies,
  traceId: string,
  headers: HeadersInit,
): Promise<ActiveProjectMembership | Response> {
  const actorUserId = await dependencies.verifiedActorUserId();
  if (!actorUserId) {
    return json("AUTHENTICATION_REQUIRED", 401, traceId, headers);
  }
  const membership = await dependencies.findActiveMembership(actorUserId);
  if (!membership || membership.actorUserId !== actorUserId) {
    return json("PROJECT_ACCESS_DENIED", 403, traceId, headers);
  }
  return membership;
}

function responseHeaders(traceId: string): Record<string, string> {
  return { "cache-control": "private, no-store", "x-trace-id": traceId };
}

function json(
  code: string,
  status: number,
  traceId: string,
  headers: HeadersInit,
): Response {
  return Response.json({ code, traceId }, { status, headers });
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    Uint8Array.from(bytes).buffer,
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
