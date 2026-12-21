import type {
  ProcessPhotoInput,
  SurveyPhotoDetail,
  SurveyPhotoMeasurementInput,
} from "../../../app/projects/[projectId]/survey-photo-dialog";
import { publishProjectArtifactChange } from "./project-artifacts-events";

export type SurveyPhotoDetailRecord = Readonly<{
  stateVersion: number;
  currentPhotoVersionId: string;
  currentAssetUrl: string;
  currentProcessingKind: "ORIGINAL" | "SQUARE_UP" | "ENHANCE";
  enhancementComparison: Readonly<{
    beforeAssetUrl: string;
    afterAssetUrl: string;
  }> | null;
  detail: SurveyPhotoDetail;
}>;

export function parseSurveyPhotoDetail(
  value: unknown,
  projectId: string,
  rootPhotoId: string,
): SurveyPhotoDetailRecord {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("SURVEY_PHOTO_INVALID");
  const workspace = value as Record<string, unknown>;
  if (workspace.projectId !== projectId || !Array.isArray(workspace.signs))
    throw new Error("SURVEY_PHOTO_INVALID");
  const photos = workspace.signs.flatMap((sign) => {
    if (!sign || typeof sign !== "object" || Array.isArray(sign)) return [];
    const candidates = (sign as Record<string, unknown>).photos;
    return Array.isArray(candidates) ? candidates : [];
  });
  const photo = photos.find(
    (entry) =>
      entry &&
      typeof entry === "object" &&
      (entry as Record<string, unknown>).originalPhotoVersionId === rootPhotoId,
  ) as Record<string, unknown> | undefined;
  if (!photo) throw new Error("SURVEY_PHOTO_NOT_FOUND");
  const current = photo.current as Record<string, unknown> | undefined;
  const original = photo.original as Record<string, unknown> | undefined;
  const currentId = positiveId(photo.id);
  const stateVersion = Number(photo.stateVersion);
  const assignedSignId = positiveId(photo.signId);
  const originalHash = hash(original?.contentHash);
  const currentHash = hash(current?.contentHash);
  const rawProcessingKind = current?.kind ?? "ORIGINAL";
  if (
    rawProcessingKind !== "ORIGINAL" &&
    rawProcessingKind !== "SQUARE_UP" &&
    rawProcessingKind !== "ENHANCE"
  )
    throw new Error("SURVEY_PHOTO_INVALID");
  const rawComparison = photo.enhancementComparison;
  let enhancementComparison: SurveyPhotoDetailRecord["enhancementComparison"] =
    null;
  if (rawComparison !== null && rawComparison !== undefined) {
    if (
      !rawComparison ||
      typeof rawComparison !== "object" ||
      Array.isArray(rawComparison)
    )
      throw new Error("SURVEY_PHOTO_INVALID");
    const comparison = rawComparison as Record<string, unknown>;
    const beforeHash = hash(comparison.beforeContentHash);
    const afterHash = hash(comparison.afterContentHash);
    if (afterHash !== currentHash) throw new Error("SURVEY_PHOTO_INVALID");
    enhancementComparison = {
      beforeAssetUrl: `/api/projects/${projectId}/assets/${beforeHash}`,
      afterAssetUrl: `/api/projects/${projectId}/assets/${afterHash}`,
    };
  }
  if (!Number.isSafeInteger(stateVersion) || stateVersion < 0)
    throw new Error("SURVEY_PHOTO_INVALID");
  const direction = photo.facadeDirection;
  if (
    direction !== null &&
    direction !== undefined &&
    !DIRECTIONS.has(direction as string)
  )
    throw new Error("SURVEY_PHOTO_INVALID");
  if (typeof photo.note !== "string") throw new Error("SURVEY_PHOTO_INVALID");
  const rows = Array.isArray(photo.measurements) ? photo.measurements : [];
  const measurements = rows.map(
    (row): SurveyPhotoDetail["measurements"][number] => {
      if (!row || typeof row !== "object" || Array.isArray(row))
        throw new Error("SURVEY_PHOTO_INVALID");
      const measurement = row as Record<string, unknown>;
      if (
        measurement.dimensionKind !== "WIDTH" &&
        measurement.dimensionKind !== "HEIGHT"
      )
        throw new Error("SURVEY_PHOTO_INVALID");
      return {
        id: uuid(measurement.key),
        photoVersionId: currentId,
        start: {
          x: normalized(measurement.startX),
          y: normalized(measurement.startY),
        },
        end: {
          x: normalized(measurement.endX),
          y: normalized(measurement.endY),
        },
        dimension: measurement.dimensionKind,
        length: positive(measurement.realLengthInches),
        unit: "IN",
        notes: typeof measurement.note === "string" ? measurement.note : "",
        core: measurement.coreMeasurement === true,
      };
    },
  );
  return {
    stateVersion,
    currentPhotoVersionId: currentId,
    currentAssetUrl: `/api/projects/${projectId}/assets/${currentHash}`,
    currentProcessingKind: rawProcessingKind,
    enhancementComparison,
    detail: {
      assignedSignId,
      direction: (direction ?? null) as SurveyPhotoDetail["direction"],
      notes: photo.note,
      originalAssetUrl: `/api/projects/${projectId}/assets/${originalHash}`,
      measurements,
    },
  };
}

