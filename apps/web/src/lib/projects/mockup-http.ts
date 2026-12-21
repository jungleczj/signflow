import { capabilitiesForRole } from "../auth/role-capabilities";
import type { ActiveProjectMembership } from "./project-http";
import type {
  MockupCommand,
  MockupProjectionPort,
} from "./supabase-mockup-port";
import { MockupDatabaseError } from "./supabase-mockup-port";
import {
  mockupWorkspaceFromApi,
  visibleMockupGeneration,
  type MockupWorkspace,
} from "./mockup-read-model";
import {
  PROJECT_ASSET_DISPLAY_TRANSFORM,
  PROJECT_ASSET_THUMBNAIL_TRANSFORM,
  type ProjectAssetImageTransform,
} from "./project-asset-read";

const MOCKUP_DISPLAY_URL_TTL_SECONDS = 600;
const MOCKUP_DISPLAY_TRANSFORM = PROJECT_ASSET_DISPLAY_TRANSFORM;

export interface MockupHttpDependencies {
  verifiedActorUserId: () => Promise<string | null>;
  findActiveMembership: (
    actorUserId: string,
  ) => Promise<ActiveProjectMembership | null>;
  port: MockupProjectionPort;
  imageCleanupCapability?: () => Readonly<{
    available: boolean;
    code: string;
  }>;
  createDisplayAssetUrl?: (
    input: Readonly<{
      organizationId: string;
      assetHash: string;
      expiresIn: number;
      transform: ProjectAssetImageTransform;
    }>,
  ) => Promise<string>;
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
        return json(
          capability?.code ?? "AI_CREDENTIAL_MISSING",
          503,
          traceId,
          headers,
        );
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
  request: Request,
  projectId: string,
  dependencies: MockupHttpDependencies,
): Promise<Response> {
  const traceId = dependencies.traceId?.() ?? crypto.randomUUID();
  const headers = responseHeaders(traceId);
  try {
    const result = await readAuthorizedMockupWorkspace(
      projectId,
      dependencies,
      request.headers.get("x-mockup-display-scope") === "selected"
        ? {
            signId: request.headers.get("x-mockup-sign-id"),
            photoId: request.headers.get("x-mockup-photo-id"),
          }
        : undefined,
      traceId,
      headers,
    );
    if (result instanceof Response) return result;
    headers["server-timing"] = result.serverTiming;
    return Response.json(
      {
        workspace: result.workspace,
        capabilities: result.capabilities,
        traceId,
      },
      { status: 200, headers },
    );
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

type MockupDisplaySelection = Readonly<{
  signId: string | null;
  photoId: string | null;
}>;

export async function preloadMockupWorkspace(
  projectId: string,
  signId: string,
  dependencies: MockupHttpDependencies,
): Promise<MockupWorkspace | null> {
  const traceId = dependencies.traceId?.() ?? crypto.randomUUID();
  try {
    const result = await readAuthorizedMockupWorkspace(
      projectId,
      dependencies,
      { signId, photoId: null },
      traceId,
      responseHeaders(traceId),
    );
    if (result instanceof Response) return null;
    const workspace = mockupWorkspaceFromApi(result.workspace);
    if (
      workspace.projectId !== projectId ||
      workspace.organizationId !== result.organizationId
    )
      return null;
    return {
      ...workspace,
      imageCleanup: result.capabilities.imageCleanup,
      canGenerateMockups: result.capabilities.generateMockups,
    };
  } catch {
    // The editor's normal client read remains available after a failed preload.
    return null;
  }
}

async function readAuthorizedMockupWorkspace(
  projectId: string,
  dependencies: MockupHttpDependencies,
  selected: MockupDisplaySelection | undefined,
  traceId: string,
  headers: HeadersInit,
) {
  const identityMembershipStartedAt = performance.now();
  const actorUserId = await dependencies.verifiedActorUserId();
  if (!actorUserId)
    return json("AUTHENTICATION_REQUIRED", 401, traceId, headers);
  let identityMembershipDuration = "0";
  let workspaceReadDuration = "0";
  const workspaceReadStartedAt = performance.now();
  // The workspace RPC enforces its own user/project authorization. These are
  // independent reads, but membership (including active organization) must
  // still pass before any workspace or signed URL leaves this boundary.
  const [membershipRead, workspaceRead] = await Promise.allSettled([
    dependencies.findActiveMembership(actorUserId).finally(() => {
      identityMembershipDuration = elapsedMilliseconds(
        identityMembershipStartedAt,
      );
    }),
    positiveId(projectId)
      ? dependencies.port.loadWorkspace(actorUserId, projectId).finally(() => {
          workspaceReadDuration = elapsedMilliseconds(workspaceReadStartedAt);
        })
      : Promise.resolve(null),
  ]);
  if (membershipRead.status === "rejected") throw membershipRead.reason;
  const context = membershipRead.value;
  if (!context || context.actorUserId !== actorUserId)
    return json("PROJECT_ACCESS_DENIED", 403, traceId, headers);
  if (!positiveId(projectId)) {
    return json("MOCKUP_PROJECT_INVALID", 400, traceId, headers);
  }
  if (workspaceRead.status === "rejected") throw workspaceRead.reason;
  const workspace = workspaceRead.value;
  const scope = record(workspace);
  if (
    scope?.projectId !== projectId ||
    (scope.organizationId !== undefined && scope.organizationId !== context.organizationId)
  ) return json("PROJECT_ACCESS_DENIED", 403, traceId, headers);
  const displayUrlSigningStartedAt = performance.now();
  const result = await workspaceWithDisplayUrls(
    workspace,
    projectId,
    context.organizationId,
    dependencies.createDisplayAssetUrl,
    selected,
  );
  const displayUrlSigningDuration = elapsedMilliseconds(
    displayUrlSigningStartedAt,
  );
  return {
    workspace: result.workspace,
    organizationId: context.organizationId,
    capabilities: {
      generateMockups:
        scope.organizationId === context.organizationId &&
        capabilitiesForRole(context.role).generateMockups,
      imageCleanup: dependencies.imageCleanupCapability?.() ?? null,
    },
    serverTiming: [
      `identity_membership;dur=${identityMembershipDuration}`,
      `workspace_read;dur=${workspaceReadDuration}`,
      `display_url_signing;dur=${displayUrlSigningDuration}`,
      `signed_asset_count;desc="${result.signedAssetCount}"`,
    ].join(", "),
  };
}

async function workspaceWithDisplayUrls(
  value: unknown,
  projectId: string,
  organizationId: string,
  signAsset: MockupHttpDependencies["createDisplayAssetUrl"],
  selected?: MockupDisplaySelection,
): Promise<{ workspace: unknown; signedAssetCount: number }> {
  const workspaceRecord = record(value);
  if (!workspaceRecord) return { workspace: value, signedAssetCount: 0 };
  const persistedWorkspace = { ...workspaceRecord };
  delete persistedWorkspace.assetDisplayUrls;
  delete persistedWorkspace.assetThumbnailUrls;
  if (!signAsset) return { workspace: persistedWorkspace, signedAssetCount: 0 };

  let workspace: ReturnType<typeof mockupWorkspaceFromApi>;
  try {
    workspace = mockupWorkspaceFromApi(persistedWorkspace);
  } catch {
    return { workspace: persistedWorkspace, signedAssetCount: 0 };
  }
  if (
    workspace.projectId !== projectId ||
    workspace.organizationId !== organizationId
  ) {
    return { workspace: persistedWorkspace, signedAssetCount: 0 };
  }

  const assetHashes = new Set<string>();
  const thumbnailHashes = new Set<string>();
  // Selection is a display hint only; every hash still comes from the
  // project-authorized workspace. Unknown hints follow the editor's default.
  const selectedSign =
    workspace.signs.find((sign) => sign.id === selected?.signId) ??
    workspace.signs[0];
  const selectedPhoto =
    selectedSign?.photos.find((photo) => photo.id === selected?.photoId) ??
    selectedSign?.photos[0];
  for (const sign of workspace.signs) {
    const cleanupsById = new Map(
      sign.cleanups.map((cleanup) => [cleanup.id, cleanup]),
    );
    for (const photo of sign.photos) {
      thumbnailHashes.add(photo.hash);
      if (
        selected &&
        (sign.id !== selectedSign?.id || photo.id !== selectedPhoto?.id)
      )
        continue;
      assetHashes.add(photo.hash);
      const generation = sign.generatedMockups?.find(
        (entry) =>
          entry.photoVersionId === photo.id &&
          entry.currentJobId &&
          entry.currentCleanupVersionId ===
            (photo.activeCleanupVersionId ?? null),
      );
      if (generation?.dayAsset) assetHashes.add(generation.dayAsset.hash);
      if (generation?.nightAsset) assetHashes.add(generation.nightAsset.hash);
      for (const saved of sign.generatedMockups ?? []) {
        if (saved.photoVersionId !== photo.id) continue;
        const visible = visibleMockupGeneration(
          saved,
          photo.activeCleanupVersionId ?? null,
        );
        if (visible) assetHashes.add(visible.dayAsset.hash);
        if (visible?.nightAsset) assetHashes.add(visible.nightAsset.hash);
      }
      if (!photo.activeCleanupVersionId) continue;
      const activeCleanup = cleanupsById.get(photo.activeCleanupVersionId);
      if (activeCleanup?.cleanPlateHash) {
        assetHashes.add(activeCleanup.cleanPlateHash);
      }
    }
  }
  if (assetHashes.size === 0 && thumbnailHashes.size === 0) {
    return { workspace: persistedWorkspace, signedAssetCount: 0 };
  }

  const signEntries = (
    hashes: Set<string>,
    transform: ProjectAssetImageTransform,
  ) =>
    Promise.all(
      Array.from(hashes, async (assetHash) => {
        try {
          const signedUrl = await signAsset({
            organizationId,
            assetHash,
            expiresIn: MOCKUP_DISPLAY_URL_TTL_SECONDS,
            transform,
          });
          return isPrivateSignedDisplayUrl(signedUrl)
            ? ([assetHash, signedUrl] as const)
            : null;
        } catch {
          return null;
        }
      }),
    );
  // Both renditions share the existing authorization; thumbnails must not
  // repeat identity, membership and project reads one image at a time.
  const [displayEntries, thumbnailEntries] = await Promise.all([
    signEntries(assetHashes, MOCKUP_DISPLAY_TRANSFORM),
    signEntries(thumbnailHashes, PROJECT_ASSET_THUMBNAIL_TRANSFORM),
  ]);
  const validEntries = (entries: typeof displayEntries) =>
    entries.filter(
      (entry): entry is readonly [string, string] => entry !== null,
    );
  const assetDisplayUrls = Object.fromEntries(validEntries(displayEntries));
  const assetThumbnailUrls = Object.fromEntries(validEntries(thumbnailEntries));
  const signedAssetCount = Object.keys(assetDisplayUrls).length;
  return {
    workspace: {
      ...persistedWorkspace,
      ...(signedAssetCount > 0 ? { assetDisplayUrls } : {}),
      ...(Object.keys(assetThumbnailUrls).length > 0
        ? { assetThumbnailUrls }
        : {}),
    },
    signedAssetCount,
  };
}

function elapsedMilliseconds(startedAt: number): string {
  return Math.max(0, performance.now() - startedAt).toFixed(1);
}

function isPrivateSignedDisplayUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      (/\/storage\/v1\/render\/image\/sign\//.test(url.pathname) ||
        /\/storage\/v1\/object\/sign\//.test(url.pathname))
    );
  } catch {
    return false;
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
    const measurementVersionId = nullablePositiveId(
      payload.measurementVersionId,
    );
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
    return sourceConceptVersionId &&
      brightness !== null &&
      shadow !== null &&
      bloom !== null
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
    return renderJobId &&
      conceptVersionId &&
      assetKind &&
      assetHash &&
      objectPath &&
      contentType
      ? {
          renderJobId,
          conceptVersionId,
          assetKind,
          assetHash,
          objectPath,
          contentType,
        }
      : null;
  }

  if (command === "ACCEPT_CONCEPT" || command === "REVISE_CONCEPT") {
    const conceptVersionId = positiveId(payload.conceptVersionId);
    const note = payload.note === undefined ? "" : optionalText(payload.note);
    return conceptVersionId && note !== null
      ? { conceptVersionId, note }
      : null;
  }

  return null;
}

async function authenticatedContext(
  dependencies: MockupHttpDependencies,
  traceId: string,
  headers: HeadersInit,
): Promise<ActiveProjectMembership | Response> {
  const actorUserId = await dependencies.verifiedActorUserId();
  if (!actorUserId)
    return json("AUTHENTICATION_REQUIRED", 401, traceId, headers);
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
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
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
  return value === "BEFORE" ||
    value === "DAY" ||
    value === "NIGHT" ||
    value === "DIMENSIONS"
    ? value
    : null;
}

function renderContentType(value: unknown) {
  return value === "image/png" ||
    value === "image/jpeg" ||
    value === "image/webp" ||
    value === "image/svg+xml"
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

function json(
  code: string,
  status: number,
  traceId: string,
  headers: HeadersInit,
) {
  return Response.json({ code, traceId }, { status, headers });
}
