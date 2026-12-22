import { describe, expect, it } from "vitest";
import type { MockupSign } from "../../../src/lib/projects/mockup-read-model";

import {
  activeSurveyPhotos,
  applyOptimisticMapPlacements,
  applySignMetadataIntents,
  currentMeasurementsForPhoto,
  currentConcepts,
  currentFieldCalibratedMeasurement,
  currentPricingReadyConcepts,
  currentSignMockupDisplay,
  currentOverviewMockupCount,
  currentOverviewMockupReviewCount,
  currentMockupSignCoverage,
  currentSurveyOverviewEvidence,
  projectSurveyCardWithCurrentEvidence,
  currentRenderedConceptCount,
  projectOverviewSummary,
  projectSurveyCardState,
  proposalCoverPreview,
  proposalReadyMockupCount,
  recordDraftMapPlacementChanges,
  recordSignMetadataIntent,
  reconcilePersistedSignIds,
  reconcileOptimisticMapPlacements,
  reconcileSignMetadataIntents,
  signsWithProjectEvidence,
} from "./project-overview-model";
import { surveyEvidenceCounts } from "./survey-status-model";

describe("projectOverviewSummary", () => {
  it("recomputes draft eligibility when Cleanup is applied or restored without mutating snapshots", () => {
    const concepts = [
      {
        photoVersionId: "1",
        measurementVersionId: null,
        cleanupVersionId: null,
      },
      {
        photoVersionId: "1",
        measurementVersionId: null,
        cleanupVersionId: "8",
      },
    ];
    const sign = {
      photos: [{ id: "1", cleanupSessionId: "5", activeCleanupVersionId: "8" }],
      measurements: [],
      concepts,
    };
    expect(currentConcepts(sign)).toEqual([concepts[1]]);
    expect(
      currentConcepts({
        ...sign,
        photos: [
          { id: "1", cleanupSessionId: "5", activeCleanupVersionId: null },
        ],
      }),
    ).toEqual([concepts[0]]);
    expect(concepts[1].cleanupVersionId).toBe("8");
  });
  it("derives honest overview labels from persisted artifacts", () => {
    expect(
      projectOverviewSummary({
        signCount: 2,
        surveyorCount: 1,
        surveySaved: true,
        surveyComplete: true,
        surveyPhotoCount: 4,
        selectedConcept: "Channel letters v2",
        renderedConceptCount: 2,
        pricingReadyConceptCount: 1,
        proposalPublished: false,
        agreementExecuted: false,
      }),
    ).toEqual({
      details: "2 active locations",
      survey: "Survey complete",
      mockups: "2 ready",
      proposal: "Ready to build",
    });
  });

  it("never claims missing work is complete", () => {
    expect(
      projectOverviewSummary({
        signCount: 0,
        surveyorCount: 0,
        surveySaved: false,
        surveyPhotoCount: 0,
        selectedConcept: "",
        renderedConceptCount: 0,
        proposalPublished: false,
        agreementExecuted: false,
      }),
    ).toEqual({
      details: "Add the first Sign",
      survey: "Not started",
      mockups: "Complete survey first",
      proposal: "Needs mockup",
    });
  });

  it("shows prerequisites when only project details are complete, even with an assigned surveyor", () => {
    expect(
      projectOverviewSummary({
        signCount: 4,
        surveyorCount: 1,
        surveySaved: false,
        surveyPhotoCount: 0,
        selectedConcept: "",
        renderedConceptCount: 0,
        proposalPublished: false,
        agreementExecuted: false,
      }),
    ).toEqual({
      details: "4 active locations",
      survey: "Ready for survey",
      mockups: "Complete survey first",
      proposal: "Needs mockup",
    });
  });

  it("downgrades a saved Survey and blocks unpublished downstream work when its current evidence is no longer complete", () => {
    expect(
      projectOverviewSummary({
        signCount: 2,
        surveyorCount: 1,
        surveySaved: true,
        surveyComplete: false,
        surveyPhotoCount: 1,
        selectedConcept: "Historical concept",
        renderedConceptCount: 0,
        proposalPublished: false,
        agreementExecuted: false,
      }),
    ).toEqual({
      details: "2 active locations",
      survey: "Survey in progress",
      mockups: "Complete survey first",
      proposal: "Needs mockup",
    });
  });

  it("blocks an unpublished Proposal when the selected concept has no current rendered result", () => {
    expect(
      projectOverviewSummary({
        signCount: 1,
        surveyorCount: 1,
        surveySaved: true,
        surveyComplete: true,
        surveyPhotoCount: 1,
        selectedConcept: "Historical concept",
        renderedConceptCount: 0,
        proposalPublished: false,
        agreementExecuted: false,
      }).proposal,
    ).toBe("Needs mockup");
  });

  it("does not call a visual-only rendered concept ready for Proposal pricing", () => {
    expect(
      projectOverviewSummary({
        signCount: 1,
        surveyorCount: 1,
        surveySaved: true,
        surveyComplete: true,
        surveyPhotoCount: 1,
        selectedConcept: "Visual option",
        renderedConceptCount: 1,
        pricingReadyConceptCount: 0,
        proposalPublished: false,
        agreementExecuted: false,
      }).proposal,
    ).toBe("Needs mockup");
  });

  it("keeps draft Proposal progress blocked when a second sign has no current image", () => {
    const summary = projectOverviewSummary({
      signCount: 2,
      surveyorCount: 1,
      surveySaved: true,
      surveyComplete: true,
      surveyPhotoCount: 2,
      selectedConcept: "First sign only",
      renderedConceptCount: 1,
      pricingReadyConceptCount: 1,
      mockupSignCoverage: { readySignCount: 1, signCount: 2, complete: false },
      proposalPublished: false,
      agreementExecuted: false,
    });
    expect(summary.proposal).toBe("Needs mockup");
  });

  it("keeps already-published Proposal status immutable when live Survey evidence is invalidated", () => {
    expect(
      projectOverviewSummary({
        signCount: 1,
        surveyorCount: 1,
        surveySaved: true,
        surveyComplete: false,
        surveyPhotoCount: 0,
        selectedConcept: "Historical concept",
        renderedConceptCount: 0,
        proposalPublished: true,
        agreementExecuted: false,
      }).proposal,
    ).toBe("Awaiting signatures");
  });
});

