import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import {
  MockupNightViewCard,
  MockupDayNightToggle,
  MockupGenerateActions,
  isReviewableMockupCandidate,
  mockupGenerationFailureMessage,
  mockupGenerationProgressMessage,
  canCancelMockupGeneration,
  MockupGenerationProgress,
  MockupPlacementToggle,
  MockupCompositionPanel,
  MockupPhotoActionBar,
  MockupEditor,
  gridLabel,
  savedMockupImageUrl,
  selectMockupPreviewJob,
  mockupDisplayCandidate,
  mockupCanvasPreview,
  createMockupRefinementRequest,
  additiveMockupTargetForSavedGeneration,
  generationSpecForArtwork,
  savedCompositionForPhoto,
  artworksForPhoto,
  currentPreviewArtworksForPhoto,
  updatePhotoPreviewArtworks,
  uploadArtworkWithCurrentGenerationGuard,
  inspectPhotoMockupForArtworkReplacement,
  reconcileMockupEditorSelectionForRoute,
  savedMockupPreviewCacheKeyForPhoto,
  loadMockupPreviewFromCache,
} from "./mockup-editor";
import { createMockupGenerationPreviewCache } from "./mockup-generation-preview-cache";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("changes the generation message when a temporary image becomes visible", () => {
  expect(mockupGenerationProgressMessage(false)).toBe(
    "Generating your 3D sign… This may take a few minutes.",
  );
  expect(mockupGenerationProgressMessage(true)).toBe("Refining your mockup…");
  expect(mockupGenerationProgressMessage(true)).not.toMatch(
    /round|review|score/i,
  );
});

it("provides a direct back link from New Mockup to its Project", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupEditor, {
      projectId: "41",
      signId: "7",
      access: "MEMBER",
      accountIdentity: null,
    }),
  );

  expect(html).toContain('href="/projects/41?stage=mockups"');
  expect(html).toContain("← Back to Project");
});

it("resets sign and photo selection when the route sign changes", () => {
  const current = {
    routeSignId: "24",
    selectedSignId: "31",
    selectedPhotoId: "73",
  };

  expect(reconcileMockupEditorSelectionForRoute(current, "39")).toEqual({
    routeSignId: "39",
    selectedSignId: "39",
    selectedPhotoId: null,
  });
  expect(reconcileMockupEditorSelectionForRoute(current, "24")).toBe(current);
});

it("keeps the grid badge fixed regardless of the selected display unit", () => {
  expect(gridLabel(true)).toBe("1ft grid");
  expect(gridLabel(false)).toBe("VISUAL_ONLY · No scale");
});

it("renders the Stitch composition structure without inventing artwork", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupCompositionPanel, {
      projectId: "11",
      signId: "7",
      photoVersionId: "21",
      signName: "Sign 5",
      artworks: [],
      busy: false,
      uploadError: null,
      onUpload: async () => null,
    }),
  );

  expect(html).toContain("Composition");
  expect(html).toContain('aria-expanded="true"');
  expect(html).toContain("Artwork");
  expect(html).toContain("Add artwork or text to start building your sign");
  expect(html.indexOf("Text Lines")).toBeLessThan(html.indexOf("Upload Artwork"));
  expect(html).toContain("Upload Artwork");
  expect(html).toContain('type="file"');
  expect(html).toContain('accept="image/png,image/jpeg,image/svg+xml"');
  expect(html).not.toContain('type="file" disabled=""');
  expect(html).toContain("From Library");
  expect(html).toContain("Add Text");
  expect(html).toContain("Text Lines");
  expect(html).not.toContain("Night View");
  expect(html).not.toContain("Generate Mockup");
  expect(html).not.toContain("xfinity");
  expect(html).not.toContain("Channel Letters");
});

it("does not label artwork upload as active while a mockup is generating", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupCompositionPanel, {
      projectId: "11",
      signId: "7",
      photoVersionId: "21",
      signName: "Sign 5",
      artworks: [],
      busy: true,
      uploading: false,
      uploadError: null,
      onUpload: async () => null,
    }),
  );

  expect(html).toContain("Upload Artwork");
  expect(html).not.toContain("Uploading…");
  expect(html).toMatch(/type="file"[^>]*disabled=""/);
});

it("shows Uploading only for an artwork upload", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupCompositionPanel, {
      projectId: "11",
      signId: "7",
      photoVersionId: "21",
      signName: "Sign 5",
      artworks: [],
      busy: true,
      uploading: true,
      uploadError: null,
      onUpload: async () => null,
    }),
  );

  expect(html).toContain("Uploading…");
});

it("does not upload artwork when replacement of the current photo mockup is cancelled", async () => {
  const calls: Array<readonly [File, "replace" | "append", string?]> = [];
  const result = await uploadArtworkWithCurrentGenerationGuard({
    file: { name: "new-logo.svg" } as File,
    mode: "replace",
    inspectCurrentGeneration: async () => ({
      generationId: "generation-44",
      inProgress: false,
    }),
    confirmReplacement: async () => false,
    onUpload: async (...args) => {
      calls.push(args);
      return "asset-1";
    },
  });

  expect(result.status).toBe("cancelled");
  expect(calls).toEqual([]);
});

