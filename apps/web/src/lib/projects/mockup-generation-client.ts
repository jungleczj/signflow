import { validCabinet } from "@signflow/vertical-signage/mockup-cabinet";
import {
  validSupport,
  validFilm,
  validateMockupTextComposition,
  type MockupTextLineInput,
} from "@signflow/vertical-signage/mockup-text-composition";
import {
  isMockupCardUpdate,
  readMockupCardTextArtworkVersionIds,
  readMockupCardTextLines,
  type MockupCardUpdate,
} from "./mockup-card-update";
import {
  readMockupCardTextGeometry,
  type MockupCardTextGeometry,
} from "./mockup-card-text-geometry";
import type {
  MockupPromptPlacement,
  MockupPromptSpec,
} from "@signflow/vertical-signage";
import {
  readRenderedArtworkVersionIds,
  readRenderedTextLineIds,
} from "./mockup-rendered-elements";

type FetchMockupGeneration = typeof fetch;

export type MockupGenerationStatus =
  | "QUEUED"
  | "RUNNING"
  | "SUCCEEDED"
  | "FAILED"
  | "MANUAL_REVIEW";

export type MockupGenerationCommand = Readonly<{
  projectId: string;
  signId: string;
  photoVersionId: string;
  cleanupVersionId: string | null;
  artworkVersionId: string;
  idempotencyKey: string;
  spec: MockupPromptSpec;
  placement: MockupPromptPlacement;
  nightView: boolean;
  cardUpdate?: MockupCardUpdate;
}>;

export type MockupGenerationStart = Readonly<{
  jobId: string;
  status: MockupGenerationStatus;
  traceId: string | null;
}>;

export type MockupCardElement = Readonly<{
  kind: "artwork" | "text";
  id: string;
  artworkVersionId: string;
  spec?: MockupPromptSpec;
  placement?: MockupPromptPlacement;
  confirmedDimensions?: Readonly<{
    widthInches: number | null;
    heightInches: number | null;
    visiblePlacement?: MockupPromptPlacement;
    accuracy:
      | "VISUAL_ONLY"
      | "FIELD_CALIBRATED"
      | "CALIBRATION_REVIEW_REQUIRED";
  }>;
}>;

/** Public metadata only: never return private underlay hashes or storage paths. */
export function readMockupCardElements(
  value: unknown,
): readonly MockupCardElement[] | undefined {
  if (!Array.isArray(value) || value.length > 40) return undefined;
  const seen = new Set<string>();
  const result: MockupCardElement[] = [];
  for (const raw of value) {
    const item = record(raw);
    if (
      (item.kind !== "artwork" && item.kind !== "text") ||
      typeof item.id !== "string" ||
      !/^[A-Za-z0-9._:-]{1,100}$/.test(item.id) ||
      !positiveId(item.artworkVersionId) ||
      seen.has(`${item.kind}:${item.id}`)
    )
      return undefined;
    seen.add(`${item.kind}:${item.id}`);
    const spec = mockupPromptSpec(item.spec);
    const placement = mockupPromptPlacement(item.placement);
    const dimensions = record(item.confirmedDimensions);
    const visiblePlacement = mockupPromptPlacement(
      dimensions.visiblePlacement,
      true,
    );
    const validDimension = (value: unknown) =>
      value === null ||
      (typeof value === "number" &&
        Number.isFinite(value) &&
        value > 0 &&
        value <= 1_000_000);
    if (
      item.confirmedDimensions != null &&
      (!validDimension(dimensions.widthInches ?? null) ||
        !validDimension(dimensions.heightInches ?? null) ||
        ![
          "VISUAL_ONLY",
          "FIELD_CALIBRATED",
          "CALIBRATION_REVIEW_REQUIRED",
        ].includes(String(dimensions.accuracy)))
    )
      return undefined;
    result.push({
      kind: item.kind,
      id: item.id,
      artworkVersionId: item.artworkVersionId as string,
      ...(spec
        ? {
            spec: {
              signType: spec.signType,
              fabrication: spec.fabrication,
              material: spec.material,
              mounting: spec.mounting,
              lighting: spec.lighting,
              face: spec.face,
              return: spec.return,
              led: spec.led,
              backer: spec.backer,
              ...(spec.support ? { support: spec.support } : {}),
              ...(spec.film ? { film: spec.film } : {}),
              ...(spec.cabinet
                ? { cabinet: spec.cabinet, trim: spec.trim }
                : {}),
            },
          }
        : {}),
      ...(placement ? { placement } : {}),
      ...(item.confirmedDimensions != null
        ? {
            confirmedDimensions: {
              widthInches: (dimensions.widthInches ?? null) as number | null,
              heightInches: (dimensions.heightInches ?? null) as number | null,
              ...(visiblePlacement ? { visiblePlacement } : {}),
              accuracy: dimensions.accuracy as NonNullable<
                MockupCardElement["confirmedDimensions"]
              >["accuracy"],
            },
          }
        : {}),
    });
  }
  return result;
}