describe("currentRenderedConceptCount", () => {
  it("hides historical Mockup actions after their photo or measurement is replaced", () => {
    const sign = {
      photos: [{ id: "current-photo" }],
      measurements: [
        { id: "current-measurement", photoVersionId: "current-photo" },
      ],
      concepts: [
        {
          id: "old-photo",
          photoVersionId: "removed-photo",
          measurementVersionId: null,
        },
        {
          id: "old-measurement",
          photoVersionId: "current-photo",
          measurementVersionId: "removed-measurement",
        },
        {
          id: "current",
          photoVersionId: "current-photo",
          measurementVersionId: "current-measurement",
        },
      ],
    };
    expect(currentConcepts(sign).map((concept) => concept.id)).toEqual([
      "current",
    ]);
  });

  it("uses the current Survey measurement instead of a legacy Mockup projection for unpublished actions", () => {
    const sign = {
      photos: [{ id: "photo-10" }],
      measurements: [{ id: "legacy-5", photoVersionId: "photo-10" }],
      concepts: [
        {
          id: "concept-7",
          photoVersionId: "photo-10",
          measurementVersionId: "legacy-5",
          accuracy: "FIELD_CALIBRATED" as const,
          decision: "ACCEPTED" as const,
          renderJobs: [{ status: "SUCCEEDED", assets: [{ id: "render-8" }] }],
        },
      ],
    };
    expect(
      currentPricingReadyConcepts(sign).map((concept) => concept.id),
    ).toEqual(["concept-7"]);
    const changedSurvey = {
      photos: [
        {
          photo: { id: "photo-10" },
          measurements: [{ id: "survey-event-9", photoVersionId: "photo-10" }],
        },
      ],
    };
    expect(currentConcepts(sign, changedSurvey)).toEqual([]);
    expect(currentPricingReadyConcepts(sign, changedSurvey)).toEqual([]);
    expect(currentRenderedConceptCount([sign], changedSurvey)).toBe(0);
    expect(
      currentPricingReadyConcepts(sign, {
        photos: [{ photo: { id: "photo-10" }, measurements: [] }],
      }),
    ).toEqual([]);
    expect(
      currentPricingReadyConcepts(sign, {
        photos: [
          {
            photo: { id: "photo-10" },
            measurements: [{ id: "legacy-5", photoVersionId: "photo-10" }],
          },
        ],
      }),
    ).toEqual([]);
  });

  it("cannot create a firm Mockup from a legacy calibration superseded by Survey evidence", () => {
    const sign = {
      photos: [{ id: "photo-10" }],
      measurements: [
        {
          id: "legacy-5",
          photoVersionId: "photo-10",
          accuracy: "FIELD_CALIBRATED" as const,
        },
      ],
      concepts: [],
    };
    expect(currentFieldCalibratedMeasurement(sign, "photo-10")?.id).toBe(
      "legacy-5",
    );
    expect(
      currentFieldCalibratedMeasurement(sign, "photo-10", {
        photos: [
          {
            photo: { id: "photo-10" },
            measurements: [
              { id: "survey-event-9", photoVersionId: "photo-10" },
            ],
          },
        ],
      }),
    ).toBeNull();
    expect(
      currentFieldCalibratedMeasurement(sign, "photo-10", {
        photos: [{ photo: { id: "photo-10" }, measurements: [] }],
      }),
    ).toBeNull();
    expect(
      currentFieldCalibratedMeasurement(sign, "photo-10", {
        photos: [
          {
            photo: { id: "photo-10" },
            measurements: [{ id: "legacy-5", photoVersionId: "photo-10" }],
          },
        ],
      }),
    ).toBeNull();
  });

  it("counts only rendered concepts based on a current photo and a still-active measurement", () => {
    const asset = (id: string) => ({ id });
    const renderJobs = [{ status: "SUCCEEDED", assets: [asset("render")] }];
    const signs = [
      {
        photos: [asset("current")],
        measurements: [
          {
            id: "active-measurement",
            photoVersionId: "current",
            accuracy: "FIELD_CALIBRATED",
          },
        ],
        concepts: [
          {
            photoVersionId: "current",
            measurementVersionId: "active-measurement",
            renderJobs,
          },
          {
            photoVersionId: "old",
            measurementVersionId: "old-measurement",
            renderJobs,
          },
          {
            photoVersionId: "current",
            measurementVersionId: "removed-measurement",
            renderJobs,
          },
        ],
      },
    ];
    expect(currentRenderedConceptCount(signs)).toBe(1);
    expect(
      currentRenderedConceptCount([
        {
          ...signs[0],
          photos: [asset("new-processing-version")],
          measurements: [],
        },
      ]),
    ).toBe(0);
  });
});