it("blocks artwork upload while the current photo mockup is generating", async () => {
  const calls: Array<readonly [File, "replace" | "append", string?]> = [];
  const result = await uploadArtworkWithCurrentGenerationGuard({
    file: { name: "new-logo.svg" } as File,
    mode: "append",
    inspectCurrentGeneration: async () => ({
      generationId: null,
      inProgress: true,
    }),
    confirmReplacement: async () => true,
    onUpload: async (...args) => {
      calls.push(args);
      return "asset-1";
    },
  });

  expect(result.status).toBe("blocked");
  expect(calls).toEqual([]);
});

it("passes the captured generation id only after confirming replacement", async () => {
  const calls: Array<readonly [File, "replace" | "append", string?]> = [];
  const result = await uploadArtworkWithCurrentGenerationGuard({
    file: { name: "new-logo.svg" } as File,
    mode: "replace",
    inspectCurrentGeneration: async () => ({
      generationId: "generation-44",
      inProgress: false,
    }),
    confirmReplacement: async (generationId) =>
      generationId === "generation-44",
    onUpload: async (...args) => {
      calls.push(args);
      return "asset-1";
    },
  });

  expect(result).toEqual({ status: "uploaded", assetId: "asset-1" });
  expect(calls).toHaveLength(1);
  expect(calls[0]?.[1]).toBe("replace");
  expect(calls[0]?.[2]).toBe("generation-44");
});

it("binds an additional Artwork upload to the saved mockup without prompting for replacement", async () => {
  const file = new File(["artwork"], "extra.png", { type: "image/png" });
  const onUpload = vi.fn(async () => "asset-1");
  const confirmReplacement = vi.fn(async () => false);
  await expect(
    uploadArtworkWithCurrentGenerationGuard({
      file,
      mode: "append",
      inspectCurrentGeneration: async () => ({
        generationId: "44",
        inProgress: false,
      }),
      confirmReplacement,
      onUpload,
    }),
  ).resolves.toEqual({ status: "uploaded", assetId: "asset-1" });
  expect(onUpload).toHaveBeenCalledWith(file, "append", "44");
  expect(confirmReplacement).not.toHaveBeenCalled();
});

it("keeps first-time artwork upload on the direct path without a replacement id", async () => {
  const calls: Array<readonly [File, "replace" | "append", string?]> = [];
  const result = await uploadArtworkWithCurrentGenerationGuard({
    file: { name: "new-logo.svg" } as File,
    mode: "replace",
    inspectCurrentGeneration: async () => ({
      generationId: null,
      inProgress: false,
    }),
    confirmReplacement: async () => {
      throw new Error("confirmation should not be requested");
    },
    onUpload: async (...args) => {
      calls.push(args);
      return "asset-1";
    },
  });

  expect(result).toEqual({ status: "uploaded", assetId: "asset-1" });
  expect(calls).toHaveLength(1);
  expect(calls[0]?.[2]).toBeUndefined();
});

it("reads the current saved mockup by the photo summary job id before replacing artwork", async () => {
  const readGeneration = vi.fn(async (currentJobId?: string | null) => {
    expect(currentJobId).toBe("job-46");
    return {
      id: "job-46",
      status: "SUCCEEDED" as const,
      cleanupVersionId: null,
      dayUrl: "/saved/day.webp",
      nightUrl: "/saved/night.webp",
      errorCode: null,
    };
  });

  await expect(
    inspectPhotoMockupForArtworkReplacement(readGeneration, "job-46"),
  ).resolves.toEqual({ generationId: "job-46", inProgress: false });
  expect(readGeneration).toHaveBeenCalledWith("job-46");
});

it("keys saved DAY previews by project, sign, photo, job and active cleanup", () => {
  const summary = {
    photoVersionId: "19",
    currentJobId: "job-31",
    currentCleanupVersionId: "cleanup-7",
    dayAsset: {
      hash: "a".repeat(64),
      contentType: "image/webp",
      widthPixels: 1200,
      heightPixels: 800,
      createdAt: "2026-11-05T00:00:00.000Z",
      assetUrl: "/saved/day.webp",
    },
  };

  expect(
    savedMockupPreviewCacheKeyForPhoto("11", "4", "19", "cleanup-7", summary),
  ).toEqual({
    projectId: "11",
    signId: "4",
    photoVersionId: "19",
    jobId: "job-31",
    cleanupVersionId: "cleanup-7",
  });
  expect(
    savedMockupPreviewCacheKeyForPhoto("11", "4", "19", "cleanup-8", summary),
  ).toBeNull();
  expect(
    savedMockupPreviewCacheKeyForPhoto("11", "4", "19", "cleanup-7", {
      ...summary,
      dayAsset: null,
    }),
  ).toBeNull();
});

