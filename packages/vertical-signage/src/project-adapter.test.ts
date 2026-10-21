import { PROJECT_MILESTONES } from "@signflow/workflow-core";
import { describe, expect, it } from "vitest";

import {
  signageProjectRegistration,
  validateSignageProjectPayload,
} from "./project-adapter";

const maps = [
  { clientMapId: "satellite" },
  { clientMapId: "floor-plan" },
] as const;

const payload = {
  surveyorUserIds: [" surveyor-01 ", "surveyor-02"],
  surveyorRosterIds: [" 8 ", "9"],
  signs: [
    {
      clientSignId: " entrance-sign ",
      name: " Main entrance ",
      color: "#aa22ff",
      pinShape: "MONUMENT",
      border: true,
      pinLabel: " M1 ",
      placements: [
        { clientMapId: "satellite", x: 0.25, y: 0.75 },
        { clientMapId: "floor-plan", x: 1, y: 0 },
      ],
    },
  ],
} as const;

describe("validateSignageProjectPayload", () => {
  it("accepts the observed diamond map-pin shape", () => {
    const result = validateSignageProjectPayload(
      {
        ...payload,
        signs: [{ ...payload.signs[0], pinShape: "DIAMOND" }],
      },
      maps,
    );

    expect(result.ok).toBe(true);
  });
  it("returns deterministic normalized Sign and map-placement rows", () => {
    expect(validateSignageProjectPayload(payload, maps)).toEqual({
      ok: true,
      payload: {
        surveyorUserIds: ["surveyor-01", "surveyor-02"],
        surveyorRosterIds: ["8", "9"],
        signs: [
          {
            clientSignId: "entrance-sign",
            name: "Main entrance",
            color: "#AA22FF",
            pinShape: "MONUMENT",
            border: true,
            pinLabel: "M1",
            placements: [
              { clientMapId: "satellite", x: 0.25, y: 0.75 },
              { clientMapId: "floor-plan", x: 1, y: 0 },
            ],
          },
        ],
      },
      rows: {
        surveyors: [{ userId: "surveyor-01" }, { userId: "surveyor-02" }],
        rosterSurveyors: [{ rosterId: "8" }, { rosterId: "9" }],
        signs: [
          {
            clientSignId: "entrance-sign",
            name: "Main entrance",
            color: "#AA22FF",
            pinShape: "MONUMENT",
            border: true,
            pinLabel: "M1",
          },
        ],
        placements: [
          {
            clientSignId: "entrance-sign",
            clientMapId: "satellite",
            x: 0.25,
            y: 0.75,
          },
          {
            clientSignId: "entrance-sign",
            clientMapId: "floor-plan",
            x: 1,
            y: 0,
          },
        ],
      },
    });
  });

  it.each([
    [
      "INVALID_COLOR",
      { ...payload, signs: [{ ...payload.signs[0], color: "purple" }] },
      maps,
    ],
    [
      "INVALID_PIN_LABEL",
      { ...payload, signs: [{ ...payload.signs[0], pinLabel: "LONG" }] },
      maps,
    ],
    [
      "INVALID_COORDINATE",
      {
        ...payload,
        signs: [
          {
            ...payload.signs[0],
            placements: [{ clientMapId: "satellite", x: -0.01, y: 0.5 }],
          },
        ],
      },
      maps,
    ],
    [
      "UNKNOWN_MAP",
      {
        ...payload,
        signs: [
          {
            ...payload.signs[0],
            placements: [{ clientMapId: "missing-map", x: 0.5, y: 0.5 }],
          },
        ],
      },
      maps,
    ],
    [
      "DUPLICATE_PLACEMENT",
      {
        ...payload,
        signs: [
          {
            ...payload.signs[0],
            placements: [
              { clientMapId: "satellite", x: 0.1, y: 0.2 },
              { clientMapId: "satellite", x: 0.3, y: 0.4 },
            ],
          },
        ],
      },
      maps,
    ],
  ] as const)("rejects %s without returning partial rows", (code, value, inputMaps) => {
    const result = validateSignageProjectPayload(value, inputMaps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.map((issue) => issue.code)).toContain(code);
      expect(result).not.toHaveProperty("rows");
    }
  });

  it("rejects duplicate Sign identities after trimming", () => {
    const result = validateSignageProjectPayload(
      {
        ...payload,
        signs: [
          payload.signs[0],
          { ...payload.signs[0], clientSignId: "entrance-sign", placements: [] },
        ],
      },
      maps,
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.map((issue) => issue.code)).toContain("DUPLICATE_SIGN");
    }
  });

  it("rejects duplicate or blank Surveyor identities after trimming", () => {
    const result = validateSignageProjectPayload(
      { ...payload, surveyorUserIds: ["surveyor-01", " surveyor-01 ", " "] },
      maps,
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.map((issue) => issue.code)).toContain(
        "DUPLICATE_SURVEYOR",
      );
      expect(result.issues.map((issue) => issue.code)).toContain(
        "INVALID_SURVEYOR_ID",
      );
    }
  });

  it("rejects duplicate or non-numeric roster Surveyor identities", () => {
    const result = validateSignageProjectPayload(
      { ...payload, surveyorRosterIds: ["8", "08", "8"] },
      maps,
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.map((issue) => issue.code)).toContain("INVALID_SURVEYOR_ID");
      expect(result.issues.map((issue) => issue.code)).toContain("DUPLICATE_SURVEYOR");
    }
  });

  it("rejects structurally invalid unknown input", () => {
    expect(validateSignageProjectPayload({ signs: "not-an-array" }, maps)).toEqual({
      ok: false,
      issues: [{ code: "INVALID_STRUCTURE", path: "signs" }],
    });
  });
});

describe("signageProjectRegistration", () => {
  it("maps the eight stable milestones into the accepted 4+1 task surfaces", () => {
    expect(signageProjectRegistration).toEqual({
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
    });

    expect(Object.values(signageProjectRegistration.stages).flat()).toEqual(
      PROJECT_MILESTONES,
    );
  });
});
