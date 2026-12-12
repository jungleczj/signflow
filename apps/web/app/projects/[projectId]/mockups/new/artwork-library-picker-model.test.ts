import { describe, expect, it } from "vitest";

import type { ArtworkItem } from "../../../../artwork/artwork-library-model";
import {
  artworkPickerThumbnailUrl,
  filterPickableArtworks,
  isPickableArtwork,
  libraryItemFileName,
} from "./artwork-library-picker-model";

function item(overrides: Partial<ArtworkItem> = {}): ArtworkItem {
  return {
    id: "7",
    name: "Storefront logo",
    tags: ["front", "brand"],
    contentHash: "a".repeat(64),
    mimeType: "image/png",
    width: 1200,
    height: 800,
    sizePresets: [],
    projectId: null,
    backgroundRemoved: false,
    createdAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("artwork library picker", () => {
  it("only offers image formats the artwork endpoint accepts", () => {
    expect(isPickableArtwork(item())).toBe(true);
    expect(isPickableArtwork(item({ mimeType: "image/jpeg" }))).toBe(true);
    expect(isPickableArtwork(item({ mimeType: "image/svg+xml" }))).toBe(true);
    expect(isPickableArtwork(item({ mimeType: "application/pdf" }))).toBe(false);
    expect(isPickableArtwork(item({ mimeType: "application/postscript" }))).toBe(false);
    expect(isPickableArtwork(item({ contentHash: "" }))).toBe(false);
  });

  it("filters by name and tag, case-insensitively", () => {
    const items = [
      item({ id: "1", name: "Storefront logo", tags: ["front"] }),
      item({ id: "2", name: "Wayfinding", tags: ["interior"] }),
      item({ id: "3", name: "PDF spec", tags: ["front"], mimeType: "application/pdf" }),
    ];
    expect(filterPickableArtworks(items, "").map((entry) => entry.id)).toEqual([
      "1",
      "2",
    ]);
    expect(filterPickableArtworks(items, "STORE").map((entry) => entry.id)).toEqual([
      "1",
    ]);
    expect(filterPickableArtworks(items, "interior").map((entry) => entry.id)).toEqual([
      "2",
    ]);
  });

  it("names the downloaded file from the stored MIME type", () => {
    expect(libraryItemFileName(item({ name: "Logo" }))).toBe("Logo.png");
    expect(libraryItemFileName(item({ name: "Photo", mimeType: "image/jpeg" }))).toBe(
      "Photo.jpg",
    );
    expect(
      libraryItemFileName(item({ name: "Mark", mimeType: "image/svg+xml" })),
    ).toBe("Mark.svg");
    expect(libraryItemFileName(item({ name: "  " }))).toBe("library-artwork.png");
  });

  it("builds a cache-busted thumbnail URL", () => {
    expect(artworkPickerThumbnailUrl(item())).toBe(
      `/api/artwork-library/asset/${"a".repeat(64)}?v=7`,
    );
  });
});