it("reuses the hover-prewarmed authorized read and DAY decode when selecting the photo", async () => {
  const cache = createMockupGenerationPreviewCache();
  const key = {
    projectId: "11",
    signId: "4",
    photoVersionId: "19",
    jobId: "job-31",
    cleanupVersionId: "cleanup-7",
  };
  const job = {
    id: "job-31",
    status: "SUCCEEDED",
    cleanupVersionId: "cleanup-7",
    dayUrl: "/saved/day.webp",
    nightUrl: null,
  };
  const readAuthorized = vi.fn(async () => job);
  const decodeDay = vi.fn(async () => undefined);

  const hoverPreload = loadMockupPreviewFromCache(
    cache,
    key,
    readAuthorized,
    decodeDay,
  );
  const selectedPhotoLoad = loadMockupPreviewFromCache(
    cache,
    key,
    readAuthorized,
    decodeDay,
  );
  const [preloaded, selected] = await Promise.all([
    hoverPreload,
    selectedPhotoLoad,
  ]);

  expect(hoverPreload).toBe(selectedPhotoLoad);
  expect(preloaded).toEqual(job);
  expect(selected).toEqual(job);
  expect(readAuthorized).toHaveBeenCalledTimes(1);
  expect(decodeDay).toHaveBeenCalledTimes(1);
});

it("publishes saved generation settings before waiting for the DAY image decode", async () => {
  const cache = createMockupGenerationPreviewCache();
  const key = {
    projectId: "11",
    signId: "4",
    photoVersionId: "19",
    jobId: "job-31",
    cleanupVersionId: "cleanup-7",
  };
  const job = {
    id: "job-31",
    status: "SUCCEEDED",
    cleanupVersionId: "cleanup-7",
    dayUrl: "/saved/day.webp",
    nightUrl: null,
    spec: { material: "Aluminum" },
  };
  let releaseDecode!: () => void;
  const decodeGate = new Promise<void>((resolve) => {
    releaseDecode = resolve;
  });
  const observedBeforeDecode: unknown[] = [];
  let previewSettled = false;

  const preview = loadMockupPreviewFromCache(
    cache,
    key,
    async () => job,
    () => decodeGate,
    (generation) => observedBeforeDecode.push(generation),
  );
  void preview.then(() => {
    previewSettled = true;
  });

  await Promise.resolve();
  await Promise.resolve();
  expect(observedBeforeDecode).toEqual([job]);
  expect(previewSettled).toBe(false);

  releaseDecode();
  await expect(preview).resolves.toEqual(job);
});

it("renders Night View as its own card outside Composition", () => {
  const html = renderToStaticMarkup(React.createElement(MockupNightViewCard));

  expect(html).toContain('aria-label="Night View"');
  expect(html).toContain("Also generate an illuminated night version");
});

it("uses the saved NIGHT image when selected and falls back to the saved DAY image", () => {
  const job = {
    id: "31",
    status: "SUCCEEDED" as const,
    cleanupVersionId: "14",
    dayUrl: "/saved/day.png",
    nightUrl: "/saved/night.png",
    errorCode: null,
  };

  expect(savedMockupImageUrl(job, "14", true)).toBe("/saved/night.png");
  expect(savedMockupImageUrl(job, "14", false)).toBe("/saved/day.png");
  expect(savedMockupImageUrl({ ...job, nightUrl: null }, "14", true)).toBe(
    "/saved/day.png",
  );
  expect(savedMockupImageUrl(job, "13", true)).toBeNull();
  expect(
    savedMockupImageUrl({ ...job, cleanupVersionId: null }, null, false),
  ).toBe("/saved/day.png");

  const card = renderToStaticMarkup(
    React.createElement(MockupNightViewCard, {
      projectId: "11",
      nightView: true,
    }),
  );
  expect(card).toContain('aria-checked="true"');
});

it("restores only the selected photo's successful saved Composition snapshot", () => {
  const job = {
    id: "31",
    status: "SUCCEEDED" as const,
    cleanupVersionId: "14",
    dayUrl: "/saved/day.png",
    nightUrl: null,
    spec: {
      signType: "Channel Letters" as const,
      fabrication: "Fabricate only the selected sign construction",
      material: "Acrylic" as const,
      mounting: "Flush Mount" as const,
      lighting: "Halo" as const,
      face: { enabled: false, color: { source: "ARTWORK" as const } },
      return: { enabled: false, color: { source: "ARTWORK" as const } },
      led: { enabled: false, color: { source: "ARTWORK" as const } },
      backer: { enabled: false as const },
    },
    nightView: false,
    artworkVersionId: "57",
    errorCode: null,
  };
  expect(savedCompositionForPhoto(job, "14")).toMatchObject({
    generationId: "31",
    nightView: false,
    artworkVersionId: "57",
    spec: { material: "Acrylic" },
  });
  expect(
    savedCompositionForPhoto({ ...job, cleanupVersionId: "13" }, "14"),
  ).toBeNull();
  expect(
    savedCompositionForPhoto({ ...job, status: "FAILED" }, "14"),
  ).toBeNull();
});

