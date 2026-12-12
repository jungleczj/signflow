import { describe, expect, it } from "vitest";

import {
  assetUrl,
  fileExtension,
  formatDate,
  isSvg,
  parseArtworkResponse,
} from "./artwork-library-model";

describe("artwork library model", () => {
  it("parses artwork items from the RPC payload", () => {
    const items = parseArtworkResponse({
      items: [
        {
          id: "1",
          name: "Vuely logo",
          tags: ["logo", "brand"],
          contentHash: "a".repeat(64),
          mimeType: "image/svg+xml",
          width: 347,
          height: 871,
          sizePresets: [{ id: "p1", label: "Large", width: "12", height: "8" }],
          projectId: null,
          backgroundRemoved: true,
          createdAt: "2026-11-16T02:48:25.568Z",
        },
        { id: "2", name: "No hash", contentHash: "" },
      ],
    });
    expect(items).toHaveLength(1);
    expect(items[0]?.name).toBe("Vuely logo");
    expect(items[0]?.tags).toEqual(["logo", "brand"]);
    expect(items[0]?.sizePresets).toHaveLength(1);
    expect(items[0]?.backgroundRemoved).toBe(true);
  });

  it("returns an empty list for malformed payloads", () => {
    expect(parseArtworkResponse(null)).toEqual([]);
    expect(parseArtworkResponse({})).toEqual([]);
    expect(parseArtworkResponse({ items: "nope" })).toEqual([]);
  });

  it("derives file extension, svg flag and asset url", () => {
    const item = {
      id: "1",
      name: "logo",
      tags: [],
      contentHash: "b".repeat(64),
      mimeType: "image/svg+xml",
      width: null,
      height: null,
      sizePresets: [],
      projectId: null,
      backgroundRemoved: false,
      createdAt: "",
    };
    expect(isSvg(item)).toBe(true);
    expect(fileExtension(item)).toBe("SVG");
    expect(assetUrl(item.contentHash)).toBe(
      `/api/artwork-library/asset/${item.contentHash}`,
    );
    expect(assetUrl(item.contentHash, { version: "21" })).toBe(
      `/api/artwork-library/asset/${item.contentHash}?v=21`,
    );
    expect(
      assetUrl(item.contentHash, { version: "21", download: true }),
    ).toBe(`/api/artwork-library/asset/${item.contentHash}?v=21&download=1`);
    expect(formatDate("not-a-date")).toBe("");
  });
});
