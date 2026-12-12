import { describe, expect, it, vi } from "vitest";

import {
  handlePortalSession,
  type PortalSessionDeps,
} from "../../../../src/lib/billing/portal-session-http";

const SUB = "sub_" + "1".repeat(26);

function deps(overrides: Partial<PortalSessionDeps> = {}): PortalSessionDeps {
  return {
    currentOrgId: vi.fn(async () => 25),
    isOwner: vi.fn(async () => true),
    findSubscription: vi.fn(async () => SUB),
    cancelSubscription: vi.fn(async () => {}),
    ...overrides,
  };
}

describe("subscription cancellation handler", () => {
  it("cancels the caller's active subscription and reports success", async () => {
    const d = deps();
    const res = await handlePortalSession(d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(d.cancelSubscription).toHaveBeenCalledWith(SUB);
  });

  it("rejects a caller with no active workspace", async () => {
    const d = deps({ currentOrgId: vi.fn(async () => null) });
    const res = await handlePortalSession(d);
    expect(res.status).toBe(403);
    expect(d.findSubscription).not.toHaveBeenCalled();
    expect(d.cancelSubscription).not.toHaveBeenCalled();
  });

  it("rejects a non-owner without calling Paddle", async () => {
    const d = deps({ isOwner: vi.fn(async () => false) });
    const res = await handlePortalSession(d);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ code: "OWNER_REQUIRED" });
    expect(d.findSubscription).not.toHaveBeenCalled();
    expect(d.cancelSubscription).not.toHaveBeenCalled();
  });

  it("returns not-found without calling Paddle when no active subscription exists", async () => {
    const d = deps({ findSubscription: vi.fn(async () => null) });
    const res = await handlePortalSession(d);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ code: "NO_ACTIVE_SUBSCRIPTION" });
    expect(d.cancelSubscription).not.toHaveBeenCalled();
  });

  it("surfaces a missing API key as a configuration error", async () => {
    const d = deps({
      cancelSubscription: vi.fn(async () => {
        throw Object.assign(new Error("PADDLE_API_KEY_MISSING"), {
          code: "PADDLE_API_KEY_MISSING",
        });
      }),
    });
    const res = await handlePortalSession(d);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ code: "PADDLE_API_KEY_MISSING" });
  });

  it("surfaces a structured provider failure as a bad-gateway error", async () => {
    const d = deps({
      cancelSubscription: vi.fn(async () => {
        throw Object.assign(new Error("CANCEL_FAILED:conflict"), {
          code: "CANCEL_FAILED:conflict",
        });
      }),
    });
    const res = await handlePortalSession(d);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ code: "CANCEL_FAILED:conflict" });
  });

  it("never leaks arbitrary exception messages", async () => {
    const d = deps({
      cancelSubscription: vi.fn(async () => {
        throw new Error("secret connection string pgsql://user:pass@host");
      }),
    });
    const res = await handlePortalSession(d);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ code: "CANCEL_FAILED" });
  });
});