it("keeps legacy unassigned artwork available while scoping new artwork by photo", () => {
  const shared = {
    hash: "a".repeat(64),
    contentType: "image/svg+xml",
    widthPixels: 200,
    heightPixels: 80,
    createdAt: "2026-11-02T00:00:00.000Z",
    assetUrl: "/logo.svg",
  };
  const artworks = [
    { ...shared, id: "a", photoVersionId: "19" },
    { ...shared, id: "b", photoVersionId: "20" },
    { ...shared, id: "legacy", photoVersionId: null },
  ];
  expect(artworksForPhoto(artworks, "19").map((artwork) => artwork.id)).toEqual(
    ["a", "legacy"],
  );
  expect(artworksForPhoto(artworks, "20").map((artwork) => artwork.id)).toEqual(
    ["b", "legacy"],
  );
  const legacyPreviewByPhoto = updatePhotoPreviewArtworks({}, "7", "19", [
    { ...shared, id: "legacy", photoVersionId: null },
  ]);
  expect(
    currentPreviewArtworksForPhoto(
      legacyPreviewByPhoto,
      "7",
      "19",
      artworksForPhoto(artworks, "19"),
    ).map((artwork) => artwork.id),
  ).toEqual(["legacy"]);
  expect(
    currentPreviewArtworksForPhoto(
      legacyPreviewByPhoto,
      "7",
      "20",
      artworksForPhoto(artworks, "20"),
    ).map((artwork) => artwork.id),
  ).toEqual(["b", "legacy"]);
});

it("keeps the selected photo artwork when a previous photo reports late", () => {
  const shared = {
    hash: "a".repeat(64),
    contentType: "image/svg+xml",
    widthPixels: 200,
    heightPixels: 80,
    createdAt: "2026-11-02T00:00:00.000Z",
    assetUrl: "/logo.svg",
  };
  const artworkA = { ...shared, id: "a", photoVersionId: "19" };
  const artworkB = { ...shared, id: "b", photoVersionId: "20" };
  const signId = "7";
  const byPhoto = updatePhotoPreviewArtworks({}, signId, "20", [artworkB]);
  const afterLatePhotoA = updatePhotoPreviewArtworks(byPhoto, signId, "19", [
    artworkA,
  ]);

  expect(
    currentPreviewArtworksForPhoto(afterLatePhotoA, signId, "20", [
      artworkB,
    ]).map((artwork) => artwork.id),
  ).toEqual(["b"]);
  expect(
    currentPreviewArtworksForPhoto(afterLatePhotoA, signId, "19", [
      artworkA,
    ]).map((artwork) => artwork.id),
  ).toEqual(["a"]);
  expect(currentPreviewArtworksForPhoto({}, signId, "20", [artworkB])).toEqual([
    artworkB,
  ]);
  const explicitlyEmptyPhoto = updatePhotoPreviewArtworks({}, signId, "20", []);
  expect(
    currentPreviewArtworksForPhoto(explicitlyEmptyPhoto, signId, "20", [
      artworkB,
    ]),
  ).toEqual([]);
});

it("provides a Day/Night preview switch and disables Night without a saved night image", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupDayNightToggle, {
      mode: "DAY",
      nightAvailable: false,
      onChange: () => {},
    }),
  );

  expect(html).toContain('role="group" aria-label="Mockup preview mode"');
  expect(html).toMatch(/aria-pressed="true"[^>]*>Day<\/button>/);
  expect(html).toMatch(/aria-pressed="false" disabled="">Night<\/button>/);
});

it("provides an enabled, accessible toggle for editing a saved 3D sign placement", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupPlacementToggle, {
      editing: true,
      disabled: false,
      onChange: () => {},
    }),
  );

  expect(html).toContain('aria-pressed="true"');
  expect(html).toContain('aria-label="Finish adjusting 3D sign"');
  expect(html).toContain("Done");

  const disabled = renderToStaticMarkup(
    React.createElement(MockupPlacementToggle, {
      editing: false,
      disabled: true,
      onChange: () => {},
    }),
  );
  expect(disabled).toContain('disabled=""');
});

it("labels the existing generation action as an update when a saved render exists", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupGenerateActions, {
      onGenerate: () => {},
      busy: false,
      hasSavedMockup: true,
      error: null,
      canRestoreArchived: false,
      restoreBusy: false,
      onRestore: () => {},
    }),
  );

  expect(html).toContain("Update Mockup");
  expect(html).not.toContain("Save");
});

it("adds one new Artwork or text line to the saved photo instead of redrawing old signs", () => {
  const saved = {
    id: "42",
    status: "SUCCEEDED" as const,
    cleanupVersionId: null,
    artworkVersionId: "8",
    dayUrl: "/saved/day",
    nightUrl: "/saved/night",
    errorCode: null,
    renderedArtworkVersionIds: ["8", "9"],
    renderedTextLineIds: ["headline"],
  };
  expect(
    additiveMockupTargetForSavedGeneration(
      saved,
      ["8", "9", "10"],
      ["headline"],
    ),
  ).toEqual({ kind: "artwork", id: "10" });
  expect(
    additiveMockupTargetForSavedGeneration(
      saved,
      ["8", "9"],
      ["headline", "tagline"],
    ),
  ).toEqual({ kind: "text", id: "tagline" });
  expect(
    additiveMockupTargetForSavedGeneration(
      saved,
      ["8", "9", "10"],
      ["headline", "tagline"],
    ),
  ).toEqual({ kind: "batch", id: "all" });
  expect(
    additiveMockupTargetForSavedGeneration(saved, ["8", "9"], ["headline"]),
  ).toBeNull();
  expect(
    additiveMockupTargetForSavedGeneration(
      { ...saved, renderedArtworkVersionIds: undefined },
      ["8", "9", "10"],
      ["headline"],
    ),
  ).toBe("READBACK_UNAVAILABLE");
});

