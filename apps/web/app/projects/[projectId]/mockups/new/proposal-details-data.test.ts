import { expect, it } from "vitest";
import { PRICING_DEFAULT_VALUES } from "../../../../settings/pricing-settings";
import { loadPersistedBudget } from "./proposal-budget-persistence";
import { calculateSavedProposalBudget } from "./proposal-price-client";
import {
  proposalDetailsForMockup,
  withArtworkPreviews,
} from "./proposal-details-data";
import type { MockupGenerationJob } from "../../../../../src/lib/projects/mockup-generation-client";

const photo = {
  id: "2",
  hash: "a".repeat(64),
  contentType: "image/png",
  widthPixels: 1000,
  heightPixels: 500,
  createdAt: "2026-11-22T01:00:00Z",
  assetUrl: "/photo",
};
const measurement = {
  id: "3",
  photoVersionId: "2",
  accuracy: "FIELD_CALIBRATED" as const,
  pixelsPerInch: 5,
  realLengthInches: 100,
  verificationErrorPercent: 0,
  dimensionKind: "WIDTH" as const,
  coreMeasurement: true,
  createdAt: photo.createdAt,
};

const baseSpec = {
  signType: "Channel Letters",
  material: "Acrylic",
  lighting: "Halo",
  mounting: "Raceway Mount",
  face: { color: { source: "CUSTOM", srgb: "#112233" } },
  return: { enabled: true, color: { source: "CUSTOM", srgb: "#334455" } },
  led: { color: { source: "CUSTOM", srgb: "#ffffff" } },
  backer: { enabled: false },
};

it("reads frozen card specifications and dimensions by ID after append or calibration changes", () => {
  const generation = {
    id: "9",
    status: "SUCCEEDED",
    cleanupVersionId: null,
    dayUrl: "/day",
    nightUrl: null,
    errorCode: null,
    artworkVersionId: "8",
    spec: baseSpec,
    placement: {
      centerX: 0.5,
      centerY: 0.5,
      widthRatio: 0.9,
      heightRatio: 0.8,
      rotationDegrees: 0,
    },
    cardTextLines: [{ id: "line-one", text: "CAFE" }],
    cardElements: [
      {
        kind: "text",
        id: "line-one",
        artworkVersionId: "8",
        spec: baseSpec,
        confirmedDimensions: {
          widthInches: 36,
          heightInches: 12,
          accuracy: "FIELD_CALIBRATED",
        },
      },
      {
        kind: "artwork",
        id: "12",
        artworkVersionId: "12",
        spec: {
          ...baseSpec,
          signType: "Dimensional Letters",
          material: "Aluminum",
          lighting: "Non-illuminated",
          mounting: "Flush Mount",
        },
        confirmedDimensions: {
          widthInches: 20,
          heightInches: 8,
          accuracy: "CALIBRATION_REVIEW_REQUIRED",
        },
      },
      {
        kind: "artwork",
        id: "13",
        artworkVersionId: "13",
        confirmedDimensions: {
          widthInches: null,
          heightInches: null,
          accuracy: "VISUAL_ONLY",
        },
      },
    ],
  } as unknown as MockupGenerationJob;
  const assets = ["8", "12", "13"].map((id) => ({
    ...photo,
    id,
    photoVersionId: photo.id,
  }));
  const details = proposalDetailsForMockup({
    signName: "Three cards",
    photo,
    measurement: { ...measurement, pixelsPerInch: 99 },
    artwork: assets[0]!,
    artworks: assets,
    generation,
  });
  expect(details.elements).toMatchObject([
    {
      id: "text:line-one",
      widthInches: 36,
      heightInches: 12,
      accuracy: "FIELD_CALIBRATED",
      faceMaterial: "Acrylic",
      illumination: "Halo",
      mounting: "Raceway Mount",
    },
    {
      id: "artwork:12",
      widthInches: 20,
      heightInches: 8,
      accuracy: "CALIBRATION_REVIEW_REQUIRED",
      faceMaterial: "Aluminum",
      illumination: "Non-illuminated",
      mounting: "Flush Mount",
    },
    {
      id: "artwork:13",
      widthInches: null,
      heightInches: null,
      accuracy: "VISUAL_ONLY",
      dimensionsFrozen: true,
    },
  ]);
  expect(details.elements?.[0]?.colors?.face).toBe("#112233");
  expect(details.elements?.[0]?.artworkUrl).toBeNull();
  expect(details.elements?.[0]?.textLabel).toBe("CAFE");
});
it("keeps the saved rows intact and assigns estimates to each new asset by ID only when calibrated", () => {
  const saved = proposalDetailsForMockup({
    signName: "Store",
    photo,
    measurement,
    artwork: photo,
    generation: null,
  });
  const drafts = ["8", "9"].map((id) => ({
    ...photo,
    id,
    photoVersionId: photo.id,
  }));
  const estimates = new Map([
    ["9", { widthInches: 10, heightInches: 4, areaSquareInches: 40 }],
  ]);
  const display = withArtworkPreviews(saved, drafts, estimates, true, "10");
  expect(display.elements).toMatchObject([
    { id: photo.id },
    { id: "artwork:8", label: "Artwork 2", widthInches: null },
    { id: "artwork:9", label: "Artwork 3", widthInches: 10, heightInches: 4 },
  ]);
  expect(saved.elements).toHaveLength(1);
  expect(withArtworkPreviews(saved, [], estimates, true, "10")).toBe(saved);
  expect(
    withArtworkPreviews(display, drafts, estimates, true, "10").elements,
  ).toEqual(display.elements);
  const uncalibrated = withArtworkPreviews(
    { ...saved, hasReferenceScale: false },
    drafts,
    estimates,
    false,
    "10",
  );
  expect(uncalibrated.elements).toMatchObject([
    { id: "artwork:8", widthInches: null, heightInches: null },
    { id: "artwork:9", widthInches: null, heightInches: null },
  ]);
});

