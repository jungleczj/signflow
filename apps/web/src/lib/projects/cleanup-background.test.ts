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
describe("saved After is the default until Original is selected", () => {
  it("never uses another photo's newest cleanup when restoring a saved session", () => {
    const other = { ...cleanups[0], id: "9", photoVersionId: "photo-b" };
    const own = { ...cleanups[0], id: "8", photoVersionId: "photo-a" };
    expect(
      currentCleanupBackground({
        photoVersionId: "photo-a",
        cleanupSessionId: "7",
        cleanupSessionStatus: "APPLIED",
        activeCleanupVersionId: null,
        cleanups: [other, own],
      })?.id,
    ).toBe("8");
    expect(
      currentCleanupBackground({
        photoVersionId: "photo-a",
        cleanupSessionId: "7",
        activeCleanupVersionId: null,
        cleanups: [other],
      }),
    ).toBeNull();
    expect(
      currentCleanupBackground({
        photoVersionId: "photo-a",
        cleanupSessionId: "7",
        activeCleanupVersionId: "9",
        cleanups: [other, own],
      })?.id,
    ).toBe("8");
  });

  it("uses the latest successful cleanup when a saved session has no active pointer", () => {
    expect(
      currentCleanupBackground({
        cleanupSessionId: "7",
        activeCleanupVersionId: null,
        cleanups,
      })?.id,
    ).toBe("2");
  });
  it("uses the original after the user explicitly restored it", () => {
    expect(
      currentCleanupBackground({
        cleanupSessionId: "7",
        cleanupSessionStatus: "RESTORED",
        activeCleanupVersionId: null,
        cleanups,
      }),
    ).toBeNull();
  });
  it("keeps the authoritative photo active pointer when legacy entries omit the photo field", () => {
    expect(
      currentCleanupBackground({
        photoVersionId: "photo-a",
        cleanupSessionId: "7",
        activeCleanupVersionId: "2",
        cleanups,
      })?.id,
    ).toBe("2");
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
  it("keeps the active saved After on its signed display URL", () => {
    const active = {
      ...cleanups[0],
      assetUrl:
        "https://storage.example/storage/v1/render/image/sign/project-assets/7/active",
    };
    expect(
      currentCleanupBackground({
        cleanupSessionId: "7",
        activeCleanupVersionId: active.id,
        cleanups: [active, cleanups[1]],
      })?.assetUrl,
    ).toBe(active.assetUrl);
  });
  it("legacy compatibility uses only the selected photo cleanup", () => {
    expect(
      currentCleanupBackground({
        photoVersionId: "photo-a",
        cleanups: [
          cleanups[0]!,
          { ...cleanups[1]!, photoVersionId: "photo-a" },
        ],
      })?.id,
    ).toBe("1");
  });
  it("fails closed when legacy cleanup photo ownership is unavailable", () => {
    expect(currentCleanupBackground({ cleanups })).toBeNull();
  });
  it("does not inherit a legacy cleanup from another photo", () => {
    expect(
      currentCleanupBackground({
        photoVersionId: "photo-a",
        cleanups: [
          {
            id: "cleanup-photo-b",
            status: "SUCCEEDED",
            assetUrl: "/photo-b-cleanup",
            cleanPlateHash: "c".repeat(64),
            createdAt: "2026-10-12",
            photoVersionId: "photo-b",
          },
        ],
      }),
    ).toBeNull();
  });
  it("uses the original when the current photo explicitly has no Cleanup session", () => {
    expect(
      currentCleanupBackground({
        photoVersionId: "photo-a",
        cleanupSessionId: null,
        activeCleanupVersionId: null,
        cleanups: [
          {
            id: "cleanup-photo-a",
            status: "SUCCEEDED",
            assetUrl: "/photo-a-cleanup",
            photoVersionId: "photo-a",
          },
        ],
      })?.id ?? null,
    ).toBeNull();
  });
  it("uses only the legacy cleanup associated with the current photo", () => {
    expect(
      currentCleanupBackground({
        photoVersionId: "photo-a",
        cleanups: [
          {
            id: "cleanup-photo-b",
            status: "SUCCEEDED",
            assetUrl: "/photo-b-cleanup",
            cleanPlateHash: "c".repeat(64),
            createdAt: "2026-10-12",
            photoVersionId: "photo-b",
          },
          {
            id: "cleanup-photo-a",
            status: "SUCCEEDED",
            assetUrl: "/photo-a-cleanup",
            cleanPlateHash: "d".repeat(64),
            createdAt: "2026-10-11",
            photoVersionId: "photo-a",
          },
        ],
      })?.id,
    ).toBe("cleanup-photo-a");
  });
});
