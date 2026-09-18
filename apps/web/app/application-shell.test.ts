import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

describe("shared application shell", () => {
  it("owns the canonical Logo and real Opportunities/Projects navigation", async () => {
    const source = await readFile(
      new URL("./application-shell.tsx", import.meta.url),
      "utf8",
    );

    expect(source).toContain('src="/brand/signflow-mark.svg"');
    expect(source).toContain('href={landingPageUrl}');
    expect(source).toContain('href="/opportunities"');
    expect(source).toContain('href="/projects"');
    expect(source).toContain('className="sidebar"');
    expect(source).toContain('className="mobile-nav"');
  });

  it("is reused by both Opportunity and Project surfaces", async () => {
    const [opportunities, projects] = await Promise.all([
      readFile(
        new URL("./opportunities/opportunity-workspace.tsx", import.meta.url),
        "utf8",
      ),
      readFile(new URL("./projects/project-list.tsx", import.meta.url), "utf8"),
    ]);

    expect(opportunities).toContain("<ApplicationShell");
    expect(projects).toContain("<ApplicationShell");
  });

  it("connects an Opportunity preview to the shared Project workspace", async () => {
    const opportunities = await readFile(
      new URL("./opportunities/opportunity-workspace.tsx", import.meta.url),
      "utf8",
    );

    expect(opportunities).toContain('setProjectId("preview-riverside")');
    expect(opportunities).toContain("`/projects/${projectId}");
    expect(opportunities).not.toContain(
      "The project workspace will open here after this UI is approved.",
    );
  });
});