it("uses original-photo pixels and calibration, never resized generation output pixels", () => {
  const details = proposalDetailsForMockup({
    signName: "Real Sign",
    photo,
    measurement,
    artwork: {
      ...photo,
      id: "8",
      widthPixels: 200,
      heightPixels: 100,
      assetUrl: "/artwork",
    },
    generation: {
      id: "9",
      status: "SUCCEEDED",
      cleanupVersionId: null,
      dayUrl: "/day",
      nightUrl: null,
      errorCode: null,
      placement: {
        centerX: 0.5,
        centerY: 0.5,
        widthRatio: 0.3,
        heightRatio: 0.2,
        rotationDegrees: 0,
      },
    },
  });
  expect(details.widthInches).toBe(60);
  expect(details.heightInches).toBe(20);
  expect(details.accuracy).toBe("FIELD_CALIBRATED");
  expect(details.artworkUrl).toBe("/artwork");
  expect(details.generationSeconds).toBeNull();
  expect(details.iteration).toBeNull();
});
it("uses same-photo Width and Height Survey scales independently for every placed element", () => {
  const heightMeasurement = {
    ...measurement,
    id: "4",
    pixelsPerInch: 10,
    dimensionKind: "HEIGHT" as const,
    accuracy: "CALIBRATION_REVIEW_REQUIRED" as const,
  };
  const details = proposalDetailsForMockup({
    signName: "Two-axis reference",
    photo,
    measurement,
    measurements: [measurement, heightMeasurement],
    artwork: {
      ...photo,
      id: "8",
      widthPixels: 200,
      heightPixels: 100,
      assetUrl: "/artwork",
    },
    generation: {
      id: "9",
      status: "SUCCEEDED",
      cleanupVersionId: null,
      dayUrl: "/day",
      nightUrl: null,
      errorCode: null,
      placement: {
        centerX: 0.5,
        centerY: 0.5,
        widthRatio: 0.3,
        heightRatio: 0.2,
        rotationDegrees: 0,
      },
    },
  });
  expect(details.elements?.[0]).toMatchObject({
    widthInches: 60,
    heightInches: 10,
  });
  expect(details.accuracy).toBe("CALIBRATION_REVIEW_REQUIRED");
});
it("keeps missing measurement visual only and never shows a review candidate as saved", () => {
  const details = proposalDetailsForMockup({
    signName: "No survey",
    photo,
    measurement: null,
    artwork: null,
    generation: {
      id: "9",
      status: "MANUAL_REVIEW",
      cleanupVersionId: null,
      dayUrl: "/candidate",
      nightUrl: null,
      errorCode: null,
    },
  });
  expect(details.widthInches).toBeNull();
  expect(details.heightInches).toBeNull();
  expect(details.accuracy).toBe("VISUAL_ONLY");
  expect(details.estimate).toBeNull();
});
it("does not upgrade calibration review or use another photo measurement", () => {
  const reviewed = proposalDetailsForMockup({
    signName: "Review",
    photo,
    measurement: { ...measurement, accuracy: "CALIBRATION_REVIEW_REQUIRED" },
    artwork: null,
    generation: null,
  });
  expect(reviewed.accuracy).toBe("CALIBRATION_REVIEW_REQUIRED");
  const wrong = proposalDetailsForMockup({
    signName: "Different photo",
    photo,
    measurement: { ...measurement, photoVersionId: "99" },
    artwork: null,
    generation: null,
  });
  expect(wrong.accuracy).toBe("VISUAL_ONLY");
});

