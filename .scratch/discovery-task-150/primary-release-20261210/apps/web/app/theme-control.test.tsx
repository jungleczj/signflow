import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

import { oppositeSiteTheme, resolveSiteTheme } from "./theme-control";

describe("site-wide theme", () => {
  it("uses an explicit choice across visits and only falls back to system color when unset", () => {
    expect(resolveSiteTheme("dark", false)).toBe("dark");
    expect(resolveSiteTheme("light", true)).toBe("light");
    expect(resolveSiteTheme(null, true)).toBe("dark");
    expect(resolveSiteTheme("system", false)).toBe("light");
    expect(oppositeSiteTheme("light")).toBe("dark");
    expect(oppositeSiteTheme("dark")).toBe("light");
  });

  it("keeps the theme switch available on every application shell variant", async () => {
    const [shell, project, mockup] = await Promise.all([
      readFile(new URL("./application-shell.tsx", import.meta.url), "utf8"),
      readFile(new URL("./projects/new/new-project-form.tsx", import.meta.url), "utf8"),
      readFile(new URL("./projects/[projectId]/mockups/new/mockup-editor.tsx", import.meta.url), "utf8"),
    ]);
    expect(shell).toContain("<ThemeControl />");
    expect(shell).not.toContain('variant === "project-reference" ? null : <ThemeControl />');
    expect(project).not.toContain("forceLight");
    expect(mockup).not.toContain("forceLight");
  });
});
