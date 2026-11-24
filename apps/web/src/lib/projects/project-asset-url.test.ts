import { describe, expect, it } from "vitest";

import {
  projectAssetDownloadUrl,
  originalProjectAssetUrl,
  projectAssetThumbnailUrl,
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

  it("uses the authorized original-byte endpoint for pixel editing", () => {
    expect(projectAssetDownloadUrl(`${assetUrl}?variant=display`)).toBe(
      `${assetUrl}?download=1`,
    );
    expect(
      projectAssetDownloadUrl(
        `https://app.example${assetUrl}?variant=thumbnail`,
      ),
    ).toBe(`https://app.example${assetUrl}?download=1`);
    expect(projectAssetDownloadUrl("/fixture-artwork.svg")).toBe(
      "/fixture-artwork.svg",
    );
  });

  it("requests a real thumbnail variant when the workspace primary is signed storage", () => {
    const signedDisplayUrl =
      "https://storage.example/storage/v1/render/image/sign/project-assets/4/image?token=private";

    expect(
      projectAssetThumbnailUrl(signedDisplayUrl, `${assetUrl}?variant=display`),
    ).toBe(`${assetUrl}?variant=thumbnail`);
  });

  it("keeps signed display URLs intact when no authorized proxy fallback exists", () => {
    const signedDisplayUrl =
      "https://storage.example/storage/v1/render/image/sign/project-assets/4/image?token=private";

    expect(projectAssetThumbnailUrl(signedDisplayUrl)).toBe(signedDisplayUrl);
  });
});