const DIRECTIONS = new Set(["N", "NE", "E", "SE", "S", "SW", "W", "NW"]);
function positiveId(value: unknown): string {
  const id = String(value);
  if (!/^[1-9]\d*$/.test(id)) throw new Error("SURVEY_PHOTO_INVALID");
  return id;
}
function hash(value: unknown): string {
  if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value))
    throw new Error("SURVEY_PHOTO_INVALID");
  return value;
}
function uuid(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)
  )
    throw new Error("SURVEY_PHOTO_INVALID");
  return value;
}
function positive(value: unknown): number {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0)
    throw new Error("SURVEY_PHOTO_INVALID");
  return number;
}
function normalized(value: unknown): number {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1)
    throw new Error("SURVEY_PHOTO_INVALID");
  return number;
}

function path(projectId: string, rootPhotoId: string): string {
  positiveId(projectId);
  positiveId(rootPhotoId);
  return `/api/projects/${projectId}/survey-photos/${rootPhotoId}`;
}

async function request(
  projectId: string,
  rootPhotoId: string,
  method: "GET" | "PATCH" | "POST",
  body?: object,
  idempotencyKey?: string,
): Promise<unknown> {
  const response = await fetch(path(projectId, rootPhotoId), {
    method,
    cache: "no-store",
    headers:
      method === "GET"
        ? undefined
        : {
            "content-type": "application/json",
            "idempotency-key": idempotencyKey ?? crypto.randomUUID(),
          },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = (await response.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!response.ok) {
    const code =
      typeof payload?.code === "string" ? payload.code : "SURVEY_PHOTO_FAILED";
    throw new Error(
      `${code}${typeof payload?.traceId === "string" ? ` · Trace ${payload.traceId}` : ""}`,
    );
  }
  if (method !== "GET") publishProjectArtifactChange(projectId);
  return payload;
}

// The photo endpoint returns the full authorized Survey snapshot. Only the
// selected dialog needs its additional per-photo enhancement comparison.
export async function loadSurveyOverviewPhotos(
  projectId: string,
  rootIds: readonly string[],
): Promise<Readonly<Record<string, SurveyPhotoDetailRecord>>> {
  const first = rootIds[0];
  if (!first) return {};
  const result = (await request(projectId, first, "GET")) as Record<string, unknown>;
  return Object.fromEntries(
    [...new Set(rootIds)].map((rootId) => [
      rootId,
      parseSurveyPhotoDetail(result.workspace, projectId, rootId),
    ]),
  );
}

export async function loadSurveyPhotoDetail(
  projectId: string,
  rootPhotoId: string,
): Promise<SurveyPhotoDetailRecord> {
  const result = (await request(projectId, rootPhotoId, "GET")) as Record<
    string,
    unknown
  >;
  return parseSurveyPhotoDetail(result.workspace, projectId, rootPhotoId);
}
export async function saveSurveyPhotoState(
  projectId: string,
  rootPhotoId: string,
  expectedVersion: number,
  patch: Readonly<{
    signId?: string;
    facadeDirection?: SurveyPhotoDetail["direction"];
    note?: string;
    removed?: true;
  }>,
  idempotencyKey?: string,
): Promise<void> {
  await request(
    projectId,
    rootPhotoId,
    "PATCH",
    { expectedVersion, patch },
    idempotencyKey,
  );
}
export async function processSurveyPhoto(
  projectId: string,
  rootPhotoId: string,
  expectedVersion: number,
  input: ProcessPhotoInput,
  idempotencyKey?: string,
): Promise<void> {
  await request(
    projectId,
    rootPhotoId,
    "POST",
    { expectedVersion, action: "PROCESS", input },
    idempotencyKey,
  );
}
export async function saveSurveyPhotoMeasurement(
  projectId: string,
  rootPhotoId: string,
  expectedVersion: number,
  input: SurveyPhotoMeasurementInput,
  idempotencyKey?: string,
): Promise<void> {
  await request(
    projectId,
    rootPhotoId,
    "POST",
    { expectedVersion, action: "SAVE_MEASUREMENT", input },
    idempotencyKey,
  );
}
export async function removeSurveyPhotoMeasurement(
  projectId: string,
  rootPhotoId: string,
  expectedVersion: number,
  measurementId: string,
  idempotencyKey?: string,
): Promise<void> {
  await request(
    projectId,
    rootPhotoId,
    "POST",
    { expectedVersion, action: "REMOVE_MEASUREMENT", input: { measurementId } },
    idempotencyKey,
  );
}
export async function restoreSurveyPhotoEnhancement(
  projectId: string,
  rootPhotoId: string,
  expectedVersion: number,
  idempotencyKey?: string,
): Promise<void> {
  await request(
    projectId,
    rootPhotoId,
    "POST",
    { expectedVersion, action: "RESTORE_ENHANCEMENT", input: {} },
    idempotencyKey,
  );
}
export async function restoreSurveyPhotoSquareUp(
  projectId: string,
  rootPhotoId: string,
  expectedVersion: number,
  idempotencyKey?: string,
): Promise<void> {
  await request(
    projectId,
    rootPhotoId,
    "POST",
    { expectedVersion, action: "RESTORE_SQUARE_UP", input: {} },
    idempotencyKey,
  );
}
