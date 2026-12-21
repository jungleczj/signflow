import type { ActiveProjectMembership } from "./project-http";

export const PROJECT_ASSET_BUCKET = "project-assets";
export const PROJECT_ASSET_MAX_BYTES = 12 * 1024 * 1024;

const PHOTO_TYPES = new Set(["image/jpeg", "image/png"]);
const ARTWORK_TYPES = new Set(["image/jpeg", "image/png", "image/svg+xml"]);
const SHA256_HEX = /^[0-9a-f]{64}$/;

export type ProjectAssetKind = "PHOTO" | "ARTWORK";

export interface ProjectAssetHttpDependencies {
  verifiedActorUserId: () => Promise<string | null>;
  findActiveMembership: (
    actorUserId: string,
  ) => Promise<ActiveProjectMembership | null>;
  storeAsset: (
    input: Readonly<{
      organizationId: string;
      objectPath: string;
      contentType: string;
      bytes: Uint8Array;
    }>,
  ) => Promise<"CREATED" | "REPLAYED">;
  recordAsset: (
    input: Readonly<{
      kind: ProjectAssetKind;
      organizationId: string;
      actorUserId: string;
      projectId: string;
      signId: string;
      photoVersionId?: string;
      uploadMode?:
        | "REPLACE"
        | "APPEND"
        | "REPLACE_ASSIGNMENT"
        | "KEEP_CURRENT_APPEND";
      expectedCurrentGenerationId?: string | null;
      replaceArtworkVersionId?: string;
      assetHash: string;
      objectPath: string;
      contentType: string;
      widthPixels: number | null;
      heightPixels: number | null;
      capturedAt: string | null;
      idempotencyKey: string;
      commandHash: string;
      traceId: string;
    }>,
  ) => Promise<Readonly<{ assetVersionId: string; replayed: boolean }>>;
  classifyPhoto?: (
    photoVersionId: string,
    bytes: Uint8Array,
  ) => Promise<"DAY" | "NIGHT" | null>;
  traceId?: () => string;
}

export function projectAssetObjectPath(
  organizationId: string,
  assetHash: string,
): string {
  if (!/^[1-9]\d*$/.test(organizationId) || !SHA256_HEX.test(assetHash)) {
    throw new Error("PROJECT_ASSET_PATH_INVALID");
  }
  return `${organizationId}/project-assets/${assetHash}`;
}