it("uses the authorized same-origin asset proxy for diagram pixels", () => {
  const details = proposalDetailsForMockup({
    projectId: "42",
    signName: "Proxy",
    photo,
    measurement: null,
    artwork: {
      ...photo,
      assetUrl: "https://example.test/storage/v1/object/sign/path",
    },
    generation: null,
  });
  expect(details.artworkUrl).toBe(
    `/api/projects/42/assets/${photo.hash}?download=1`,
  );
});

it("recovers each text height from its frozen composition pixel bounds", () => {
  const line = {
    id: "line-1",
    text: "test",
    placement: {
      centerX: 0.5,
      centerY: 0.5,
      widthRatio: 0.24,
      rotationDegrees: 0,
    },
    bounds: { x: 0, y: 0, width: 0.8, height: 0.2 },
  };
  const generation = {
    id: "9",
    status: "SUCCEEDED",
    cleanupVersionId: null,
    dayUrl: "/day",
    nightUrl: null,
    errorCode: null,
    cardTextLines: [line],
    spec: {
      backer: { enabled: false },
      composition: {
        widthPixels: 600,
        heightPixels: 300,
        textLines: [line],
        artworkElements: [],
      },
      return: { enabled: true, color: { source: "CUSTOM", srgb: "#000000" } },
    },
  } as unknown as MockupGenerationJob;
  const details = proposalDetailsForMockup({
    signName: "Text",
    photo,
    measurement,
    artwork: null,
    generation,
  });
  expect(details.elements?.[0]?.widthInches).toBe(48);
  expect(details.elements?.[0]?.heightInches).toBe(6);
  expect(details.returnMaterial).toBeNull();
  expect(details.returnDescription).toContain("#000000");
});

it("keeps separate sign sizes and source crops instead of the combined footprint", () => {
  const line = {
    id: "line-1",
    text: "test",
    signType: "Channel Shape (Beta)",
    placement: {
      centerX: 0.5,
      centerY: 0.8,
      widthRatio: 0.24,
      rotationDegrees: 0,
    },
    bounds: { x: 0.1, y: 0.75, width: 0.8, height: 0.2 },
  };
  const element = {
    artworkVersionId: "13",
    sourceHash: "d".repeat(64),
    placement: {
      centerX: 0.5,
      centerY: 0.2,
      widthRatio: 0.3,
      rotationDegrees: 0,
    },
    bounds: { x: 0, y: 0, width: 1, height: 0.1 },
    spec: { signType: "Channel Letters" },
  };
  const generation = {
    id: "9",
    status: "SUCCEEDED",
    cleanupVersionId: null,
    dayUrl: "/day",
    nightUrl: null,
    errorCode: null,
    placement: {
      centerX: 0.5,
      centerY: 0.5,
      widthRatio: 0.3,
      heightRatio: 0.9,
      rotationDegrees: 0,
    },
    spec: {
      signType: "Channel Shape (Beta)",
      backer: { enabled: false },
      composition: {
        artworkHash: photo.hash,
        widthPixels: 600,
        heightPixels: 300,
        textLines: [line],
        artworkElements: [element],
      },
    },
  } as unknown as MockupGenerationJob;
  const details = proposalDetailsForMockup({
    projectId: "42",
    signName: "Two signs",
    photo,
    measurement,
    artwork: photo,
    artworks: [
      {
        ...photo,
        id: "13",
        photoVersionId: photo.id,
        hash: "d".repeat(64),
        widthPixels: 600,
        heightPixels: 60,
        assetUrl: "/separate-artwork",
      },
    ],
    generation,
  });
  expect(details.elements).toHaveLength(2);
  expect(details.elements?.map((e) => [e.widthInches, e.heightInches])).toEqual(
    [
      [48, 6],
      [60, 3],
    ],
  );
  expect(details.elements?.map((e) => e.signType)).toEqual([
    "Channel Shape (Beta)",
    "Channel Letters",
  ]);
  expect(details.elements?.[0]?.artworkCrop).toEqual({
    left: 0.1,
    top: 0.75,
    width: 0.8,
    height: 0.2,
  });
  expect(details.elements?.[0]?.artworkUrl).toBe(
    `/api/projects/42/assets/${"a".repeat(64)}?download=1`,
  );
  expect(details.elements?.[1]?.artworkCrop).toBeUndefined();
  expect(details.elements?.[1]?.artworkUrl).toBe(
    `/api/projects/42/assets/${"d".repeat(64)}?download=1`,
  );
});