it("freezes separate fabrication choices for each Artwork in one photo", () => {
  const defaults = {
    signType: "Channel Letters",
    faceEnabled: true,
    faceSource: "CUSTOM",
    faceColor: "#FFFFFF",
  };
  const choices = {
    "8": { faceColor: "#AA22BB", lighting: "Halo" },
    "9": { faceColor: "#22BBAA", lighting: "Non-illuminated" },
  };
  const first = generationSpecForArtwork(defaults, choices, "8");
  const second = generationSpecForArtwork(defaults, choices, "9");
  expect(first.face.color).toEqual({ source: "CUSTOM", srgb: "#AA22BB" });
  expect(second.face.color).toEqual({ source: "CUSTOM", srgb: "#22BBAA" });
  expect(first.lighting).toBe("Halo");
  expect(second.lighting).toBe("Non-illuminated");
});

it("shows only the formal saved pair while a later mockup is under review", () => {
  const saved = {
    id: "22",
    status: "SUCCEEDED" as const,
    cleanupVersionId: null,
    artworkVersionId: "8",
    dayUrl: "/saved/day",
    nightUrl: "/saved/night",
    errorCode: null,
  };
  const review = {
    ...saved,
    id: "42",
    status: "MANUAL_REVIEW" as const,
    dayUrl: "/candidate/day",
    nightUrl: "/candidate/night",
    errorCode: "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED",
  };
  expect(selectMockupPreviewJob(review, null)).toBeNull();
  expect(selectMockupPreviewJob(null, null)).toBeNull();
  expect(selectMockupPreviewJob(saved, null)).toBe(saved);
  expect(selectMockupPreviewJob(saved, "7")).toBeNull();
  expect(selectMockupPreviewJob({ ...saved, dayUrl: null }, null)).toBeNull();
  expect(
    selectMockupPreviewJob({ ...review, status: "SUCCEEDED" }, null),
  ).toMatchObject({ id: "42" });
  expect(saved.id).toBe("22");
  expect(saved.status).toBe("SUCCEEDED");
  expect(savedMockupImageUrl(review, null, false)).toBeNull();
});

