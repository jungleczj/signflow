import { describe, expect, it, vi } from "vitest";

import {
  handlePortalSession,
  type PortalSessionDeps,
  type PortalSessionPort,
} from "../../../../src/lib/billing/portal-session-http";

function deps(overrides: Partial<PortalSessionDeps> = {}): PortalSessionDeps {
  return {
    currentOrgId: vi.fn(async () => 25),
    findSubscription: vi.fn(async () => ({
      customerId: "ctm_01grnn4zta5a1mf02jjze7y2ys",
      subscriptionId: "sub_01m9ft19r9nyj0vs1spsw1vvdw",
    })),
    portal: {
      create: vi.fn(async () => ({
        cancelSubscription: "https://customer-portal.paddle.com/cpl_x?action=cancel_subscription&token=abc",
        viewSubscription: "https://customer-portal.paddle.com/cpl_x?action=view_subscription&token=abc",
      })),
    } as PortalSessionPort,
    ...overrides,
  };
}

describe("portal session handler", () => {
  it("returns the cancel link for the caller's own subscription", async () => {
    const d = deps();
    const res = await handlePortalSession(d);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { url: string; manageUrl: string };
    expect(body.url).toContain("cancel_subscription");
    expect(d.portal.create).toHaveBeenCalledWith({
      customerId: "ctm_01grnn4zta5a1mf02jjze7y2ys",
      subscriptionId: "sub_01m9ft19r9nyj0vs1spsw1vvdw",
    });
  });

  it("rejects a caller with no active workspace", async () => {
    const d = deps({ currentOrgId: vi.fn(async () => null) });
    const res = await handlePortalSession(d);
    expect(res.status).toBe(403);
    expect(d.portal.create).not.toHaveBeenCalled();
  });

  it("does not let a workspace without a subscription generate a portal link", async () => {
    const d = deps({ findSubscription: vi.fn(async () => null) });
    const res = await handlePortalSession(d);
    expect(res.status).toBe(404);
    expect(d.portal.create).not.toHaveBeenCalled();
  });

  it("surfaces a missing API key as a configuration error", async () => {
    const d = deps({
      portal: {
        create: vi.fn(async () => {
          throw new Error("PADDLE_API_KEY_MISSING");
        }),
      } as PortalSessionPort,
    });
    const res = await handlePortalSession(d);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ code: "PADDLE_API_KEY_MISSING" });
  });
});
