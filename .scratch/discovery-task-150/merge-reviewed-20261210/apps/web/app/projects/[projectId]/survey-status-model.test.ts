import { expect, it } from "vitest";
import type { MockupSign } from "../../../src/lib/projects/mockup-read-model";
import {
  currentCoreMeasurementForPhoto,
  currentCoreMeasurementsForPhoto,
  isSurveyPhotoReady,
  surveySignStatus,
  surveyEvidenceCounts,
  surveyStatusProgress,
} from "./survey-status-model";
const photo = {
  id: "photo",
  hash: "hash",
  contentType: "image/png",
  widthPixels: 10,
  heightPixels: 10,
  createdAt: "2026-10-03T00:00:00Z",
  assetUrl: "/photo",
};
const ready: MockupSign = {
  id: "ready",
  name: "Sign",
  photos: [photo],
  measurements: [
    {
      id: "measurement",
      photoVersionId: "photo",
      accuracy: "CALIBRATION_REVIEW_REQUIRED",
      pixelsPerInch: 1,
      realLengthInches: 10,
      verificationErrorPercent: 0,
      dimensionKind: "WIDTH",
      coreMeasurement: true,
      createdAt: photo.createdAt,
    },
  ],
  artworks: [],
  cleanups: [],
  concepts: [],
};
it("counts only current Signs with a real core Width or Height on a still-associated photo", () => {
  const mismatch = {
    ...ready,
    id: "mismatch",
    measurements: [{ ...ready.measurements[0]!, photoVersionId: "removed" }],
  };
  const height = {
    ...ready,
    id: "height",
    measurements: [
      { ...ready.measurements[0]!, dimensionKind: "HEIGHT" as const },
    ],
  };
  const nonCore = {
    ...ready,
    id: "non-core",
    measurements: [{ ...ready.measurements[0]!, coreMeasurement: false }],
  };
  const noRealSize = {
    ...ready,
    id: "no-real-size",
    measurements: [{ ...ready.measurements[0]!, realLengthInches: 0 }],
  };
  const noPixelScale = {
    ...ready,
    id: "no-pixel-scale",
    measurements: [{ ...ready.measurements[0]!, pixelsPerInch: 0 }],
  };
  const blockedCalibration = {
    ...ready,
    id: "blocked-calibration",
    measurements: [
      { ...ready.measurements[0]!, accuracy: "CALIBRATION_BLOCKED" as const },
    ],
  };
  const accuracyOnly = {
    ...ready,
    id: "accuracy-only",
    measurements: [
      {
        ...ready.measurements[0]!,
        accuracy: "FIELD_CALIBRATED" as const,
        dimensionKind: null,
        coreMeasurement: false,
      },
    ],
  };
  for (const [sign, expectedReady] of [
    [ready, 1],
    [height, 1],
    [nonCore, 0],
    [noRealSize, 0],
    [noPixelScale, 0],
    [blockedCalibration, 0],
    [accuracyOnly, 0],
    [mismatch, 0],
  ] as const) {
    expect(
      surveyEvidenceCounts([{ id: sign.id }], [sign]),
      `readiness for ${sign.id}`,
    ).toEqual({ ready: expectedReady, total: 1 });
  }
  expect(surveyEvidenceCounts([{ id: "mismatch" }], [ready, mismatch])).toEqual(
    { ready: 0, total: 1 },
  );
  expect(surveyEvidenceCounts([{ id: "missing" }], [])).toEqual({
    ready: 0,
    total: 1,
  });
  expect(surveyEvidenceCounts([], [ready])).toEqual({ ready: 0, total: 0 });
});
it("marks a current core Height measurement ready for Survey", () => {
  const height: MockupSign = {
    ...ready,
    measurements: [
      {
        ...ready.measurements[0]!,
        dimensionKind: "HEIGHT",
        realLengthInches: 33,
        coreMeasurement: true,
      },
    ],
  };
  expect(isSurveyPhotoReady(height, photo.id)).toBe(true);
  expect(currentCoreMeasurementForPhoto(height, photo.id)).toMatchObject({
    photoVersionId: photo.id,
    accuracy: "CALIBRATION_REVIEW_REQUIRED",
    dimensionKind: "HEIGHT",
    coreMeasurement: true,
    pixelsPerInch: 1,
  });
  expect(currentCoreMeasurementForPhoto(height, "older-photo")).toBeNull();
  expect(surveySignStatus(height)).toBe("Ready");
  expect(surveyEvidenceCounts([{ id: height.id }], [height])).toEqual({
    ready: 1,
    total: 1,
  });
});
it("keeps current same-photo width and height references as separate scales", () => {
  const height = {
    ...ready.measurements[0]!,
    id: "height-measurement",
    dimensionKind: "HEIGHT" as const,
    pixelsPerInch: 2,
  };
  expect(
    currentCoreMeasurementsForPhoto(
      { ...ready, measurements: [ready.measurements[0]!, height] },
      photo.id,
    ),
  ).toEqual({ width: ready.measurements[0], height });
});
it("combines checklist and evidence counts without creating a survey completion state", () => {
  expect(
    surveyStatusProgress(
      [{ checked: true }, { checked: false }, { checked: false }],
      { ready: 1, total: 3 },
    ),
  ).toEqual({ completed: 2, total: 6 });
  expect(surveyStatusProgress([], { ready: 0, total: 0 })).toEqual({
    completed: 0,
    total: 0,
  });
  expect(
    surveyStatusProgress([{ checked: true }], { ready: 1, total: 1 }),
  ).toEqual({ completed: 2, total: 2 });
});
