import { describe, expect, it } from "vitest";

import {
  activityAction,
  formatMetricValue,
  formatRelativeTime,
  metricTrend,
  normalizeDashboardMetrics,
} from "./dashboard-metrics";

const rawMetrics = {
  periodDays: 7,
  metrics: {
    totalProjects: { value: 12, current: 2, previous: 1 },
    mockupsGenerated: { value: 7, current: 3, previous: 4 },
    revenueGenerated: { value: 1234500, current: 250000, previous: 0 },
    winRate: { value: 50, current: 100, previous: 0 },
  },
  recentActivity: [
    {
      id: "1",
      actorName: "Spencer Browning",
      projectName: "Demo",
      milestone: "details_complete",
      occurredAt: "2026-12-02T09:50:00.000Z",
    },
  ],
};

describe("dashboard metrics", () => {
  it("accepts the RPC projection", () => {
    const normalized = normalizeDashboardMetrics(rawMetrics);
    expect(normalized?.metrics.totalProjects).toEqual({
      value: 12,
      current: 2,
      previous: 1,
    });
  });

  it("accepts the flat SQL RPC projection", () => {
    const normalized = normalizeDashboardMetrics({
      periodDays: 7,
      totalProjects: { value: 12, current: 2, previous: 1 },
      mockupsGenerated: { value: 7, current: 3, previous: 4 },
      revenueGenerated: { value: 1234500, current: 250000, previous: 0 },
      winRate: { value: 50, current: 100, previous: 0 },
      recentActivity: [],
    });
    expect(normalized?.metrics.revenueGenerated).toEqual({
      value: 1234500,
      current: 250000,
      previous: 0,
    });
  });

  it("rejects incomplete or invalid projections", () => {
    expect(
      normalizeDashboardMetrics({
        ...rawMetrics,
        metrics: { ...rawMetrics.metrics, winRate: null },
      }),
    ).toBeNull();
    expect(normalizeDashboardMetrics({ ...rawMetrics, periodDays: 0 })).toBeNull();
  });

  it("formats headline values", () => {
    expect(formatMetricValue("revenueGenerated", 1234500)).toBe("$12,345");
    expect(formatMetricValue("winRate", 50)).toBe("50%");
    expect(formatMetricValue("totalProjects", 1200)).toBe("1,200");
  });

  it("normalizes the activity feed", () => {
    expect(normalizeDashboardMetrics(rawMetrics)?.recentActivity[0].actorName).toBe(
      "Spencer Browning",
    );
    expect(activityAction("details_complete")).toBe("created a project");
    expect(formatRelativeTime("2026-12-02T09:50:00.000Z", Date.parse("2026-12-02T09:52:00.000Z"))).toBe(
      "2 minutes ago",
    );
  });

  it("computes period-over-period trends", () => {
    expect(metricTrend("totalProjects", { value: 12, current: 2, previous: 1 })).toEqual({
      label: "+100%",
      tone: "positive",
    });
    expect(metricTrend("mockupsGenerated", { value: 7, current: 3, previous: 4 })).toEqual({
      label: "-25%",
      tone: "negative",
    });
    expect(metricTrend("winRate", { value: 50, current: 100, previous: 0 })).toEqual({
      label: "+100 pts",
      tone: "positive",
    });
    expect(metricTrend("totalProjects", { value: 0, current: 0, previous: 0 })).toEqual({
      label: "—",
      tone: "neutral",
    });
  });
});
