export type MockupAccuracy =
  | "VISUAL_ONLY"
  | "FIELD_CALIBRATED"
  | "CALIBRATION_REVIEW_REQUIRED"
  | "CALIBRATION_BLOCKED";

export type MeasurementVersion = Readonly<{
  id: string;
  photoVersionId: string;
  start: Readonly<{ x: number; y: number }>;
  end: Readonly<{ x: number; y: number }>;
  imageWidthPixels: number;
  imageHeightPixels: number;
  realLengthInches: number;
  verificationErrorPercent: number;
  pixelsPerInch: number;
  accuracy: Exclude<MockupAccuracy, "VISUAL_ONLY">;
}>;

export type SignSpecVersion = Readonly<{
  type: "CHANNEL_LETTER_FRONT_LIT";
  raceway: boolean;
  faceColor: string;
}>;

export type PlacementVersion = Readonly<{
  anchorX: number;
  anchorY: number;
  widthRatio: number;
  widthInches: number | null;
  rotationDegrees: number;
}>;

export type ConceptDecision = Readonly<{
  id: string;
  status: "ACCEPTED" | "REVISE";
  actorId: string;
  decidedAt: string;
}>;

export type PricingReadiness =
  | Readonly<{ ready: true }>
  | Readonly<{
      ready: false;
      reason:
        | "REFERENCE_MEASUREMENT_REQUIRED"
        | "CALIBRATION_REVIEW_REQUIRED"
        | "CONCEPT_ACCEPTANCE_REQUIRED";
    }>;

export type SignConceptVersion = Readonly<{
  id: string;
  organizationId: string;
  projectId: string;
  signId: string;
  photoVersionId: string;
  artworkVersionId: string;
  artworkHash: string;
  signSpec: SignSpecVersion;
  placement: PlacementVersion;
  measurementVersionId: string | null;
  sourceConceptVersionId: string | null;
  revisionKind: "CREATE" | "EDIT" | "REFINE";
  visualAdjustments: Readonly<{
    brightness: number;
    shadow: number;
    bloom: number;
  }>;
  accuracy: MockupAccuracy;
  decision: ConceptDecision | null;
  pricingReadiness: PricingReadiness;
}>;

type ConceptInput = Omit<
  SignConceptVersion,
  "measurementVersionId" | "accuracy" | "decision" | "pricingReadiness"
> &
  Readonly<{ measurement: MeasurementVersion | null }>;

export type RenderStatus =
  | "QUEUED"
  | "RUNNING"
  | "QA_PENDING"
  | "SUCCEEDED"
  | "REJECTED"
  | "FAILED"
  | "CANCELLED";

export type RenderJob = Readonly<{
  id: string;
  conceptVersionId: string;
  status: RenderStatus;
}>;

export function calibrateMeasurement(
  input: Omit<MeasurementVersion, "pixelsPerInch" | "accuracy">,
): MeasurementVersion {
  const values = [
    input.start.x,
    input.start.y,
    input.end.x,
    input.end.y,
  ];
  if (
    values.some((value) => !isNormalized(value)) ||
    !Number.isFinite(input.imageWidthPixels) ||
    input.imageWidthPixels <= 0 ||
    !Number.isFinite(input.imageHeightPixels) ||
    input.imageHeightPixels <= 0 ||
    !Number.isFinite(input.realLengthInches) ||
    input.realLengthInches <= 0 ||
    !Number.isFinite(input.verificationErrorPercent) ||
    input.verificationErrorPercent < 0
  ) {
    throw new Error("INVALID_MEASUREMENT");
  }

  const pixelLength = Math.hypot(
    (input.end.x - input.start.x) * input.imageWidthPixels,
    (input.end.y - input.start.y) * input.imageHeightPixels,
  );
  if (pixelLength === 0) throw new Error("INVALID_MEASUREMENT");

  const pixelsPerInch = pixelLength / input.realLengthInches;
  const accuracy: MeasurementVersion["accuracy"] =
    input.verificationErrorPercent <= 2
      ? "FIELD_CALIBRATED"
      : input.verificationErrorPercent > 5
        ? "CALIBRATION_BLOCKED"
        : "CALIBRATION_REVIEW_REQUIRED";

  return { ...input, pixelsPerInch, accuracy };
}