export async function handleProjectAssetUpload(
  request: Request,
  dependencies: ProjectAssetHttpDependencies,
): Promise<Response> {
  const traceId = dependencies.traceId?.() ?? crypto.randomUUID();
  const headers = {
    "cache-control": "private, no-store",
    "x-trace-id": traceId,
  };
  const idempotencyKey = request.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey || idempotencyKey.length > 200) {
    return json(
      idempotencyKey ? "IDEMPOTENCY_KEY_INVALID" : "IDEMPOTENCY_KEY_REQUIRED",
      400,
      traceId,
      headers,
    );
  }

  try {
    const actorUserId = await dependencies.verifiedActorUserId();
    if (!actorUserId) {
      return json("AUTHENTICATION_REQUIRED", 401, traceId, headers);
    }
    const membership = await dependencies.findActiveMembership(actorUserId);
    if (!membership || membership.actorUserId !== actorUserId) {
      return json("PROJECT_ACCESS_DENIED", 403, traceId, headers);
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return json("PROJECT_ASSET_BODY_INVALID", 400, traceId, headers);
    }
    const kind = assetKind(form.get("kind"));
    const projectId = positiveId(form.get("projectId"));
    const signId = positiveId(form.get("signId"));
    const photoVersionId = positiveId(form.get("photoVersionId"));
    const uploadMode =
      kind === "ARTWORK" ? artworkUploadMode(form.get("mode")) : null;
    const expectedGenerationValue = form.get("expectedCurrentGenerationId");
    const expectedCurrentGenerationId =
      expectedGenerationValue === null || expectedGenerationValue === ""
        ? null
        : positiveId(expectedGenerationValue);
    const hasValidExpectedGeneration =
      expectedGenerationValue === null ||
      expectedGenerationValue === "" ||
      expectedCurrentGenerationId !== null;
    const replaceArtworkVersionId = positiveId(
      form.get("replaceArtworkVersionId"),
    );
    const hasReplaceArtworkVersionId =
      form.get("replaceArtworkVersionId") === null ||
      form.get("replaceArtworkVersionId") === "" ||
      replaceArtworkVersionId !== null;
    const file = form.get("file");
    const capturedAt = optionalIsoDate(form.get("capturedAt"));
    if (
      !kind ||
      !projectId ||
      !signId ||
      !(file instanceof File) ||
      file.size === 0
    ) {
      return json("PROJECT_ASSET_BODY_INVALID", 400, traceId, headers);
    }
    if (kind === "ARTWORK" && !photoVersionId) {
      return json("PROJECT_ASSET_PHOTO_REQUIRED", 400, traceId, headers);
    }
    if (kind === "ARTWORK" && !uploadMode) {
      return json("PROJECT_ASSET_BODY_INVALID", 400, traceId, headers);
    }
    if (
      kind === "ARTWORK" &&
      (!hasValidExpectedGeneration ||
        !hasReplaceArtworkVersionId ||
        (uploadMode === "REPLACE_ASSIGNMENT" && !replaceArtworkVersionId) ||
        (uploadMode !== "REPLACE_ASSIGNMENT" && replaceArtworkVersionId))
    ) {
      return json("PROJECT_ASSET_BODY_INVALID", 400, traceId, headers);
    }
    const supported = kind === "PHOTO" ? PHOTO_TYPES : ARTWORK_TYPES;
    if (!supported.has(file.type)) {
      return json("PROJECT_ASSET_TYPE_UNSUPPORTED", 400, traceId, headers);
    }
    if (file.size > PROJECT_ASSET_MAX_BYTES) {
      return json("PROJECT_ASSET_TOO_LARGE", 400, traceId, headers);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const dimensions = imageDimensions(bytes, file.type);
    if (file.type !== "image/svg+xml" && !dimensions) {
      return json("PROJECT_ASSET_CONTENT_INVALID", 400, traceId, headers);
    }
    if (file.type === "image/svg+xml" && !safeSvg(bytes)) {
      return json("PROJECT_ASSET_CONTENT_INVALID", 400, traceId, headers);
    }

    const assetHash = await sha256Bytes(bytes);
    const objectPath = projectAssetObjectPath(
      membership.organizationId,
      assetHash,
    );
    const canonical = JSON.stringify({
      kind,
      organizationId: membership.organizationId,
      actorUserId,
      projectId,
      signId,
      photoVersionId: kind === "ARTWORK" ? photoVersionId : null,
      uploadMode: kind === "ARTWORK" ? uploadMode : null,
      expectedCurrentGenerationId:
        kind === "ARTWORK" ? expectedCurrentGenerationId : null,
      replaceArtworkVersionId:
        kind === "ARTWORK" ? replaceArtworkVersionId : null,
      assetHash,
      contentType: file.type,
      widthPixels: dimensions?.width ?? null,
      heightPixels: dimensions?.height ?? null,
      capturedAt,
    });
    const commandHash = await sha256Text(canonical);

    let storageResult: "CREATED" | "REPLAYED";
    try {
      storageResult = await dependencies.storeAsset({
        organizationId: membership.organizationId,
        objectPath,
        contentType: file.type,
        bytes,
      });
    } catch (error) {
      const failure = storageFailure(error);
      return json(failure.code, failure.status, traceId, headers);
    }
    let record: Readonly<{ assetVersionId: string; replayed: boolean }>;
    try {
      record = await dependencies.recordAsset({
        kind,
        organizationId: membership.organizationId,
        actorUserId,
        projectId,
        signId,
        ...(kind === "ARTWORK" && photoVersionId ? { photoVersionId } : {}),
        ...(kind === "ARTWORK" && uploadMode ? { uploadMode } : {}),
        ...(kind === "ARTWORK"
          ? {
              expectedCurrentGenerationId,
              ...(replaceArtworkVersionId ? { replaceArtworkVersionId } : {}),
            }
          : {}),
        assetHash,
        objectPath,
        contentType: file.type,
        widthPixels: dimensions?.width ?? null,
        heightPixels: dimensions?.height ?? null,
        capturedAt,
        idempotencyKey,
        commandHash,
        traceId,
      });
    } catch (error) {
      const databaseCode = safeDatabaseCode(error);
      console.warn("project.asset.record_failed", {
        traceId,
        kind,
        operation:
          kind === "ARTWORK"
            ? "upload_artwork_to_photo"
            : "apply_mockup_command",
        storageResult,
        databaseCode,
      });
      const conflict = databaseCode === "40001";
      return Response.json(
        {
          code: conflict
            ? "PROJECT_ASSET_CONFLICT"
            : "PROJECT_ASSET_RECORD_FAILED",
          ...(databaseCode ? { databaseCode } : {}),
          traceId,
        },
        { status: conflict ? 409 : 500, headers },
      );
    }

    // The photo record is already committed. Classification failure must not
    // turn a successful upload into a false upload error; generation retries it.
    if (kind === "PHOTO" && dependencies.classifyPhoto) {
      try {
        await dependencies.classifyPhoto(record.assetVersionId, bytes);
      } catch (error) {
        console.warn("project.photo.scene_classification_pending", {
          traceId,
          photoVersionId: record.assetVersionId,
          code: error instanceof Error ? error.message : "PHOTO_SCENE_FAILED",
        });
      }
    }
    const replayed = storageResult === "REPLAYED" || record.replayed;
    return Response.json(
      {
        assetVersionId: record.assetVersionId,
        assetHash,
        kind,
        widthPixels: dimensions?.width ?? null,
        heightPixels: dimensions?.height ?? null,
        ...(kind === "ARTWORK"
          ? {
              assignmentId: [
                membership.organizationId,
                projectId,
                signId,
                photoVersionId,
                record.assetVersionId,
              ].join(":"),
            }
          : {}),
        replayed,
        traceId,
      },
      { status: replayed ? 200 : 201, headers },
    );
  } catch {
    return json("PROJECT_ASSET_UPLOAD_FAILED", 500, traceId, headers);
  }
}