describe("best available 3D preview", () => {
  const saved = {
    id: "21",
    status: "SUCCEEDED" as const,
    cleanupVersionId: "13",
    artworkVersionId: "8",
    dayUrl: "/saved/day",
    nightUrl: "/saved/night",
    nightView: true,
    errorCode: null,
  };
  const best = {
    ...saved,
    id: "32",
    status: "MANUAL_REVIEW" as const,
    dayUrl: "/best/day",
    nightUrl: "/best/night",
    errorCode: "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED",
  };

  it("restores only the matching display candidate, never a saved or approvable job", () => {
    const candidate = mockupDisplayCandidate(best, "13");
    expect(candidate).toEqual({
      id: "32",
      dayUrl: "/best/day",
      nightUrl: "/best/night",
      nightView: true,
      inputs: best,
    });
    expect(candidate?.inputs?.status).toBe("MANUAL_REVIEW");
    expect(mockupCanvasPreview(saved, candidate, null, "DAY")).toMatchObject({
      imageUrl: "/best/day",
      showingCandidate: true,
    });
    expect(mockupCanvasPreview(null, candidate, null)).toMatchObject({
      previewMode: "NIGHT",
      imageUrl: "/best/night",
      showingCandidate: true,
    });
    expect(selectMockupPreviewJob(best, "13")).toBeNull();
    expect(savedMockupImageUrl(best, "13", true)).toBeNull();
    expect(savedCompositionForPhoto(best, "13")).toBeNull();
    expect(isReviewableMockupCandidate(best, "13", "8")).toBe(false);
    expect(mockupDisplayCandidate(best, null)).toBeNull();
    expect(
      mockupDisplayCandidate({ ...best, status: "FAILED" }, "13"),
    ).toBeNull();
    expect(mockupDisplayCandidate(saved, "13")).toBeNull();
    expect(
      mockupDisplayCandidate(
        { ...best, errorCode: "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED" },
        "13",
      ),
    ).toBeNull();
  });

  it("uses the saved image only for a missing mode and keeps the original if neither exists", () => {
    const day = mockupDisplayCandidate({ ...best, nightUrl: null }, "13");
    const night = mockupDisplayCandidate({ ...best, dayUrl: null }, "13");
    expect(mockupCanvasPreview(saved, day, null)).toMatchObject({
      imageUrl: "/best/day",
      nightImageAvailable: true,
      showingCandidate: true,
    });
    expect(mockupCanvasPreview(saved, day, null, "NIGHT")).toMatchObject({
      imageUrl: "/saved/night",
      showingCandidate: false,
    });
    expect(mockupCanvasPreview(saved, night, null, "DAY")).toMatchObject({
      imageUrl: "/saved/day",
      showingCandidate: false,
    });
    expect(mockupCanvasPreview(null, night, null)).toMatchObject({
      imageUrl: "/best/night",
      previewMode: "NIGHT",
    });
    expect(mockupCanvasPreview(null, night, null, "DAY").imageUrl).toBeNull();
    const empty = mockupDisplayCandidate(
      { ...best, dayUrl: null, nightUrl: null },
      "13",
    );
    expect(empty).toBeNull();
    expect(mockupCanvasPreview(saved, empty, null).imageUrl).toBe(
      "/saved/night",
    );
    expect(mockupCanvasPreview(null, empty, null).imageUrl).toBeNull();
  });

  it("gives the next running preview priority and leaves unrelated errors visible", () => {
    const candidate = mockupDisplayCandidate(best, "13");
    expect(
      mockupCanvasPreview(saved, candidate, {
        candidateId: "90",
        dayUrl: "/temporary/day",
        nightUrl: null,
      }),
    ).toMatchObject({ imageUrl: "/temporary/day", showingCandidate: false });
    expect(
      mockupGenerationFailureMessage(best.errorCode, "trace", best.status),
    ).toBeNull();
    expect(
      mockupGenerationFailureMessage(best.errorCode, null, "FAILED"),
    ).not.toBeNull();
    expect(
      mockupGenerationFailureMessage(
        "MOCKUP_CREDIT_QUOTA_EXCEEDED",
        "trace",
        "FAILED",
      ),
    ).toContain("credits");
    expect(
      mockupGenerationFailureMessage("FORBIDDEN", "trace", "FAILED"),
    ).toContain("trace");
  });

  it("retains the qualified mode and both current URLs when a refinement is unchanged", () => {
    const source = {
      ...best,
      canRefine: true,
      refinementRequired: { day: false, night: true },
    };
    const unchanged = {
      ...source,
      id: "34",
      errorCode: "MOCKUP_REFINEMENT_UNCHANGED",
      dayUrl: "/renewed/day",
      nightUrl: "/renewed/night",
    };
    expect(mockupDisplayCandidate(unchanged, "13", source)).toMatchObject({
      id: "34",
      dayUrl: source.dayUrl,
      nightUrl: source.nightUrl,
      canRefine: true,
      refinementRequired: source.refinementRequired,
    });
    expect(mockupDisplayCandidate(unchanged, "13")).toMatchObject({
      id: "34",
      dayUrl: "/renewed/day",
      nightUrl: "/renewed/night",
    });
    expect(
      mockupDisplayCandidate(
        { ...unchanged, errorCode: best.errorCode },
        "13",
        source,
      ),
    ).toMatchObject({ dayUrl: source.dayUrl, nightUrl: "/renewed/night" });
    expect(
      mockupGenerationFailureMessage(
        unchanged.errorCode,
        null,
        "MANUAL_REVIEW",
      ),
    ).toBeNull();
  });

  it("never submits or queues a paid request for a fully qualified or unauthorized result", () => {
    const submit = vi.fn();
    const request = createMockupRefinementRequest(submit);
    expect(request("1", saved)).toBeNull();
    expect(request("1", { ...saved, canRefine: false })).toBeNull();
    expect(
      request("1", {
        ...saved,
        canRefine: true,
        refinementRequired: { day: false, night: false },
      }),
    ).toBe("MOCKUP_ALREADY_QUALIFIED");
    expect(
      mockupGenerationFailureMessage(
        "MOCKUP_ALREADY_QUALIFIED",
        "trace",
        "FAILED",
      ),
    ).toBe("Images are already perfect. No refinement needed.");
    expect(submit).not.toHaveBeenCalled();
  });

  it("submits once for a night-only refinement, reuses the key on network retry and starts fresh for a child", async () => {
    const source = {
      ...best,
      canRefine: true,
      refinementRequired: { day: false, night: true },
    };
    const submit = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("network"))
      .mockResolvedValue({ jobId: "34", status: "QUEUED", traceId: null });
    const request = createMockupRefinementRequest(submit);
    const click = () => request("1", source);
    const bar = MockupPhotoActionBar({ onRefine: click });
    const button = React.Children.toArray(bar.props.children).find(
      (element): element is React.ReactElement<{ onClick: typeof click }> =>
        React.isValidElement<{ "aria-label": string }>(element) &&
        element.props["aria-label"] === "Refine",
    );
    const first = button!.props.onClick();
    expect(button!.props.onClick()).toBe(first);
    expect(submit).toHaveBeenCalledTimes(1);
    await expect(first).rejects.toThrow("network");
    await expect(click()).resolves.toMatchObject({ jobId: "34" });
    expect(submit).toHaveBeenCalledTimes(2);
    expect(submit.mock.calls[0]).toEqual(["1", "32", expect.any(String)]);
    expect(submit.mock.calls[1]).toEqual(submit.mock.calls[0]);
    await request("1", { ...source, id: "34", refinementRequired: undefined });
    expect(submit).toHaveBeenCalledTimes(3);
    expect(submit.mock.calls[2]?.[2]).not.toBe(submit.mock.calls[0]?.[2]);
  });
});

