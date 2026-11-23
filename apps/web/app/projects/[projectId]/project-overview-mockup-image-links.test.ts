import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const here = import.meta.url;
const overview = readFileSync(new URL("./project-overview.tsx", here), "utf8");
const model = readFileSync(
  new URL("./project-overview-model.ts", here),
  "utf8",
);
const page = readFileSync(new URL("./mockups/new/page.tsx", here), "utf8");
const editor = readFileSync(
  new URL("./mockups/new/mockup-editor.tsx", here),
  "utf8",
);

describe("Mockup image links", () => {
  it("links a rendered image to the original Mock page and matching photo", () => {
    expect(overview).toContain("/mockups/new?signId=");
    expect(overview).toContain("&photoId=");
    expect(overview).toContain("aria-label={`Open ${sign.name} mockup`}");
    expect(model).toContain("photoVersionId: previewGeneration.photoVersionId");
    expect(model).toContain("photoVersionId: legacyPreview.photoVersionId");
    expect(page).toContain("photoId={photoId}");
    expect(editor).toContain(
      "selectedPhotoId: /^[1-9]\\d*$/.test(photoId) ? photoId : null",
    );
    expect(overview).not.toContain("proposal=1");
  });
});
