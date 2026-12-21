import { describe, expect, it } from "vitest";
import { normalizeEffectiveAt } from "./normalization";
describe("source event time normalization", () => {
  it("does not shift a timezone-less source timestamp when the server timezone changes", () => {
    const previous = process.env.TZ;
    try {
      process.env.TZ = "Asia/Shanghai";
      expect(normalizeEffectiveAt("2026-11-30T12:00:00")).toBe(
        "2026-11-30T12:00:00.000Z",
      );
      process.env.TZ = "America/Los_Angeles";
      expect(normalizeEffectiveAt("2026-11-30T12:00:00")).toBe(
        "2026-11-30T12:00:00.000Z",
      );
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  });
  it("preserves explicit offsets and rejects invalid values", () => {
    expect(normalizeEffectiveAt("2026-11-30T12:00:00-06:00")).toBe(
      "2026-11-30T18:00:00.000Z",
    );
    expect(() => normalizeEffectiveAt("not-a-date")).toThrow(
      "EFFECTIVE_AT_INVALID",
    );
  });
});
