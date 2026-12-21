const REQUIRED_REAL_RECORD_COUNT = 500;
const DEFAULT_ITERATIONS = 100;
const DEFAULT_P95_LIMIT_MS = 800;

function percentile95(samples) {
  const sorted = [...samples].sort((left, right) => left - right);
  return sorted[Math.ceil(sorted.length * 0.95) - 1];
}

function assertFiniteInteger(value, name, minimum) {
  if (!Number.isInteger(value) || value < minimum) {
    throw new Error(`${name}_INVALID`);
  }
}

function requireTrace(response, body) {
  const traceId = response.headers?.get("x-trace-id") ?? body.traceId;
  if (typeof traceId !== "string" || traceId.trim() === "") {
    throw new Error("G1_PERF_TRACE_ID_MISSING");
  }
}

function requireAuthenticatedRealCohort(body) {
  const organizationId = body.organization?.id;
  const actorUserId = body.organization?.actorUserId;
  if (
    body.state === "PREVIEW" ||
    (typeof organizationId !== "string" &&
      typeof organizationId !== "number") ||
    String(organizationId).trim() === "" ||
    typeof actorUserId !== "string" ||
    actorUserId.trim() === ""
  ) {
    throw new Error("G1_PERF_AUTHENTICATED_ORGANIZATION_MISSING");
  }
  if (
    body.items.some(
      (item) => String(item.organizationId) !== String(organizationId),
    )
  ) {
    throw new Error("G1_PERF_CROSS_ORGANIZATION_ITEM");
  }
}

export async function measureOpportunityApi({
  baseUrl,
  sessionCookie,
  fetchImpl = fetch,
  now = () => performance.now(),
  iterations = DEFAULT_ITERATIONS,
  p95LimitMs = DEFAULT_P95_LIMIT_MS,
}) {
  if (!baseUrl) throw new Error("G1_PERF_BASE_URL_REQUIRED");
  if (!sessionCookie) throw new Error("G1_PERF_SESSION_COOKIE_REQUIRED");
  assertFiniteInteger(iterations, "G1_PERF_ITERATIONS", 1);
  assertFiniteInteger(p95LimitMs, "G1_PERF_P95_LIMIT_MS", 1);

  const endpoint = new URL("/api/opportunities", baseUrl);
  endpoint.searchParams.set("limit", String(REQUIRED_REAL_RECORD_COUNT));
  const samplesMs = [];
  const observedRecordCounts = [];

  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const startedAt = now();
    const response = await fetchImpl(endpoint, {
      headers: { accept: "application/json", cookie: sessionCookie },
    });
    if (!response.ok) {
      throw new Error(`G1_PERF_HTTP_${response.status}`);
    }
    const body = await response.json();
    const elapsedMs = now() - startedAt;
    if (!Array.isArray(body.items)) throw new Error("G1_PERF_ITEMS_INVALID");
    requireAuthenticatedRealCohort(body);
    requireTrace(response, body);
    observedRecordCounts.push(body.items.length);
    samplesMs.push(elapsedMs);
  }

  const p95Ms = percentile95(samplesMs);
  const minimumObservedRecordCount = Math.min(...observedRecordCounts);
  const maximumObservedRecordCount = Math.max(...observedRecordCounts);
  const failures = [];
  if (minimumObservedRecordCount < REQUIRED_REAL_RECORD_COUNT) {
    failures.push(
      `G1_PERF_REAL_RECORD_COUNT_BELOW_GATE:${minimumObservedRecordCount}/${REQUIRED_REAL_RECORD_COUNT}`,
    );
  }
  if (p95Ms >= p95LimitMs) {
    failures.push(`G1_PERF_P95_EXCEEDED:${p95Ms.toFixed(2)}ms`);
  }
  return Object.freeze({
    endpoint: endpoint.toString(),
    requiredRecordCount: REQUIRED_REAL_RECORD_COUNT,
    minimumObservedRecordCount,
    maximumObservedRecordCount,
    iterations,
    p95LimitMs,
    p95Ms,
    traceCoverage: 1,
    decision: failures.length === 0 ? "GO" : "NO_GO",
    failures: Object.freeze(failures),
  });
}

if (import.meta.main) {
  const result = await measureOpportunityApi({
    baseUrl: process.env.E2E_BASE_URL,
    sessionCookie: process.env.G1_ALPHA_SESSION_COOKIE,
    iterations: Number(process.env.G1_PERF_ITERATIONS ?? DEFAULT_ITERATIONS),
    p95LimitMs: Number(
      process.env.G1_PERF_P95_LIMIT_MS ?? DEFAULT_P95_LIMIT_MS,
    ),
  });
  console.log(JSON.stringify(result, null, 2));
  if (result.decision !== "GO") process.exitCode = 1;
}
