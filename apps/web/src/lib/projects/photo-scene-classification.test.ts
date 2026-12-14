import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { createHash } from "node:crypto";

const state = vi.hoisted(() => ({
  calls: [] as string[],
  known: true,
  schemaAvailable: true,
  claim: null as unknown,
  recordFailure: false,
  recordArgs: null as Record<string, unknown> | null,
}));
vi.mock("server-only", () => ({}));
vi.mock("../supabase/server-secret", () => ({
  createServerSecretSupabaseClient: () => ({
    rpc: async (name: string, args?: Record<string, unknown>) => {
      state.calls.push(name);
      if (name === "claim_photo_scene")
        return { data: state.claim ?? { state: "AMBIGUOUS" }, error: null };
      if (name === "record_ai_image_request_prompt") {
        state.recordArgs = args ?? null;
        return state.recordFailure
          ? { data: null, error: { code: "fixture-db-unavailable" } }
          : {
              data: (args?.p_request as { requestId: string }).requestId,
              error: null,
            };
      }
      if (name === "begin_photo_scene_call" || name === "fail_photo_scene")
        return { data: true, error: null };
      if (name === "record_photo_scene") return { data: "DAY", error: null };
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
    state.claim = null;
    state.recordFailure = false;
    state.recordArgs = null;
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

it.each([false, true])(
  "records upload-time scene prompts before paying for classification (record failure=%s)",
  async (recordFailure) => {
    const bytes = await sharp({
      create: { width: 20, height: 12, channels: 3, background: "white" },
    })
      .png()
      .toBuffer();
    const hash = createHash("sha256").update(bytes).digest("hex");
    state.calls = [];
    state.recordFailure = recordFailure;
    state.recordArgs = null;
    state.claim = {
      state: "CLAIMED",
      photoVersionId: "23",
      claimToken: "00000000-0000-4000-8000-000000000023",
      path: `7/project-assets/${hash}`,
      hash,
      mimeType: "image/png",
      profile: {
        routeKey: "image.photo.scene_classify",
        provider: "GOOGLE",
        modelId: "gemini-3.8-flash",
        status: "APPROVED",
        evaluatedAt: "2026-11-20T00:00:00Z",
        endpoint:
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
        timeoutMs: 1000,
        maxInputBytes: 2097152,
        maxOutputBytes: 4096,
      },
    };
    vi.stubEnv("GEMINI_API_KEY", "scene-fixture-key");
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) => {
        expect(state.calls).toEqual([
          "claim_photo_scene",
          "record_ai_image_request_prompt",
          "begin_photo_scene_call",
        ]);
        const record = state.recordArgs?.p_request as { promptText: string };
        expect(record.promptText).toBe(
          JSON.parse(String(init?.body)).contents[0].parts[0].text,
        );
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  { text: JSON.stringify({ scene: "DAY", confidence: 0.99 }) },
                ],
              },
            },
          ],
        });
      },
    );
    try {
      if (recordFailure) {
        await expect(
          ensurePhotoSceneClassification("23", bytes, fetcher),
        ).rejects.toThrow("AI_PROMPT_WRITE_UNCONFIRMED");
        expect(fetcher).not.toHaveBeenCalled();
        expect(state.calls).not.toContain("begin_photo_scene_call");
      } else {
        await expect(
          ensurePhotoSceneClassification("23", bytes, fetcher),
        ).resolves.toBe("DAY");
        expect(fetcher).toHaveBeenCalledOnce();
      }
      expect(state.recordArgs).toMatchObject({
        p_job_kind: "PHOTO",
        p_job_id: "23",
        p_stage: "CLASSIFY",
        p_mode: "SOURCE",
      });
      expect(JSON.stringify(state.recordArgs)).not.toContain(
        "scene-fixture-key",
      );
    } finally {
      state.claim = null;
      state.recordFailure = false;
      vi.unstubAllEnvs();
    }
  },
);