describe("currentSignMockupDisplay", () => {
  const dayAsset = {
    hash: "day-hash",
    contentType: "image/png",
    widthPixels: 1200,
    heightPixels: 800,
    createdAt: "2026-11-01T09:00:00.000Z",
    assetUrl: "/assets/day-hash",
  };
  const nightAsset = {
    hash: "night-hash",
    contentType: "image/png",
    widthPixels: 1200,
    heightPixels: 800,
    createdAt: "2026-11-01T09:00:00.000Z",
    assetUrl: "/assets/night-hash",
  };
  const generated = (overrides: Record<string, unknown> = {}) => ({
    photoVersionId: "photo-1",
    activeCleanupVersionId: "cleanup-1",
    latestJobId: "job-1",
    latestStatus: "SUCCEEDED" as const,
    latestCreatedAt: "2026-11-01T09:00:00.000Z",
    currentJobId: "job-1",
    currentCleanupVersionId: "cleanup-1",
    currentAt: "2026-11-01T09:01:00.000Z",
    dayAsset,
    nightAsset,
    ...overrides,
  });

  it("drops generated and legacy outputs when Survey assigns the photo to a different Sign", () => {
    const measurement = {
      id: "line-1",
      photoVersionId: "photo-1",
      accuracy: "FIELD_CALIBRATED",
    };
    const sign = {
      id: "sign-1",
      photos: [{ id: "photo-1", activeCleanupVersionId: "cleanup-1" }],
      measurements: [measurement],
      concepts: [{
        photoVersionId: "photo-1",
        measurementVersionId: measurement.id,
        accuracy: measurement.accuracy,
        decision: "ACCEPTED",
        renderJobs: [{ status: "SUCCEEDED", assets: [dayAsset] }],
      }],
      generatedMockups: [generated({
        latestStatus: "MANUAL_REVIEW",
        available: {
          jobId: "job-1",
          status: "MANUAL_REVIEW",
          cleanupVersionId: "cleanup-1",
          createdAt: dayAsset.createdAt,
          faceColor: null,
          dayAsset,
          nightAsset,
        },
      })],
    };
    const evidence = (assignedSignId: string) => ({
      photos: [{ assignedSignId, photo: { id: "photo-1" } }],
    });
    const before = evidence(sign.id);
    expect(currentOverviewMockupReviewCount([sign], before)).toBe(1);
    expect(currentPricingReadyConcepts(sign, before)).toHaveLength(1);
    const moved = evidence("sign-2");
    expect(currentSignMockupDisplay(sign, moved)).toMatchObject({
      count: 0,
      previewAsset: null,
      latestStatus: null,
    });
    expect(currentOverviewMockupReviewCount([sign], moved)).toBe(0);
    expect(currentPricingReadyConcepts(sign, moved)).toHaveLength(0);
    expect(currentFieldCalibratedMeasurement(sign, "photo-1", moved)).toBeNull();
    expect(currentMockupSignCoverage([sign], [sign], moved).complete).toBe(false);
  });

  it("counts the saved visible review image without claiming that its QA passed", () => {
    const record = generated({
      currentJobId: null,
      currentAt: null,
      dayAsset: null,
      nightAsset: null,
      latestStatus: "MANUAL_REVIEW",
      available: {
        jobId: "111",
        status: "MANUAL_REVIEW",
        cleanupVersionId: "cleanup-1",
        createdAt: "2026-12-14T04:00:00Z",
        faceColor: null,
        dayAsset,
        nightAsset,
      },
    });
    const sign = {
      photos: [{ id: "photo-1", activeCleanupVersionId: "cleanup-1" }],
      measurements: [],
      concepts: [],
      generatedMockups: [record],
    };
    expect(currentSignMockupDisplay(sign)).toMatchObject({
      count: 1,
      previewAsset: { assetUrl: dayAsset.assetUrl },
      previewNeedsReview: true,
      latestStatus: "MANUAL_REVIEW",
      hasNightView: true,
    });
    expect(currentPricingReadyConcepts(sign)).toHaveLength(0);
  });

  it("counts one saved Day/Night pair and prefers its day image over the old concept", () => {
    const sign = {
      photos: [
        {
          id: "photo-1",
          cleanupSessionId: "session-1",
          activeCleanupVersionId: "cleanup-1",
        },
      ],
      measurements: [],
      concepts: [
        {
          id: "old-concept",
          photoVersionId: "photo-1",
          measurementVersionId: null,
          cleanupVersionId: "cleanup-1",
          renderJobs: [
            {
              status: "SUCCEEDED",
              assets: [{ kind: "DAY", assetUrl: "/assets/old-day" }],
            },
          ],
        },
      ],
      generatedMockups: [generated()],
    };

    expect(currentSignMockupDisplay(sign)).toEqual({
      count: 1,
      previewAsset: {
        assetUrl: dayAsset.assetUrl,
        widthPixels: 1200,
        heightPixels: 800,
        photoVersionId: "photo-1",
      },
      hasNightView: true,
      latestStatus: null,
    });
    expect(currentOverviewMockupCount([sign])).toBe(1);
  });

  it("counts a saved day output when night view is disabled", () => {
    const sign = {
      photos: [{ id: "photo-1", activeCleanupVersionId: "cleanup-1" }],
      measurements: [],
      concepts: [],
      generatedMockups: [generated({ nightAsset: null })],
    };

    expect(currentSignMockupDisplay(sign)).toMatchObject({
      count: 1,
      previewAsset: {
        assetUrl: dayAsset.assetUrl,
        widthPixels: 1200,
        heightPixels: 800,
        photoVersionId: "photo-1",
      },
      hasNightView: false,
    });
  });

  it("counts and previews a saved mockup generated directly on the original photo", () => {
    const sign = {
      photos: [{ id: "photo-1", activeCleanupVersionId: null }],
      measurements: [],
      concepts: [],
      generatedMockups: [
        generated({
          activeCleanupVersionId: null,
          currentCleanupVersionId: null,
        }),
      ],
    };

    expect(currentSignMockupDisplay(sign)).toEqual({
      count: 1,
      previewAsset: {
        assetUrl: dayAsset.assetUrl,
        widthPixels: 1200,
        heightPixels: 800,
        photoVersionId: "photo-1",
      },
      hasNightView: true,
      latestStatus: null,
    });
    expect(currentOverviewMockupCount([sign])).toBe(1);
    expect(currentPricingReadyConcepts(sign)).toEqual([]);
  });

  it.each(["QUEUED", "RUNNING", "FAILED", "MANUAL_REVIEW"] as const)(
    "surfaces %s for a direct original-photo generation without a saved output",
    (latestStatus) => {
      const sign = {
        photos: [{ id: "photo-1" }],
        measurements: [],
        concepts: [],
        generatedMockups: [
          generated({
            activeCleanupVersionId: null,
            currentCleanupVersionId: null,
            currentJobId: null,
            currentAt: null,
            dayAsset: null,
            nightAsset: null,
            latestStatus,
          }),
        ],
      };

      expect(currentSignMockupDisplay(sign)).toEqual({
        count: 0,
        previewAsset: null,
        hasNightView: false,
        latestStatus,
      });
    },
  );

  it("rejects an original-photo output and status after a cleanup becomes active", () => {
    const sign = {
      photos: [{ id: "photo-1", activeCleanupVersionId: "cleanup-1" }],
      measurements: [],
      concepts: [],
      generatedMockups: [
        generated({
          activeCleanupVersionId: null,
          currentCleanupVersionId: null,
          latestStatus: "FAILED",
        }),
      ],
    };

    expect(currentSignMockupDisplay(sign)).toEqual({
      count: 0,
      previewAsset: null,
      hasNightView: false,
      latestStatus: null,
    });
  });

  it("does not count output from a replaced photo or a superseded cleanup", () => {
    const sign = {
      photos: [
        { id: "photo-current", activeCleanupVersionId: "cleanup-current" },
      ],
      measurements: [],
      concepts: [],
      generatedMockups: [
        generated({ photoVersionId: "photo-old" }),
        generated({
          photoVersionId: "photo-current",
          activeCleanupVersionId: "cleanup-old",
          currentCleanupVersionId: "cleanup-old",
        }),
      ],
    };

    expect(currentSignMockupDisplay(sign)).toEqual({
      count: 0,
      previewAsset: null,
      hasNightView: false,
      latestStatus: null,
    });
  });

  it("keeps an approved photo usable while a newer result for that photo is reviewed", () => {
    const sign = {
      photos: [{ id: "photo-1", activeCleanupVersionId: "cleanup-1" }],
      measurements: [],
      concepts: [],
      generatedMockups: [
        generated({ latestJobId: "job-2", latestStatus: "MANUAL_REVIEW" }),
      ],
    };
    expect(currentSignMockupDisplay(sign)).toMatchObject({
      count: 1,
      previewAsset: { assetUrl: dayAsset.assetUrl },
      hasNightView: true,
      latestStatus: null,
    });
  });

  it("keeps the previously saved output when the latest update failed", () => {
    const sign = {
      photos: [{ id: "photo-1", activeCleanupVersionId: "cleanup-1" }],
      measurements: [],
      concepts: [],
      generatedMockups: [
        generated({
          latestJobId: "job-failed",
          latestStatus: "FAILED",
          latestCreatedAt: "2026-11-01T10:00:00.000Z",
        }),
      ],
    };

    expect(currentSignMockupDisplay(sign)).toEqual({
      count: 1,
      previewAsset: {
        assetUrl: dayAsset.assetUrl,
        widthPixels: 1200,
        heightPixels: 800,
        photoVersionId: "photo-1",
      },
      hasNightView: true,
      latestStatus: "FAILED",
    });
  });

  it.each(["QUEUED", "RUNNING", "FAILED", "MANUAL_REVIEW"] as const)(
    "surfaces the latest %s status when there is no saved output",
    (latestStatus) => {
      const sign = {
        photos: [{ id: "photo-1", activeCleanupVersionId: "cleanup-1" }],
        measurements: [],
        concepts: [],
        generatedMockups: [
          generated({
            currentJobId: null,
            currentCleanupVersionId: null,
            currentAt: null,
            dayAsset: null,
            nightAsset: null,
            latestJobId: "job-latest",
            latestStatus,
          }),
        ],
      };

      expect(currentSignMockupDisplay(sign)).toEqual({
        count: 0,
        previewAsset: null,
        hasNightView: false,
        latestStatus,
      });
    },
  );

  it("continues counting and previewing a legacy concept when that photo has no generated pair", () => {
    const sign = {
      photos: [
        {
          id: "photo-1",
          cleanupSessionId: "session-1",
          activeCleanupVersionId: "cleanup-1",
        },
      ],
      measurements: [],
      concepts: [
        {
          id: "legacy-concept",
          photoVersionId: "photo-1",
          measurementVersionId: null,
          cleanupVersionId: "cleanup-1",
          renderJobs: [
            {
              status: "SUCCEEDED",
              assets: [
                {
                  kind: "DAY",
                  assetUrl: "/assets/legacy-day",
                  widthPixels: 640,
                  heightPixels: 480,
                },
              ],
            },
          ],
        },
      ],
      generatedMockups: [],
    };

    expect(currentSignMockupDisplay(sign)).toMatchObject({
      count: 1,
      previewAsset: {
        assetUrl: "/assets/legacy-day",
        widthPixels: 640,
        heightPixels: 480,
      },
      hasNightView: false,
    });
  });

  it("does not turn a generated image into a Proposal-ready concept", () => {
    const sign = {
      photos: [{ id: "photo-1", activeCleanupVersionId: "cleanup-1" }],
      measurements: [],
      concepts: [],
      generatedMockups: [generated()],
    };
    const display = currentSignMockupDisplay(sign);

    expect(display.count).toBe(1);
    expect(currentPricingReadyConcepts(sign)).toEqual([]);
    expect(
      projectOverviewSummary({
        signCount: 1,
        surveyorCount: 1,
        surveySaved: true,
        surveyComplete: true,
        surveyPhotoCount: 1,
        selectedConcept: "Generated 3D output",
        renderedConceptCount: display.count,
        pricingReadyConceptCount: 0,
        proposalPublished: false,
        agreementExecuted: false,
      }).proposal,
    ).toBe("Needs mockup");
  });
});

