import { normalizeDashboardMetrics, type DashboardMetrics } from "./dashboard-metrics";

export type DashboardMetricsHttpDependencies = Readonly<{
  verifiedActorUserId: () => Promise<string | null>;
  findActiveMembership: (
    actorUserId: string,
  ) => Promise<Readonly<{ organizationId: string; actorUserId: string }> | null>;
  readMetrics: (actorUserId: string, periodDays: number) => Promise<unknown>;
}>;

export type DashboardMetricsResponse = Readonly<{ metrics: DashboardMetrics }>;

export async function handleDashboardMetrics(
  request: Request,
  dependencies: DashboardMetricsHttpDependencies,
): Promise<Response> {
  const url = new URL(request.url);
  const requestedPeriod = url.searchParams.get("periodDays");
  const periodDays = requestedPeriod === null ? 7 : Number(requestedPeriod);
  if (
    !Number.isInteger(periodDays) ||
    periodDays < 1 ||
    periodDays > 90
  ) {
    return Response.json(
      { error: "PERIOD_DAYS_INVALID" },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  try {
    const actorUserId = await dependencies.verifiedActorUserId();
    if (!actorUserId) {
      return Response.json(
        { error: "AUTHENTICATION_REQUIRED" },
        { status: 401, headers: { "cache-control": "no-store" } },
      );
    }
    const membership = await dependencies.findActiveMembership(actorUserId);
    if (!membership || membership.actorUserId !== actorUserId) {
      return Response.json(
        { error: "WORKSPACE_ACCESS_DENIED" },
        { status: 403, headers: { "cache-control": "no-store" } },
      );
    }

    const metrics = normalizeDashboardMetrics(
      await dependencies.readMetrics(actorUserId, periodDays),
    );
    if (!metrics) {
      return Response.json(
        { error: "DASHBOARD_METRICS_INVALID" },
        { status: 502, headers: { "cache-control": "no-store" } },
      );
    }
    return Response.json(
      { metrics } satisfies DashboardMetricsResponse,
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  } catch {
    return Response.json(
      { error: "DASHBOARD_METRICS_UNAVAILABLE" },
      { status: 502, headers: { "cache-control": "no-store" } },
    );
  }
}
