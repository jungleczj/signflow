import {
  PROJECT_MILESTONES,
  type ProjectMilestone,
} from "@signflow/workflow-core";

export type SignageProjectPayload = Readonly<{
  surveyorUserIds: readonly string[];
  surveyorRosterIds: readonly string[];
  signs: readonly Readonly<{
    clientSignId: string;
    name: string;
    color: string;
    pinShape: "MONUMENT" | "WALL" | "PYLON" | "DIAMOND";
    border: boolean;
    pinLabel: string;
    placements: readonly Readonly<{
      clientMapId: string;
      x: number;
      y: number;
    }>[];
  }>[];
}>;

export type SignageProjectIssueCode =
  | "INVALID_STRUCTURE"
  | "INVALID_SURVEYOR_ID"
  | "DUPLICATE_SURVEYOR"
  | "INVALID_SIGN_ID"
  | "DUPLICATE_SIGN"
  | "INVALID_NAME"
  | "INVALID_COLOR"
  | "INVALID_PIN_SHAPE"
  | "INVALID_BORDER"
  | "INVALID_PIN_LABEL"
  | "INVALID_MAP_ID"
  | "UNKNOWN_MAP"
  | "DUPLICATE_PLACEMENT"
  | "INVALID_COORDINATE";

export type SignageProjectValidationIssue = Readonly<{
  code: SignageProjectIssueCode;
  path: string;
}>;

export type NormalizedSignageProjectRows = Readonly<{
  surveyors: readonly Readonly<{ userId: string }>[];
  rosterSurveyors: readonly Readonly<{ rosterId: string }>[];
  signs: readonly Readonly<{
    clientSignId: string;
    name: string;
    color: string;
    pinShape: "MONUMENT" | "WALL" | "PYLON" | "DIAMOND";
    border: boolean;
    pinLabel: string;
  }>[];
  placements: readonly Readonly<{
    clientSignId: string;
    clientMapId: string;
    x: number;
    y: number;
  }>[];
}>;

export type SignageProjectValidationResult =
  | Readonly<{
      ok: true;
      payload: SignageProjectPayload;
      rows: NormalizedSignageProjectRows;
    }>
  | Readonly<{
      ok: false;
      issues: readonly SignageProjectValidationIssue[];
    }>;

type InputMap = Readonly<{ clientMapId: string }>;
type PinShape = SignageProjectPayload["signs"][number]["pinShape"];

const PIN_SHAPES = new Set<PinShape>([
  "MONUMENT",
  "WALL",
  "PYLON",
  "DIAMOND",
]);
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export const signageProjectRegistration = {
  verticalKey: "SIGNAGE",
  stages: {
    details: ["details_complete", "codes_ready"],
    survey: ["survey_complete"],
    mockups: ["concept_selected"],
    proposal: [
      "pricing_frozen",
      "proposal_published",
      "agreement_executed",
    ],
    production: ["handoff_released"],
  },
} as const satisfies Readonly<{
  verticalKey: "SIGNAGE";
  stages: Readonly<Record<string, readonly ProjectMilestone[]>>;
}>;

const registeredMilestones = Object.values(
  signageProjectRegistration.stages,
).flat();
if (
  registeredMilestones.length !== PROJECT_MILESTONES.length ||
  registeredMilestones.some(
    (milestone, index) => milestone !== PROJECT_MILESTONES[index],
  )
) {
  throw new Error("Signage Project stage mapping must preserve Workflow Core milestones");
}