describe("projectSurveyCardState", () => {
  it.each([
    [0, 0, 1, "Survey in progress"],
    [1, 3, 0, "Survey in progress"],
    [0, 3, 0, "Ready for survey"],
  ] as const)("uses current checklist %i/%i and %i photos for the card and navigation", (completed, total, photos, status) => {
    const card = projectSurveyCardState({
      signCount: 1,
      readySignCount: photos,
      activePhotoCount: photos,
      checklist: { completed, total },
      surveySaved: completed === 0,
    });
    expect(card).toMatchObject({ complete: false, status });
    const summary = projectOverviewSummary({
      signCount: 1,
      surveyorCount: 0,
      surveySaved: completed === 0,
      surveyPhotoCount: photos,
      surveyCard: card,
      selectedConcept: "",
      renderedConceptCount: 0,
      proposalPublished: false,
      agreementExecuted: false,
    });
    expect(summary.survey).toBe(status);
  });

  it("uses every current detail measurement and its photo version ahead of a stale mockup projection", () => {
    const photo = {
      id: "10",
      originalPhotoVersionId: "10",
      assetUrl: "/old-photo",
      hash: "a".repeat(64),
      contentType: "image/jpeg",
      widthPixels: 1200,
      heightPixels: 800,
      createdAt: "2026-10-06T00:00:00Z",
    };
    const line = (
      id: string,
      dimension: "WIDTH" | "HEIGHT",
      core: boolean,
    ) => ({
      id,
      photoVersionId: "11",
      start: { x: 0.1, y: 0.2 },
      end: { x: 0.8, y: 0.2 },
      dimension,
      length: 120,
      unit: "IN" as const,
      notes: "",
      core,
    });
    const evidence = currentSurveyOverviewEvidence(
      [{ id: "sign-1" }],
      [
        {
          id: "sign-1",
          name: "Storefront",
          photos: [photo],
          measurements: [],
          artworks: [],
          cleanups: [],
          concepts: [],
          generatedMockups: [],
        },
      ],
      {
        "10": {
          stateVersion: 2,
          currentPhotoVersionId: "11",
          currentAssetUrl: "/current-photo",
          currentProcessingKind: "ORIGINAL",
          enhancementComparison: null,
          detail: {
            assignedSignId: "sign-1",
            direction: null,
            notes: "",
            originalAssetUrl: "/old-photo",
            measurements: [
              line("width", "WIDTH", true),
              line("height", "HEIGHT", false),
            ],
          },
        },
      },
    );
    expect(evidence.readySignCount).toBe(1);
    expect(evidence.photos).toEqual([
      {
        assignedSignId: "sign-1",
        ready: true,
        photo: { ...photo, id: "11", stateVersion: 2, assetUrl: "/current-photo" },
        measurements: [
          line("width", "WIDTH", true),
          line("height", "HEIGHT", false),
        ],
      },
    ]);
    expect(
      projectSurveyCardWithCurrentEvidence(
        {
          progress: "3/4",
          projectProgress: "3/3",
          signProgress: "0/1",
          photoCount: 1,
          status: "Survey in progress",
          complete: false,
        },
        evidence,
        1,
        false,
      ),
    ).toMatchObject({
      progress: "4/4",
      signProgress: "1/1",
      photoCount: 1,
      status: "Survey complete",
      complete: true,
    });
  });

  it("counts a current core Height line as Survey evidence", () => {
    const photo = {
      id: "10",
      originalPhotoVersionId: "10",
      assetUrl: "/photo",
      hash: "a".repeat(64),
      contentType: "image/jpeg",
      widthPixels: 1200,
      heightPixels: 800,
      createdAt: "2026-10-06T00:00:00Z",
    };
    const evidence = currentSurveyOverviewEvidence(
      [{ id: "sign-1" }],
      [
        {
          id: "sign-1",
          name: "Storefront",
          photos: [photo],
          measurements: [],
          artworks: [],
          cleanups: [],
          concepts: [],
          generatedMockups: [],
        },
      ],
      {
        "10": {
          stateVersion: 2,
          currentPhotoVersionId: "10",
          currentAssetUrl: "/photo",
          currentProcessingKind: "ORIGINAL",
          enhancementComparison: null,
          detail: {
            assignedSignId: "sign-1",
            direction: null,
            notes: "",
            originalAssetUrl: "/photo",
            measurements: [
              {
                id: "height-1",
                photoVersionId: "10",
                start: { x: 0.2, y: 0.1 },
                end: { x: 0.2, y: 0.7 },
                dimension: "HEIGHT",
                length: 33,
                unit: "IN",
                notes: "",
                core: true,
              },
            ],
          },
        },
      },
    );
    expect(evidence.readySignCount).toBe(1);
  });

  it("respects current detail reassignment and removal of the core Width", () => {
    const photo = {
      id: "10",
      originalPhotoVersionId: "10",
      assetUrl: "/old-photo",
      hash: "a".repeat(64),
      contentType: "image/jpeg",
      widthPixels: 1200,
      heightPixels: 800,
      createdAt: "2026-10-06T00:00:00Z",
    };
    const sign = (id: string, photos: (typeof photo)[]) => ({
      id,
      name: id,
      photos,
      measurements: [],
      artworks: [],
      cleanups: [],
      concepts: [],
      generatedMockups: [],
    });
    const detail = {
      stateVersion: 3,
      currentPhotoVersionId: "11",
      currentAssetUrl: "/current-photo",
      currentProcessingKind: "ORIGINAL",
      enhancementComparison: null,
      detail: {
        assignedSignId: "sign-2",
        direction: null,
        notes: "",
        originalAssetUrl: "/old-photo",
        measurements: [],
      },
    } as const;
    const evidence = currentSurveyOverviewEvidence(
      [{ id: "sign-1" }, { id: "sign-2" }],
      [sign("sign-1", [photo]), sign("sign-2", [])],
      { "10": detail },
    );
    expect(evidence.photos).toHaveLength(1);
    expect(evidence.photos[0]).toMatchObject({ assignedSignId: "sign-2", ready: false });
    expect(evidence.readySignCount).toBe(0);
    expect(
      projectSurveyCardWithCurrentEvidence(
        {
          progress: "4/5",
          projectProgress: "3/3",
          signProgress: "1/2",
          photoCount: 1,
          status: "Survey in progress",
          complete: false,
        },
        evidence,
        2,
        true,
      ),
    ).toMatchObject({
      progress: "3/5",
      signProgress: "0/2",
      status: "Survey in progress",
      complete: false,
    });
    expect(
      currentSurveyOverviewEvidence(
        [{ id: "sign-1" }],
        [sign("sign-1", [photo]), sign("sign-2", [])],
        { "10": detail },
      ).photos,
    ).toHaveLength(0);
  });

  it.each([
    { projectedId: "12", projectedVersion: 4, detailId: "10", detailVersion: 5 },
    { projectedId: "10", projectedVersion: 5, detailId: "12", detailVersion: 4 },
  ])("keeps the restored original when the detail is v$detailVersion and the projection is v$projectedVersion", ({
    projectedId, projectedVersion, detailId, detailVersion,
  }) => {
    const photo = {
      id: projectedId, stateVersion: projectedVersion, originalPhotoVersionId: "10",
      hash: "a".repeat(64), assetUrl: "/photo/" + projectedId, contentType: "image/png",
      widthPixels: 1200, heightPixels: 800, createdAt: "2026-10-06T00:00:00Z",
    };
    const sign: MockupSign = {
      id: "7", name: "Storefront", photos: [photo],
      artworks: [], cleanups: [], concepts: [],
      measurements: projectedId === "10" ? [] : [{
        id: "1", photoVersionId: "12", dimensionKind: "WIDTH", coreMeasurement: true,
        accuracy: "CALIBRATION_REVIEW_REQUIRED", pixelsPerInch: 10,
        realLengthInches: 120, verificationErrorPercent: null, createdAt: photo.createdAt,
      }],
    };
    const result = currentSurveyOverviewEvidence([sign], [sign], {
      "10": {
        stateVersion: detailVersion,
        currentPhotoVersionId: detailId,
        currentAssetUrl: "/photo/" + detailId,
        currentProcessingKind: detailId === "10" ? "ORIGINAL" : "SQUARE_UP",
        enhancementComparison: null,
        detail: {
          assignedSignId: "7", direction: null, notes: "",
          originalAssetUrl: "/photo/10", measurements: [],
        },
      },
    });
    expect(result.photos[0]?.photo).toMatchObject({
      id: "10", stateVersion: 5, assetUrl: "/photo/10",
    });
    expect(result.readySignCount).toBe(0);
  });

  it("does not let an older detail response replace a newer mockup photo projection", () => {
    const photo = {
      id: "12",
      originalPhotoVersionId: "10",
      assetUrl: "/newer-photo",
      hash: "a".repeat(64),
      contentType: "image/jpeg",
      widthPixels: 1200,
      heightPixels: 800,
      createdAt: "2026-10-06T00:00:00Z",
    };
    const evidence = currentSurveyOverviewEvidence(
      [{ id: "sign-1" }],
      [
        {
          id: "sign-1",
          name: "Storefront",
          photos: [photo],
          measurements: [
            {
              id: "measurement-1",
              photoVersionId: "12",
              accuracy: "CALIBRATION_REVIEW_REQUIRED",
              pixelsPerInch: 10,
              realLengthInches: 120,
              verificationErrorPercent: null,
              dimensionKind: "HEIGHT",
              coreMeasurement: true,
              createdAt: "2026-10-06T00:01:00Z",
            },
          ],
          artworks: [],
          cleanups: [],
          concepts: [],
          generatedMockups: [],
        },
      ],
      {
        "10": {
          stateVersion: 1,
          currentPhotoVersionId: "11",
          currentAssetUrl: "/older-photo",
          currentProcessingKind: "ORIGINAL",
          enhancementComparison: null,
          detail: {
            assignedSignId: "sign-1",
            direction: null,
            notes: "",
            originalAssetUrl: "/original-photo",
            measurements: [],
          },
        },
      },
    );
    expect(evidence.photos).toEqual([{ photo, assignedSignId: "sign-1", ready: true }]);
    expect(evidence.readySignCount).toBe(1);
  });

  it("keeps Survey and the project header incomplete for an unusable projected line", () => {
    const sign = {
      id: "7", name: "Storefront", artworks: [], cleanups: [], concepts: [],
      photos: [{id:"11", assetUrl:"/photo", hash:"a".repeat(64), contentType:"image/png",
        widthPixels:1200, heightPixels:800, createdAt:"2026-10-06T00:00:00Z"}],
      measurements: [{id:"1", photoVersionId:"11", dimensionKind:"WIDTH", coreMeasurement:true,
        accuracy:"VISUAL_ONLY", realLengthInches:120, pixelsPerInch:0,
        verificationErrorPercent:null, createdAt:"2026-10-06T00:00:00Z"}],
    } as const;
    expect(surveyEvidenceCounts([sign], [sign]).ready).toBe(0);
    expect(currentSurveyOverviewEvidence([sign], [sign], {}).readySignCount).toBe(0);
  });

  it("shows only measurements belonging to the current Project Details thumbnail version", () => {
    const current = { id: "current", photoVersionId: "photo-2" };
    const stale = { id: "stale", photoVersionId: "photo-1" };

    expect(
      currentMeasurementsForPhoto("photo-2", {
        currentPhotoVersionId: "photo-2",
        measurements: [current, stale],
      }),
    ).toEqual([current]);
    expect(
      currentMeasurementsForPhoto("photo-2", {
        currentPhotoVersionId: "photo-3",
        measurements: [current],
      }),
    ).toEqual([]);
    expect(currentMeasurementsForPhoto("photo-2", null)).toEqual([]);
  });

  it("uses only current photos belonging to active Signs for the shared card count and thumbnails", () => {
    const activePhoto = { id: "photo-active" };
    const removedSignPhoto = { id: "photo-removed-sign" };

    expect(
      activeSurveyPhotos(
        [{ id: "sign-active" }],
        [
          { id: "sign-active", photos: [activePhoto] },
          { id: "sign-removed", photos: [removedSignPhoto] },
        ],
      ),
    ).toEqual([activePhoto]);
  });

  it("updates the Survey card and Project summary when the current photo gains a real core Width", () => {
    const photo = {
      id: "photo-1",
      hash: "a".repeat(64),
      contentType: "image/jpeg",
      widthPixels: 1200,
      heightPixels: 800,
      createdAt: "2026-10-06T00:00:00Z",
      assetUrl: "/photo-1",
    };
    const evidence = surveyEvidenceCounts(
      [{ id: "sign-1" }],
      [
        {
          id: "sign-1",
          name: "Main storefront",
          photos: [photo],
          measurements: [
            {
              id: "measurement-1",
              photoVersionId: photo.id,
              accuracy: "CALIBRATION_REVIEW_REQUIRED",
              pixelsPerInch: 10,
              realLengthInches: 120,
              verificationErrorPercent: null,
              dimensionKind: "WIDTH",
              coreMeasurement: true,
              createdAt: "2026-10-06T00:01:00Z",
            },
          ],
          artworks: [],
          cleanups: [],
          concepts: [],
          generatedMockups: [],
        },
      ],
    );
    const card = projectSurveyCardState({
      signCount: 1,
      readySignCount: evidence.ready,
      activePhotoCount: 1,
      checklist: { completed: 3, total: 3 },
      surveySaved: false,
    });

    expect(card).toMatchObject({
      progress: "4/4",
      signProgress: "1/1",
      status: "Survey complete",
      complete: true,
    });
    expect(
      projectOverviewSummary({
        signCount: 1,
        surveyorCount: 1,
        surveySaved: false,
        surveyComplete: card.complete,
        surveyPhotoCount: 1,
        selectedConcept: "",
        renderedConceptCount: 0,
        proposalPublished: false,
        agreementExecuted: false,
      }).survey,
    ).toBe("Survey complete");
  });

  it("derives the Project Details Survey card from current checklist and active Sign evidence", () => {
    expect(
      projectSurveyCardState({
        signCount: 4,
        readySignCount: 2,
        activePhotoCount: 3,
        checklist: { completed: 1, total: 3 },
        surveySaved: true,
      }),
    ).toEqual({
      progress: "3/7",
      projectProgress: "1/3",
      signProgress: "2/4",
      photoCount: 3,
      status: "Survey in progress",
      complete: false,
    });
  });

  it("downgrades a once-complete Survey when a removed photo invalidates Sign evidence", () => {
    expect(
      projectSurveyCardState({
        signCount: 1,
        readySignCount: 0,
        activePhotoCount: 0,
        checklist: { completed: 3, total: 3 },
        surveySaved: true,
      }),
    ).toMatchObject({
      progress: "3/4",
      signProgress: "0/1",
      photoCount: 0,
      status: "Survey in progress",
      complete: false,
    });
  });

  it("does not invent checklist counts when the authenticated read is unavailable", () => {
    expect(
      projectSurveyCardState({
        signCount: 2,
        readySignCount: 0,
        activePhotoCount: 0,
        checklist: null,
        surveySaved: false,
      }),
    ).toMatchObject({
      progress: "—",
      projectProgress: "—",
      signProgress: "0/2",
      status: "Ready for survey",
      complete: false,
    });
  });
});

