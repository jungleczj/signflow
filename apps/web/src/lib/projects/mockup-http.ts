import type { ActiveProjectMembership } from "./project-http";
import type {
  MockupCommand,
  MockupProjectionPort,
} from "./supabase-mockup-port";
import { MockupDatabaseError } from "./supabase-mockup-port";
import type { ImageCleanupCapability } from "./image-cleanup-provider";

export interface MockupHttpDependencies {
  verifiedActorUserId: () => Promise<string | null>;
  findActiveMembership: (
    actorUserId: string,
  ) => Promise<ActiveProjectMembership | null>;
  port: MockupProjectionPort;
  imageCleanupCapability?: () => ImageCleanupCapability;
  traceId?: () => string;
}

const COMMANDS = new Set<MockupCommand>([
  "CALIBRATE_PHOTO",
  "REQUEST_CLEANUP",
  "CREATE_CONCEPT",
  "REFINE_CONCEPT",
  "RECORD_RENDER_ASSET",
  "ACCEPT_CONCEPT",
  "REVISE_CONCEPT",
]);

export async function handleMockupCommand(
  request: Request,
  projectId: string,
  dependencies: MockupHttpDependencies,
): Promise<Response> {
  const traceId = dependencies.traceId?.() ?? crypto.randomUUID();
  const headers = responseHeaders(traceId);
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
    const context = await authenticatedContext(dependencies, traceId, headers);
    if (context instanceof Response) return context;
    const body = await readJsonObject(request);
    const signId = body && positiveId(body.signId);
    const command = body && mockupCommand(body.command);
    const payloadInput = body && record(body.payload);
    const payload =
      command && payloadInput ? normalizedPayload(command, payloadInput) : null;
    if (!positiveId(projectId) || !signId || !command || !payload) {
      return json("MOCKUP_BODY_INVALID", 400, traceId, headers);
    }
    if (command === "REQUEST_CLEANUP") {
      const capability = dependencies.imageCleanupCapability?.();
      if (!capability?.available) {
        return json(capability?.code ?? "AI_CREDENTIAL_MISSING", 503, traceId, headers);
      }
      return json("CLEANUP_SESSION_REQUIRED", 410, traceId, headers);
    }

    const canonical = JSON.stringify({
      organizationId: context.organizationId,
      actorUserId: context.actorUserId,
      projectId,
      signId,
      command,
      payload,
    });
    const result = await dependencies.port.applyCommand({
      projectId,
      signId,
      command,
      payload,
      idempotencyKey,
      commandHash: await sha256(canonical),
      traceId,
    });
    return Response.json(
      { result, traceId },
      { status: result.replayed ? 200 : 201, headers },
    );
  } catch {
    return json("MOCKUP_COMMAND_FAILED", 409, traceId, headers);
  }
}

export async function handleMockupWorkspace(
  _request: Request,
  projectId: string,
  dependencies: MockupHttpDependencies,
): Promise<Response> {
  const traceId = dependencies.traceId?.() ?? crypto.randomUUID();
  const headers = responseHeaders(traceId);
  try {
    const context = await authenticatedContext(dependencies, traceId, headers);
    if (context instanceof Response) return context;
    if (!positiveId(projectId)) {
      return json("MOCKUP_PROJECT_INVALID", 400, traceId, headers);
    }
    const workspace = await dependencies.port.loadWorkspace(
      context.actorUserId,
      projectId,
    );
    return Response.json({ workspace, capabilities: { imageCleanup: dependencies.imageCleanupCapability?.() ?? null }, traceId }, { status: 200, headers });
  } catch (error) {
    const databaseCode =
      error instanceof MockupDatabaseError &&
      error.databaseCode &&
      /^[A-Z0-9]{3,10}$/.test(error.databaseCode)
        ? error.databaseCode
        : null;
    return Response.json(
      {
        code: "MOCKUP_WORKSPACE_FAILED",
        ...(databaseCode ? { databaseCode } : {}),
        traceId,
      },
      { status: 500, headers },
    );
  }
}