it("crops a saved text card to its own frozen bounds when its source is the combined artwork", () => {
  const line = {
    id: "line-1",
    text: "test",
    placement: {
      centerX: 0.5,
      centerY: 0.8,
      widthRatio: 0.24,
      rotationDegrees: 0,
    },
  };
  const combined = {
    ...photo,
    id: "13",
    photoVersionId: photo.id,
    widthPixels: 600,
    heightPixels: 300,
    assetUrl: "/combined-artwork",
  };
  const details = proposalDetailsForMockup({
    signName: "Text and artwork",
    photo,
    measurement,
    artwork: combined,
    artworks: [combined],
    generation: {
      id: "9",
      status: "SUCCEEDED",
      cleanupVersionId: null,
      dayUrl: "/day",
      nightUrl: null,
      errorCode: null,
      artworkVersionId: combined.id,
      cardTextLines: [line],
      cardTextArtworkVersionIds: [combined.id],
      cardTextGeometry: [
        {
          id: line.id,
          bounds: { x: 0.1, y: 0.75, width: 0.8, height: 0.2 },
        },
      ],
      spec: { backer: { enabled: false } },
    } as unknown as MockupGenerationJob,
  });
  expect(details.elements?.[0]).toMatchObject({
    label: "Line 1: test",
    artworkCrop: { left: 0.1, top: 0.75, width: 0.8, height: 0.2 },
    widthInches: 48,
    heightInches: 6,
  });
});

it("does not use a nonmatching artwork as the frozen composition preview", () => {
  const line = {
    id: "line-1",
    text: "test",
    placement: {
      centerX: 0.5,
      centerY: 0.8,
      widthRatio: 0.24,
      rotationDegrees: 0,
    },
    bounds: { x: 0.1, y: 0.75, width: 0.8, height: 0.2 },
  };
  const generation = {
    id: "9",
    status: "SUCCEEDED",
    cleanupVersionId: null,
    dayUrl: "/day",
    nightUrl: null,
    errorCode: null,
    spec: {
      backer: { enabled: false },
      composition: {
        artworkHash: "b".repeat(64),
        widthPixels: 600,
        heightPixels: 300,
        textLines: [line],
        artworkElements: [],
      },
    },
  } as unknown as MockupGenerationJob;
  const details = proposalDetailsForMockup({
    signName: "Mismatched composition source",
    photo,
    measurement,
    artwork: photo,
    generation,
  });

  expect(details.elements?.[0]).toMatchObject({
    artworkUrl: null,
    artworkFallbackUrl: null,
    artworkCrop: undefined,
    textLabel: "test",
    widthInches: 48,
    heightInches: 6,
  });
});

it("recovers inherited text from its unique authorized source after an artwork-only update", () => {
  const line = {
    id: "line-1",
    text: "test",
    signType: "Channel Shape (Beta)",
    placement: {
      centerX: 0.5,
      centerY: 0.8,
      widthRatio: 0.24,
      rotationDegrees: 0,
    },
  };
  const generation = {
    id: "9",
    status: "SUCCEEDED",
    cleanupVersionId: null,
    dayUrl: "/day",
    nightUrl: null,
    errorCode: null,
    artworkVersionId: "8",
    cardTextLines: [line],
    cardTextArtworkVersionIds: ["14"],
    cardTextGeometry: [
      { id: line.id, bounds: { x: 0.1, y: 0.7, width: 0.8, height: 0.2 } },
    ],
    placement: {
      centerX: 0.5,
      centerY: 0.2,
      widthRatio: 0.2,
      heightRatio: 0.1,
      rotationDegrees: 0,
    },
    spec: { signType: "Channel Letters", backer: { enabled: false } },
  } as unknown as MockupGenerationJob;
  const oldSource = {
    ...photo,
    id: "14",
    photoVersionId: photo.id,
    widthPixels: 600,
    heightPixels: 300,
    assetUrl: "/inherited-text",
  };
  const current = {
    ...photo,
    id: "8",
    widthPixels: 200,
    heightPixels: 100,
    assetUrl: "/current-artwork",
  };
  const details = proposalDetailsForMockup({
    signName: "Updated card",
    photo,
    measurement,
    artwork: current,
    artworks: [oldSource, current],
    generation,
  });
  expect(details.elements?.map((e) => [e.widthInches, e.heightInches])).toEqual(
    [
      [48, 6],
      [40, 10],
    ],
  );
  expect(details.elements?.[0]?.artworkUrl).toBe("/inherited-text");
  expect(details.elements?.[0]?.artworkCrop).toBeUndefined();
  expect(details.elements?.[1]?.artworkUrl).toBe("/current-artwork");
});