describe("signsWithProjectEvidence", () => {
  it("marks only Signs with surviving Survey or Mockup assets as in use", () => {
    const assets = [
      {
        id: "1",
        photos: [{ id: "photo-1" }],
        measurements: [],
        artworks: [],
        cleanups: [],
        concepts: [],
      },
      {
        id: "2",
        photos: [],
        measurements: [],
        artworks: [],
        cleanups: [],
        concepts: [],
      },
      {
        id: "3",
        photos: [],
        measurements: [],
        artworks: [],
        cleanups: [],
        concepts: [{ id: "concept-3" }],
      },
    ];
    expect([...signsWithProjectEvidence(assets)].sort()).toEqual(["1", "3"]);
  });
});

describe("reconcileOptimisticMapPlacements", () => {
  const optimistic = [
    {
      mapId: "1",
      signId: "7",
      signName: "Main storefront",
      x: 0.28,
      y: 0.68,
    },
  ];

  it("keeps the moved position while a refreshed projection is still stale", () => {
    expect(
      reconcileOptimisticMapPlacements(optimistic, [
        {
          id: "7",
          placements: [{ mapId: "1", x: 0.58, y: 0.42 }],
        },
      ]),
    ).toEqual(optimistic);
  });

  it("clears the optimistic position only after the server confirms matching coordinates", () => {
    expect(
      reconcileOptimisticMapPlacements(optimistic, [
        {
          id: "7",
          placements: [{ mapId: "1", x: 0.28, y: 0.68 }],
        },
      ]),
    ).toEqual([]);
  });

  it("keeps the acknowledged moved coordinate visible across a stale refresh", () => {
    expect(
      applyOptimisticMapPlacements(
        [
          {
            id: "7",
            name: "Main storefront",
            placements: { "1": { x: 0.58, y: 0.42 } },
          },
          {
            id: "8",
            name: "Road pylon",
            placements: { "1": { x: 0.19, y: 0.31 } },
          },
        ],
        optimistic,
      ),
    ).toEqual([
      {
        id: "7",
        name: "Main storefront",
        placements: { "1": { x: 0.28, y: 0.68 } },
      },
      {
        id: "8",
        name: "Road pylon",
        placements: { "1": { x: 0.19, y: 0.31 } },
      },
    ]);
  });
});

