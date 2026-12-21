import { describe, expect, it } from "vitest";

import {
  defaultWorkspaceSettings,
  mergeWorkspaceSettings,
} from "./workspace-settings-model";

describe("mergeWorkspaceSettings", () => {
  it("returns defaults when no persisted values exist", () => {
    const merged = mergeWorkspaceSettings(undefined, "Acme Signs");
    expect(merged.organization.companyName).toBe("Acme Signs");
    expect(merged.preferences.appearance).toBe("light");
    expect(merged.survey.units).toBe("imperial");
    expect(merged.diagrams.length).toBeGreaterThan(0);
  });

  it("applies persisted values over defaults", () => {
    const merged = mergeWorkspaceSettings({
      organization: { companyName: "Vuely", brandColor: "#c33caa" },
      preferences: { appearance: "dark", language: "es", weeklyNewsletter: true },
      survey: {
        units: "metric",
        checklist: [
          { id: "a", label: "Measure", completion: "requires-note", instructions: "note" },
        ],
      },
    });
    expect(merged.organization.companyName).toBe("Vuely");
    expect(merged.organization.brandColor).toBe("#c33caa");
    expect(merged.preferences.appearance).toBe("dark");
    expect(merged.preferences.language).toBe("es");
    expect(merged.preferences.weeklyNewsletter).toBe(true);
    expect(merged.survey.units).toBe("metric");
    expect(merged.survey.checklist).toHaveLength(1);
    expect(merged.survey.checklist[0]?.completion).toBe("requires-note");
  });

  it("falls back on invalid enum values", () => {
    const merged = mergeWorkspaceSettings({
      preferences: { appearance: "neon", language: "fr" },
      survey: { units: "celsius" },
    });
    expect(merged.preferences.appearance).toBe(
      defaultWorkspaceSettings().preferences.appearance,
    );
    expect(merged.preferences.language).toBe(
      defaultWorkspaceSettings().preferences.language,
    );
    expect(merged.survey.units).toBe(defaultWorkspaceSettings().survey.units);
  });

  it("keeps diagram overrides by id", () => {
    const firstId = defaultWorkspaceSettings().diagrams[0]!.id;
    const merged = mergeWorkspaceSettings({
      diagrams: [{ id: firstId, contentHash: "abc", fileName: "custom.png" }],
    });
    expect(merged.diagrams[0]?.contentHash).toBe("abc");
    expect(merged.diagrams[0]?.fileName).toBe("custom.png");
    expect(merged.diagrams[1]?.contentHash).toBeNull();
  });
});
