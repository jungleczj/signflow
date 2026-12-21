import { expect, it } from "vitest";

import type {
  MockupAsset,
  MockupConcept,
  MockupWorkspace,
  GeneratedMockupGeneration,
} from "../../../../src/lib/projects/mockup-read-model";
import {
  conceptConfigFor,
  DEFAULT_PROPOSAL_EDITOR_DRAFT,
  isProposalSaved,
  patchConceptConfig,
  proposalConceptsFromWorkspace,
  proposalPublishActions,
  proposalPricingTotal,
} from "./proposal-editor-model";

function photo(id: string, assetUrl: string): MockupAsset {
  return {
    id,
    hash: "a".repeat(64),
    contentType: "image/png",
    widthPixels: 1200,
    heightPixels: 800,
    createdAt: "2026-11-30T01:00:00.000Z",
    assetUrl,
  };
}

function concept(
  photoVersionId: string,
  signType: string,
  faceColor: string,
  raceway: boolean,
): MockupConcept {
  return {
    id: `concept-${photoVersionId}`,
    photoVersionId,
    artworkVersionId: "13",
    measurementVersionId: null,
    cleanupVersionId: null,
    artworkHash: "b".repeat(64),
    accuracy: "FIELD_CALIBRATED",
    adjustments: { brightness: 0, shadow: 0, bloom: 0 },
    spec: { signType, faceColor, raceway },
    placement: {
      anchorX: 0.5,
      anchorY: 0.5,
      widthRatio: 0.4,
      widthInches: 60,
      rotationDegrees: 0,
    },
    renderJobs: [],
    decision: null,
    createdAt: "2026-11-30T01:00:00.000Z",
  };
}

function generation(
  photoVersionId: string,
  dayUrl: string | null,
  nightUrl: string | null = null,
  faceColor?: string | null,
): GeneratedMockupGeneration {
  return {
    photoVersionId,
    activeCleanupVersionId: null,
    latestJobId: "88",
    latestStatus: "SUCCEEDED",
    latestCreatedAt: "2026-11-30T01:00:00.000Z",
    currentJobId: "88",
    currentCleanupVersionId: null,
    currentAt: "2026-11-30T01:00:00.000Z",
    faceColor,
    dayAsset: dayUrl
      ? {
          hash: "c".repeat(64),
          contentType: "image/png",
          widthPixels: 1200,
          heightPixels: 800,
          createdAt: "2026-11-30T01:00:00.000Z",
          assetUrl: dayUrl,
        }
      : null,
    nightAsset: nightUrl
      ? {
          hash: "d".repeat(64),
          contentType: "image/png",
          widthPixels: 1200,
          heightPixels: 800,
          createdAt: "2026-11-30T01:00:00.000Z",
          assetUrl: nightUrl,
        }
      : null,
  };
}

function workspaceWithSigns(signs: MockupWorkspace["signs"]): MockupWorkspace {
  return {
    projectId: "42",
    organizationId: "7",
    signs,
    surveyPhotoCounts: null,
    imageCleanup: null,
  };
}

it("returns no concepts for a missing or empty workspace", () => {
  expect(proposalConceptsFromWorkspace(null)).toEqual([]);
  expect(proposalConceptsFromWorkspace(workspaceWithSigns([]))).toEqual([]);
  expect(
    proposalConceptsFromWorkspace(
      workspaceWithSigns([
        {
          id: "8",
          name: "Main storefront",
          photos: [photo("72", "/photos/72")],
          measurements: [],
          artworks: [],
          cleanups: [],
          concepts: [],
        },
      ]),
    ),
  ).toEqual([]);
});

it("restores left concept cards from saved review images while keeping accepted data unchanged", () => {
  const accepted = generation("72", "/day");
  const pending = {
    ...generation("72", null),
    currentJobId: null,
    latestStatus: "MANUAL_REVIEW" as const,
    available: {
      jobId: "111",
      status: "MANUAL_REVIEW" as const,
      cleanupVersionId: null,
      createdAt: "2026-12-14T04:01:00Z",
      faceColor: null,
      dayAsset: accepted.dayAsset!,
      nightAsset: null,
    },
  };
  const workspace = workspaceWithSigns([
    {
      id: "8",
      name: "Main",
      photos: [photo("72", "/before")],
      measurements: [],
      artworks: [],
      cleanups: [],
      concepts: [],
      generatedMockups: [pending],
    },
  ]);
  const cards = proposalConceptsFromWorkspace(workspace);
  expect(cards).toHaveLength(1);
  expect(cards[0]).toMatchObject({
    generationId: "111",
    dayUrl: "/day",
    beforeUrl: "/before",
  });
  expect(
    conceptConfigFor(DEFAULT_PROPOSAL_EDITOR_DRAFT, cards[0]!.id).specs,
  ).toHaveProperty("crossSection");
  expect(pending.currentJobId).toBeNull();
  expect(pending.dayAsset).toBeNull();
});

