export type MockupGenerationLifecycleCommand = Readonly<{
  projectId: string;
  signId: string;
  photoVersionId: string;
  jobId: string;
}>;

export type MockupGenerationRestoreCommand = MockupGenerationLifecycleCommand &
  Readonly<{
    expectedCurrentGenerationId: string | null;
    expectedCurrentArtworkVersionIds: readonly string[];
  }>;

export type MockupGenerationReviewAcceptCommand =
  MockupGenerationLifecycleCommand &
    Readonly<{ expectedCurrentGenerationId: string | null }>;

export type MockupGenerationLifecycleResult = Readonly<{
  jobId: string;
  replayed: boolean;
  traceId: string | null;
}>;

export type MockupGenerationRestoreResult = MockupGenerationLifecycleResult &
  Readonly<{ restored: true; artworkVersionId: string }>;

export type MockupGenerationReviewAcceptResult =
  MockupGenerationLifecycleResult & Readonly<{ accepted: true }>;

type FetchLifecycle = typeof fetch;

type LifecycleOptions = Readonly<{
  fetcher?: FetchLifecycle;
  signal?: AbortSignal;
  idempotencyKey?: string;
}>;

export class MockupGenerationLifecycleClientError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly traceId: string | null,
  ) {
    super(code);
    this.name = "MockupGenerationLifecycleClientError";
  }
}

export function archiveMockupGeneration(
  command: MockupGenerationLifecycleCommand,
  options: LifecycleOptions = {},
): Promise<MockupGenerationLifecycleResult & { archived: true }> {
  return runLifecycleCommand(command, "DELETE", "archived", options);
}

export function restoreMockupGeneration(
  command: MockupGenerationRestoreCommand,
  options: LifecycleOptions = {},
): Promise<MockupGenerationRestoreResult> {
  return runLifecycleCommand(command, "PUT", "restored", options, {
    expectedCurrentGenerationId: command.expectedCurrentGenerationId,
    expectedCurrentArtworkVersionIds: command.expectedCurrentArtworkVersionIds,
  }) as Promise<MockupGenerationRestoreResult>;
}

export function acceptReviewedMockupGeneration(
  command: MockupGenerationReviewAcceptCommand,
  options: LifecycleOptions = {},
): Promise<MockupGenerationReviewAcceptResult> {
  return runLifecycleCommand(command, "PATCH", "accepted", options, {
    expectedCurrentGenerationId: command.expectedCurrentGenerationId,
  });
}

async function runLifecycleCommand<
  K extends "archived" | "restored" | "accepted",
>(
  command: MockupGenerationLifecycleCommand,
  method: "DELETE" | "PUT" | "PATCH",
  resultFlag: K,
  options: LifecycleOptions,
  requestFields?: Readonly<{
    expectedCurrentGenerationId: string | null;
    expectedCurrentArtworkVersionIds?: readonly string[];
  }>,
): Promise<MockupGenerationLifecycleResult & Record<K, true>> {
  if (
    !positiveId(command.projectId) ||
    !positiveId(command.signId) ||
    !positiveId(command.photoVersionId) ||
    !positiveId(command.jobId)
  )
    throw new MockupGenerationLifecycleClientError(
      "MOCKUP_LIFECYCLE_COMMAND_INVALID",
      0,
      null,
    );

  if (
    requestFields &&
    ((requestFields.expectedCurrentGenerationId !== null &&
      !positiveId(requestFields.expectedCurrentGenerationId)) ||
      (requestFields.expectedCurrentArtworkVersionIds !== undefined &&
        !sortedPositiveIds(requestFields.expectedCurrentArtworkVersionIds)))
  ) {
    throw new MockupGenerationLifecycleClientError(
      "MOCKUP_LIFECYCLE_COMMAND_INVALID",
      0,
      null,
    );
  }

  const idempotencyKey = options.idempotencyKey ?? crypto.randomUUID();
  if (!/^[A-Za-z0-9._:-]{1,200}$/.test(idempotencyKey))
    throw new MockupGenerationLifecycleClientError(
      "MOCKUP_LIFECYCLE_COMMAND_INVALID",
      0,
      null,
    );

  const response = await (options.fetcher ?? fetch)(
    `/api/projects/${encodeURIComponent(command.projectId)}/mockup/generation`,
    {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        "idempotency-key": idempotencyKey,
      },
      body: JSON.stringify({
        signId: command.signId,
        photoVersionId: command.photoVersionId,
        jobId: command.jobId,
        ...(requestFields ?? {}),
      }),
      ...(options.signal ? { signal: options.signal } : {}),
    },
  );
  const body = await parseResponse(response);
  const traceId = safeTrace(body.traceId);
  if (!response.ok)
    throw new MockupGenerationLifecycleClientError(
      safeCode(body.code) ?? "MOCKUP_LIFECYCLE_FAILED",
      response.status,
      traceId,
    );

  if (
    positiveId(body.jobId) !== command.jobId ||
    body[resultFlag] !== true ||
    typeof body.replayed !== "boolean" ||
    (resultFlag === "restored" && !positiveId(body.artworkVersionId))
  )
    throw new MockupGenerationLifecycleClientError(
      "MOCKUP_LIFECYCLE_RESPONSE_INVALID",
      response.status,
      traceId,
    );

  return {
    jobId: command.jobId,
    replayed: body.replayed,
    traceId,
    [resultFlag]: true,
    ...(resultFlag === "restored"
      ? { artworkVersionId: positiveId(body.artworkVersionId) }
      : {}),
  } as MockupGenerationLifecycleResult & Record<K, true>;
}

function sortedPositiveIds(value: readonly string[]): boolean {
  if (!Array.isArray(value)) return false;
  let previous: bigint | null = null;
  for (const candidate of value) {
    if (!positiveId(candidate)) return false;
    const current = BigInt(candidate);
    if (previous !== null && current <= previous) return false;
    previous = current;
  }
  return true;
}

async function parseResponse(
  response: Response,
): Promise<Record<string, unknown>> {
  const contentType = response.headers
    .get("content-type")
    ?.split(";", 1)[0]
    ?.trim()
    .toLowerCase();
  if (contentType !== "application/json" && !contentType?.endsWith("+json"))
    throw new MockupGenerationLifecycleClientError(
      "MOCKUP_LIFECYCLE_RESPONSE_INVALID",
      response.status,
      safeTrace(response.headers.get("x-trace-id")),
    );
  try {
    const body: unknown = await response.json();
    if (body && typeof body === "object" && !Array.isArray(body))
      return body as Record<string, unknown>;
  } catch {
    // Do not surface proxy or parser details in the product UI.
  }
  throw new MockupGenerationLifecycleClientError(
    "MOCKUP_LIFECYCLE_RESPONSE_INVALID",
    response.status,
    safeTrace(response.headers.get("x-trace-id")),
  );
}

function positiveId(value: unknown): string | null {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0)
    return String(value);
  return typeof value === "string" && /^[1-9]\d{0,18}$/.test(value)
    ? value
    : null;
}

function safeTrace(value: unknown): string | null {
  return typeof value === "string" && /^[A-Za-z0-9._:-]{1,128}$/.test(value)
    ? value
    : null;
}

function safeCode(value: unknown): string | null {
  return typeof value === "string" && /^[A-Z0-9_]{1,80}$/.test(value)
    ? value
    : null;
}
