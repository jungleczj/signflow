import { expect, it } from "vitest";
import { DEFAULT_CABINET } from "@signflow/vertical-signage/mockup-cabinet";
import {
  prepareMockupTextComposition,
  type MockupTextPreparationDependencies,
} from "./mockup-text-prepare";
import { verifyMockupTextGeneration } from "./mockup-text-generation-verify";
import { handleMockupGenerationStart } from "./mockup-generation-http";
import type { MockupTextLineInput } from "@signflow/vertical-signage";
const line: MockupTextLineInput = {
  id: "one",
  text: "OAK",
  signType: "Channel Letters",
  fontFamily: "Inter",
  fontWeight: 400,
  outline: 0,
  spacing: 0,
  lighting: "Halo",
  mount: "Flush Mount",
  material: "Acrylic",
  faceColor: "#448822",
  returnColor: "#111111",
  ledColor: "#FFFFFF",
  placement: {
    centerX: 0.5,
    centerY: 0.3,
    widthRatio: 0.4,
    rotationDegrees: 0,
  },
};
async function fixture(textLine: MockupTextLineInput = line) {
  const prepared = await prepareMockupTextComposition({
    photoWidth: 1000,
    photoHeight: 600,
    textLines: [textLine],
    artworkElements: [],
  });
  const workspace = {
    projectId: "42",
    organizationId: "7",
    signs: [
      {
        id: "8",
        name: "Store",
        photos: [
          {
            id: "19",
            content_hash: "a".repeat(64),
            mime_type: "image/png",
            width_pixels: 1000,
            height_pixels: 600,
            created_at: "2026-11-01T00:00:00Z",
          },
        ],
        artworks: [
          {
            id: "95",
            photo_version_id: "19",
            content_hash: prepared.composition.artworkHash,
            mime_type: "image/svg+xml",
            width_pixels: prepared.composition.widthPixels,
            height_pixels: prepared.composition.heightPixels,
            created_at: "2026-11-01T00:00:00Z",
          },
        ],
        measurements: [],
        cleanups: [],
        concepts: [],
      },
    ],
  };
  const d: MockupTextPreparationDependencies = {
    verifiedActorUserId: async () => "actor",
    findActiveMembership: async () => ({
      organizationId: "7",
      actorUserId: "actor",
      role: "owner",
    }),
    loadWorkspace: async () => workspace,
    downloadAsset: async () =>
      new Blob([prepared.svg], { type: "image/svg+xml" }),
  };
  const input = {
    actorUserId: "actor",
    projectId: "42",
    signId: "8",
    photoVersionId: "19",
    artworkVersionId: "95",
    spec: prepared.spec,
    placement: prepared.placement,
  };
  return { prepared, workspace, d, input };
}
it("rebuilds a cabinet text face and rejects a mismatched primary cabinet before queueing", async () => {
  const { d, input } = await fixture({
    ...line,
    cabinet: DEFAULT_CABINET,
    signType: "Cabinet/Lightbox Sign",
    lighting: "Front-lit",
    returnColor: DEFAULT_CABINET.bodyColor,
  });
  await expect(verifyMockupTextGeneration(input, d)).resolves.toBeUndefined();
  await expect(
    verifyMockupTextGeneration(
      {
        ...input,
        spec: { ...input.spec, cabinet: { ...DEFAULT_CABINET, artX: 20 } },
      },
      d,
    ),
  ).rejects.toThrow("MOCKUP_TEXT_COMPOSITION_ARTWORK_MISMATCH");
});
it("rebuilds the real font/path geometry and verifies the active frozen composite", async () => {
  const { d, input } = await fixture();
  await expect(verifyMockupTextGeneration(input, d)).resolves.toBeUndefined();
  const reordered = {
    ...input,
    placement: {
      rotationDegrees: input.placement.rotationDegrees,
      widthRatio: input.placement.widthRatio,
      centerY: input.placement.centerY,
      centerX: input.placement.centerX,
      heightRatio: input.placement.heightRatio,
    },
  };
  await expect(
    verifyMockupTextGeneration(reordered, d),
  ).resolves.toBeUndefined();
});
it("rejects forged text/path metadata, asset bytes or foreign artwork IDs before queuing", async () => {
  const { d, input } = await fixture();
  await expect(
    verifyMockupTextGeneration({ ...input, artworkVersionId: "999" }, d),
  ).rejects.toThrow("MOCKUP_TEXT_SOURCE_NOT_CURRENT");
  await expect(
    verifyMockupTextGeneration(
      {
        ...input,
        spec: {
          ...input.spec,
          composition: {
            ...input.spec.composition!,
            textLines: input.spec.composition!.textLines.map((l) => ({
              ...l,
              pathHash: "c".repeat(64),
            })),
          },
        },
      },
      d,
    ),
  ).rejects.toThrow("MOCKUP_TEXT_COMPOSITION_ARTWORK_MISMATCH");
  await expect(
    verifyMockupTextGeneration(input, {
      ...d,
      downloadAsset: async () => new Blob(["changed"]),
    }),
  ).rejects.toThrow("MOCKUP_TEXT_COMPOSITION_ARTWORK_MISMATCH");
});
it("does not queue a composition when verification is absent or source validation fails", async () => {
  const { input } = await fixture();
  let starts = 0;
  const request = () =>
    new Request("https://signflow.test/generate", {
      method: "POST",
      headers: { "idempotency-key": "composition-one" },
      body: JSON.stringify({
        ...input,
        cleanupVersionId: null,
        nightView: false,
      }),
    });
  const d = {
    verifiedActorUserId: async () => "actor",
    startJob: async () => {
      starts++;
      return { id: "20", status: "QUEUED", replayed: false };
    },
    readJob: async () => null,
    scheduleJob: () => {},
  };
  expect((await handleMockupGenerationStart(request(), "42", d)).status).toBe(
    503,
  );
  expect(
    (
      await handleMockupGenerationStart(request(), "42", {
        ...d,
        verifyTextComposition: async () => {
          throw new Error("refused");
        },
      })
    ).status,
  ).toBe(409);
  expect(starts).toBe(0);
});
