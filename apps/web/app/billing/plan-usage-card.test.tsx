import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { useEntitlements } = vi.hoisted(() => ({ useEntitlements: vi.fn() }));

vi.mock("../settings/use-entitlements", () => ({ useEntitlements }));
vi.mock("next/navigation", () => ({ usePathname: () => "/settings?tab=billing" }));
vi.mock("next/link", () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));

import { PlanUsageCard } from "./plan-usage-card";

describe("PlanUsageCard", () => {
  beforeEach(() => {
    vi.stubGlobal("React", React);
    useEntitlements.mockReturnValue({
      loading: false,
      subscribed: true,
      display: {
        planLabel: "Growth",
        rows: [],
        features: new Set<string>(),
      },
      raw: { plan: "growth" },
      reload: vi.fn(async () => {}),
    });
  });

  it("shows cancellation only to the owner", () => {
    const html = renderToStaticMarkup(
      <PlanUsageCard member canCancel />,
    );
    expect(html).toContain("Cancel subscription");
  });

  it("hides cancellation from non-owner members", () => {
    const html = renderToStaticMarkup(
      <PlanUsageCard member canCancel={false} />,
    );
    expect(html).not.toContain("Cancel subscription");
    expect(html).toContain("Compare plans &amp; upgrade");
  });
});