it("derives a missing artwork axis from the matching source and survey calibration", () => {
  const source = {
    ...photo,
    id: "13",
    photoVersionId: photo.id,
    widthPixels: 200,
    heightPixels: 100,
    assetUrl: "/artwork-13",
  };
  const generation = {
    id: "9",
    status: "SUCCEEDED",
    spec: {
      signType: "Channel Letters",
      backer: { enabled: false },
      composition: {
        textLines: [],
        artworkElements: [
          {
            artworkVersionId: "13",
            placement: { centerX: 0.5, centerY: 0.5, heightRatio: 0.2 },
            spec: { signType: "Channel Letters" },
          },
        ],
      },
    },
  } as unknown as MockupGenerationJob;
  const details = proposalDetailsForMockup({
    signName: "Artwork with reference",
    photo,
    measurement,
    artwork: source,
    artworks: [source],
    generation,
  });
  expect(details.elements?.[0]?.widthInches).toBe(40);
  expect(details.elements?.[0]?.heightInches).toBe(20);
  const uncalibrated = proposalDetailsForMockup({
    signName: "Artwork without reference",
    photo,
    measurement: null,
    artwork: source,
    artworks: [source],
    generation,
  });
  expect(uncalibrated.elements?.[0]?.widthInches).toBeNull();
  expect(uncalibrated.elements?.[0]?.heightInches).toBeNull();
});
it("lists multiple photo artworks separately and only sizes the one with a saved placement", () => {
  const first = {
    ...photo,
    id: "13",
    photoVersionId: photo.id,
    assetUrl: "/artwork-one",
  };
  const second = {
    ...photo,
    id: "14",
    photoVersionId: photo.id,
    assetUrl: "/artwork-two",
  };
  const details = proposalDetailsForMockup({
    signName: "Two artworks",
    photo,
    measurement,
    artwork: null,
    photoArtworks: [first, second],
    generation: {
      id: "9",
      status: "SUCCEEDED",
      cleanupVersionId: null,
      artworkVersionId: "13",
      dayUrl: "/day",
      nightUrl: null,
      errorCode: null,
      placement: {
        centerX: 0.5,
        centerY: 0.5,
        widthRatio: 0.3,
        rotationDegrees: 0,
      },
    },
  });
  expect(
    details.elements?.map((element) => [
      element.label,
      element.widthInches,
      element.heightInches,
    ]),
  ).toEqual([
    ["Artwork 1", 60, null],
    ["Artwork 2", null, null],
  ]);
});

it("never pairs a text line with an ambiguous or different-photo artwork source", () => {
  const line = {
    id: "old-text",
    text: "test",
    placement: {
      centerX: 0.5,
      centerY: 0.5,
      widthRatio: 0.24,
      rotationDegrees: 0,
    },
  };
  const generation = {
    id: "9",
    status: "SUCCEEDED",
    cleanupVersionId: null,
    dayUrl: "/day",
    nightUrl: null,
    errorCode: null,
    artworkVersionId: "14",
    cardTextLines: [line],
    cardTextArtworkVersionIds: ["14", "15"],
    cardTextGeometry: [
      { id: line.id, bounds: { x: 0, y: 0, width: 1, height: 1 } },
    ],
    spec: { backer: { enabled: false } },
  } as unknown as MockupGenerationJob;
  const source = {
    ...photo,
    id: "14",
    photoVersionId: "unrelated",
    assetUrl: "/wrong-photo",
  };
  for (const ids of [["14", "15"], ["14"]]) {
    const details = proposalDetailsForMockup({
      signName: "Ambiguous",
      photo,
      measurement,
      artwork: source,
      artworks: [source],
      generation: { ...generation, cardTextArtworkVersionIds: ids },
    });
    expect(details.elements).toHaveLength(1);
    expect(details.elements?.[0]?.heightInches).toBeNull();
    expect(details.elements?.[0]?.artworkUrl).toBeNull();
    expect(details.elements?.[0]?.artworkFallbackUrl).toBeNull();
    expect(details.elements?.[0]?.textLabel).toBeNull();
  }
});