export type MockupGenerationJob = Readonly<{
  id: string;
  status: MockupGenerationStatus;
  cleanupVersionId: string | null;
  dayUrl: string | null;
  nightUrl: string | null;
  canResume?: boolean;
  canRefine?: boolean;
  autoRefine?: boolean;
  cancelCandidateId?: string;
  cardElements?: readonly MockupCardElement[];
  refinementRequired?: Readonly<{ day: boolean; night: boolean }>;
  /** Unsaved candidate for this running job; it is never the current result. */
  preview?: Readonly<{
    candidateId: string;
    dayUrl: string | null;
    nightUrl: string | null;
  }> | null;
  placement?: MockupPromptPlacement | null;
  /** Frozen generation input, available on reads from the composition readback migration. */
  spec?: MockupPromptSpec;
  nightView?: boolean;
  artworkVersionId?: string;
  cardTextLines?: readonly MockupTextLineInput[];
  cardTextGeometry?: readonly MockupCardTextGeometry[];
  cardTextArtworkVersionIds?: readonly string[];
  renderedArtworkVersionIds?: readonly string[];
  renderedTextLineIds?: readonly string[];
  errorCode: string | null;
}>;

export type MockupGenerationRead = Readonly<{
  job: MockupGenerationJob;
  traceId: string | null;
}>;

export type MockupGenerationCurrentRead = Readonly<{
  job: MockupGenerationJob | null;
  traceId: string | null;
}>;

export class MockupGenerationClientError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly traceId: string | null,
  ) {
    super(code);
    this.name = "MockupGenerationClientError";
  }
}

