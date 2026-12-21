type SourceHealthSummaryRow = Readonly<{
  status: string;
  sourceStatus: string;
}>;

type HealthCheckDependencies = Readonly<{
  buildId: string;
  schemaVersion: string;
  readSourceHealth: () => Promise<readonly SourceHealthSummaryRow[] | null>;
  traceId?: () => string;
  now?: () => Date;
}>;

const SAFE_BUILD_ID = /^[A-Za-z0-9._-]{1,64}$/;
const SAFE_SCHEMA_VERSION = /^\d{14}$/;
const SENSITIVE_METADATA = /secret|password|postgres|token|key/i;

export async function handleHealthCheck(
  dependencies: HealthCheckDependencies,
): Promise<Response> {
  const traceId = dependencies.traceId?.() ?? crypto.randomUUID();
  const checkedAt = (dependencies.now?.() ?? new Date()).toISOString();
  const metadata = {
    build: {
      id:
        SAFE_BUILD_ID.test(dependencies.buildId) &&
        !SENSITIVE_METADATA.test(dependencies.buildId)
          ? dependencies.buildId
          : "unknown",
    },
    database: {
      schemaVersion: SAFE_SCHEMA_VERSION.test(dependencies.schemaVersion)
        ? dependencies.schemaVersion
        : "unknown",
    },
    checkedAt,
    traceId,
  };

  try {
    const sourceRows = await dependencies.readSourceHealth();
    if (sourceRows === null) {
      return jsonResponse(
        {
          status: "ok",
          ...metadata,
          sources: { state: "protected" },
        },
        200,
        traceId,
      );
    }

    const enabledRows = sourceRows.filter(
      (source) => source.sourceStatus === "enabled",
    );
    const healthy = enabledRows.filter(
      (source) => source.status === "healthy",
    ).length;
    const degraded = enabledRows.length - healthy;

    return jsonResponse(
      {
        status: degraded === 0 ? "ok" : "degraded",
        ...metadata,
        sources: {
          state: degraded === 0 ? "ready" : "degraded",
          enabled: enabledRows.length,
          healthy,
          degraded,
        },
      },
      degraded === 0 ? 200 : 503,
      traceId,
    );
  } catch {
    return jsonResponse(
      {
        status: "error",
        ...metadata,
        error: { code: "HEALTH_CHECK_FAILED" },
      },
      503,
      traceId,
    );
  }
}

function jsonResponse(
  body: unknown,
  status: number,
  traceId: string,
): Response {
  return Response.json(body, {
    status,
    headers: {
      "cache-control": "no-store",
      "x-trace-id": traceId,
    },
  });
}