function normalizedPayload(
  command: MockupCommand,
  payload: Record<string, unknown>,
): Readonly<Record<string, unknown>> | null {
  if (command === "CALIBRATE_PHOTO") {
    const photoVersionId = positiveId(payload.photoVersionId);
    const start = point(payload.start);
    const end = point(payload.end);
    const imageWidthPixels = positiveInteger(payload.imageWidthPixels);
    const imageHeightPixels = positiveInteger(payload.imageHeightPixels);
    const realLengthInches = positiveNumber(payload.realLengthInches);
    const verificationErrorPercent = nonNegativeNumber(
      payload.verificationErrorPercent,
    );
    if (
      !photoVersionId ||
      !start ||
      !end ||
      (start.x === end.x && start.y === end.y) ||
      !imageWidthPixels ||
      !imageHeightPixels ||
      realLengthInches === null ||
      verificationErrorPercent === null
    ) {
      return null;
    }
    return {
      photoVersionId,
      startX: start.x,
      startY: start.y,
      endX: end.x,
      endY: end.y,
      imageWidthPixels,
      imageHeightPixels,
      realLengthInches,
      verificationErrorPercent,
    };
  }

  if (command === "REQUEST_CLEANUP") {
    const photoVersionId = positiveId(payload.photoVersionId);
    const removeMask = record(payload.removeMask);
    const keepMask = record(payload.keepMask);
    return photoVersionId && removeMask && keepMask
      ? { photoVersionId, removeMask, keepMask }
      : null;
  }

  if (command === "CREATE_CONCEPT") {
    const photoVersionId = positiveId(payload.photoVersionId);
    const artworkVersionId = positiveId(payload.artworkVersionId);
    const measurementVersionId = nullablePositiveId(payload.measurementVersionId);
    const cleanupVersionId = nullablePositiveId(payload.cleanupVersionId);
    const anchorX = normalizedNumber(payload.anchorX);
    const anchorY = normalizedNumber(payload.anchorY);
    const widthRatio = positiveNormalizedNumber(payload.widthRatio);
    const widthInches = nullablePositiveNumber(payload.widthInches);
    const rotationDegrees = boundedNumber(payload.rotationDegrees, -180, 180);
    const faceColor = color(payload.faceColor);
    const brightness = boundedNumber(payload.brightness ?? 1, 0, 2);
    const shadow = boundedNumber(payload.shadow ?? 0.45, 0, 2);
    const bloom = boundedNumber(payload.bloom ?? 0.6, 0, 2);
    if (
      !photoVersionId ||
      !artworkVersionId ||
      measurementVersionId === undefined ||
      cleanupVersionId === undefined ||
      anchorX === null ||
      anchorY === null ||
      widthRatio === null ||
      widthInches === undefined ||
      (measurementVersionId !== null && widthInches === null) ||
      (measurementVersionId === null && widthInches !== null) ||
      rotationDegrees === null ||
      faceColor === null ||
      brightness === null ||
      shadow === null ||
      bloom === null ||
      typeof payload.raceway !== "boolean"
    ) {
      return null;
    }
    return {
      photoVersionId,
      artworkVersionId,
      measurementVersionId,
      cleanupVersionId,
      signType: "CHANNEL_LETTER_FRONT_LIT",
      raceway: payload.raceway,
      faceColor,
      anchorX,
      anchorY,
      widthRatio,
      widthInches,
      rotationDegrees,
      brightness,
      shadow,
      bloom,
    };
  }

  if (command === "REFINE_CONCEPT") {
    const sourceConceptVersionId = positiveId(payload.sourceConceptVersionId);
    const brightness = boundedNumber(payload.brightness, 0, 2);
    const shadow = boundedNumber(payload.shadow, 0, 2);
    const bloom = boundedNumber(payload.bloom, 0, 2);
    return sourceConceptVersionId && brightness !== null && shadow !== null && bloom !== null
      ? { sourceConceptVersionId, brightness, shadow, bloom }
      : null;
  }

  if (command === "RECORD_RENDER_ASSET") {
    const renderJobId = positiveId(payload.renderJobId);
    const conceptVersionId = positiveId(payload.conceptVersionId);
    const assetKind = renderAssetKind(payload.assetKind);
    const assetHash = hash(payload.assetHash);
    const objectPath = text(payload.objectPath);
    const contentType = renderContentType(payload.contentType);
    return renderJobId && conceptVersionId && assetKind && assetHash && objectPath && contentType
      ? { renderJobId, conceptVersionId, assetKind, assetHash, objectPath, contentType }
      : null;
  }

  if (command === "ACCEPT_CONCEPT" || command === "REVISE_CONCEPT") {
    const conceptVersionId = positiveId(payload.conceptVersionId);
    const note = payload.note === undefined ? "" : optionalText(payload.note);
    return conceptVersionId && note !== null ? { conceptVersionId, note } : null;
  }

  return null;
}

