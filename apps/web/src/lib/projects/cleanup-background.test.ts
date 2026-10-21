import { describe, expect, it } from "vitest";
import { currentCleanupBackground } from "./cleanup-background";
const cleanups = [
  {
    id: "2",
    status: "SUCCEEDED",
    assetUrl: "/candidate",
    cleanPlateHash: "a".repeat(64),
    createdAt: "2026-10-11",
    sessionOwned: true,
  },
  {
    id: "1",
    status: "SUCCEEDED",
    assetUrl: "/old",
    cleanPlateHash: "b".repeat(64),
    createdAt: "2026-10-10",
  },
];
describe("activity is not latest success", () => {
  it("unapplied or restored session uses original even with successful candidates", () => {
    expect(
      currentCleanupBackground({
        cleanupSessionId: "7",
        activeCleanupVersionId: null,
        cleanups,
      }),
    ).toBeNull();
  });
  it("uses exact applied id not newest candidate", () => {
    expect(
      currentCleanupBackground({
        cleanupSessionId: "7",
        activeCleanupVersionId: "1",
        cleanups,
      })?.id,
    ).toBe("1");
  });
  it("legacy compatibility never opts into session-owned candidate", () => {
    expect(currentCleanupBackground({ cleanups })?.id).toBe("1");
  });
});
