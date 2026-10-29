import { describe, expect, it } from "vitest";

import {
  originalProjectAssetUrl,
  projectAssetVariantUrl,
} from "./project-asset-url";

const assetUrl = `/api/projects/11/assets/${"a".repeat(64)}`;

describe("project asset image URLs", () => {
  it("requests bounded display and thumbnail variants only for project assets", () => {
    expect(projectAssetVariantUrl(assetUrl, "display")).toBe(
      `${assetUrl}?variant=display`,
    );
    expect(projectAssetVariantUrl(assetUrl, "thumbnail")).toBe(
      `${assetUrl}?variant=thumbnail`,
    );
    expect(
      projectAssetVariantUrl("data:image/png;base64,AAAA", "display"),
    ).toBe("data:image/png;base64,AAAA");
  });

  it("keeps existing query parameters and can recover the original asset URL", () => {
    const withDownload = `${assetUrl}?download=1`;
    const displayUrl = projectAssetVariantUrl(withDownload, "display");

    expect(displayUrl).toBe(`${assetUrl}?variant=display`);
    expect(originalProjectAssetUrl(displayUrl)).toBe(assetUrl);
  });
});
