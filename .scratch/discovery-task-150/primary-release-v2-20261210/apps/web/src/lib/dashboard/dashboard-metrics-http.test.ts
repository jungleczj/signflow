import { describe, expect, it, vi } from "vitest";

import { handleDashboardMetrics, type DashboardMetricsHttpDependencies } from "./dashboard-metrics-http";

const metricsProjection = {
  periodDays: 7,
  metrics: {
    totalProjects: { value: 1, current: 1, previous: 0 },
    mockupsGenerated: { value: 0, current: 0, previous: 0 },
    revenueGenerated: { value: 0, current: 0, previous: 0 },
    winRate: { value: 0, current: 0, previous: 0 },
  },
  recentActivity: [],
};

function dependencies(
  overrides: Partial<DashboardMetricsHttpDependencies> = {},
): DashboardMetricsHttpDependencies {
  return {
    verifiedActorUserId: async () => "user-1",
    findActiveMembership: async (actorUserId) => ({
      actorUserId,
      organizationId: "1",
    }),
    readMetrics: vi.fn(async () => metricsProjection),
    ...overrides,
  };
}

describe("handleDashboardMetrics", () => {
  it("returns normalized metrics for a workspace member", async () => {
    const response = await handleDashboardMetrics(
      new Request("https://example.test/api/dashboard/metrics"),
      dependencies(),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ metrics: metricsProjection });
  });

  it("rejects invalid period windows", async () => {
    const response = await handleDashboardMetrics(
      new Request("https://example.test/api/dashboard/metrics?periodDays=0"),
      dependencies(),
    );
    expect(response.status).toBe(400);
  });

  it("requires an authenticated workspace member", async () => {
    const anonymous = await handleDashboardMetrics(
      new Request("https://example.test/api/dashboard/metrics"),
      dependencies({ verifiedActorUserId: async () => null }),
    );
    expect(anonymous.status).toBe(401);

    const noWorkspace = await handleDashboardMetrics(
      new Request("https://example.test/api/dashboard/metrics"),
      dependencies({ findActiveMembership: async () => null }),
    );
    expect(noWorkspace.status).toBe(403);
  });

  it("does not expose a malformed RPC projection", async () => {
    const response = await handleDashboardMetrics(
      new Request("https://example.test/api/dashboard/metrics"),
      dependencies({ readMetrics: async () => ({}) }),
    );
    expect(response.status).toBe(502);
  });
});