describe("reconcilePersistedSignIds", () => {
  it("does not turn an acknowledged Sign back into a draft during a stale workspace read", () => {
    expect(reconcilePersistedSignIds(new Set(["8"]), [], new Set())).toEqual(
      new Set(["8"]),
    );
  });

  it("does not resurrect a Sign after its deletion has been acknowledged", () => {
    expect(
      reconcilePersistedSignIds(new Set(["8"]), ["8"], new Set(["8"])),
    ).toEqual(new Set());
  });
});

describe("recordDraftMapPlacementChanges", () => {
  it("keeps the latest drag coordinate ahead of an older save response", () => {
    expect(
      recordDraftMapPlacementChanges(
        [],
        [
          {
            id: "8",
            name: "Main sign",
            placements: { "1": { x: 0.3, y: 0.4 } },
          },
        ],
        [
          {
            id: "8",
            name: "Main sign",
            placements: { "1": { x: 0.7, y: 0.6 } },
          },
        ],
      ),
    ).toEqual([
      {
        signId: "8",
        signName: "Main sign",
        mapId: "1",
        x: 0.7,
        y: 0.6,
      },
    ]);
  });
});

describe("Sign metadata intents", () => {
  const original = {
    id: "8",
    name: "North",
    color: "#DC2626",
    shape: "WALL" as const,
    border: true,
    pinLabel: "N1",
  };
  const edited = {
    id: "8",
    name: "North entry",
    color: "#3B82F6",
    shape: "DIAMOND" as const,
    border: false,
    pinLabel: "NE",
  };
  const other = {
    id: "9",
    name: "South",
    color: "#22C55E",
    shape: "PYLON" as const,
    border: true,
    pinLabel: "S2",
  };

  it("replaces only the edited Sign's prior intent", () => {
    const intents = recordSignMetadataIntent(
      recordSignMetadataIntent([], original),
      other,
    );
    expect(recordSignMetadataIntent(intents, edited)).toEqual([other, edited]);
  });

  it("retains an intent until the same Sign's five metadata fields are confirmed", () => {
    expect(reconcileSignMetadataIntents([edited], [original, other])).toEqual([
      edited,
    ]);
    expect(
      reconcileSignMetadataIntents([edited], [{ ...edited, pinLabel: "N1" }]),
    ).toEqual([edited]);
    expect(reconcileSignMetadataIntents([edited], [edited, other])).toEqual([]);
  });

  it("keeps the newest appearance visible across a stale refresh without changing placements", () => {
    const server = [
      { ...original, placements: { "1": { x: 0.3, y: 0.4 } } },
      { ...other, placements: { "1": { x: 0.7, y: 0.6 } } },
    ];
    expect(applySignMetadataIntents(server, [edited])).toEqual([
      { ...edited, placements: { "1": { x: 0.3, y: 0.4 } } },
      server[1],
    ]);
  });
});

