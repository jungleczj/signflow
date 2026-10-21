import { describe, expect, it } from "vitest";

import { handleHealthCheck } from "./health-http";

describe("handleHealthCheck", () => {
  it("returns a traceable, cache-disabled summary without source identifiers", async () => {
    const response = await handleHealthCheck({
      buildId: "local-abc123",
      schemaVersion: "20260904193000",
      traceId: () => "trace-health-1",
      now: () => new Date("2026-09-07T01:30:00.000Z"),
      readSourceHealth: async () => [
        { status: "healthy", sourceStatus: "enabled" },
        { status: "healthy", sourceStatus: "enabled" },
      ],
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-trace-id")).toBe("trace-health-1");
    expect(await response.json()).toEqual({
      status: "ok",
      build: { id: "local-abc123" },
      database: { schemaVersion: "20260904193000" },
      sources: { state: "ready", enabled: 2, healthy: 2, degraded: 0 },
      checkedAt: "2026-09-07T01:30:00.000Z",
      traceId: "trace-health-1",
    });
  });

  it("does not expose tenant source state to an unauthenticated caller", async () => {
    const response = await handleHealthCheck({
      buildId: "local",
      schemaVersion: "20260904193000",
      traceId: () => "trace-health-2",
      readSourceHealth: async () => null,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: "ok",
      sources: { state: "protected" },
    });
  });

  it("fails closed with a generic response and rejects unsafe build metadata", async () => {
    const response = await handleHealthCheck({
      buildId: "sb_secret_do-not-expose",
      schemaVersion: "not-a-version",
      traceId: () => "trace-health-3",
      readSourceHealth: async () => {
        throw new Error("postgres://user:password@example.test/private");
      },
    });

    expect(response.status).toBe(503);
    const serialized = JSON.stringify(await response.json());
    expect(serialized).toContain('"code":"HEALTH_CHECK_FAILED"');
    expect(serialized).not.toMatch(/secret|password|postgres|example\.test/i);
  });
});
