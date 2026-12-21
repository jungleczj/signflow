import {
  processSurveyPhoto as transformPhoto,
  type SurveyPhotoOperation,
} from "./survey-photo-processing";
import {
  PROJECT_ASSET_MAX_BYTES,
  projectAssetObjectPath,
} from "./project-assets";

type RpcResult = Readonly<{
  data: unknown;
  error: { message?: string; code?: string } | null;
}>;
export type SurveyPhotoHttpDependencies = Readonly<{
  verifiedActorUserId(): Promise<string | null>;
  canProcessPhoto(
    organizationId: string,
    actorUserId: string,
  ): Promise<boolean>;
  rpc(name: string, args: Record<string, unknown>): PromiseLike<RpcResult>;
  loadBytes(
    input: Readonly<{ organizationId: string; assetHash: string }>,
  ): Promise<Uint8Array>;
  storeBytes(
    input: Readonly<{
      organizationId: string;
      assetHash: string;
      bytes: Uint8Array;
      contentType: string;
    }>,
  ): Promise<void>;
  traceId?: () => string;
}>;

class HttpError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly databaseCode?: string,
  ) {
    super(code);
  }
}
const ERROR_STATUS: Record<string, number> = {
  AUTHENTICATION_REQUIRED: 401,
  PROJECT_ACCESS_DENIED: 404,
  PROJECT_SIGN_NOT_ACTIVE: 409,
  PHOTO_VERSION_NOT_FOUND: 404,
  SURVEY_PHOTO_NOT_FOUND: 404,
  VERSION_CONFLICT: 409,
  IDEMPOTENCY_CONFLICT: 409,
  SURVEY_PHOTO_REMOVED: 409,
  SURVEY_MEASUREMENT_NOT_ACTIVE: 404,
  SURVEY_MEASUREMENT_STALE: 409,
  SURVEY_PHOTO_STATE_COMMAND_INVALID: 400,
  SURVEY_PHOTO_PROCESSING_PAYLOAD_INVALID: 400,
  SURVEY_MEASUREMENT_PAYLOAD_INVALID: 400,
  SURVEY_MEASUREMENT_GEOMETRY_INVALID: 400,
  SURVEY_PHOTO_VERSION_HASH_CONFLICT: 409,
  SURVEY_PHOTO_NOT_ENHANCED: 409,
  SURVEY_PHOTO_SQUARE_UP_NOT_RESTORABLE: 409,
};