it("builds one concept per generated mockup using its sign and photo", () => {
  const concepts = proposalConceptsFromWorkspace(
    workspaceWithSigns([
      {
        id: "8",
        name: "Main storefront",
        photos: [photo("72", "/photos/72"), photo("73", "/photos/73")],
        measurements: [],
        artworks: [],
        cleanups: [],
        concepts: [
          concept("72", "Channel Letters", "#123456", true),
          concept("73", "Dimensional Letters", "#654321", false),
        ],
        generatedMockups: [
          generation("72", "/days/72", "/nights/72"),
          generation("73", "/days/73"),
          generation("75", null),
        ],
      },
      {
        id: "9",
        name: "Side entrance",
        photos: [photo("74", "/photos/74")],
        measurements: [],
        artworks: [],
        cleanups: [],
        concepts: [concept("74", "Channel Shape (Beta)", "#abcdef", false)],
        generatedMockups: [generation("74", "/days/74")],
      },
    ]),
  );

  expect(concepts).toMatchObject([
    {
      id: "8:72",
      label: "Concept A",
      signName: "Main storefront",
      signType: "Channel Letters",
      beforeUrl: "/photos/72",
      dayUrl: "/days/72",
      nightUrl: "/nights/72",
      faceColor: "#123456",
      raceway: true,
    },
    {
      id: "8:73",
      label: "Concept B",
      signName: "Main storefront",
      signType: "Dimensional Letters",
      beforeUrl: "/photos/73",
      dayUrl: "/days/73",
      nightUrl: null,
      faceColor: "#654321",
      raceway: false,
    },
    {
      id: "9:74",
      label: "Concept C",
      signName: "Side entrance",
      signType: "Channel Shape (Beta)",
      beforeUrl: "/photos/74",
      dayUrl: "/days/74",
      nightUrl: null,
      faceColor: "#abcdef",
      raceway: false,
    },
  ]);
});

it("uses currentJobId for generationId even when a newer latestJobId exists", () => {
  const gen = generation("72", "/days/72", "/nights/72");
  const concepts = proposalConceptsFromWorkspace(
    workspaceWithSigns([
      {
        id: "8",
        name: "Main storefront",
        photos: [photo("72", "/photos/72")],
        measurements: [],
        artworks: [],
        cleanups: [],
        concepts: [concept("72", "Channel Letters", "#123456", true)],
        generatedMockups: [
          {
            ...gen,
            latestJobId: "90",
            latestStatus: "MANUAL_REVIEW",
            currentJobId: "88",
          },
        ],
      },
    ]),
  );

  expect(concepts).toHaveLength(1);
  expect(concepts[0].generationId).toBe("88");
});

it("derives dimensions from a calibrated legacy measurement without a coreMeasurement flag", () => {
  const concepts = proposalConceptsFromWorkspace(
    workspaceWithSigns([
      {
        id: "8",
        name: "Main storefront",
        photos: [photo("72", "/photos/72")],
        measurements: [
          {
            id: "1",
            photoVersionId: "72",
            accuracy: "FIELD_CALIBRATED",
            pixelsPerInch: 60,
            realLengthInches: 10,
            verificationErrorPercent: null,
            dimensionKind: null,
            coreMeasurement: false,
            createdAt: "2026-11-30T01:00:00.000Z",
          },
        ],
        artworks: [
          {
            ...photo("13", "/artwork/13"),
            photoVersionId: "72",
            widthPixels: 1200,
            heightPixels: 400,
          },
        ],
        cleanups: [],
        concepts: [
          {
            ...concept("72", "Channel Letters", "#123456", true),
            artworkVersionId: "13",
          },
        ],
        generatedMockups: [generation("72", "/days/72")],
      },
    ]),
  );

  expect(concepts).toHaveLength(1);
  expect(concepts[0].widthInches).toBeGreaterThan(0);
  expect(concepts[0].heightInches).toBeGreaterThan(0);
});

it("falls back to channel letters when a generated photo has no saved concept", () => {
  const concepts = proposalConceptsFromWorkspace(
    workspaceWithSigns([
      {
        id: "8",
        name: "Main storefront",
        photos: [photo("72", "/photos/72")],
        measurements: [],
        artworks: [],
        cleanups: [],
        concepts: [],
        generatedMockups: [generation("72", "/days/72")],
      },
    ]),
  );

  expect(concepts).toHaveLength(1);
  expect(concepts[0]).toMatchObject({
    id: "8:72",
    signType: "Channel Letters",
    faceColor: "—",
    raceway: false,
  });
});

