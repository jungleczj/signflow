import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(
  new URL("./mockup-editor.module.css", import.meta.url),
  "utf8",
);

function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches = [
    ...css.matchAll(
      new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`, "g"),
    ),
  ];
  if (matches.length === 0) throw new Error(`Missing CSS rule: ${selector}`);
  return matches.map((match) => match[1]).join("\n");
}

describe("Mockup photo bottom controls", () => {
  it("keeps both controls at the same border-box height and lets the label shrink", () => {
    expect(rule(".bottomControls")).toMatch(/align-items:\s*stretch/);
    expect(rule(".gridBadge,\n.unitSelector")).toMatch(
      /box-sizing:\s*border-box/,
    );
    expect(rule(".gridBadge,\n.unitSelector")).toMatch(/height:\s*30px/);
    expect(rule(".gridBadge")).toMatch(/min-width:\s*0/);
  });

  it("fits the action buttons on one row without horizontal scrolling", () => {
    expect(rule(".photoActionBar")).toMatch(/flex-wrap:\s*nowrap/);
    expect(rule(".photoActionBar")).not.toMatch(
      /overflow-x:\s*(?:auto|scroll)/,
    );
    expect(rule(".photoActionBar")).not.toMatch(/scrollbar-width/);
    expect(rule(".photoActionBar")).toMatch(/width:\s*100%/);
    expect(rule(".photoActionButton")).toMatch(/flex:\s*1 1 auto/);
    expect(rule(".photoActionButton")).toMatch(/min-width:\s*0/);
    expect(rule(".photoActionButton")).toMatch(/font-size:\s*clamp\(/);
    expect(rule(".photoActionButton")).toMatch(/white-space:\s*nowrap/);
    expect(css).toMatch(
      /@media\s*\(max-width:\s*767px\)[\s\S]*?\.photoActionBar\s*\{[^}]*justify-content:\s*space-between[^}]*padding:\s*0[^}]*\}/,
    );
    expect(css).toMatch(
      /@media\s*\(max-width:\s*767px\)[\s\S]*?\.photoActionButton\s*\{[^}]*padding-inline:\s*0[^}]*font-size:\s*clamp\(/,
    );
    expect(css).toMatch(
      /@media\s*\(max-width:\s*767px\)[\s\S]*?\.photoActionButton svg,[\s\S]*?\.photoActionChevron\s*\{[^}]*display:\s*none/,
    );
  });

  it("adapts to the photo width, not just the viewport width", () => {
    expect(rule(".photoFrame")).toMatch(/container-type:\s*inline-size/);
    expect(css).toMatch(/@container\s*\(max-width:\s*250px\)/);
    expect(css).toMatch(
      /@container\s*\(max-width:\s*250px\)[\s\S]*?\.bottomControls\s*\{[^}]*flex-wrap:\s*wrap/,
    );
    expect(css).toMatch(
      /@container\s*\(max-width:\s*250px\)[\s\S]*?\.unitSelector\s*\{[^}]*width:\s*100%/,
    );
  });
});