function imageDimensions(
  bytes: Uint8Array,
  contentType: string,
): Readonly<{ width: number; height: number }> | null {
  if (contentType === "image/png") return pngDimensions(bytes);
  if (contentType === "image/jpeg") return jpegDimensions(bytes);
  if (contentType === "image/svg+xml") return svgDimensions(bytes);
  return null;
}

function svgRootSource(bytes: Uint8Array) {
  // A standard declaration is metadata, not part of the artwork. Parse a
  // temporary view so the original SVG bytes and content hash stay intact.
  return new TextDecoder().decode(bytes).trim()
    .replace(/^<\?xml\s+[^<>?]*\?>\s*/i, "");
}

function svgDimensions(bytes: Uint8Array) {
  const source = svgRootSource(bytes);
  const rootAttributes = /^<svg\b([^>]*)>/i.exec(source)?.[1];
  if (!rootAttributes) return null;

  const attribute = (name: string) => {
    const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = new RegExp(
      `(?:^|\\s)${escapedName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\\x60]+))`,
      "i",
    ).exec(rootAttributes);
    return match?.[1] ?? match?.[2] ?? match?.[3] ?? null;
  };
  const integerDimension = (value: number): number | null => {
    if (!Number.isFinite(value) || value <= 0 || value > 100_000) return null;
    return Math.max(1, Math.round(value));
  };
  const parseSvgPixelLength = (value: string | null): number | null => {
    if (!value) return null;
    const match =
      /^\s*([+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*(?:px)?\s*$/i.exec(value);
    return match ? integerDimension(Number(match[1])) : null;
  };

  const width = parseSvgPixelLength(attribute("width"));
  const height = parseSvgPixelLength(attribute("height"));
  if (width && height) return { width, height };

  const viewBox = attribute("viewBox")
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  if (!viewBox || viewBox.length !== 4) return null;
  const viewBoxWidth = integerDimension(viewBox[2] ?? Number.NaN);
  const viewBoxHeight = integerDimension(viewBox[3] ?? Number.NaN);
  return viewBoxWidth && viewBoxHeight
    ? { width: viewBoxWidth, height: viewBoxHeight }
    : null;
}

function pngDimensions(bytes: Uint8Array) {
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

function jpegDimensions(bytes: Uint8Array) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (length < 2 || offset + 2 + length > bytes.length) return null;
    if (marker >= 0xc0 && marker <= 0xc3) {
      const height = (bytes[offset + 5] << 8) | bytes[offset + 6];
      const width = (bytes[offset + 7] << 8) | bytes[offset + 8];
      return width > 0 && height > 0 ? { width, height } : null;
    }
    offset += length + 2;
  }
  return null;
}

function safeSvg(bytes: Uint8Array) {
  const text = svgRootSource(bytes);
  const resources = text
    .replace(/\b(?:href|src)\s*=\s*["']#[\w:.-]+["']/gi, "")
    .replace(/url\(\s*#[\w:.-]+\s*\)/gi, "");
  if (
    !/^<svg\b/i.test(text) ||
    /<!DOCTYPE|<!ENTITY|<script\b|<foreignObject\b|<iframe\b|<object\b|<embed\b|<animate\b|<set\b|\bon\w+\s*=|url\s*\(|@import/i.test(
      resources,
    )
  )
    return false;
  // Compound artwork may embed already-rasterized PNG. No other URI, local
  // path or font-dependent SVG resource is allowed through this boundary.
  let invalid = false;
  const withoutPng = resources.replace(
    /\b(?:href|src)\s*=\s*["']data:image\/png;base64,([A-Za-z0-9+/=]+)["']/gi,
    (_match, base64: string) => {
      const decoded = new Uint8Array(Buffer.from(base64, "base64"));
      const dimensions = imageDimensions(decoded, "image/png");
      if (
        !dimensions ||
        decoded.length > PROJECT_ASSET_MAX_BYTES ||
        dimensions.width * dimensions.height > 40_000_000
      )
        invalid = true;
      return "";
    },
  );
  return !invalid && !/\b(?:href|src)\s*=/i.test(withoutPng);
}

function assetKind(value: FormDataEntryValue | null): ProjectAssetKind | null {
  return value === "PHOTO" || value === "ARTWORK" ? value : null;
}

function artworkUploadMode(
  value: FormDataEntryValue | null,
): "REPLACE" | "APPEND" | "REPLACE_ASSIGNMENT" | "KEEP_CURRENT_APPEND" | null {
  if (value === null || value === "replace") return "REPLACE";
  if (value === "append") return "APPEND";
  if (value === "replace-assignment") return "REPLACE_ASSIGNMENT";
  if (value === "keep-current-append") return "KEEP_CURRENT_APPEND";
  return null;
}

function positiveId(value: FormDataEntryValue | null) {
  return typeof value === "string" && /^[1-9]\d*$/.test(value) ? value : null;
}

function optionalIsoDate(value: FormDataEntryValue | null) {
  if (value === null || value === "") return null;
  return typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? new Date(value).toISOString()
    : null;
}

async function sha256Bytes(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest("SHA-256", bytes.slice().buffer);
  return hex(digest);
}

async function sha256Text(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return hex(digest);
}

function hex(value: ArrayBuffer) {
  return Array.from(new Uint8Array(value), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function json(
  code: string,
  status: number,
  traceId: string,
  headers: HeadersInit,
) {
  return Response.json({ code, traceId }, { status, headers });
}

function storageFailure(
  error: unknown,
): Readonly<{ code: string; status: number }> {
  if (typeof error !== "object" || error === null) {
    return { code: "PROJECT_ASSET_STORAGE_FAILED", status: 500 };
  }
  const candidate = error as { statusCode?: unknown; message?: unknown };
  const statusCode = String(candidate.statusCode ?? "");
  const message =
    typeof candidate.message === "string" ? candidate.message : "";
  if (statusCode === "404" || /bucket not found/i.test(message)) {
    return { code: "PROJECT_ASSET_BUCKET_MISSING", status: 503 };
  }
  if (
    statusCode === "401" ||
    statusCode === "403" ||
    /permission|row-level security/i.test(message)
  ) {
    return { code: "PROJECT_ASSET_STORAGE_DENIED", status: 403 };
  }
  return { code: "PROJECT_ASSET_STORAGE_FAILED", status: 500 };
}

function safeDatabaseCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null;
  const value = (error as { databaseCode?: unknown }).databaseCode;
  return typeof value === "string" && /^[A-Z0-9]{3,10}$/.test(value)
    ? value
    : null;
}
