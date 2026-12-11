import { describe, expect, it, vi } from "vitest";

import {
  handlePortalSession,
  type PortalSessionDeps,
} from "../../../../src/lib/billing/portal-session-http";

const CANCEL =
  "https://sandbox-customer-portal.paddle.com/cpl_x?action=cancel_subscription&subscription_id=sub_1";
const VIEW =
  "https://sandbox-customer-portal.paddle.com/cpl_x?action=view_subscription&subscription_id=sub_1";

function deps(overrides: Partial<PortalSessionDeps> = {}): PortalSessionDeps {
  return {
    currentOrgId: vi.fn(async () => 25),
    findManagementUrls: vi.fn(async () => ({
      cancel: CANCEL,
      view_subscription: VIEW,
    })),
    ...overrides,
  };
}

describe("portal session handler (stored management_urls)", () => {
  it("returns the stored cancel link for the caller's own subscription", async () => {
    const res = await handlePortalSession(deps());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { url: string; manageUrl: string };
    expect(body.url).toBe(CANCEL);
    expect(body.manageUrl).toBe(VIEW);
  });

  it("rejects a caller with no active workspace", async () => {
    const d = deps({ currentOrgId: vi.fn(async () => null) });
    const res = await handlePortalSession(d);
    expect(res.status).toBe(403);
    expect(d.findManagementUrls).not.toHaveBeenCalled();
  });

  it("returns unavailable when the subscription has no stored cancel link", async () => {
    const d = deps({ findManagementUrls: vi.fn(async () => null) });
    const res = await handlePortalSession(d);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ code: "CANCEL_LINK_UNAVAILABLE" });
  });

  it("does not return non-https or missing cancel links", async () => {
    const d = deps({
      findManagementUrls: vi.fn(async () => ({ cancel: "http://insecure" })),
    });
    const res = await handlePortalSession(d);
    expect(res.status).toBe(404);
  });

  it("falls back to the cancel link as manageUrl when view link is absent", async () => {
    const d = deps({
      findManagementUrls: vi.fn(async () => ({ cancel: CANCEL })),
    });
    const res = await handlePortalSession(d);
    const body = (await res.json()) as { manageUrl: string };
    expect(body.manageUrl).toBe(CANCEL);
  });
});
