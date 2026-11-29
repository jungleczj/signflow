import { describe, expect, it } from "vitest";
import type { MockupPromptSpec } from "@signflow/vertical-signage";
import { buildMockupRenderPlan } from "./mockup-render-plan";

const placement = {
  centerX: 0.5,
  centerY: 0.5,
  widthRatio: 0.4,
  rotationDegrees: 0,
};

const spec: MockupPromptSpec = {
  signType: "Channel Letters",
  fabrication: "Channel Letters",
  material: "Acrylic",
  mounting: "Flush Mount",
  lighting: "Halo",
  face: { enabled: true, color: { source: "ARTWORK" } },
  return: { enabled: true, color: { source: "ARTWORK" } },
  led: { enabled: true, color: { source: "ARTWORK" } },
  backer: { enabled: false },
};

const base = {
  cleanPlateHash: "a".repeat(64),
  artworkHash: "b".repeat(64),
  spec,
  placement,
  sourceScene: "NIGHT" as const,
  nightRequested: true,
};

describe("mockup render plan", () => {
  it("freezes one artwork element and both requested views", () => {
    const plan = buildMockupRenderPlan(base);
    expect(plan).toMatchObject({
      version: 1,
      sourceScene: "NIGHT",
      views: ["DAY", "NIGHT"],
      elements: [
        {
          kind: "artwork",
          sourceHash: base.artworkHash,
          placement,
          bounds: { x: 0, y: 0, width: 1, height: 1 },
        },
      ],
      inputHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
    expect(buildMockupRenderPlan(base).inputHash).toBe(plan.inputHash);
  });

  it("keeps every text and artwork source and geometry independent", () => {
    const line = {
      id: "a",
      text: "A",
      signType: "Channel Letters" as const,
      fontFamily: "Inter" as const,
      fontWeight: 400 as const,
      outline: 0,
      spacing: 0,
      lighting: "Halo" as const,
      mount: "Flush Mount" as const,
      material: "Acrylic" as const,
      faceColor: "#ff0000",
      returnColor: "#000000",
      ledColor: "#ffffff",
      placement: { ...placement, centerX: 0.25 },
      fontHash: "c".repeat(64),
      pathHash: "d".repeat(64),
      bounds: { x: 0, y: 0, width: 0.5, height: 1 },
    };
    const artwork = {
      artworkVersionId: "42",
      sourceHash: "e".repeat(64),
      placement: { ...placement, centerX: 0.75 },
      bounds: { x: 0.5, y: 0, width: 0.5, height: 1 },
      spec,
    };
    const plan = buildMockupRenderPlan({
      ...base,
      spec: {
        ...spec,
        composition: {
          version: 1,
          artworkHash: base.artworkHash,
          widthPixels: 100,
          heightPixels: 50,
          textLines: [line],
          artworkElements: [artwork],
        },
      },
    });
    expect(plan.elements.map((element) => element.sourceHash)).toEqual([
      line.pathHash,
      artwork.sourceHash,
    ]);
    expect(plan.elements.map((element) => element.bounds.x)).toEqual([0, 0.5]);
    expect(plan.elements.map((element) => element.placement.centerX)).toEqual([
      0.25, 0.75,
    ]);
  });

  it("rejects a stale card base before rendering", () => {
    expect(() =>
      buildMockupRenderPlan({
        ...base,
        cardUpdate: {
          kind: "artwork",
          id: "42",
          expectedCurrentJobId: "91",
        },
        parentJobId: "90",
      }),
    ).toThrow("MOCKUP_CARD_BASE_INVALID");
  });
});
