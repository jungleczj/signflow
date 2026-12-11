import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

describe("shared application shell", () => {
  it("owns the canonical Logo and real Opportunities/Projects navigation", async () => {
    const source = await readFile(
      new URL("./application-shell.tsx", import.meta.url),
      "utf8",
    );

    expect(source).toContain('src="/brand/signflow-mark.svg"');
    expect(source).toContain('href="/"');
    expect(source).toContain('href: "/opportunities"');
    expect(source).toContain('href: "/projects"');
    expect(source).toContain('href: "/dashboard"');
    expect(source).toContain('href: "/artwork"');
    expect(source).toContain('href: "/proposal-templates"');
    expect(source).toContain('href: "/settings"');
    expect(source).toContain('className="sidebar"');
    expect(source).toContain('className="mobile-nav"');
  });

  it("uses one navigation model for desktop and mobile product sections", async () => {
    const source = await readFile(
      new URL("./application-shell.tsx", import.meta.url),
      "utf8",
    );

    expect(source).toContain("PRIMARY_NAVIGATION");
    expect(source).toContain("MOBILE_NAVIGATION");
    expect(source).toContain('active: ApplicationSection');
    expect(source).toContain("<FeedbackDialog />");
  });

  it("allows a focused page to supply its own application topbar content", async () => {
    const source = await readFile(
      new URL("./application-shell.tsx", import.meta.url),
      "utf8",
    );

    expect(source).toContain("topbarContent?: ReactNode");
    expect(source).toContain(
      'className={`topbar${topbarContent ? " topbar-custom" : ""}`}',
    );
    expect(source).toContain("{topbarContent ?? (");
  });

  it("shares one upgrade dialog with nested paid actions", async () => {
    const [shell, dashboard] = await Promise.all([
      readFile(new URL("./application-shell.tsx", import.meta.url), "utf8"),
      readFile(new URL("./dashboard/dashboard-home.tsx", import.meta.url), "utf8"),
    ]);

    expect(shell).toContain("UpgradeDialogProvider");
    expect(shell).toContain("openUpgradeDialog()");
    expect(dashboard).toContain("useUpgradeDialog()");
    expect(dashboard).toContain("handlePaidAction");
    expect(dashboard).toContain("<QuickActions");
    // The opener must be read inside the provider's subtree, not in the
    // page component that renders ApplicationShell (that yields a no-op).
    expect(dashboard).toMatch(/function QuickActions\([\s\S]*useUpgradeDialog\(\)/);
    expect(dashboard).not.toContain("<dialog");
  });

  it("opens the shared upgrade dialog when AI image credits are exhausted", async () => {
    const [context, editor] = await Promise.all([
      readFile(new URL("./upgrade-dialog-context.tsx", import.meta.url), "utf8"),
      readFile(new URL("./projects/[projectId]/mockups/new/mockup-editor.tsx", import.meta.url), "utf8"),
    ]);

    expect(context).toContain("export function UpgradeDialogBridge");
    expect(context).toContain("useUpgradeDialog()");
    // The editor renders ApplicationShell itself, so the opener must be read
    // through a bridge inside the provider instead of a no-op hook in the page.
    expect(editor).toContain("<UpgradeDialogBridge onReady={captureUpgradeDialog} />");
    expect(editor).toContain('code === "MOCKUP_CREDIT_QUOTA_EXCEEDED"');
    expect(editor).toContain("openUpgradeDialogRef.current?.()");
    expect(editor).not.toContain('className="upgrade-dialog"');
  });

  it("links the upgrade dialog to the canonical pricing URL with a black CTA", async () => {
    const [shell, css] = await Promise.all([
      readFile(new URL("./application-shell.tsx", import.meta.url), "utf8"),
      readFile(new URL("./globals.css", import.meta.url), "utf8"),
    ]);

    expect(shell).toContain('<a className="upgrade-dialog-cta" href={pricingUrl(pathname)}');
    expect(shell).toContain('import { usePathname } from "next/navigation"');
    expect(shell).not.toContain('href="https://signflow.cn/#pricing"');
    expect(css).toContain('.upgrade-dialog-cta {');
    expect(css).toMatch(/\.upgrade-dialog-cta \{[^}]*background: #000;/);
  });

  it("gates team invites for free workspaces in the UI and on the server", async () => {
    const [panel, route] = await Promise.all([
      readFile(new URL("./settings/panels/organization-panel.tsx", import.meta.url), "utf8"),
      readFile(new URL("./api/workspace-members/route.ts", import.meta.url), "utf8"),
    ]);

    expect(panel).toContain("useUpgradeDialog()");
    expect(panel).toContain("unsubscribedLocked");
    expect(panel).toMatch(/if \(unsubscribedLocked\)[\s\S]*openUpgradeDialog\(\)/);
    // The server must reject the invite even if the client gate is bypassed.
    expect(route).toContain("if (!snapshot.subscribed || !snapshot.quotas)");
    expect(route).toContain("return { allowed: false, used: 1, quota: 1 }");
  });

  it("uses a real local-session sign-out command in the replicated sidebar", async () => {
    const [shell, route] = await Promise.all([
      readFile(new URL("./application-shell.tsx", import.meta.url), "utf8"),
      readFile(new URL("./auth/sign-out/route.ts", import.meta.url), "utf8"),
    ]);

    expect(shell).toContain('action="/auth/sign-out"');
    expect(shell).toContain('method="post"');
    expect(route).toContain('signOut({ scope: "local" })');
    expect(route).toContain('new URL("/login"');
  });

  it("is reused by both Opportunity and Project surfaces", async () => {
    const [opportunities, projects, newProject] = await Promise.all([
      readFile(
        new URL("./opportunities/opportunity-workspace.tsx", import.meta.url),
        "utf8",
      ),
      readFile(new URL("./projects/project-list.tsx", import.meta.url), "utf8"),
      readFile(
        new URL("./projects/new/new-project-form.tsx", import.meta.url),
        "utf8",
      ),
    ]);

    expect(opportunities).toContain("<ApplicationShell");
    expect(projects).toContain("<ApplicationShell");
    expect(newProject).toContain("<ApplicationShell");
  });

  it("keeps one public workspace identity and reconnects every surface to login", async () => {
    const [shell, opportunities, projects, newProject] = await Promise.all([
      readFile(new URL("./application-shell.tsx", import.meta.url), "utf8"),
      readFile(
        new URL("./opportunities/opportunity-workspace.tsx", import.meta.url),
        "utf8",
      ),
      readFile(new URL("./projects/project-list.tsx", import.meta.url), "utf8"),
      readFile(
        new URL("./projects/new/new-project-form.tsx", import.meta.url),
        "utf8",
      ),
    ]);

    expect(shell).toContain("signInNext");
    expect(shell).toContain('href={account.action.href}');
    expect(shell).toContain('action: { href: "/onboarding", label: "Create workspace" }');
    expect(opportunities).toContain('organizationName="SignFlow"');
    expect(opportunities).toContain('signInNext="/opportunities"');
    expect(projects).toContain('organizationName="SignFlow"');
    expect(projects).toContain('signInNext="/projects"');
    expect(newProject).toContain('organizationName="SignFlow"');
    expect(newProject).toContain('returnTo = "/projects/new"');
    expect(newProject).toContain('signInNext={returnTo}');
  });

  it("never creates a sample Project from the public Opportunity feed", async () => {
    const opportunities = await readFile(
      new URL("./opportunities/opportunity-workspace.tsx", import.meta.url),
      "utf8",
    );

    expect(opportunities).not.toContain('setProjectId("preview-riverside")');
    expect(opportunities).toContain("No sample Project was created");
    expect(opportunities).toContain("`/projects/${projectId}");
    expect(opportunities).not.toContain(
      "The project workspace will open here after this UI is approved.",
    );
  });
});
