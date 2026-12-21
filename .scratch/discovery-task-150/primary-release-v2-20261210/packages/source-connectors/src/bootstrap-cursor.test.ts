import { describe, expect, it } from "vitest";

import { createBootstrapCursor } from "./bootstrap-cursor";
import { decodeCursor } from "./cursor";

describe("createBootstrapCursor", () => {
  it.each([
    ["austin.sign_banner_permits", 1],
    ["austin.construction_permits.commercial", 1],
    ["austin.certificates_of_occupancy", 1],
    ["texas.sales_tax_locations.austin", 2],
  ])("creates the exact tie-breaker shape for %s", (sourceKey, count) => {
    expect(
      decodeCursor(
        createBootstrapCursor(sourceKey, "2026-06-01T12:00:00.000Z"),
      ),
    ).toEqual({
      value: "2026-06-01T12:00:00.000",
      tieBreakers: Array.from({ length: count }, () => "0"),
    });
  });

  it("rejects unsupported sources and invalid dates", () => {
    expect(() =>
      createBootstrapCursor("unknown", "2026-06-01T00:00:00Z"),
    ).toThrow("SOURCE_NOT_REGISTERED");
    expect(() =>
      createBootstrapCursor("austin.sign_banner_permits", "nope"),
    ).toThrow("SOURCE_BOOTSTRAP_DATE_INVALID");
  });
});
