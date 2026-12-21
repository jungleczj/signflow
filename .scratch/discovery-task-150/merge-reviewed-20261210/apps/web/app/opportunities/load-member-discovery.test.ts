import { describe, expect, it, vi } from "vitest";
import { loadMemberDiscovery } from "./load-member-discovery";
import { opportunityTestRecord } from "./opportunity.test-fixture";

const empty = {
  scope: "discovery",
  state: "SOURCE_DEGRADED",
  items: [],
  sourceHealth: [],
  snapshotAt: "2026-12-03T12:00:00.000Z",
};
const fresh = {
  ...empty,
  state: "READY",
  items: [opportunityTestRecord("tenant-41")],
};
const response = (body: unknown, status = 200) =>
  Response.json(body, { status });
const signal = () => new AbortController().signal;

describe("member Discover loading", () => {
  it("refreshes an empty authorized window once and displays only the persisted readback", async () => {
    const requests: Array<{ url: string; method: string }> = [];
    const request = async (url: string, init?: RequestInit) => {
      requests.push({ url, method: init?.method ?? "GET" });
      if (requests.length === 1) return response(empty);
      if (requests.length === 2)
        return response({ hasMoreSources: 0, opportunitiesCreated: 1 });
      return response(fresh);
    };
    const result = await loadMemberDiscovery(request, signal());
    expect(result.body.items).toEqual(fresh.items);
    expect(requests).toEqual([
      { url: "/api/opportunities/discover", method: "GET" },
      { url: "/api/sources/sync?mode=recent", method: "POST" },
      { url: "/api/opportunities/discover", method: "GET" },
    ]);
  });

  it("does not start a source write for an existing list or disabled sources", async () => {
    for (const body of [fresh, { ...empty, state: "SOURCE_DISABLED" }]) {
      const request = vi.fn(async () => response(body));
      const result = await loadMemberDiscovery(request, signal());
      expect(result.body).toEqual(body);
      expect(request).toHaveBeenCalledTimes(1);
    }
  });

  it("does not refresh or return public data after a denied or failed member read", async () => {
    for (const status of [401, 403, 502]) {
      const request = vi.fn(async () => response({ code: "DENIED" }, status));
      const result = await loadMemberDiscovery(request, signal());
      expect(result.response.status).toBe(status);
      expect(request).toHaveBeenCalledTimes(1);
    }
  });

  it("does not loop when a successful source check still finds no qualified opportunities", async () => {
    const request = vi.fn(async (url: string) =>
      response(url.includes("/sync") ? { hasMoreSources: 0 } : empty),
    );
    const result = await loadMemberDiscovery(request, signal());
    expect(result.body.items).toEqual([]);
    expect(request).toHaveBeenCalledTimes(3);
  });

  it("keeps partial and failed refreshes honest without clearing persisted evidence", async () => {
    const partial = vi
      .fn()
      .mockResolvedValueOnce(response(empty))
      .mockResolvedValueOnce(response({ hasMoreSources: 2 }, 202))
      .mockResolvedValueOnce(response(fresh));
    const result = await loadMemberDiscovery(partial, signal());
    expect(result.body.items).toEqual(fresh.items);
    expect(result.refreshNotice).toContain("incomplete");
    const failed = vi
      .fn()
      .mockResolvedValueOnce(response(empty))
      .mockResolvedValueOnce(response({ code: "SOURCE_SYNC_FAILED" }, 502));
    const failure = await loadMemberDiscovery(failed, signal());
    expect(failure.body.items).toEqual([]);
    expect(failure.refreshNotice).toContain("could not");
    expect(failed).toHaveBeenCalledTimes(2);
  });

  it("does not consume the one-time refresh allowance for an aborted initial read", async () => {
    const controller = new AbortController();
    const allowRefresh = vi.fn(() => true);
    const request = vi.fn(async () => {
      controller.abort();
      return response(empty);
    });
    await expect(
      loadMemberDiscovery(request, controller.signal, { allowRefresh }),
    ).rejects.toThrow();
    expect(allowRefresh).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("respects the page's one-time allowance and never enables disabled source definitions", async () => {
    const noAllowance = vi.fn(async () => response(empty));
    await loadMemberDiscovery(noAllowance, signal(), {
      allowRefresh: () => false,
    });
    expect(noAllowance).toHaveBeenCalledTimes(1);
    const disabled = vi.fn(async () =>
      response({ ...empty, sourceHealth: [{ source_status: "disabled" }] }),
    );
    await loadMemberDiscovery(disabled, signal());
    expect(disabled).toHaveBeenCalledTimes(1);
  });

  it("returns source-write authorization loss without a public fallback or readback", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(response(empty))
      .mockResolvedValueOnce(
        response({ code: "AUTHENTICATION_REQUIRED" }, 401),
      );
    const result = await loadMemberDiscovery(request, signal());
    expect(result.response.status).toBe(401);
    expect(result.body.code).toBe("AUTHENTICATION_REQUIRED");
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("propagates failed readback after a successful source sync instead of returning an empty success", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(response(empty))
      .mockResolvedValueOnce(response({ hasMoreSources: 0 }))
      .mockRejectedValueOnce(new Error("READBACK_NETWORK_FAILED"));
    await expect(loadMemberDiscovery(request, signal())).rejects.toThrow(
      "READBACK_NETWORK_FAILED",
    );
    expect(request).toHaveBeenCalledTimes(3);
  });

  it("does not clear a manual partial-refresh notice when the helper did not refresh", async () => {
    const request = vi.fn(async () => response(fresh));
    const result = await loadMemberDiscovery(request, signal(), {
      allowRefresh: () => false,
    });
    expect(result.refreshNotice).toBeUndefined();
    expect(request).toHaveBeenCalledTimes(1);
  });
});