it("keeps calibrated frozen input dimensions visible for a candidate without making it saved or priced", () => {
  const candidate: MockupGenerationJob = {
    id: "9",
    status: "MANUAL_REVIEW",
    cleanupVersionId: null,
    dayUrl: "/candidate/day",
    nightUrl: "/candidate/night",
    artworkVersionId: "8",
    placement: {
      centerX: 0.5,
      centerY: 0.35,
      widthRatio: 0.3,
      heightRatio: 0.2,
      rotationDegrees: 0,
    },
    errorCode: "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED",
  };
  const input = {
    signName: "Confirmed size",
    photo,
    measurement,
    artwork: { ...photo, id: "8" },
    generation: candidate,
    savedAt: photo.createdAt,
  };
  const savedOnly = proposalDetailsForMockup(input);
  expect(savedOnly.widthInches).toBeNull();
  const display = proposalDetailsForMockup({
    ...input,
    includeCandidateInputs: true,
  });
  expect(display).toMatchObject({
    widthInches: 60,
    heightInches: 20,
    savedAt: null,
    estimate: null,
    hasReferenceScale: true,
  });
  expect(
    proposalDetailsForMockup({
      ...input,
      includeCandidateInputs: true,
      measurement: null,
    }),
  ).toMatchObject({
    widthInches: null,
    heightInches: null,
    accuracy: "VISUAL_ONLY",
  });
  expect(
    proposalDetailsForMockup({
      ...input,
      includeCandidateInputs: true,
      generation: { ...candidate, errorCode: "MOCKUP_SOURCE_STALE" },
    }).widthInches,
  ).toBeNull();
});

it.each([
  ["FIELD_CALIBRATED", 42, 15],
  ["VISUAL_ONLY", null, null],
] as const)(
  "uses a single frozen %s card in the proposal summary and pricing inputs",
  (accuracy, widthInches, heightInches) => {
    const details = proposalDetailsForMockup({
      signName: "Front",
      photo,
      measurement,
      artwork: { ...photo, id: "8" },
      includeCandidateInputs: true,
      generation: {
        id: "9",
        status: "MANUAL_REVIEW",
        autoRefine: false,
        cleanupVersionId: null,
        dayUrl: "/day",
        nightUrl: null,
        artworkVersionId: "8",
        errorCode: "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED",
        placement: {
          centerX: 0.5,
          centerY: 0.5,
          widthRatio: 0.4,
          heightRatio: 0.2,
          rotationDegrees: 0,
        },
        cardElements: [
          {
            kind: "artwork",
            id: "8",
            artworkVersionId: "8",
            confirmedDimensions: { accuracy, widthInches, heightInches },
          },
        ],
      },
    });
    expect(details).toMatchObject({
      widthInches,
      heightInches,
      accuracy,
      hasReferenceScale: accuracy === "FIELD_CALIBRATED",
      estimate: null,
      savedAt: null,
    });
  },
);

it("suppresses stale numerical fields on visual-only cards even beside a measured artwork", () => {
  const details = proposalDetailsForMockup({
    signName: "Mixed",
    photo,
    measurement,
    artwork: photo,
    generation: {
      id: "9",
      status: "SUCCEEDED",
      cleanupVersionId: null,
      dayUrl: "/day",
      nightUrl: null,
      errorCode: null,
      cardElements: [
        {
          kind: "artwork",
          id: "13",
          artworkVersionId: "13",
          confirmedDimensions: {
            accuracy: "FIELD_CALIBRATED",
            widthInches: 30,
            heightInches: 12,
          },
        },
        {
          kind: "artwork",
          id: "14",
          artworkVersionId: "14",
          confirmedDimensions: {
            accuracy: "VISUAL_ONLY",
            widthInches: 62,
            heightInches: 83,
          },
        },
      ],
    },
  });
  expect(details.elements).toMatchObject([
    { widthInches: 30, heightInches: 12 },
    { widthInches: null, heightInches: null, hasReferenceScale: false },
  ]);
});