export async function handleSurveyPhotoRequest(
  request: Request,
  projectId: string,
  rootPhotoId: string,
  deps: SurveyPhotoHttpDependencies,
): Promise<Response> {
  const traceId = deps.traceId?.() ?? crypto.randomUUID();
  const headers = {
    "cache-control": "private, no-store",
    "x-trace-id": traceId,
  };
  try {
    const actorUserId = await deps.verifiedActorUserId();
    if (!actorUserId) throw new HttpError("AUTHENTICATION_REQUIRED", 401);
    if (!validId(projectId) || !validId(rootPhotoId))
      throw new HttpError("SURVEY_PHOTO_ID_INVALID", 400);
    if (request.method === "GET") {
      const workspace = await rpc(deps, "read_project_survey_photos", {
        p_project_id: projectId,
      });
      const { photo } = findPhoto(workspace, projectId, rootPhotoId);
      const current = asObject(photo.current);
      const comparison =
        current.kind === "ENHANCE"
          ? await rpc(deps, "read_survey_photo_enhancement_comparison", {
              p_project_id: projectId,
              p_photo_id: rootPhotoId,
            })
          : null;
      if (current.kind === "ENHANCE" && comparison === null)
        throw new HttpError("VERSION_CONFLICT", 409);
      if (comparison !== null) {
        const pair = asObject(comparison);
        if (validHash(pair.afterContentHash) !== validHash(current.contentHash))
          throw new HttpError("VERSION_CONFLICT", 409);
        validHash(pair.beforeContentHash);
        const latestWorkspace = await rpc(deps, "read_project_survey_photos", {
          p_project_id: projectId,
        });
        const { photo: latestPhoto } = findPhoto(
          latestWorkspace,
          projectId,
          rootPhotoId,
        );
        assertSameEnhancementProjection(photo, latestPhoto);
        latestPhoto.enhancementComparison = comparison;
        return Response.json(
          { workspace: latestWorkspace, traceId },
          { headers },
        );
      }
      photo.enhancementComparison = comparison;
      return Response.json({ workspace, traceId }, { headers });
    }
    const key = request.headers.get("idempotency-key")?.trim();
    if (!key || key.length > 200)
      throw new HttpError("IDEMPOTENCY_KEY_INVALID", 400);
    let body: Record<string, unknown>;
    try {
      const parsed: unknown = await request.json();
      if (!isObject(parsed)) throw new Error();
      body = parsed;
    } catch {
      throw new HttpError("SURVEY_PHOTO_BODY_INVALID", 400);
    }
    const expectedVersion = body.expectedVersion;
    if (!Number.isSafeInteger(expectedVersion) || Number(expectedVersion) < 0)
      throw new HttpError("SURVEY_PHOTO_VERSION_INVALID", 400);
    if (request.method === "PATCH") {
      if (!isObject(body.patch) || Object.keys(body.patch).length === 0)
        throw new HttpError("SURVEY_PHOTO_BODY_INVALID", 400);
      const result = await rpc(deps, "save_survey_photo_state", {
        p_project_id: projectId,
        p_photo_id: rootPhotoId,
        p_expected_version: expectedVersion,
        p_patch: body.patch,
        p_idempotency_key: key,
        p_trace_id: traceId,
      });
      return Response.json({ result, traceId }, { headers });
    }
    if (request.method !== "POST" || !isObject(body.input))
      throw new HttpError("SURVEY_PHOTO_BODY_INVALID", 400);
    const workspace = await rpc(deps, "read_project_survey_photos", {
      p_project_id: projectId,
    });
    const { photo, organizationId } = findPhoto(
      workspace,
      projectId,
      rootPhotoId,
    );
    const input = body.input;
    if (body.action === "RESTORE_ENHANCEMENT") {
      if (Object.keys(input).length !== 0)
        throw new HttpError("SURVEY_PHOTO_BODY_INVALID", 400);
      if (!(await deps.canProcessPhoto(organizationId, actorUserId)))
        throw new HttpError("SURVEY_PHOTO_WRITE_FORBIDDEN", 403);
      const result = await rpc(deps, "restore_survey_photo_enhancement", {
        p_project_id: projectId,
        p_photo_id: rootPhotoId,
        p_expected_version: expectedVersion,
        p_idempotency_key: key,
        p_trace_id: traceId,
      });
      return Response.json({ result, traceId }, { headers });
    }
    if (body.action === "RESTORE_SQUARE_UP") {
      if (Object.keys(input).length !== 0)
        throw new HttpError("SURVEY_PHOTO_BODY_INVALID", 400);
      if (!(await deps.canProcessPhoto(organizationId, actorUserId)))
        throw new HttpError("SURVEY_PHOTO_WRITE_FORBIDDEN", 403);
      const result = await rpc(deps, "restore_survey_photo_square_up", {
        p_project_id: projectId,
        p_photo_id: rootPhotoId,
        p_expected_version: expectedVersion,
        p_idempotency_key: key,
        p_trace_id: traceId,
      });
      return Response.json({ result, traceId }, { headers });
    }
    if (body.action === "PROCESS") {
      if (!(await deps.canProcessPhoto(organizationId, actorUserId)))
        throw new HttpError("SURVEY_PHOTO_WRITE_FORBIDDEN", 403);
      const operation = processingOperation(input);
      const current = asObject(photo.current);
      if (photo.stateVersion !== expectedVersion) {
        if (photo.stateVersion !== Number(expectedVersion) + 1)
          throw new HttpError("VERSION_CONFLICT", 409);
        const result = await rpc(deps, "apply_survey_photo_processing", {
          p_project_id: projectId,
          p_photo_id: rootPhotoId,
          p_expected_version: expectedVersion,
          p_payload: processingReplayPayload(
            current,
            organizationId,
            operation,
          ),
          p_idempotency_key: key,
          p_trace_id: traceId,
        });
        return Response.json({ result, traceId }, { headers });
      }
      const sourceHash = validHash(current.contentHash);
      const bytes = await deps.loadBytes({
        organizationId,
        assetHash: sourceHash,
      });
      const processed = await transformPhoto(Buffer.from(bytes), operation);
      if (processed.source.sha256 !== sourceHash)
        throw new HttpError("SURVEY_PHOTO_SOURCE_HASH_MISMATCH", 503);
      if (processed.output.bytes.byteLength > PROJECT_ASSET_MAX_BYTES)
        throw new HttpError("SURVEY_PHOTO_OUTPUT_TOO_LARGE", 413);
      const assetHash = processed.output.sha256;
      await deps.storeBytes({
        organizationId,
        assetHash,
        bytes: processed.output.bytes,
        contentType: processed.output.mimeType,
      });
      const result = await rpc(deps, "apply_survey_photo_processing", {
        p_project_id: projectId,
        p_photo_id: rootPhotoId,
        p_expected_version: expectedVersion,
        p_payload: {
          kind: input.operation,
          assetHash,
          objectPath: projectAssetObjectPath(organizationId, assetHash),
          contentType: processed.output.mimeType,
          widthPixels: processed.output.width,
          heightPixels: processed.output.height,
          parameters: operation,
          algorithmVersion: "survey-photo-v1",
        },
        p_idempotency_key: key,
        p_trace_id: traceId,
      });
      return Response.json({ result, traceId }, { headers });
    }
    if (photo.stateVersion !== expectedVersion)
      throw new HttpError("VERSION_CONFLICT", 409);
    if (
      body.action === "SAVE_MEASUREMENT" ||
      body.action === "REMOVE_MEASUREMENT"
    ) {
      const current = asObject(photo.current);
      let measurementKey: string | null = null;
      let payload: Record<string, unknown>;
      if (body.action === "REMOVE_MEASUREMENT") {
        measurementKey = validUuid(input.measurementId);
        payload = { action: "REMOVE", expectedStateVersion: expectedVersion };
      } else {
        if (
          input.photoVersionId !== photo.id ||
          (input.dimension !== "WIDTH" && input.dimension !== "HEIGHT") ||
          (input.unit !== "IN" && input.unit !== "CM") ||
          typeof input.notes !== "string" ||
          typeof input.core !== "boolean"
        )
          throw new HttpError("SURVEY_MEASUREMENT_PAYLOAD_INVALID", 400);
        const start = asObject(input.start);
        const end = asObject(input.end);
        const length = Number(input.length);
        if (
          !Number.isFinite(length) ||
          length <= 0 ||
          input.notes.length > 4000
        )
          throw new HttpError("SURVEY_MEASUREMENT_PAYLOAD_INVALID", 400);
        measurementKey =
          input.replacesMeasurementId === undefined
            ? null
            : validUuid(input.replacesMeasurementId);
        payload = {
          action: "SAVE",
          expectedStateVersion: expectedVersion,
          startX: normalized(start.x),
          startY: normalized(start.y),
          endX: normalized(end.x),
          endY: normalized(end.y),
          imageWidthPixels: positiveInteger(current.widthPixels),
          imageHeightPixels: positiveInteger(current.heightPixels),
          realLengthInches: input.unit === "CM" ? length / 2.54 : length,
          dimensionKind: input.dimension,
          note: input.notes,
          coreMeasurement: input.core,
        };
      }
      const result = await rpc(deps, "save_survey_photo_measurement", {
        p_project_id: projectId,
        p_photo_id: rootPhotoId,
        p_measurement_key: measurementKey,
        p_payload: payload,
        p_idempotency_key: key,
        p_trace_id: traceId,
      });
      return Response.json({ result, traceId }, { headers });
    }
    throw new HttpError("SURVEY_PHOTO_ACTION_INVALID", 400);
  } catch (error) {
    const known =
      error instanceof HttpError
        ? error
        : new HttpError("SURVEY_PHOTO_FAILED", 503);
    return Response.json(
      {
        code: known.code,
        ...(known.databaseCode ? { databaseCode: known.databaseCode } : {}),
        traceId,
      },
      { status: known.status, headers },
    );
  }
}

