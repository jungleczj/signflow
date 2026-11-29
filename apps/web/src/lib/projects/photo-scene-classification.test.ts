import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

const state = vi.hoisted(() => ({
  calls: [] as string[],
  known: true,
  schemaAvailable: true,
}));
vi.mock("server-only", () => ({}));
vi.mock("../supabase/server-secret", () => ({
  createServerSecretSupabaseClient: () => ({
    rpc: async (name: string) => {
      state.calls.push(name);
      if (name === "claim_photo_scene")
        return { data: { state: "AMBIGUOUS" }, error: null };
      if (name === "read_photo_scene_uncertain_outcome")
        return state.schemaAvailable
          ? { data: state.known, error: null }
          : { data: null, error: { code: "PGRST202" } };
      throw new Error(`Unexpected RPC: ${name}`);
    },
  }),
}));

import {
  ensurePhotoSceneClassification,
  preparePhotoSceneModelInput,
} from "./photo-scene-classification";

it.each([
  ["png", "image/png"],
  ["jpeg", "image/jpeg"],
  ["webp", "image/webp"],
] as const)(
  "keeps a %s source in that format for photo scene classification",
  async (format, mimeType) => {
    const source = sharp({
      create: {
        width: 120,
        height: 80,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 0 },
      },
    });
    const bytes = await (
      format === "png"
        ? source.png()
        : format === "jpeg"
          ? source.jpeg()
          : source.webp({ lossless: true })
    ).toBuffer();
    const result = await preparePhotoSceneModelInput(bytes, 2 * 1024 * 1024);
    expect(result.mimeType).toBe(mimeType);
    expect((await sharp(result.bytes).metadata()).format).toBe(format);
    if (format !== "jpeg") {
      const pixel = await sharp(result.bytes).ensureAlpha().raw().toBuffer();
      expect(pixel[3]).toBe(0);
    }
  },
);

describe("saved photo scene outcomes", () => {
  beforeEach(() => {
    state.calls = [];
    state.known = true;
    state.schemaAvailable = true;
  });

  it("uses the unclassified render path for a confirmed low-confidence model result without another paid call", async () => {
    await expect(ensurePhotoSceneClassification("23")).resolves.toBeNull();
    expect(state.calls).toEqual([
      "claim_photo_scene",
      "read_photo_scene_uncertain_outcome",
    ]);
  });

  it("keeps an ambiguous paid submission blocked when there is no confirmed model result", async () => {
    state.known = false;
    await expect(ensurePhotoSceneClassification("23")).rejects.toThrow(
      "PHOTO_SCENE_PAID_SUBMISSION_AMBIGUOUS",
    );
  });

  it("keeps the paid submission blocked until the scoped read function is installed", async () => {
    state.schemaAvailable = false;
    await expect(ensurePhotoSceneClassification("23")).rejects.toThrow(
      "PHOTO_SCENE_PAID_SUBMISSION_AMBIGUOUS",
    );
  });
});