async function authenticatedContext(
  dependencies: MockupHttpDependencies,
  traceId: string,
  headers: HeadersInit,
): Promise<ActiveProjectMembership | Response> {
  const actorUserId = await dependencies.verifiedActorUserId();
  if (!actorUserId) return json("AUTHENTICATION_REQUIRED", 401, traceId, headers);
  const membership = await dependencies.findActiveMembership(actorUserId);
  if (!membership || membership.actorUserId !== actorUserId) {
    return json("PROJECT_ACCESS_DENIED", 403, traceId, headers);
  }
  return membership;
}

function mockupCommand(value: unknown): MockupCommand | null {
  return typeof value === "string" && COMMANDS.has(value as MockupCommand)
    ? (value as MockupCommand)
    : null;
}

function point(value: unknown) {
  const candidate = record(value);
  if (!candidate) return null;
  const x = normalizedNumber(candidate.x);
  const y = normalizedNumber(candidate.y);
  return x === null || y === null ? null : { x, y };
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function positiveId(value: unknown) {
  return (typeof value === "string" || typeof value === "number") &&
    /^[1-9]\d*$/.test(String(value))
    ? String(value)
    : null;
}

function nullablePositiveId(value: unknown): string | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  return positiveId(value) ?? undefined;
}

function positiveInteger(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : null;
}

function positiveNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

function nonNegativeNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

function boundedNumber(value: unknown, min: number, max: number) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max
    ? value
    : null;
}

function normalizedNumber(value: unknown) {
  return boundedNumber(value, 0, 1);
}

function positiveNormalizedNumber(value: unknown) {
  const number = boundedNumber(value, 0, 1);
  return number !== null && number > 0 ? number : null;
}

function nullablePositiveNumber(value: unknown): number | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  return positiveNumber(value) ?? undefined;
}

function color(value: unknown) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toUpperCase()
    : null;
}

function hash(value: unknown) {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value)
    ? value
    : null;
}

function renderAssetKind(value: unknown) {
  return value === "BEFORE" || value === "DAY" || value === "NIGHT" || value === "DIMENSIONS"
    ? value
    : null;
}

function renderContentType(value: unknown) {
  return value === "image/png" || value === "image/jpeg" || value === "image/webp" || value === "image/svg+xml"
    ? value
    : null;
}

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function optionalText(value: unknown) {
  return typeof value === "string" ? value.trim() : null;
}

async function readJsonObject(request: Request) {
  try {
    return record(await request.json());
  } catch {
    return null;
  }
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function responseHeaders(traceId: string): Record<string, string> {
  return { "cache-control": "private, no-store", "x-trace-id": traceId };
}

function json(code: string, status: number, traceId: string, headers: HeadersInit) {
  return Response.json({ code, traceId }, { status, headers });
}
