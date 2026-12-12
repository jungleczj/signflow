import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../application-shell", () => ({
  ApplicationShell: ({
    children,
    organizationRole,
  }: {
    children: React.ReactNode;
    organizationRole?: string;
  }) => <div data-role={organizationRole}>{children}</div>,
}));

import { DashboardHome } from "./dashboard-home";

describe("DashboardHome", () => {
  const account = { name: "zhijiang chen", email: "owner@example.com" };

  it("shows a pending state without sign-in prompts for an existing session", () => {
    const html = renderToStaticMarkup(<DashboardHome session={{ access: "SESSION_PENDING", account }} />);
    expect(html).toContain("Checking workspace access");
    expect(html).not.toContain("Sign in to create");
    expect(html).not.toContain("Sign in to load Projects");
    expect(html).not.toContain('class="button primary"');
  });

  it("shows the server-resolved owner role in the sidebar", () => {
    const html = renderToStaticMarkup(
      <DashboardHome session={{ access: "MEMBER", account, role: "owner" }} />,
    );
    expect(html).toContain('data-role="Owner"');
  });

  it("retains sign-in for a public visitor without a header New Project button", () => {
    const html = renderToStaticMarkup(<DashboardHome session={{ access: "PUBLIC", account: null }} />);
    expect(html).toContain("Sign in");
    expect(html).not.toContain('class="button primary"');
    expect(html).toContain("Recent Projects");
    expect(html).toContain("Pipeline");
    expect(html).toContain("Recent Activity");
    expect(html).toContain("Start Survey");
    expect(html).toContain("Generate Mockup");
  });
});
