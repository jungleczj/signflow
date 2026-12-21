import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../../globals.css", import.meta.url), "utf8");
const overview = readFileSync(
  new URL("./project-overview.tsx", import.meta.url),
  "utf8",
);

describe("Project overview mockup badges", () => {
  it("shrinks the full Sign marker and mode/check group to 85 percent", () => {
    expect(css).toMatch(
      /\.reference-mockup-sign-marker\s*{[^}]*transform:\s*scale\(0\.85\);[^}]*}/s,
    );
    expect(css).toMatch(
      /\.reference-mockup-status-group\s*{[^}]*transform:\s*scale\(0\.85\);[^}]*}/s,
    );
    expect(overview).toMatch(
      /className="reference-mockup-status-group"[\s\S]*?className="reference-mockup-mode"[\s\S]*?className="reference-mockup-ready"[\s\S]*?✓[\s\S]*?<\/span>/,
    );
  });

  it("removes the repeated card header while keeping the shared creation entry", () => {
    expect(overview).not.toContain("Create mockup");
    expect(overview).not.toMatch(/\{sign\.count\}\s*mockup/);
    expect(overview).toContain("<span>New Mockup</span>");
    expect(css).not.toMatch(/\.reference-mockup-item\s+header/);
  });
});
