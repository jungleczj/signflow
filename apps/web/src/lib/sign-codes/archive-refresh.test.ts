import { describe, expect, it, vi } from "vitest";

import { checkArchiveOnlineIfNeeded } from "./archive-refresh";

const request = (refresh = false) =>
  new Request(
    `http://localhost/api/projects/11/local-sign-codes${refresh ? "?refresh=1" : ""}`,
  );
const response = (availability = "STATE_REFERENCE_FALLBACK") =>
  Response.json(
    {
      codes: { stateCode: "TX" },
      availability,
      discoveryKey: "US:TX:CITY:AUSTIN:GENERAL",
    },
    { headers: { "cache-control": "no-store" } },
  );
const check = {
  outcome: "PENDING_REVIEW" as const,
  sourceUrls: ["https://example.gov/signs"],
  sourceSha256: "a".repeat(64),
  allSourcesFetched: true,
  checkedAt: "2026-11-22T00:00:00Z",
  nextCheckAt: "2026-11-23T00:00:00Z",
};
function deps() {
  return {
    readDiscovery: vi.fn(async () => null),
    checkSources: vi.fn(async () => check),
    recordCheck: vi.fn(async () => undefined),
  };
}

describe("online archive check", () => {
  it("keeps ordinary published page loads database-only", async () => {
    const dependencies = deps();
    const result = await checkArchiveOnlineIfNeeded(
      request(),
      response("PUBLISHED"),
      "11",
      dependencies,
    );
    expect((await result.json()).availability).toBe("PUBLISHED");
    expect(dependencies.checkSources).not.toHaveBeenCalled();
  });

  it("checks on a city archive miss, stores a pending source record, and retains state fallback", async () => {
    const dependencies = deps();
    const result = await checkArchiveOnlineIfNeeded(
      request(),
      response(),
      "11",
      dependencies,
    );
    expect(await result.json()).toMatchObject({
      availability: "STATE_REFERENCE_FALLBACK",
      onlineCheck: "PENDING_REVIEW",
      codes: { stateCode: "TX" },
    });
    expect(dependencies.recordCheck).toHaveBeenCalledWith(
      "11",
      "US:TX:CITY:AUSTIN:GENERAL",
      check,
    );
  });

  it("checks official sources when only a dated curated reference is available", async () => {
    const dependencies = deps();
    const result = await checkArchiveOnlineIfNeeded(
      request(),
      response("CURATED_REFERENCE_FALLBACK"),
      "11",
      dependencies,
    );
    expect(await result.json()).toMatchObject({
      availability: "CURATED_REFERENCE_FALLBACK",
      onlineCheck: "PENDING_REVIEW",
    });
    expect(dependencies.recordCheck).toHaveBeenCalledOnce();
  });

  it("manual Refresh checks online even after a recent published read", async () => {
    const dependencies = deps();
    dependencies.readDiscovery.mockResolvedValue({
      nextCheckAt: "2099-01-01T00:00:00Z",
    } as never);
    const result = await checkArchiveOnlineIfNeeded(
      request(true),
      response("PUBLISHED"),
      "11",
      dependencies,
    );
    expect((await result.json()).onlineCheck).toBe("PENDING_REVIEW");
    expect(dependencies.checkSources).toHaveBeenCalledOnce();
  });

  it("coalesces repeated manual Refresh requests within one minute", async () => {
    const dependencies = deps();
    dependencies.readDiscovery.mockResolvedValue({
      checkedAt: new Date().toISOString(),
      nextCheckAt: "2099-01-01T00:00:00Z",
    } as never);
    const result = await checkArchiveOnlineIfNeeded(
      request(true),
      response("PUBLISHED"),
      "11",
      dependencies,
    );
    expect((await result.json()).onlineCheck).toBe("RECENTLY_CHECKED");
    expect(dependencies.checkSources).not.toHaveBeenCalled();
  });

  it("respects the miss-check cooldown during ordinary page loads", async () => {
    const dependencies = deps();
    dependencies.readDiscovery.mockResolvedValue({
      nextCheckAt: "2099-01-01T00:00:00Z",
    } as never);
    const result = await checkArchiveOnlineIfNeeded(
      request(),
      response(),
      "11",
      dependencies,
    );
    expect((await result.json()).onlineCheck).toBe("RECENTLY_CHECKED");
    expect(dependencies.checkSources).not.toHaveBeenCalled();
  });
});