export function validateSignageProjectPayload(
  value: unknown,
  inputMaps: readonly InputMap[],
): SignageProjectValidationResult {
  if (!isRecord(value) || !Array.isArray(value.signs)) {
    return {
      ok: false,
      issues: [{ code: "INVALID_STRUCTURE", path: "signs" }],
    };
  }
  if (!Array.isArray(value.surveyorUserIds)) {
    return {
      ok: false,
      issues: [{ code: "INVALID_STRUCTURE", path: "surveyorUserIds" }],
    };
  }
  if (value.surveyorRosterIds !== undefined && !Array.isArray(value.surveyorRosterIds)) {
    return {
      ok: false,
      issues: [{ code: "INVALID_STRUCTURE", path: "surveyorRosterIds" }],
    };
  }

  const issues: SignageProjectValidationIssue[] = [];
  const surveyors: Array<NormalizedSignageProjectRows["surveyors"][number]> = [];
  const rosterSurveyors: Array<NormalizedSignageProjectRows["rosterSurveyors"][number]> = [];
  const signs: Array<NormalizedSignageProjectRows["signs"][number]> = [];
  const placements: Array<
    NormalizedSignageProjectRows["placements"][number]
  > = [];
  const knownMapIds = new Set(
    inputMaps.map((map) => map.clientMapId.trim()).filter(Boolean),
  );
  const knownSignIds = new Set<string>();
  const knownSurveyorIds = new Set<string>();
  const knownRosterSurveyorIds = new Set<string>();

  value.surveyorUserIds.forEach((candidate, surveyorIndex) => {
    const userId = normalizedText(candidate);
    const path = `surveyorUserIds[${surveyorIndex}]`;
    if (!userId) {
      issues.push({ code: "INVALID_SURVEYOR_ID", path });
    } else if (knownSurveyorIds.has(userId)) {
      issues.push({ code: "DUPLICATE_SURVEYOR", path });
    } else {
      knownSurveyorIds.add(userId);
      surveyors.push({ userId });
    }
  });

  (value.surveyorRosterIds ?? []).forEach((candidate, surveyorIndex) => {
    const rosterId = normalizedText(candidate);
    const path = `surveyorRosterIds[${surveyorIndex}]`;
    if (!/^[1-9]\d*$/.test(rosterId)) {
      issues.push({ code: "INVALID_SURVEYOR_ID", path });
    } else if (knownRosterSurveyorIds.has(rosterId)) {
      issues.push({ code: "DUPLICATE_SURVEYOR", path });
    } else {
      knownRosterSurveyorIds.add(rosterId);
      rosterSurveyors.push({ rosterId });
    }
  });

  value.signs.forEach((candidate, signIndex) => {
    const signPath = `signs[${signIndex}]`;
    if (!isRecord(candidate) || !Array.isArray(candidate.placements)) {
      issues.push({ code: "INVALID_STRUCTURE", path: signPath });
      return;
    }

    const clientSignId = normalizedText(candidate.clientSignId);
    const name = normalizedText(candidate.name);
    const color = normalizedText(candidate.color).toUpperCase();
    const pinShape = candidate.pinShape;
    const border = candidate.border;
    const pinLabel = normalizedText(candidate.pinLabel);

    if (!clientSignId) {
      issues.push({ code: "INVALID_SIGN_ID", path: `${signPath}.clientSignId` });
    } else if (knownSignIds.has(clientSignId)) {
      issues.push({ code: "DUPLICATE_SIGN", path: `${signPath}.clientSignId` });
    } else {
      knownSignIds.add(clientSignId);
    }
    if (!name) {
      issues.push({ code: "INVALID_NAME", path: `${signPath}.name` });
    }
    if (!HEX_COLOR.test(color)) {
      issues.push({ code: "INVALID_COLOR", path: `${signPath}.color` });
    }
    if (typeof pinShape !== "string" || !PIN_SHAPES.has(pinShape as PinShape)) {
      issues.push({ code: "INVALID_PIN_SHAPE", path: `${signPath}.pinShape` });
    }
    if (typeof border !== "boolean") {
      issues.push({ code: "INVALID_BORDER", path: `${signPath}.border` });
    }
    if (unicodeLength(pinLabel) < 1 || unicodeLength(pinLabel) > 3) {
      issues.push({ code: "INVALID_PIN_LABEL", path: `${signPath}.pinLabel` });
    }

    const placementMapIds = new Set<string>();
    candidate.placements.forEach((placement, placementIndex) => {
      const placementPath = `${signPath}.placements[${placementIndex}]`;
      if (!isRecord(placement)) {
        issues.push({ code: "INVALID_STRUCTURE", path: placementPath });
        return;
      }

      const clientMapId = normalizedText(placement.clientMapId);
      if (!clientMapId) {
        issues.push({ code: "INVALID_MAP_ID", path: `${placementPath}.clientMapId` });
      } else if (!knownMapIds.has(clientMapId)) {
        issues.push({ code: "UNKNOWN_MAP", path: `${placementPath}.clientMapId` });
      }
      if (clientMapId && placementMapIds.has(clientMapId)) {
        issues.push({
          code: "DUPLICATE_PLACEMENT",
          path: `${placementPath}.clientMapId`,
        });
      } else if (clientMapId) {
        placementMapIds.add(clientMapId);
      }

      if (!isNormalizedCoordinate(placement.x)) {
        issues.push({ code: "INVALID_COORDINATE", path: `${placementPath}.x` });
      }
      if (!isNormalizedCoordinate(placement.y)) {
        issues.push({ code: "INVALID_COORDINATE", path: `${placementPath}.y` });
      }

      if (
        clientSignId &&
        clientMapId &&
        isNormalizedCoordinate(placement.x) &&
        isNormalizedCoordinate(placement.y)
      ) {
        placements.push({
          clientSignId,
          clientMapId,
          x: placement.x,
          y: placement.y,
        });
      }
    });

    if (
      clientSignId &&
      name &&
      HEX_COLOR.test(color) &&
      typeof pinShape === "string" &&
      PIN_SHAPES.has(pinShape as PinShape) &&
      typeof border === "boolean" &&
      unicodeLength(pinLabel) >= 1 &&
      unicodeLength(pinLabel) <= 3
    ) {
      signs.push({
        clientSignId,
        name,
        color,
        pinShape: pinShape as PinShape,
        border,
        pinLabel,
      });
    }
  });

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  const normalizedPayload: SignageProjectPayload = {
    surveyorUserIds: surveyors.map((surveyor) => surveyor.userId),
    surveyorRosterIds: rosterSurveyors.map((surveyor) => surveyor.rosterId),
    signs: signs.map((sign) => ({
      ...sign,
      placements: placements
        .filter((placement) => placement.clientSignId === sign.clientSignId)
        .map(({ clientMapId, x, y }) => ({ clientMapId, x, y })),
    })),
  };

  return {
    ok: true,
    payload: normalizedPayload,
    rows: { surveyors, rosterSurveyors, signs, placements },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizedText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function unicodeLength(value: string): number {
  return Array.from(value).length;
}

function isNormalizedCoordinate(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1
  );
}