function archivedArtwork(id: string, centerX: number, widthRatio: number) {
  return {
    id,
    kind: "artwork",
    artworkVersionId: id,
    spec: baseSpec,
    placement: {
      centerX,
      centerY: 0.3,
      widthRatio,
      heightRatio: 0.1,
      rotationDegrees: 0,
    },
    confirmedDimensions: {
      widthInches: widthRatio * 200,
      heightInches: 10,
      accuracy: "FIELD_CALIBRATED",
    },
  };
}
const left = archivedArtwork("7", 0.3, 0.3);
const right = archivedArtwork("8", 0.6, 0.1);
function archivedDetails(
  cards: unknown[],
  jobPlacement = right.placement,
  pixelsPerInch = 5,
  spec = baseSpec,
) {
  return proposalDetailsForMockup({
    signName: "Two cards",
    photo,
    measurement: { ...measurement, pixelsPerInch },
    artwork: photo,
    includeCandidateInputs: true,
    generation: {
      id: "8",
      status: "MANUAL_REVIEW",
      errorCode: "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED",
      spec,
      artworkVersionId: "8",
      dayUrl: "/day",
      placement: jobPlacement,
      cardElements: cards,
    } as unknown as MockupGenerationJob,
  });
}
it("prices the full frozen raceway after an append, a best-pair selection or a new survey", async () => {
  const batch = { ...right.placement, centerX: 0.4, widthRatio: 0.5 };
  for (const details of [
    archivedDetails([left, right], batch),
    archivedDetails([left, right]),
    archivedDetails([right, left], left.placement, 10),
  ]) {
    expect(details.widthInches).toBeCloseTo(100);
    expect(details.heightInches).toBeCloseTo(10);
    const budget = await calculateSavedProposalBudget(details, async () =>
      Response.json({ values: PRICING_DEFAULT_VALUES, version: 2 }),
    );
    expect(budget.trace.inputs.racewayLengthInches).toBe(100);
    expect(budget.estimate.totalCents).toBe(280000);
  }
});
it("uses the offset visible logo face and preserves separate horizontal and vertical scales", () => {
  const visiblePlacement = {
    ...left.placement,
    centerX: 0.35,
    centerY: 0.45,
    widthRatio: 0.15,
    heightRatio: 0.05,
  };
  const logo = {
    ...left,
    confirmedDimensions: {
      widthInches: 30,
      heightInches: 10,
      accuracy: "CALIBRATION_REVIEW_REQUIRED",
      visiblePlacement,
    },
  };
  const text = {
    ...right,
    kind: "text",
    confirmedDimensions: { ...right.confirmedDimensions, heightInches: 20 },
  };
  const layout = archivedDetails([logo, text]);
  expect(layout.widthInches).toBeCloseTo(75);
  expect(layout.heightInches).toBeCloseTo(45);
  expect(layout.accuracy).toBe("CALIBRATION_REVIEW_REQUIRED");
});
it("keeps individual dimensions without charging for the last card as an unknown overall width", async () => {
  const partial = { ...left, placement: undefined };
  const inconsistent = {
    ...left,
    confirmedDimensions: { ...left.confirmedDimensions, widthInches: 30 },
  };
  const rotated = {
    ...left,
    placement: { ...left.placement, rotationDegrees: 12 },
  };
  const visual = {
    ...left,
    confirmedDimensions: {
      ...left.confirmedDimensions,
      accuracy: "VISUAL_ONLY",
    },
  };
  for (const first of [partial, inconsistent, rotated, visual]) {
    const details = archivedDetails([first, right]);
    expect(details.elements?.[1]?.widthInches).toBe(20);
    expect(details.widthInches).toBeNull();
    await expect(calculateSavedProposalBudget(details)).rejects.toThrow(
      /overall width|complete the sign dimensions/i,
    );
  }
});

it("counts overlap once without inventing a missing vertical scale", () => {
  const overlapping = archivedArtwork("9", 0.4, 0.2);
  const horizontal = {
    ...left,
    placement: { ...left.placement, heightRatio: undefined },
  };
  const layout = archivedDetails([horizontal, overlapping]);
  expect(layout.widthInches).toBeCloseTo(70);
  expect(layout.heightInches).toBeNull();
  expect(layout.elements?.map((item) => item.heightInches)).toEqual([10, 10]);
});

async function preview(details: ReturnType<typeof archivedDetails>) {
  return loadPersistedBudget(
    {
      ...details,
      projectId: "7",
      signId: "1",
      photoId: "2",
      generationId: "8",
    },
    async (url) =>
      Response.json(
        String(url).includes("budget-estimate")
          ? { saved: null }
          : { values: PRICING_DEFAULT_VALUES, version: 2 },
      ),
    "PREVIEW",
  );
}