async function rpc(
  deps: SurveyPhotoHttpDependencies,
  name: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  const response = await deps.rpc(name, args);
  if (response.error) {
    if (response.error.code === "PGRST202")
      throw new HttpError("SURVEY_PHOTO_SCHEMA_UNAVAILABLE", 503);
    const code = response.error.message ?? "";
    const databaseCode =
      typeof response.error.code === "string" &&
      /^[A-Z0-9]{5}$/.test(response.error.code)
        ? response.error.code
        : undefined;
    if (Object.hasOwn(ERROR_STATUS, code))
      throw new HttpError(code, ERROR_STATUS[code], databaseCode);
    if (databaseCode === "23505")
      throw new HttpError("SURVEY_PHOTO_DATABASE_CONFLICT", 409, databaseCode);
    if (databaseCode === "23503" || databaseCode === "23514")
      throw new HttpError("SURVEY_PHOTO_DATABASE_INTEGRITY", 409, databaseCode);
    throw new HttpError("SURVEY_PHOTO_DATABASE_FAILED", 503, databaseCode);
  }
  return response.data;
}
function findPhoto(
  value: unknown,
  projectId: string,
  rootPhotoId: string,
): { photo: Record<string, unknown>; organizationId: string } {
  const workspace = asObject(value);
  if (workspace.projectId !== projectId || !Array.isArray(workspace.signs))
    throw new HttpError("SURVEY_PHOTO_PROJECTION_INVALID", 503);
  const organizationId = validId(workspace.organizationId)
    ? String(workspace.organizationId)
    : "";
  if (!organizationId)
    throw new HttpError("SURVEY_PHOTO_PROJECTION_INVALID", 503);
  for (const sign of workspace.signs) {
    const photos = asObject(sign).photos;
    if (!Array.isArray(photos)) continue;
    const photo = photos.find(
      (row) => isObject(row) && row.originalPhotoVersionId === rootPhotoId,
    );
    if (photo) return { photo: asObject(photo), organizationId };
  }
  throw new HttpError("SURVEY_PHOTO_NOT_FOUND", 404);
}
function processingOperation(
  input: Record<string, unknown>,
): SurveyPhotoOperation {
  if (input.operation === "ENHANCE") return { kind: "enhance" };
  if (input.operation !== "SQUARE_UP")
    throw new HttpError("SURVEY_PHOTO_ACTION_INVALID", 400);
  const transform = asObject(input.transform);
  const crop = asObject(transform.crop);
  const left = normalized(crop.left);
  const top = normalized(crop.top);
  const right = normalized(crop.right);
  const bottom = normalized(crop.bottom);
  if (right <= left || bottom <= top)
    throw new HttpError("SURVEY_PHOTO_CROP_INVALID", 400);
  return {
    kind: "square-up",
    straightenDegrees: finite(transform.straightenDegrees),
    vertical: finite(transform.vertical),
    horizontal: finite(transform.horizontal),
    crop: { left, top, width: right - left, height: bottom - top },
  };
}
function processingReplayPayload(
  current: Record<string, unknown>,
  organizationId: string,
  operation: SurveyPhotoOperation,
): Record<string, unknown> {
  const kind = operation.kind === "enhance" ? "ENHANCE" : "SQUARE_UP";
  if (current.kind !== kind) throw new HttpError("VERSION_CONFLICT", 409);
  if (current.mimeType !== "image/jpeg")
    throw new HttpError("SURVEY_PHOTO_PROJECTION_INVALID", 503);
  const assetHash = validHash(current.contentHash);
  return {
    kind,
    assetHash,
    objectPath: projectAssetObjectPath(organizationId, assetHash),
    contentType: current.mimeType,
    widthPixels: positiveInteger(current.widthPixels),
    heightPixels: positiveInteger(current.heightPixels),
    parameters: operation,
    algorithmVersion: "survey-photo-v1",
  };
}
function assertSameEnhancementProjection(
  first: Record<string, unknown>,
  latest: Record<string, unknown>,
): void {
  const firstCurrent = asObject(first.current);
  const latestCurrent = asObject(latest.current);
  if (
    first.stateVersion !== latest.stateVersion ||
    first.id !== latest.id ||
    first.signId !== latest.signId ||
    firstCurrent.kind !== "ENHANCE" ||
    latestCurrent.kind !== "ENHANCE" ||
    firstCurrent.processingVersionId !== latestCurrent.processingVersionId ||
    firstCurrent.contentHash !== latestCurrent.contentHash
  )
    throw new HttpError("VERSION_CONFLICT", 409);
}
function asObject(value: unknown): Record<string, unknown> {
  if (!isObject(value)) throw new HttpError("SURVEY_PHOTO_BODY_INVALID", 400);
  return value;
}
function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function validId(value: unknown): boolean {
  return typeof value === "string" && /^[1-9]\d*$/.test(value);
}
function validHash(value: unknown): string {
  if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value))
    throw new HttpError("SURVEY_PHOTO_PROJECTION_INVALID", 503);
  return value;
}
function validUuid(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)
  )
    throw new HttpError("SURVEY_MEASUREMENT_KEY_INVALID", 400);
  return value;
}
function finite(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value))
    throw new HttpError("SURVEY_PHOTO_BODY_INVALID", 400);
  return value;
}
function normalized(value: unknown): number {
  const number = finite(value);
  if (number < 0 || number > 1)
    throw new HttpError("SURVEY_PHOTO_COORDINATE_INVALID", 400);
  return number;
}
function positiveInteger(value: unknown): number {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1)
    throw new HttpError("SURVEY_PHOTO_PROJECTION_INVALID", 503);
  return number;
}
