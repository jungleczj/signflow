import { createHash } from "node:crypto";
import {
  mockupTextLineSpec,
  type MockupTextComposition,
  type MockupPromptPlacement,
  type MockupPromptSpec,
} from "@signflow/vertical-signage";
import type { MockupCardUpdate } from "./mockup-card-update";

type Bounds = Readonly<{ x: number; y: number; width: number; height: number }>;

export type MockupRenderElement = Readonly<{
  label: string;
  kind: "text" | "artwork";
  sourceHash: string;
  spec: Omit<MockupPromptSpec, "composition">;
  placement: MockupPromptPlacement;
  bounds: Bounds;
}>;

export type MockupRenderPlan = Readonly<{
  version: 1;
  inputHash: string;
  sourceScene: "DAY" | "NIGHT" | null;
  cleanPlateHash: string;
  artworkHash: string;
  placement: MockupPromptPlacement;
  elements: readonly MockupRenderElement[];
  views: readonly ("DAY" | "NIGHT")[];
  cardUpdate: MockupCardUpdate | null;
  parentJobId: string | null;
}>;

/** Normalizes every saved sign input into one frozen element-level contract. */
export function buildMockupRenderPlan(
  input: Readonly<{
    cleanPlateHash: string;
    artworkHash: string;
    spec: MockupPromptSpec;
    placement: MockupPromptPlacement;
    sourceScene: "DAY" | "NIGHT" | null;
    nightRequested: boolean;
    cardUpdate?: MockupCardUpdate;
    parentJobId?: string | null;
  }>,
): MockupRenderPlan {
  const composition: MockupTextComposition | undefined = input.spec.composition;
  if (composition && composition.artworkHash !== input.artworkHash)
    throw new Error("MOCKUP_TEXT_COMPOSITION_ARTWORK_MISMATCH");
  const parentJobId = input.parentJobId ?? null;
  if (input.cardUpdate && input.cardUpdate.expectedCurrentJobId !== parentJobId)
    throw new Error("MOCKUP_CARD_BASE_INVALID");
  const elements: MockupRenderElement[] = composition
    ? [
        ...composition.textLines.map((line, index) => ({
          label: `text-${index + 1}`,
          kind: "text" as const,
          sourceHash: line.pathHash,
          spec: mockupTextLineSpec(line),
          placement: line.placement,
          bounds: line.bounds,
        })),
        ...composition.artworkElements.map((element, index) => ({
          label: `artwork-${index + 1}`,
          kind: "artwork" as const,
          sourceHash: element.sourceHash,
          spec: element.spec,
          placement: element.placement,
          bounds: element.bounds,
        })),
      ]
    : [
        {
          label: "artwork-1",
          kind: "artwork",
          sourceHash: input.artworkHash,
          spec: input.spec,
          placement: input.placement,
          bounds: { x: 0, y: 0, width: 1, height: 1 },
        },
      ];
  if (elements.length === 0) throw new Error("MOCKUP_RENDER_PLAN_EMPTY");
  const body = {
    version: 1 as const,
    sourceScene: input.sourceScene,
    cleanPlateHash: input.cleanPlateHash,
    artworkHash: input.artworkHash,
    placement: input.placement,
    elements,
    views: input.nightRequested
      ? (["DAY", "NIGHT"] as const)
      : (["DAY"] as const),
    cardUpdate: input.cardUpdate ?? null,
    parentJobId,
  };
  return {
    ...body,
    inputHash: createHash("sha256").update(JSON.stringify(body)).digest("hex"),
  };
}