it.each([true, false])(
  "prices calibrated legacy cards with positions when the second card has an archive (%s)",
  async (hasArchive) => {
    const legacy = { ...left, confirmedDimensions: undefined };
    const partner = hasArchive
      ? right
      : { ...right, confirmedDimensions: undefined };
    const details = archivedDetails([legacy, partner]);
    expect(details.widthInches).toBeCloseTo(100);
    expect(details.heightInches).toBeCloseTo(10);
    expect((await preview(details))?.result.estimate.totalCents).toBe(280000);
  },
);

it.each([true, false])(
  "keeps a flush-mount preview for independently measured cards without a common scale (positions=%s)",
  async (placed) => {
    const spec = { ...baseSpec, mounting: "Flush Mount" };
    const cards = [
      {
        ...left,
        spec,
        confirmedDimensions: {
          ...left.confirmedDimensions,
          widthInches: 30,
          heightInches: 5,
        },
      },
      { ...right, spec },
    ];
    const layout = archivedDetails(
      placed ? cards : cards.map((card) => ({ ...card, placement: undefined })),
      right.placement,
      placed ? 5 : 0,
      spec,
    );
    expect(layout.widthInches).toBeNull();
    expect(layout.heightInches).toBeNull();
    expect(layout.accuracy).toBe("CALIBRATION_REVIEW_REQUIRED");
    const result = await preview(layout);
    expect(result?.result.trace.inputs.racewayLengthInches).toBeNull();
    expect(result?.result.estimate.totalCents).toBeGreaterThan(0);
  },
);

it("does not mistake a last-card placement for the raceway of archived cards missing positions", async () => {
  const cards = [left, right].map((card) => ({ ...card, placement: undefined }));
  const layout = archivedDetails(cards);
  expect(layout.elements?.map((item) => item.widthInches)).toEqual([60, 20]);
  expect(layout.widthInches).toBeNull();
  expect(layout.heightInches).toBeNull();
  expect(layout.accuracy).toBe("CALIBRATION_REVIEW_REQUIRED");
  await expect(preview(layout)).rejects.toThrow(/overall width/);
});

it("measures a width-only legacy job from the same visible face as the next generation", () => {
  const artwork = {
    ...photo,
    id: "8",
    photoVersionId: photo.id,
    widthPixels: 16,
    heightPixels: 16,
  };
  const placement = {
    centerX: 0.2,
    centerY: 0.2,
    widthRatio: 0.10241477753927367,
    rotationDegrees: 0,
  };
  const generation = {
    id: "9",
    status: "MANUAL_REVIEW",
    errorCode: "MOCKUP_REFINEMENT_UNCHANGED",
    cleanupVersionId: null,
    dayUrl: "/day",
    nightUrl: null,
    artworkVersionId: artwork.id,
    placement,
  } as const;
  const input = {
    signName: "Legacy artwork",
    photo: { ...photo, widthPixels: 780, heightPixels: 585 },
    measurement: {
      ...measurement,
      pixelsPerInch: 2.00568519,
      accuracy: "CALIBRATION_REVIEW_REQUIRED" as const,
    },
    generation,
    artwork,
    includeCandidateInputs: true,
    legacyArtworkInk: { left: 1 / 16, top: 0, width: 14 / 16, height: 1 },
  };
  const details = proposalDetailsForMockup(input);
  expect(details.widthInches).toBeCloseTo(34.84997846, 6);
  expect(details.heightInches).toBeCloseTo(39.82854681, 6);
  expect(details.accuracy).toBe("CALIBRATION_REVIEW_REQUIRED");
  expect(details.elements?.[0]).toMatchObject({
    widthInches: details.widthInches,
    heightInches: details.heightInches,
  });
  expect(
    proposalDetailsForMockup({ ...input, legacyArtworkInk: null }),
  ).toMatchObject({
    widthInches: null,
    heightInches: null,
    elements: [{ widthInches: null, heightInches: null }],
  });
  const confirmedDimensions = {
    widthInches: 26,
    heightInches: 31,
    accuracy: "FIELD_CALIBRATED" as const,
  };
  expect(
    proposalDetailsForMockup({
      ...input,
      generation: {
        ...generation,
        cardElements: [
          {
            id: artwork.id,
            kind: "artwork",
            artworkVersionId: artwork.id,
            confirmedDimensions,
          },
        ],
      },
    }),
  ).toMatchObject(confirmedDimensions);
});
