import { describe, expect, it, vi } from "vitest";

import {
  handlePortalSession,
  type PortalSessionDeps,
} from "../../../../src/lib/billing/portal-session-http";

const SUB = "sub_" + "1".repeat(26);
const CANCEL =
  "https://sandbox-customer-portal.paddle.com/cpl_x?action=cancel_subscription&subscription_id=" +
  SUB;
const VIEW =
  "https://sandbox-customer-portal.paddle.com/cpl_x?action=view_subscription&subscription_id=" +
  SUB;

function deps(overrides: Partial<PortalSessionDeps> = {}): PortalSessionDeps {
  return {
    currentOrgId: vi.fn(async () => 25),
    findSubscription: vi.fn(async () => ({
      subscriptionId: SUB,
      managementUrls: { cancel: CANCEL, view_subscription: VIEW },
    })),
    ...overrides,
  };
}

describe("portal session handler (management_urls + derived fallback)", () => {
  it("returns the stored cancel/view links for the caller's subscription", async () => {
    const res = await handlePortalSession(deps());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { url: string; manageUrl: string };
    expect(body.url).toBe(CANCEL);
    expect(body.manageUrl).toBe(VIEW);
  });

  it("derives a cancel link when no management_urls were stored (legacy subscription)", async () => {
    const d = deps({
      findSubscription: vi.fn(async () => ({
        subscriptionId: SUB,
        managementUrls: null,
      })),
    });
    const res = await handlePortalSession(d);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { url: string };
    expect(body.url).toBe(
      `https://sandbox-buyer-portal.paddle.com/subscriptions/${SUB}/cancel`,
    );
  });

  it("rejects a caller with no active workspace", async () => {
    const d = deps({ currentOrgId: vi.fn(async () => null) });
    const res = await handlePortalSession(d);
    expect(res.status).toBe(403);
    expect(d.findSubscription).not.toHaveBeenCalled();
  });

  it("returns unavailable when the subscription has no id at all", async () => {
    const d = deps({
      findSubscription: vi.fn(async () => null),
    });
    const res = await handlePortalSession(d);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ code: "NO_ACTIVE_SUBSCRIPTION" });
  });

  it("ignores a non-https stored cancel link and derives a safe one", async () => {
    const d = deps({
      findSubscription: vi.fn(async () => ({
        subscriptionId: SUB,
        managementUrls: { cancel: "http://insecure" },
      })),
    });
    const res = await handlePortalSession(d);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { url: string };
    expect(body.url).toContain("https://sandbox-buyer-portal.paddle.com/");
  });
});