export function createConceptVersion(input: ConceptInput): SignConceptVersion {
  validatePlacement(input.placement);
  if (input.measurement === null && input.placement.widthInches !== null) {
    throw new Error("PHYSICAL_DIMENSION_REQUIRES_CALIBRATION");
  }
  if (input.measurement !== null && input.placement.widthInches === null) {
    throw new Error("CALIBRATED_CONCEPT_REQUIRES_DIMENSION");
  }
  const accuracy = input.measurement?.accuracy ?? "VISUAL_ONLY";
  const concept: SignConceptVersion = {
    ...input,
    measurementVersionId: input.measurement?.id ?? null,
    accuracy,
    decision: null,
    pricingReadiness: pricingReadiness(accuracy, null),
  };
  const { measurement: _measurement, ...persisted } = concept as SignConceptVersion & {
    measurement?: MeasurementVersion | null;
  };
  void _measurement;
  return persisted;
}

export function refineConceptVersion(
  source: SignConceptVersion,
  input: Readonly<{
    id: string;
    brightness: number;
    shadow: number;
    bloom: number;
  }>,
): SignConceptVersion {
  for (const value of [input.brightness, input.shadow, input.bloom]) {
    if (!Number.isFinite(value) || value < 0 || value > 2) {
      throw new Error("INVALID_VISUAL_ADJUSTMENT");
    }
  }
  return {
    ...source,
    id: input.id,
    sourceConceptVersionId: source.id,
    revisionKind: "REFINE",
    visualAdjustments: {
      brightness: input.brightness,
      shadow: input.shadow,
      bloom: input.bloom,
    },
    decision: null,
    pricingReadiness: pricingReadiness(source.accuracy, null),
  };
}

export function acceptConcept(
  concept: SignConceptVersion,
  input: Readonly<{
    decisionId: string;
    actorId: string;
    decidedAt: string;
  }>,
): SignConceptVersion {
  const decision: ConceptDecision = {
    id: input.decisionId,
    status: "ACCEPTED",
    actorId: input.actorId,
    decidedAt: input.decidedAt,
  };
  return {
    ...concept,
    decision,
    pricingReadiness: pricingReadiness(concept.accuracy, decision),
  };
}

const RENDER_TRANSITIONS: Readonly<Record<RenderStatus, readonly RenderStatus[]>> = {
  QUEUED: ["RUNNING", "CANCELLED"],
  RUNNING: ["QA_PENDING", "FAILED", "CANCELLED"],
  QA_PENDING: ["SUCCEEDED", "REJECTED", "FAILED", "CANCELLED"],
  SUCCEEDED: [],
  REJECTED: [],
  FAILED: [],
  CANCELLED: [],
};

export function advanceRenderJob<T extends RenderJob>(
  job: T,
  nextStatus: RenderStatus,
): T & Readonly<{ status: RenderStatus }> {
  if (!RENDER_TRANSITIONS[job.status].includes(nextStatus)) {
    throw new Error("INVALID_RENDER_TRANSITION");
  }
  return { ...job, status: nextStatus };
}

function pricingReadiness(
  accuracy: MockupAccuracy,
  decision: ConceptDecision | null,
): PricingReadiness {
  if (accuracy === "VISUAL_ONLY") {
    return { ready: false, reason: "REFERENCE_MEASUREMENT_REQUIRED" };
  }
  if (accuracy !== "FIELD_CALIBRATED") {
    return { ready: false, reason: "CALIBRATION_REVIEW_REQUIRED" };
  }
  if (decision?.status !== "ACCEPTED") {
    return { ready: false, reason: "CONCEPT_ACCEPTANCE_REQUIRED" };
  }
  return { ready: true };
}

function validatePlacement(placement: PlacementVersion) {
  if (
    !isNormalized(placement.anchorX) ||
    !isNormalized(placement.anchorY) ||
    !Number.isFinite(placement.widthRatio) ||
    placement.widthRatio <= 0 ||
    placement.widthRatio > 1 ||
    (placement.widthInches !== null &&
      (!Number.isFinite(placement.widthInches) || placement.widthInches <= 0)) ||
    !Number.isFinite(placement.rotationDegrees) ||
    placement.rotationDegrees < -180 ||
    placement.rotationDegrees > 180
  ) {
    throw new Error("INVALID_PLACEMENT");
  }
}

function isNormalized(value: number) {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}