it("keeps unfinished DAY and candidate details internal", () => {
  const reviewJob = {
    id: "42",
    status: "MANUAL_REVIEW" as const,
    cleanupVersionId: "14",
    artworkVersionId: "57",
    dayUrl: null,
    nightUrl: "/candidate/night.png",
    errorCode: "MOCKUP_DAY_FAILED_NIGHT_REVIEW_REQUIRED",
  };
  expect(isReviewableMockupCandidate(reviewJob, "14", "57")).toBe(true);
  expect(savedMockupImageUrl(reviewJob, "14", true)).toBeNull();
  expect(isReviewableMockupCandidate(reviewJob, "13", "57")).toBe(false);
  expect(isReviewableMockupCandidate(reviewJob, "14", "58")).toBe(false);
  expect(
    isReviewableMockupCandidate(
      { ...reviewJob, dayUrl: "/candidate/invalid-day.png" },
      "14",
      "57",
    ),
  ).toBe(false);

  const html = renderToStaticMarkup(
    React.createElement(MockupGenerateActions, {
      onGenerate: () => {},
      busy: false,
      hasSavedMockup: true,
      error: mockupGenerationFailureMessage(
        reviewJob.errorCode,
        null,
        reviewJob.status,
      ),
      onAcceptReview: () => {},
      canRestoreArchived: false,
      restoreBusy: false,
      onRestore: () => {},
    }),
  );
  expect(html).not.toContain("Review NIGHT candidate");
  expect(html).not.toContain('href="/candidate/night.png"');
  expect(html).not.toMatch(/DAY is unfinished|needs review|candidate\//i);
  expect(html).not.toContain("Review DAY candidate");
  expect(html).not.toContain("Save reviewed mockup");
  expect(html).not.toContain(
    "Open each available candidate image before saving it.",
  );
});

it("offers an explicit restore action for an archived saved render", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupGenerateActions, {
      onGenerate: () => {},
      busy: false,
      hasSavedMockup: false,
      error: null,
      canRestoreArchived: true,
      restoreBusy: false,
      onRestore: () => {},
    }),
  );

  expect(html).toContain("Restore removed mockup");
  expect(html).toContain('class="');
});

it("renders saved artwork and fabrication sections from project data", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupCompositionPanel, {
      projectId: "11",
      signId: "7",
      photoVersionId: "21",
      signName: "Sign 5",
      busy: false,
      uploadError: null,
      onUpload: async () => null,
      artworks: [
        {
          id: "artwork-1",
          hash: "a".repeat(64),
          contentType: "image/png",
          widthPixels: 320,
          heightPixels: 180,
          createdAt: "2026-10-27T00:00:00.000Z",
          assetUrl: "/api/projects/11/assets/aaaaaaaa",
        },
      ],
    }),
  );

  expect(html).toContain("Fabrication");
  expect(html).toContain('aria-label="LED fabrication"');
  expect(html).toContain('aria-label="Return color"');
  expect(html).toContain('type="color" value="#000000"');
  expect(html).toContain('type="color"');
  expect(html).toContain("320 × 180 px");
  expect(html).toContain('aria-label="Crop artwork"');
  expect(html).toContain('data-icon="crop"');
  expect(html).toContain('aria-label="Remove artwork"');
  expect(html).toContain('data-icon="remove"');
  expect(html).not.toContain("xfinity");
});

it("disables Refine while the current photo has no available refinement action", () => {
  const html = renderToStaticMarkup(<MockupPhotoActionBar />);
  expect(html).toMatch(/<button[^>]*aria-label="Refine"[^>]*disabled/);
  expect(html.match(/disabled/g)).toHaveLength(1);
});

it("renders the thumbnail action row as enabled, non-submitting controls", () => {
  const html = renderToStaticMarkup(
    <MockupPhotoActionBar proposalExists onRefine={vi.fn()} />,
  );

  expect(html).toContain('role="group" aria-label="Mockup actions"');
  for (const label of [
    "Download",
    "Share",
    "Edit Proposal",
    "Show Editor",
    "Refine",
    "New Mockup",
    "Delete",
  ]) {
    expect(html).toContain(`aria-label="${label}"`);
  }
  expect(html).not.toContain("Close Deal");
  expect(html.match(/<button\b/g) ?? []).toHaveLength(7);
  expect(html.match(/type="button"/g)).toHaveLength(7);
  expect(html).not.toContain("disabled");
  expect(html).toContain('title="Refine · 1 credit"');
});

it("toggles the editor button label from Hide Editor to Show Editor", () => {
  const expanded = renderToStaticMarkup(
    <MockupPhotoActionBar proposalExpanded />,
  );
  const collapsed = renderToStaticMarkup(
    <MockupPhotoActionBar proposalExpanded={false} />,
  );
  expect(expanded).toContain('aria-label="Hide Editor"');
  expect(expanded).toContain('aria-expanded="true"');
  expect(expanded).not.toContain('aria-label="Show Editor"');
  expect(collapsed).toContain('aria-label="Show Editor"');
  expect(collapsed).toContain('aria-expanded="false"');
  expect(collapsed).not.toContain('aria-label="Hide Editor"');
});

