import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const newProject = readFileSync(
  new URL("./new/new-project-form.tsx", import.meta.url),
  "utf8",
);
const projectOverview = readFileSync(
  new URL("./[projectId]/project-overview.tsx", import.meta.url),
  "utf8",
);
const sharedEditor = readFileSync(
  new URL("./new/sign-map-editor.tsx", import.meta.url),
  "utf8",
);

describe("project Sign map component reuse", () => {
  it("routes New Project and Project Overview through the same map editor", () => {
    expect(newProject).toMatch(/from "\.\.\/sign-map-editor"/);
    expect(projectOverview).toMatch(/from "\.\.\/sign-map-editor"/);
    expect(projectOverview).toContain("<SignMapEditor");
    expect(projectOverview).toContain("showHeader={false}");
    expect(projectOverview).toContain("showOverviewControls");
  });

  it("does not keep a second pointer-drag state machine in Project Overview", () => {
    expect(projectOverview).not.toContain("beginDraftPlacementDrag");
    expect(projectOverview).not.toContain("moveDraftPlacementDrag");
    expect(projectOverview).not.toContain("finishDraftPlacementDrag");
  });

  it("keeps the shared map chrome available on both map surfaces", () => {
    expect(sharedEditor).toContain("overview-map-fullscreen");
    expect(sharedEditor).toContain("overview-map-zoom-control");
    expect(sharedEditor).toContain("overview-map-recenter");
    expect(sharedEditor).not.toMatch(
      /\{showOverviewControls \? \(\s*<button\s+className="overview-map-fullscreen"/,
    );
    expect(sharedEditor).not.toMatch(
      /\{showOverviewControls \? \(\s*<div\s+className="overview-map-navigation"/,
    );
  });

  it("uses one shared collapsible Sign palette in both project map surfaces", () => {
    expect(sharedEditor).toContain("sign-map-palette");
    expect(sharedEditor).toContain("sign-map-palette-expanded");
    expect(sharedEditor).toContain("sign-map-palette-collapsed");
    expect(sharedEditor.match(/className=\"sign-map-palette\"/g)).toHaveLength(
      1,
    );
  });

  it("offers Add Sign from the Add Map hover menu", () => {
    expect(sharedEditor).toContain("map-create-menu");
    expect(sharedEditor).toContain('aria-label="Add map or Sign"');
    expect(sharedEditor).toContain("<span>Add Sign</span>");
  });

  it("reuses the same teardrop Pin icon in the palette and on the map", () => {
    expect(sharedEditor).toContain("function SignPinIcon");
    expect(sharedEditor.match(/<SignPinIcon/g)?.length).toBeGreaterThanOrEqual(
      2,
    );
    expect(sharedEditor).toContain("sign-map-pin-marker");
  });

  it("opens the inline Sign editor from a name double click or edit icon", () => {
    expect(sharedEditor).toContain("onDoubleClick={() => beginEditingSign(sign)}");
    expect(sharedEditor).toContain("beginEditingSign(sign);");
    expect(sharedEditor).toContain("sign-map-inline-editor");
    expect(sharedEditor).toContain("sign-map-color-options");
    expect(sharedEditor).toContain("sign-map-shape-options");
    expect(sharedEditor).toContain("SIGN_COLOR_OPTIONS");
    expect(sharedEditor).toContain("SIGN_SHAPE_OPTIONS");
    expect(sharedEditor.match(/shape=\{sign\.shape\}/g)).toHaveLength(2);
  });
});
