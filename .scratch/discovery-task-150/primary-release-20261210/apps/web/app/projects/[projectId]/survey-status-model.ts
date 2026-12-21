import type { CheckResponse } from "@signflow/workflow-core";
import type {
  MockupMeasurement,
  MockupSign,
} from "../../../src/lib/projects/mockup-read-model";

export type SurveySignStatus = "Needs photo" | "Needs calibration" | "Ready";

export type CurrentCoreMeasurements = Readonly<{
  width: MockupMeasurement | null;
  height: MockupMeasurement | null;
}>;

export function currentCoreMeasurementsForPhoto(
  sign: MockupSign | undefined,
  photoId: string,
): CurrentCoreMeasurements {
  if (!sign?.photos.some((photo) => photo.id === photoId))
    return { width: null, height: null };
  const valid = sign.measurements.filter(
    (measurement) =>
      measurement.photoVersionId === photoId &&
      (measurement.dimensionKind === "WIDTH" ||
        measurement.dimensionKind === "HEIGHT") &&
      measurement.coreMeasurement === true &&
      (measurement.accuracy === "FIELD_CALIBRATED" ||
        measurement.accuracy === "CALIBRATION_REVIEW_REQUIRED") &&
      Number.isFinite(measurement.realLengthInches) &&
      measurement.realLengthInches > 0 &&
      Number.isFinite(measurement.pixelsPerInch) &&
      measurement.pixelsPerInch > 0,
  );
  return {
    width:
      valid.find((measurement) => measurement.dimensionKind === "WIDTH") ??
      null,
    height:
      valid.find((measurement) => measurement.dimensionKind === "HEIGHT") ??
      null,
  };
}

export function currentCoreMeasurementForPhoto(
  sign: MockupSign | undefined,
  photoId: string,
): MockupMeasurement | null {
  const measurements = currentCoreMeasurementsForPhoto(sign, photoId);
  return measurements.width ?? measurements.height;
}

export function isSurveyPhotoReady(
  sign: MockupSign | undefined,
  photoId: string,
): boolean {
  return currentCoreMeasurementForPhoto(sign, photoId) !== null;
}

export function isSurveySignReady(sign: MockupSign | undefined): boolean {
  return Boolean(
    sign?.photos.some((photo) => isSurveyPhotoReady(sign, photo.id)),
  );
}

export function surveySignStatus(
  sign: MockupSign | undefined,
): SurveySignStatus {
  if (!sign || sign.photos.length === 0) return "Needs photo";
  return isSurveySignReady(sign) ? "Ready" : "Needs calibration";
}

export function surveyEvidenceCounts(
  signs: readonly Pick<MockupSign, "id">[],
  assets: readonly MockupSign[],
): Readonly<{ ready: number; total: number }> {
  const byId = new Map(assets.map((sign) => [sign.id, sign]));
  const currentIds = new Set(signs.map((sign) => sign.id));
  let ready = 0;
  for (const id of currentIds) {
    if (isSurveySignReady(byId.get(id))) ready += 1;
  }
  return Object.freeze({ ready, total: currentIds.size });
}
export function surveyStatusProgress(
  items: readonly Pick<CheckResponse, "checked">[],
  evidence: Readonly<{ ready: number; total: number }>,
): Readonly<{ completed: number; total: number }> {
  if (
    !Number.isSafeInteger(evidence.ready) ||
    !Number.isSafeInteger(evidence.total) ||
    evidence.ready < 0 ||
    evidence.total < evidence.ready ||
    items.some((item) => typeof item.checked !== "boolean")
  )
    throw new Error(
      "SURVEY_PROGRESS_INVALID: boolean checks and valid evidence counts required",
    );
  return Object.freeze({
    completed: items.filter((item) => item.checked).length + evidence.ready,
    total: items.length + evidence.total,
  });
}