describe("image service billing errors", () => {
  it("explains exhausted AI image credits without inviting a blind retry", () => {
    const message = mockupGenerationFailureMessage(
      "MOCKUP_CREDIT_QUOTA_EXCEEDED",
      "trace-credits",
      "FAILED",
    );
    expect(message).toContain("AI image credits are used up");
    expect(message).toContain("Upgrade your plan");
    expect(message).toContain("Your saved image is unchanged");
    expect(message).toContain("Reference ID: trace-credits");
  });
  it("does not claim a provider submission when no candidate attempt was created", () => {
    const message = mockupGenerationFailureMessage(
      "MOCKUP_AI_REVIEW_NO_ELIGIBLE_CANDIDATE",
      "e6ccad3d-e893-4474-8790-df1c4ba7de33",
      "MANUAL_REVIEW",
    );
    expect(message).toContain("No 3D image was available to publish");
    expect(message).toContain(
      "Reference ID: e6ccad3d-e893-4474-8790-df1c4ba7de33",
    );
    expect(message).not.toContain("may have reached the provider");
  });
  it("labels a generated photo-scene candidate as waiting for automated QA", () => {
    const message = mockupGenerationFailureMessage(
      "MOCKUP_PHOTO_SCENE_REVIEW_REQUIRED",
      "e4de814c-812e-4740-b8cc-aa1ab50a8089",
      "MANUAL_REVIEW",
    );
    expect(message).toContain("Image candidates were generated");
    expect(message).toContain("automated quality review");
    expect(message).toContain("saved image is unchanged");
    expect(message).not.toContain("may have reached the provider");
  });
  it("keeps the quota explanation when exhausted fallbacks enter manual review", () => {
    const message = mockupGenerationFailureMessage(
      "MOCKUP_PROVIDER_RATE_LIMITED",
      "trace-quota",
      "MANUAL_REVIEW",
    );
    expect(message).toContain("rate-limiting requests");
    expect(message).toContain("Your saved image is unchanged");
    expect(message).toContain("Reference ID: trace-quota");
    expect(message).not.toContain("may have reached the provider");
  });
  it("explains an actual payment-required failure without inviting a blind retry", () => {
    const message = mockupGenerationFailureMessage(
      "MOCKUP_PROVIDER_PAYMENT_REQUIRED",
      "trace-safe",
      "FAILED",
    );
    expect(message).toContain("billing attention");
    expect(message).toContain("Your saved image is unchanged");
    expect(message).toContain("Reference ID: trace-safe");
    expect(message).not.toMatch(/try again|rate.limit/i);
  });
});

describe("keep first pair and cancel further attempts", () => {
  const preview = {
    candidateId: "a".repeat(32),
    dayUrl: "/first/day",
    nightUrl: "/first/night",
  };
  const loaded = { candidateId: preview.candidateId, day: true, night: true };
  it("requires the requested pair to have actually loaded, with the matching candidate", () => {
    expect(canCancelMockupGeneration("9", preview, true, loaded)).toBe(true);
    expect(
      canCancelMockupGeneration("9", preview, true, {
        ...loaded,
        night: false,
      }),
    ).toBe(false);
    expect(
      canCancelMockupGeneration(
        "9",
        { ...preview, nightUrl: null },
        true,
        loaded,
      ),
    ).toBe(false);
    expect(
      canCancelMockupGeneration(
        "9",
        { ...preview, dayUrl: null },
        true,
        loaded,
      ),
    ).toBe(false);
    expect(
      canCancelMockupGeneration("9", preview, true, {
        ...loaded,
        candidateId: "b".repeat(32),
      }),
    ).toBe(false);
    expect(canCancelMockupGeneration(null, preview, true, loaded)).toBe(false);
    expect(
      canCancelMockupGeneration("9", preview, false, {
        ...loaded,
        night: false,
      }),
    ).toBe(true);
  });
  it("offers cancellation only after loading, uses a real button and disables duplicate clicks while stopping", () => {
    const onCancel = vi.fn();
    const hidden = renderToStaticMarkup(
      <MockupGenerationProgress
        hasPreview
        canCancel={false}
        stopping={false}
        onCancel={onCancel}
      />,
    );
    expect(hidden).not.toContain("<button");
    const node = MockupGenerationProgress({
      hasPreview: true,
      canCancel: true,
      stopping: false,
      onCancel,
    });
    const message = node.props.children;
    const button = React.Children.toArray(message.props.children).find(
      (child) => React.isValidElement(child) && child.type === "button",
    ) as React.ReactElement<{ onClick(): void }>;
    button.props.onClick();
    expect(onCancel).toHaveBeenCalledOnce();
    const stopping = renderToStaticMarkup(
      <MockupGenerationProgress
        hasPreview
        canCancel
        stopping
        onCancel={onCancel}
      />,
    );
    expect(stopping).toContain("disabled");
    expect(stopping).toContain("Finishing review…");
    expect(stopping).toContain("Stopping…");
  });
  it("shows a NIGHT-first preview immediately without waiting for DAY or review", () => {
    expect(
      mockupCanvasPreview(null, null, { ...preview, dayUrl: null }),
    ).toMatchObject({
      previewMode: "NIGHT",
      imageUrl: "/first/night",
    });
  });
});

it("explains cabinet size drift and low panel light without suggesting a wall halo", () => {
  const reason = (code: string) =>
    mockupGenerationFailureMessage(code, null, "FAILED", true);
  expect(reason("MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT")).toContain(
    "cabinet size or position",
  );
  expect(reason("MOCKUP_NIGHT_SIGN_NOT_LIT")).toContain("internal lighting");
  expect(reason("MOCKUP_NIGHT_SIGN_NOT_LIT")).toContain(
    "saved image is unchanged",
  );
});