describe("proposalReadyMockupCount", () => {
  it("counts available 3D drafts without requiring a pricing decision or counting a photo twice", () => {
    expect(proposalReadyMockupCount({
      pricingReadyConceptCount: 0,
      draftMockupCount: 2,
      proposalPublished: false,
    })).toBe(2);
    expect(proposalReadyMockupCount({
      pricingReadyConceptCount: 1,
      draftMockupCount: 1,
      proposalPublished: false,
    })).toBe(1);
  });
  it("keeps the pricing-ready count before publishing", () => {
    expect(
      proposalReadyMockupCount({
        pricingReadyConceptCount: 0,
        proposalPublished: false,
      }),
    ).toBe(0);
    expect(
      proposalReadyMockupCount({
        pricingReadyConceptCount: 2,
        proposalPublished: false,
      }),
    ).toBe(2);
  });

  it("counts at least one published proposal once status is Proposal Ready", () => {
    expect(
      proposalReadyMockupCount({
        pricingReadyConceptCount: 0,
        proposalPublished: true,
      }),
    ).toBe(1);
    expect(
      proposalReadyMockupCount({
        pricingReadyConceptCount: 3,
        proposalPublished: true,
      }),
    ).toBe(3);
  });
});

describe("proposalCoverPreview", () => {
  it("uses the client name, falling back to the project name", () => {
    expect(
      proposalCoverPreview({
        clientName: "Acme Co",
        projectName: "Store #12",
        address: "75 W Center St",
        dateLabel: "12/1/2026",
      }),
    ).toEqual({
      title: "Acme Co",
      kicker: "SIGN PROPOSAL",
      preparedFor: "Acme Co",
      address: "75 W Center St",
      date: "Date: 12/1/2026",
      logoUrl: null,
      showLogo: false,
      accentColor: "#90C1E7",
      footerContact: "Signflow: support@signflow.app",
      pageLabel: "Page 1 of 7",
    });
    expect(
      proposalCoverPreview({
        clientName: "  ",
        projectName: "Store #12",
        address: "",
        dateLabel: "12/1/2026",
      }).title,
    ).toBe("Store #12");
  });

  it("mirrors the saved proposal cover accent, logo and page count", () => {
    expect(
      proposalCoverPreview({
        clientName: "Acme Co",
        projectName: "Store #12",
        address: "",
        dateLabel: "12/1/2026",
        logoUrl: "https://example.test/logo.png",
        showLogo: true,
        accentColor: "#123456",
        pageLabel: "Page 1 of 8",
      }),
    ).toMatchObject({
      logoUrl: "https://example.test/logo.png",
      showLogo: true,
      accentColor: "#123456",
      pageLabel: "Page 1 of 8",
    });
  });
});