it("sums pricing fields and ignores non-numeric values", () => {
  expect(proposalPricingTotal(DEFAULT_PROPOSAL_EDITOR_DRAFT.pricing)).toBe(0);
  expect(
    proposalPricingTotal({
      materials: "1200.50",
      labor: "300",
      installation: "25.25",
      addOns: "not a number",
      include: true,
    }),
  ).toBe(1525.75);
});

it("keeps per-concept configuration independent", () => {
  const first = patchConceptConfig(DEFAULT_PROPOSAL_EDITOR_DRAFT, "8:72", {
    mapLabel: "Front map",
    specs: { colors: false },
  });
  const second = patchConceptConfig(first, "8:73", {
    images: { before: false, day: true, night: false },
  });

  expect(conceptConfigFor(second, "8:72")).toMatchObject({
    mapLabel: "Front map",
    specs: { colors: false, measurement: false },
  });
  expect(conceptConfigFor(second, "8:72").images.before).toBe(true);
  expect(conceptConfigFor(second, "8:73")).toMatchObject({
    images: { before: false, day: true, night: false },
  });
  expect(conceptConfigFor(second, undefined).mapLabel).toBe(
    "No linked map label",
  );
});

it("uses the persisted generation face colour over the empty spec value", () => {
  const [conceptWithFallback] = proposalConceptsFromWorkspace(
    workspaceWithSigns([
      {
        id: "8",
        name: "Main storefront",
        photos: [photo("72", "/photos/72")],
        measurements: [],
        artworks: [],
        cleanups: [],
        concepts: [concept("72", "Channel Letters", "#123456", false)],
        generatedMockups: [generation("72", "/days/72")],
      },
    ]),
  );
  expect(conceptWithFallback.faceColor).toBe("#123456");

  const [conceptWithPersisted] = proposalConceptsFromWorkspace(
    workspaceWithSigns([
      {
        id: "8",
        name: "Main storefront",
        photos: [photo("72", "/photos/72")],
        measurements: [],
        artworks: [],
        cleanups: [],
        concepts: [concept("72", "Channel Letters", "#123456", false)],
        generatedMockups: [generation("72", "/days/72", null, "#C33CAA")],
      },
    ]),
  );
  expect(conceptWithPersisted.faceColor).toBe("#C33CAA");
});

it("shows per-element sizes and prices for new drafts and preserves each concept's opt-out", () => {
  const draft = patchConceptConfig(DEFAULT_PROPOSAL_EDITOR_DRAFT, "8:72", {
    specs: { perElementDimensions: false },
  });
  expect(draft.pricing.include).toBe(true);
  expect(conceptConfigFor(draft, "8:72").specs.perElementDimensions).toBe(false);
  expect(conceptConfigFor(draft, "8:73").specs.perElementDimensions).toBe(true);
});

it("derives publish steps only for milestones where they are legal", () => {
  expect(proposalPublishActions("details_complete")).toEqual([
    "SAVE_SURVEY",
    "SELECT_CONCEPT",
    "PUBLISH_PROPOSAL",
  ]);
  expect(proposalPublishActions("codes_ready")).toEqual([
    "SAVE_SURVEY",
    "SELECT_CONCEPT",
    "PUBLISH_PROPOSAL",
  ]);
  expect(proposalPublishActions("survey_complete")).toEqual([
    "SELECT_CONCEPT",
    "PUBLISH_PROPOSAL",
  ]);
  expect(proposalPublishActions("concept_selected")).toEqual([
    "PUBLISH_PROPOSAL",
  ]);
});

it("never replays publish steps from a published or unknown milestone", () => {
  for (const milestone of [
    "proposal_published",
    "pricing_frozen",
    "agreement_executed",
    "handoff_released",
    "",
    "something_new",
  ]) {
    expect(proposalPublishActions(milestone)).toEqual([]);
  }
});

it("only treats published-or-later milestones as signable", () => {
  for (const milestone of [
    "details_complete",
    "codes_ready",
    "survey_complete",
    "concept_selected",
    "",
    "something_new",
  ]) {
    expect(isProposalSaved(milestone)).toBe(false);
  }
  for (const milestone of [
    "proposal_published",
    "pricing_frozen",
    "agreement_executed",
    "handoff_released",
  ]) {
    expect(isProposalSaved(milestone)).toBe(true);
  }
});
