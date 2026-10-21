import { describe, expect, it } from "vitest";

import {
  acceptConcept,
  advanceRenderJob,
  calibrateMeasurement,
  createConceptVersion,
  refineConceptVersion,
  type SignConceptVersion,
} from "./mockup-domain";

const baseConcept = {
  id: "concept-v1",
  organizationId: "org-1",
  projectId: "project-1",
  signId: "sign-1",
  photoVersionId: "photo-v1",
  artworkVersionId: "artwork-v1",
  artworkHash: "sha256:artwork",
  signSpec: {
    type: "CHANNEL_LETTER_FRONT_LIT",
    raceway: true,
    faceColor: "#F4F0E6",
  },
  placement: {
    anchorX: 0.5,
    anchorY: 0.42,
    widthRatio: 0.36,
    widthInches: null,
    rotationDegrees: 0,
  },
  sourceConceptVersionId: null,
  revisionKind: "CREATE",
  visualAdjustments: {
    brightness: 1,
    shadow: 0.45,
    bloom: 0.6,
  },
} as const;

describe("mockup calibration", () => {
  it("keeps an uncalibrated concept VISUAL_ONLY and blocks firm pricing", () => {
    const concept = createConceptVersion({
      ...baseConcept,
      measurement: null,
    });

    expect(concept.accuracy).toBe("VISUAL_ONLY");
    expect(concept.pricingReadiness).toEqual({
      ready: false,
      reason: "REFERENCE_MEASUREMENT_REQUIRED",
    });
  });

  it("derives scale from a real reference line and allows a calibrated concept to become pricing-ready only after acceptance", () => {
    const measurement = calibrateMeasurement({
      id: "measurement-v1",
      photoVersionId: "photo-v1",
      start: { x: 0.1, y: 0.5 },
      end: { x: 0.5, y: 0.5 },
      imageWidthPixels: 2000,
      imageHeightPixels: 1000,
      realLengthInches: 100,
      verificationErrorPercent: 1.5,
    });
    const concept = createConceptVersion({
      ...baseConcept,
      placement: { ...baseConcept.placement, widthInches: 120 },
      measurement,
    });

    expect(measurement.pixelsPerInch).toBe(8);
    expect(concept.accuracy).toBe("FIELD_CALIBRATED");
    expect(concept.pricingReadiness).toEqual({
      ready: false,
      reason: "CONCEPT_ACCEPTANCE_REQUIRED",
    });

    const accepted = acceptConcept(concept, {
      decisionId: "decision-1",
      actorId: "user-1",
      decidedAt: "2026-09-21T02:00:00.000Z",
    });

    expect(accepted.pricingReadiness).toEqual({ ready: true });
  });

  it("blocks firm pricing when calibration error exceeds five percent", () => {
    const measurement = calibrateMeasurement({
      id: "measurement-v1",
      photoVersionId: "photo-v1",
      start: { x: 0.1, y: 0.5 },
      end: { x: 0.5, y: 0.5 },
      imageWidthPixels: 2000,
      imageHeightPixels: 1000,
      realLengthInches: 100,
      verificationErrorPercent: 5.01,
    });
    const concept = acceptConcept(
      createConceptVersion({
        ...baseConcept,
        placement: { ...baseConcept.placement, widthInches: 120 },
        measurement,
      }),
      {
        decisionId: "decision-1",
        actorId: "user-1",
        decidedAt: "2026-09-21T02:00:00.000Z",
      },
    );

    expect(concept.accuracy).toBe("CALIBRATION_BLOCKED");
    expect(concept.pricingReadiness).toEqual({
      ready: false,
      reason: "CALIBRATION_REVIEW_REQUIRED",
    });
  });

  it("uses the real image height for a vertical reference on a non-square photo", () => {
    const measurement = calibrateMeasurement({
      id: "measurement-v2",
      photoVersionId: "photo-v1",
      start: { x: 0.5, y: 0.1 },
      end: { x: 0.5, y: 0.5 },
      imageWidthPixels: 2000,
      imageHeightPixels: 1000,
      realLengthInches: 100,
      verificationErrorPercent: 1,
    });

    expect(measurement.pixelsPerInch).toBe(4);
  });

  it("rejects invented physical dimensions for a VISUAL_ONLY concept", () => {
    expect(() =>
      createConceptVersion({
        ...baseConcept,
        placement: { ...baseConcept.placement, widthInches: 120 },
        measurement: null,
      }),
    ).toThrow("PHYSICAL_DIMENSION_REQUIRES_CALIBRATION");
  });

  it("requires a physical dimension when a calibrated measurement is selected", () => {
    const measurement = calibrateMeasurement({
      id: "measurement-v3",
      photoVersionId: "photo-v1",
      start: { x: 0.1, y: 0.5 },
      end: { x: 0.5, y: 0.5 },
      imageWidthPixels: 2000,
      imageHeightPixels: 1000,
      realLengthInches: 100,
      verificationErrorPercent: 1,
    });

    expect(() =>
      createConceptVersion({ ...baseConcept, measurement }),
    ).toThrow("CALIBRATED_CONCEPT_REQUIRES_DIMENSION");
  });
});

describe("mockup immutable versions", () => {
  it("creates a refine version without changing artwork identity or geometry", () => {
    const original = createConceptVersion({ ...baseConcept, measurement: null });
    const refined = refineConceptVersion(original, {
      id: "concept-v2",
      brightness: 0.86,
      shadow: 0.7,
      bloom: 0.8,
    });

    expect(refined.id).toBe("concept-v2");
    expect(refined.sourceConceptVersionId).toBe(original.id);
    expect(refined.revisionKind).toBe("REFINE");
    expect(refined.artworkHash).toBe(original.artworkHash);
    expect(refined.placement).toEqual(original.placement);
    expect(refined.signSpec).toEqual(original.signSpec);
    expect(refined.visualAdjustments).toEqual({
      brightness: 0.86,
      shadow: 0.7,
      bloom: 0.8,
    });
  });

  it("rejects invalid normalized placement instead of persisting ambiguous geometry", () => {
    expect(() =>
      createConceptVersion({
        ...baseConcept,
        measurement: null,
        placement: { ...baseConcept.placement, anchorX: 1.01 },
      }),
    ).toThrow("INVALID_PLACEMENT");
  });
});

describe("render lifecycle", () => {
  it("allows the declared render lifecycle and rejects skipped QA", () => {
    const queued = {
      id: "render-1",
      conceptVersionId: "concept-v1",
      status: "QUEUED",
    } as const;
    const running = advanceRenderJob(queued, "RUNNING");
    const qaPending = advanceRenderJob(running, "QA_PENDING");
    const succeeded = advanceRenderJob(qaPending, "SUCCEEDED");

    expect(succeeded.status).toBe("SUCCEEDED");
    expect(() => advanceRenderJob(queued, "SUCCEEDED")).toThrow(
      "INVALID_RENDER_TRANSITION",
    );
  });
});

const _typeCheck: SignConceptVersion | null = null;
void _typeCheck;