export async function submitMockupGeneration(
  command: MockupGenerationCommand,
  options: Readonly<{
    fetcher?: FetchMockupGeneration;
    signal?: AbortSignal;
  }> = {},
): Promise<MockupGenerationStart> {
  if (
    !positiveId(command.projectId) ||
    !positiveId(command.signId) ||
    !positiveId(command.photoVersionId) ||
    (command.cleanupVersionId !== null &&
      !positiveId(command.cleanupVersionId)) ||
    !positiveId(command.artworkVersionId) ||
    !/^[A-Za-z0-9._:-]{1,128}$/.test(command.idempotencyKey)
  ) {
    throw new MockupGenerationClientError(
      "MOCKUP_GENERATION_COMMAND_INVALID",
      0,
      null,
    );
  }
  if (
    command.cardUpdate !== undefined &&
    !isMockupCardUpdate(command.cardUpdate)
  )
    throw new MockupGenerationClientError(
      "MOCKUP_CARD_UPDATE_INVALID",
      0,
      null,
    );
  const response = await (options.fetcher ?? fetch)(
    `/api/projects/${encodeURIComponent(command.projectId)}/mockup/generation`,
    {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        "idempotency-key": command.idempotencyKey,
      },
      body: JSON.stringify({
        signId: command.signId,
        photoVersionId: command.photoVersionId,
        cleanupVersionId: command.cleanupVersionId,
        artworkVersionId: command.artworkVersionId,
        spec: command.spec,
        placement: command.placement,
        nightView: command.nightView,
        ...(command.cardUpdate ? { cardUpdate: command.cardUpdate } : {}),
      }),
      ...(options.signal ? { signal: options.signal } : {}),
    },
  );
  const body = await responseObject(response);
  const traceId =
    safeTrace(response.headers.get("x-trace-id")) ?? safeTrace(body.traceId);
  if (!response.ok)
    throw new MockupGenerationClientError(
      safeCode(body.code) ?? "MOCKUP_GENERATION_START_FAILED",
      response.status,
      traceId,
    );
  const jobId = positiveId(body.jobId);
  const status = generationStatus(body.status);
  if (!jobId || !status)
    throw new MockupGenerationClientError(
      "MOCKUP_GENERATION_RESPONSE_INVALID",
      response.status,
      traceId,
    );
  return { jobId, status, traceId };
}

export async function refineMockupGenerationJob(
  projectId: string,
  currentJobId: string,
  idempotencyKey: string,
  options: Readonly<{
    fetcher?: FetchMockupGeneration;
    signal?: AbortSignal;
    automatic?: boolean;
  }> = {},
): Promise<MockupGenerationStart> {
  if (
    !positiveId(projectId) ||
    !positiveId(currentJobId) ||
    !/^[A-Za-z0-9._:-]{1,128}$/.test(idempotencyKey)
  )
    throw new MockupGenerationClientError(
      "MOCKUP_GENERATION_COMMAND_INVALID",
      0,
      null,
    );
  const response = await (options.fetcher ?? fetch)(
    `/api/projects/${encodeURIComponent(projectId)}/mockup/generation?refine=${encodeURIComponent(currentJobId)}${options.automatic ? "&automatic=1" : ""}`,
    {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "idempotency-key": idempotencyKey },
      ...(options.signal ? { signal: options.signal } : {}),
    },
  );
  const body = await responseObject(response);
  const traceId =
    safeTrace(response.headers.get("x-trace-id")) ?? safeTrace(body.traceId);
  if (!response.ok)
    throw new MockupGenerationClientError(
      safeCode(body.code) ?? "MOCKUP_GENERATION_START_FAILED",
      response.status,
      traceId,
    );
  const jobId = positiveId(body.jobId),
    status = generationStatus(body.status);
  if (!jobId || !status)
    throw new MockupGenerationClientError(
      "MOCKUP_GENERATION_RESPONSE_INVALID",
      response.status,
      traceId,
    );
  return { jobId, status, traceId };
}

/** Stops future attempts; a pending review may finish under the current lease. */
export async function cancelMockupGenerationJob(
  projectId: string,
  jobId: string,
  candidateId: string,
  idempotencyKey: string,
  options: Readonly<{
    fetcher?: FetchMockupGeneration;
    signal?: AbortSignal;
  }> = {},
): Promise<MockupGenerationStart> {
  if (
    !positiveId(projectId) ||
    !positiveId(jobId) ||
    !/^[a-f0-9]{32}$/.test(candidateId) ||
    !/^[A-Za-z0-9._:-]{1,128}$/.test(idempotencyKey)
  )
    throw new MockupGenerationClientError(
      "MOCKUP_GENERATION_COMMAND_INVALID",
      0,
      null,
    );
  const response = await (options.fetcher ?? fetch)(
    `/api/projects/${encodeURIComponent(projectId)}/mockup/generation?cancel=${encodeURIComponent(jobId)}`,
    {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        "idempotency-key": idempotencyKey,
      },
      body: JSON.stringify({ candidateId }),
      ...(options.signal ? { signal: options.signal } : {}),
    },
  );
  const body = await responseObject(response);
  const traceId =
    safeTrace(response.headers.get("x-trace-id")) ?? safeTrace(body.traceId);
  if (!response.ok)
    throw new MockupGenerationClientError(
      safeCode(body.code) ?? "MOCKUP_GENERATION_CANCEL_FAILED",
      response.status,
      traceId,
    );
  const status = generationStatus(body.status);
  if (body.jobId !== jobId || !status || status === "QUEUED")
    throw new MockupGenerationClientError(
      "MOCKUP_GENERATION_RESPONSE_INVALID",
      response.status,
      traceId,
    );
  return { jobId, status, traceId };
}

