import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../application-shell", () => ({
  ApplicationShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import { DashboardHome } from "./dashboard-home";

describe("DashboardHome", () => {
  const account = { name: "zhijiang chen", email: "owner@example.com" };

  it("shows a pending state without sign-in prompts for an existing session", () => {
    const html = renderToStaticMarkup(<DashboardHome session={{ access: "SESSION_PENDING", account }} />);
    expect(html).toContain("Checking workspace access");
    expect(html).not.toContain("Sign in to create");
    expect(html).not.toContain("Sign in to load Projects");
  });

  it("retains sign-in for a public visitor", () => {
    const html = renderToStaticMarkup(<DashboardHome session={{ access: "PUBLIC", account: null }} />);
    expect(html).toContain("Sign in to create");
  });
});
