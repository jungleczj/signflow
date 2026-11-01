import type {
  MockupPromptPlacement,
  MockupPromptSpec,
} from "@signflow/vertical-signage";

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
  cleanupVersionId: string;
  artworkVersionId: string;
  idempotencyKey: string;
  spec: MockupPromptSpec;
  placement: MockupPromptPlacement;
  nightView: boolean;
}>;

export type MockupGenerationStart = Readonly<{
  jobId: string;
  status: MockupGenerationStatus;
  traceId: string | null;
}>;

export type MockupGenerationJob = Readonly<{
  id: string;
  status: MockupGenerationStatus;
  cleanupVersionId: string;
  dayUrl: string | null;
  nightUrl: string | null;
  placement?: MockupPromptPlacement | null;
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
    !positiveId(command.cleanupVersionId) ||
    !positiveId(command.artworkVersionId) ||
    !/^[A-Za-z0-9._:-]{1,128}$/.test(command.idempotencyKey)
  ) {
    throw new MockupGenerationClientError(
      "MOCKUP_GENERATION_COMMAND_INVALID",
      0,
      null,
    );
  }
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
  const cleanupVersionId = positiveId(rawJob.cleanupVersionId);
  const status = generationStatus(rawJob.status);
  const dayUrl = assetUrl(rawJob.dayUrl);
  const nightUrl = assetUrl(rawJob.nightUrl);
  const placement = mockupPromptPlacement(rawJob.placement);
  const errorCode =
    rawJob.errorCode === null ? null : safeCode(rawJob.errorCode);
  if (
    !id ||
    !cleanupVersionId ||
    (expectedId && id !== expectedId) ||
    !status ||
    dayUrl === undefined ||
    nightUrl === undefined ||
    (rawJob.placement !== undefined && placement === undefined) ||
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
    ...(rawJob.placement !== undefined ? { placement } : {}),
    errorCode,
  };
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
): MockupPromptPlacement | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const placement = record(value);
  const { centerX, centerY, widthRatio, rotationDegrees } = placement;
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
    widthRatio < 0.01 ||
    widthRatio > 0.9 ||
    typeof rotationDegrees !== "number" ||
    !Number.isFinite(rotationDegrees) ||
    rotationDegrees < -180 ||
    rotationDegrees > 180
  ) {
    return undefined;
  }
  return { centerX, centerY, widthRatio, rotationDegrees };
}