export async function loadMockupGenerationJob(
  projectId: string,
  jobId: string,
  options: Readonly<{
    fetcher?: FetchMockupGeneration;
    signal?: AbortSignal;
  }> = {},
): Promise<MockupGenerationRead> {
  if (!positiveId(projectId) || !positiveId(jobId))
    throw new MockupGenerationClientError(
      "MOCKUP_GENERATION_QUERY_INVALID",
      0,
      null,
    );
  const query = new URLSearchParams({ jobId });
  const response = await (options.fetcher ?? fetch)(
    `/api/projects/${encodeURIComponent(projectId)}/mockup/generation?${query}`,
    {
      cache: "no-store",
      credentials: "same-origin",
      ...(options.signal ? { signal: options.signal } : {}),
    },
  );
  const body = await responseObject(response);
  const traceId =
    safeTrace(response.headers.get("x-trace-id")) ?? safeTrace(body.traceId);
  if (!response.ok)
    throw new MockupGenerationClientError(
      safeCode(body.code) ?? "MOCKUP_GENERATION_READ_FAILED",
      response.status,
      traceId,
    );
  return {
    job: parseJob(body.job, response.status, traceId, jobId),
    traceId,
  };
}

export async function loadCurrentMockupGeneration(
  projectId: string,
  signId: string,
  photoVersionId: string,
  options: Readonly<{
    /** The authorized workspace projection's current job for this photo. */
    currentJobId?: string | null;
    fetcher?: FetchMockupGeneration;
    signal?: AbortSignal;
  }> = {},
): Promise<MockupGenerationCurrentRead> {
  if (
    !positiveId(projectId) ||
    !positiveId(signId) ||
    !positiveId(photoVersionId)
  )
    throw new MockupGenerationClientError(
      "MOCKUP_GENERATION_QUERY_INVALID",
      0,
      null,
    );
  if (options.currentJobId) {
    const readOptions = {
      ...(options.fetcher ? { fetcher: options.fetcher } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
    };
    return loadMockupGenerationJob(
      projectId,
      options.currentJobId,
      readOptions,
    );
  }
  const query = new URLSearchParams({ signId, photoVersionId });
  const response = await (options.fetcher ?? fetch)(
    `/api/projects/${encodeURIComponent(projectId)}/mockup/generation?${query}`,
    {
      cache: "no-store",
      credentials: "same-origin",
      ...(options.signal ? { signal: options.signal } : {}),
    },
  );
  const body = await responseObject(response);
  const traceId =
    safeTrace(response.headers.get("x-trace-id")) ?? safeTrace(body.traceId);
  if (!response.ok)
    throw new MockupGenerationClientError(
      safeCode(body.code) ?? "MOCKUP_GENERATION_READ_FAILED",
      response.status,
      traceId,
    );
  if (body.job === null) return { job: null, traceId };
  return { job: parseJob(body.job, response.status, traceId), traceId };
}

function parseJob(
  value: unknown,
  responseStatus: number,
  traceId: string | null,
  expectedId?: string,
): MockupGenerationJob {
  const rawJob = record(value);
  const id = positiveId(rawJob.id);
  const cleanupVersionId =
    rawJob.cleanupVersionId === null
      ? null
      : positiveId(rawJob.cleanupVersionId);
  const status = generationStatus(rawJob.status);
  const dayUrl = assetUrl(rawJob.dayUrl);
  const nightUrl = assetUrl(rawJob.nightUrl);
  const preview = mockupGenerationPreview(rawJob.preview);
  const placement = mockupPromptPlacement(rawJob.placement);
  const spec =
    rawJob.spec === undefined || rawJob.spec === null
      ? undefined
      : mockupPromptSpec(rawJob.spec);
  const nightView =
    rawJob.nightView === undefined || rawJob.nightView === null
      ? undefined
      : typeof rawJob.nightView === "boolean"
        ? rawJob.nightView
        : null;
  const artworkVersionId =
    rawJob.artworkVersionId === undefined || rawJob.artworkVersionId === null
      ? undefined
      : positiveId(rawJob.artworkVersionId);
  const errorCode =
    rawJob.errorCode === null ? null : safeCode(rawJob.errorCode);
  const cardTextLines = readMockupCardTextLines(rawJob.cardTextLines);
  const cardTextGeometry = readMockupCardTextGeometry(rawJob.cardTextGeometry);
  const cardTextArtworkVersionIds = readMockupCardTextArtworkVersionIds(
    rawJob.cardTextArtworkVersionIds,
  );
  const renderedArtworkVersionIds = readRenderedArtworkVersionIds(
    rawJob.renderedArtworkVersionIds,
  );
  const renderedTextLineIds = readRenderedTextLineIds(
    rawJob.renderedTextLineIds,
  );
  if (
    !id ||
    (rawJob.cleanupVersionId !== null && !cleanupVersionId) ||
    (expectedId && id !== expectedId) ||
    !status ||
    dayUrl === undefined ||
    nightUrl === undefined ||
    (rawJob.preview !== undefined && preview === undefined) ||
    (rawJob.placement !== undefined && placement === undefined) ||
    (rawJob.spec !== undefined && rawJob.spec !== null && spec === undefined) ||
    nightView === null ||
    (rawJob.artworkVersionId !== undefined &&
      rawJob.artworkVersionId !== null &&
      artworkVersionId === null) ||
    errorCode === undefined ||
    (status === "SUCCEEDED" && !dayUrl)
  ) {
    throw new MockupGenerationClientError(
      "MOCKUP_GENERATION_RESPONSE_INVALID",
      responseStatus,
      traceId,
    );
  }
  return {
    id,
    status,
    cleanupVersionId,
    dayUrl,
    nightUrl,
    ...(status === "QUEUED" && rawJob.canResume === true
      ? { canResume: true }
      : {}),
    ...(rawJob.canRefine === true ? { canRefine: true } : {}),
    ...(typeof rawJob.autoRefine === "boolean"
      ? { autoRefine: rawJob.autoRefine }
      : {}),
    ...(typeof rawJob.cancelCandidateId === "string" &&
    /^[a-f0-9]{32}$/.test(rawJob.cancelCandidateId)
      ? { cancelCandidateId: rawJob.cancelCandidateId }
      : {}),
    ...(readMockupCardElements(rawJob.cardElements)
      ? { cardElements: readMockupCardElements(rawJob.cardElements) }
      : {}),
    ...(rawJob.refinementRequired &&
    typeof rawJob.refinementRequired === "object" &&
    typeof record(rawJob.refinementRequired).day === "boolean" &&
    typeof record(rawJob.refinementRequired).night === "boolean"
      ? {
          refinementRequired: rawJob.refinementRequired as {
            day: boolean;
            night: boolean;
          },
        }
      : {}),
    ...(rawJob.preview !== undefined ? { preview } : {}),
    ...(rawJob.placement !== undefined ? { placement } : {}),
    ...(spec ? { spec } : {}),
    ...(nightView !== undefined ? { nightView } : {}),
    ...(artworkVersionId ? { artworkVersionId } : {}),
    ...(cardTextLines ? { cardTextLines } : {}),
    ...(cardTextGeometry ? { cardTextGeometry } : {}),
    ...(cardTextArtworkVersionIds ? { cardTextArtworkVersionIds } : {}),
    ...(renderedArtworkVersionIds ? { renderedArtworkVersionIds } : {}),
    ...(renderedTextLineIds ? { renderedTextLineIds } : {}),
    errorCode,
  };
}

function mockupGenerationPreview(
  value: unknown,
): MockupGenerationJob["preview"] | undefined {
  if (value === undefined || value === null) return value;
  const candidate = record(value);
  const candidateId =
    typeof candidate.candidateId === "string" &&
    /^[A-Za-z0-9._:-]{1,128}$/.test(candidate.candidateId)
      ? candidate.candidateId
      : null;
  const dayUrl = assetUrl(candidate.dayUrl);
  const nightUrl = assetUrl(candidate.nightUrl);
  if (
    !candidateId ||
    dayUrl === undefined ||
    nightUrl === undefined ||
    (!dayUrl && !nightUrl)
  )
    return undefined;
  return { candidateId, dayUrl, nightUrl };
}

function mockupPromptSpec(value: unknown): MockupPromptSpec | undefined {
  const candidate = record(value);
  const signTypes = new Set([
    "Channel Letters",
    "Channel Shape (Beta)",
    "Cabinet/Lightbox Sign",
    "Dimensional Letters",
    "Vinyl (Beta)",
    "Monument Sign (Beta)",
    "Pylon Sign (Beta)",
    "Vehicle Wrap (Beta)",
    "Window Graphics (Beta)",
    "Wall Mural (Beta)",
    "Banner (Beta)",
    "Blade Sign (Beta)",
  ]);
  const materials = new Set(["Acrylic", "Polycarbonate", "Aluminum"]);
  const mountings = new Set(["Flush Mount", "Raceway Mount", "Backer Mount"]);
  const lightingModes = new Set([
    "Front-lit",
    "Halo",
    "Combination",
    "Non-illuminated",
  ]);
  const validColor = (input: unknown): boolean => {
    const color = record(input);
    return (
      color.source === "ARTWORK" ||
      (color.source === "CUSTOM" &&
        typeof color.srgb === "string" &&
        /^#[0-9a-f]{6}$/i.test(color.srgb))
    );
  };
  const validPart = (input: unknown): boolean => {
    const part = record(input);
    return typeof part.enabled === "boolean" && validColor(part.color);
  };
  const backer = record(candidate.backer);
  if (
    typeof candidate.signType !== "string" ||
    !signTypes.has(candidate.signType) ||
    (candidate.support !== undefined &&
      !validSupport(
        candidate.support,
        candidate.signType,
        candidate.mounting,
      )) ||
    (candidate.film !== undefined &&
      !validFilm(candidate.film, candidate.signType)) ||
    (candidate.cabinet !== undefined &&
      (candidate.signType !== "Cabinet/Lightbox Sign" ||
        !validCabinet(candidate.cabinet))) ||
    typeof candidate.fabrication !== "string" ||
    !candidate.fabrication.trim() ||
    typeof candidate.material !== "string" ||
    !materials.has(candidate.material) ||
    typeof candidate.mounting !== "string" ||
    !mountings.has(candidate.mounting) ||
    typeof candidate.lighting !== "string" ||
    !lightingModes.has(candidate.lighting) ||
    !validPart(candidate.face) ||
    !validPart(candidate.return) ||
    !validPart(candidate.led) ||
    (backer.enabled !== false &&
      (backer.enabled !== true ||
        typeof backer.material !== "string" ||
        !validColor(backer.color)))
  ) {
    return undefined;
  }
  if (candidate.composition !== undefined) {
    try {
      validateMockupTextComposition(candidate.composition);
    } catch {
      return undefined;
    }
  }
  return candidate as unknown as MockupPromptSpec;
}

async function responseObject(
  response: Response,
): Promise<Record<string, unknown>> {
  if (
    response.redirected &&
    response.url &&
    /\/(?:sign-in|login)(?:\/|$)/.test(new URL(response.url).pathname)
  ) {
    throw new MockupGenerationClientError(
      "AUTHENTICATION_REQUIRED",
      response.status,
      null,
    );
  }
  const contentType = response.headers
    .get("content-type")
    ?.split(";", 1)[0]
    ?.trim()
    .toLowerCase();
  if (contentType !== "application/json" && !contentType?.endsWith("+json"))
    throw new MockupGenerationClientError(
      "MOCKUP_GENERATION_RESPONSE_INVALID",
      response.status,
      safeTrace(response.headers.get("x-trace-id")),
    );
  try {
    const body: unknown = await response.json();
    if (body && typeof body === "object" && !Array.isArray(body))
      return body as Record<string, unknown>;
  } catch {
    // A proxy may return private content; never surface JSON parser details.
  }
  throw new MockupGenerationClientError(
    "MOCKUP_GENERATION_RESPONSE_INVALID",
    response.status,
    safeTrace(response.headers.get("x-trace-id")),
  );
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function positiveId(value: unknown): string | null {
  const candidate = String(value ?? "");
  return /^[1-9]\d*$/.test(candidate) ? candidate : null;
}

function safeCode(value: unknown): string | null {
  return typeof value === "string" && /^[A-Z][A-Z0-9_]{1,99}$/.test(value)
    ? value
    : null;
}

function safeTrace(value: unknown): string | null {
  return typeof value === "string" && /^[A-Za-z0-9-]{1,80}$/.test(value)
    ? value
    : null;
}

function generationStatus(value: unknown): MockupGenerationStatus | null {
  return value === "QUEUED" ||
    value === "RUNNING" ||
    value === "SUCCEEDED" ||
    value === "FAILED" ||
    value === "MANUAL_REVIEW"
    ? value
    : null;
}

function assetUrl(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== "string" || !value) return undefined;
  try {
    const parsed = new URL(value, "http://localhost");
    if (
      parsed.protocol !== "https:" &&
      !(value.startsWith("/") && !value.startsWith("//"))
    )
      return undefined;
    return value;
  } catch {
    return undefined;
  }
}

function mockupPromptPlacement(
  value: unknown,
  // The visible face inside a padded artwork can be smaller than the
  // editor's minimum canvas. This exception only applies to saved metadata.
  visibleFace = false,
): MockupPromptPlacement | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const placement = record(value);
  const { centerX, centerY, widthRatio, heightRatio, rotationDegrees } =
    placement;
  if (
    typeof centerX !== "number" ||
    !Number.isFinite(centerX) ||
    centerX < 0 ||
    centerX > 1 ||
    typeof centerY !== "number" ||
    !Number.isFinite(centerY) ||
    centerY < 0 ||
    centerY > 1 ||
    typeof widthRatio !== "number" ||
    !Number.isFinite(widthRatio) ||
    (visibleFace ? widthRatio <= 0 : widthRatio < 0.01) ||
    widthRatio > 1 ||
    (heightRatio !== undefined &&
      (typeof heightRatio !== "number" ||
        !Number.isFinite(heightRatio) ||
        (visibleFace ? heightRatio <= 0 : heightRatio < 0.01) ||
        heightRatio > 1)) ||
    typeof rotationDegrees !== "number" ||
    !Number.isFinite(rotationDegrees) ||
    rotationDegrees < -180 ||
    rotationDegrees > 180
  ) {
    return undefined;
  }
  return {
    centerX,
    centerY,
    widthRatio,
    ...(typeof heightRatio === "number" ? { heightRatio } : {}),
    rotationDegrees,
  };
}
