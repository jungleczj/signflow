import { describe, expect, it, vi } from "vitest";
import {
  dispatchQueuedMockupGeneration,
  type MockupGenerationDispatchDependencies,
} from "./mockup-generation-dispatch";

const secret = "a".repeat(40);
const authorized = `Bearer ${secret}`;

function dependencies(): MockupGenerationDispatchDependencies {
  return {
    listReadyJobs: vi
      .fn()
      .mockResolvedValue([{ id: "51", traceId: "trace-1" }]),
    executeJob: vi.fn().mockResolvedValue("SUCCEEDED"),
  };
}

describe("durable mockup dispatch", () => {
  it("rejects missing or invalid cron authorization without reading the queue", async () => {
    const d = dependencies();
    expect(
      (await dispatchQueuedMockupGeneration(null, undefined, d)).status,
    ).toBe(503);
    expect(
      (await dispatchQueuedMockupGeneration("Bearer wrong", secret, d)).status,
    ).toBe(401);
    expect(d.listReadyJobs).not.toHaveBeenCalled();
  });

  it("executes only a server-listed queued job and returns a small receipt", async () => {
    const d = dependencies();
    const response = await dispatchQueuedMockupGeneration(
      authorized,
      secret,
      d,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ dispatched: 1 });
    expect(d.executeJob).toHaveBeenCalledExactlyOnceWith("51", "trace-1");
  });

  it("rejects malformed server data before a paid call", async () => {
    const d = dependencies();
    vi.mocked(d.listReadyJobs).mockResolvedValue([
      { id: "wrong", traceId: "trace-1" },
    ]);
    expect(
      (await dispatchQueuedMockupGeneration(authorized, secret, d)).status,
    ).toBe(503);
    expect(d.executeJob).not.toHaveBeenCalled();
  });

  it("returns a retryable failure without leaking DB or provider errors", async () => {
    const d = dependencies();
    vi.mocked(d.executeJob).mockRejectedValue(new Error("provider secret"));
    const response = await dispatchQueuedMockupGeneration(
      authorized,
      secret,
      d,
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ code: "MOCKUP_DISPATCH_FAILED" });
  });
});
