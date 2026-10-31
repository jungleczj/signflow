import { createHash } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  executeMockupGenerationJob,
  makePlacementReference,
  type MockupGenerationClaim,
  type MockupGenerationWorkerDependencies,
} from "./mockup-generation-worker";

const hash = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");

async function fixture() {
  const clean = new Uint8Array(
    await sharp({
      create: { width: 100, height: 80, channels: 3, background: "#ffffff" },
    })
      .composite([
        {
          input: Buffer.from(
            '<svg width="100" height="80"><path d="M4 17H96" stroke="#777" stroke-width="2"/><path d="M15 5V75" stroke="#999" stroke-width="2"/><rect x="76" y="48" width="19" height="24" fill="#b7c3cc" stroke="#252a30" stroke-width="2"/><path d="M85.5 49V71M77 60H94" stroke="#252a30" stroke-width="2"/></svg>',
          ),
        },
      ])
      .png()
      .toBuffer(),
  );
  const artwork = new Uint8Array(
    await sharp({
      create: { width: 30, height: 10, channels: 4, background: "#cc00cc" },
    })
      .png()
      .toBuffer(),
  );
  const rendered = new Uint8Array(
    await sharp(clean)
      .composite([{ input: Buffer.from(artwork), left: 35, top: 25 }])
      .png()
      .toBuffer(),
  );
  const claim: MockupGenerationClaim = {
    jobId: "9",
    leaseToken: "00000000-0000-4000-8000-000000000001",
    organizationId: "7",
    projectId: "11",
    signId: "39",
    photoVersionId: "19",
    cleanupVersionId: "22",
    artworkVersionId: "43",
    cleanPlate: {
      path: `7/project-assets/${hash(clean)}`,
      hash: hash(clean),
      mimeType: "image/png",
    },
    artwork: {
      path: `7/project-assets/${hash(artwork)}`,
      hash: hash(artwork),
      mimeType: "image/png",
    },
    spec: {
      signType: "Channel Letters",
      fabrication: "Channel Letters",
      material: "Acrylic",
      mounting: "Flush Mount",
      lighting: "Non-illuminated",
      face: { enabled: true, color: { source: "CUSTOM", srgb: "#CC00CC" } },
      return: { enabled: true, color: { source: "CUSTOM", srgb: "#111111" } },
      led: { enabled: false, color: { source: "ARTWORK" } },
      backer: { enabled: false },
    },
    placement: {
      centerX: 0.5,
      centerY: 0.375,
      widthRatio: 0.3,
      rotationDegrees: 0,
    },
    dayPrompt: "Build selected sign",
    nightPrompt: null,
    profile: {
      routeKey: "image.mockup.generate",
      provider: "GOOGLE",
      modelId: "gemini-3.1-flash-image",
      status: "APPROVED",
      evaluatedAt: "2026-10-30T00:00:00Z",
      endpoint:
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-image:generateContent",
      timeoutMs: 30000,
      maxInputBytes: 3_000_000,
      maxOutputBytes: 3_000_000,
      unitCostMicros: null,
    },
  };
  const blobs = new Map<string, Uint8Array>([
    [claim.cleanPlate.path, clean],
    [claim.artwork.path, artwork],
  ]);
  const fetcher = vi.fn(
    async (_input: RequestInfo | URL, _init?: RequestInit) =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: Buffer.from(rendered).toString("base64"),
                  },
                },
              ],
            },
          },
        ],
        usageMetadata: { promptTokenCount: 120, totalTokenCount: 140 },
      }),
  );
  const completeJob = vi.fn(async () => {});
  const d: MockupGenerationWorkerDependencies = {
    apiKey: "test-key",
    fetcher: fetcher as typeof fetch,
    claimJob: vi.fn(async () => claim),
    loadBlob: vi.fn(async (path) => {
      const bytes = blobs.get(path);
      if (!bytes) throw new Error("MOCKUP_ASSET_READ_FAILED");
      return bytes;
    }),
    storeBlob: vi.fn(async (path, bytes) => {
      blobs.set(path, bytes);
    }),
    completeJob,
  };
  return { claim, d, fetcher, completeJob, clean, artwork, rendered };
}

describe("mockup generation worker", () => {
  it("records safe timings through provider, QA, storage and completion", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      const { d } = await fixture();
      expect(await executeMockupGenerationJob("9", "trace-log", d)).toBe(
        "SUCCEEDED",
      );
      const stages = info.mock.calls
        .filter(([event]) => event === "mockup.generation.stage")
        .map(([, fields]) => fields as Record<string, unknown>);
      expect(stages.map((item) => item.stage)).toEqual([
        "claim",
        "blob_load",
        "canonicalize",
        "provider",
        "qa",
        "storage",
        "complete",
      ]);
      expect(
        stages.every(
          (item) =>
            item.traceId === "trace-log" &&
            item.jobId === "9" &&
            typeof item.durationMs === "number",
        ),
      ).toBe(true);
      const logged = JSON.stringify(stages);
      expect(logged).not.toContain("Build selected sign");
      expect(logged).not.toContain("test-key");
      expect(logged).not.toContain("project-assets");
    } finally {
      info.mockRestore();
    }
  });

  it("uses the clean plate, artwork and placement reference, then persists before success", async () => {
    const { d, fetcher, completeJob, rendered } = await fixture();
    expect(await executeMockupGenerationJob("9", "trace-1", d)).toBe(
      "SUCCEEDED",
    );
    expect(fetcher).toHaveBeenCalledOnce();
    const options = fetcher.mock.calls[0];
    const payload = JSON.parse(String(options[1]?.body));
    expect(payload.contents[0].parts).toHaveLength(7);
    expect(d.storeBlob).toHaveBeenCalledWith(
      `7/project-assets/${hash(rendered)}`,
      expect.any(Uint8Array),
    );
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "SUCCEEDED",
        day: expect.objectContaining({ hash: hash(rendered) }),
        night: null,
      }),
    );
    expect(vi.mocked(d.storeBlob).mock.invocationCallOrder[0]).toBeLessThan(
      completeJob.mock.invocationCallOrder[0],
    );
  });

  it("does not repeat a paid request for a claimed or completed job", async () => {
    const { d, fetcher } = await fixture();
    d.claimJob = vi.fn(async () => null);
    expect(await executeMockupGenerationJob("9", "trace-1", d)).toBe("SKIPPED");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("uses the finished DAY result as the NIGHT geometry reference", async () => {
    const { d, claim, rendered, clean, artwork, completeJob } = await fixture();
    d.claimJob = vi.fn(async () => ({
      ...claim,
      nightPrompt: "Build night sign",
    }));
    const replies: Array<(value: Response) => void> = [];
    d.fetcher = vi.fn(
      async () =>
        new Promise<Response>((resolve) => {
          replies.push(resolve);
        }),
    ) as typeof fetch;
    const job = executeMockupGenerationJob("9", "trace-1", d);
    await vi.waitFor(() => expect(replies).toHaveLength(1));
    expect(vi.mocked(d.fetcher)).toHaveBeenCalledOnce();
    const night = await sharp(clean)
      .modulate({ brightness: 0.25 })
      .composite([{ input: Buffer.from(artwork), left: 35, top: 25 }])
      .png()
      .toBuffer();
    const reply = (bytes: Uint8Array) =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: Buffer.from(bytes).toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      });
    replies[0](reply(rendered));
    await vi.waitFor(() => expect(replies).toHaveLength(2));
    const nightRequest = JSON.parse(
      String(vi.mocked(d.fetcher).mock.calls[1]?.[1]?.body),
    );
    expect(nightRequest.contents[0].parts.slice(-2)).toEqual([
      { text: "CURRENT_RENDER image:" },
      {
        inlineData: {
          mimeType: "image/png",
          data: Buffer.from(rendered).toString("base64"),
        },
      },
    ]);
    replies[1](reply(night));
    expect(await job).toBe("SUCCEEDED");
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "SUCCEEDED",
        night: expect.any(Object),
      }),
    );
  });

  it("rejects a night result that leaves the daylight environment unchanged", async () => {
    const { d, claim, rendered, completeJob } = await fixture();
    d.claimJob = vi.fn(async () => ({
      ...claim,
      nightPrompt: "Make the entire environment nighttime",
    }));
    d.fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: Buffer.from(rendered).toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    ) as typeof fetch;

    expect(await executeMockupGenerationJob("9", "trace-day-as-night", d)).toBe(
      "FAILED",
    );
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED",
        errorCode: "MOCKUP_NIGHT_SCENE_UNCHANGED",
      }),
    );
  });

  it("rejects a DAY result that removes an existing scene object", async () => {
    const { d, claim, clean, artwork, completeJob } = await fixture();
    d.claimJob = vi.fn(async () => ({ ...claim, nightPrompt: null }));
    const missingWindow = await sharp(clean)
      .composite([
        {
          input: Buffer.from(
            '<svg width="100" height="80"><rect x="75" y="47" width="21" height="26" fill="white"/></svg>',
          ),
        },
        { input: Buffer.from(artwork), left: 35, top: 25 },
      ])
      .png()
      .toBuffer();
    d.fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: missingWindow.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    ) as typeof fetch;

    expect(
      await executeMockupGenerationJob("9", "trace-day-object-loss", d),
    ).toBe("FAILED");
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED",
        errorCode: "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
      }),
    );
    expect(d.storeBlob).not.toHaveBeenCalled();
  });

  it("rejects a NIGHT result that shifts an existing scene object", async () => {
    const { d, claim, clean, artwork, rendered, completeJob } = await fixture();
    d.claimJob = vi.fn(async () => ({ ...claim, nightPrompt: "Night view" }));
    const shiftedWindow = await sharp(clean)
      .modulate({ brightness: 0.25 })
      .composite([
        {
          input: Buffer.from(
            '<svg width="100" height="80"><rect x="75" y="47" width="21" height="26" fill="#404b55"/><rect x="80" y="48" width="15" height="22" fill="#b7c3cc" stroke="#252a30" stroke-width="2"/><path d="M87.5 49V68M81 59H94" stroke="#252a30" stroke-width="2"/></svg>',
          ),
        },
        { input: Buffer.from(artwork), left: 35, top: 25 },
      ])
      .png()
      .toBuffer();
    const responses = [rendered, shiftedWindow];
    d.fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: Buffer.from(responses.shift()!).toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    ) as typeof fetch;

    expect(
      await executeMockupGenerationJob("9", "trace-night-object-shift", d),
    ).toBe("FAILED");
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED",
        errorCode: "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
      }),
    );
  });

  it("accepts NIGHT relighting when the same environment structure stays fixed", async () => {
    const { d, claim, clean, artwork, rendered, completeJob } = await fixture();
    d.claimJob = vi.fn(async () => ({ ...claim, nightPrompt: "Night view" }));
    const night = await sharp(clean)
      .modulate({ brightness: 0.25 })
      .composite([{ input: Buffer.from(artwork), left: 35, top: 25 }])
      .png()
      .toBuffer();
    const responses = [rendered, night];
    d.fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: Buffer.from(responses.shift()!).toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    ) as typeof fetch;

    expect(
      await executeMockupGenerationJob("9", "trace-night-same-scene", d),
    ).toBe("SUCCEEDED");
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "SUCCEEDED",
        night: expect.any(Object),
      }),
    );
  });

  it("fails before the provider when stored bytes do not match the frozen hash", async () => {
    const { d, fetcher, completeJob } = await fixture();
    d.loadBlob = vi.fn(async () => new Uint8Array([1, 2, 3]));
    expect(await executeMockupGenerationJob("9", "trace-1", d)).toBe("FAILED");
    expect(fetcher).not.toHaveBeenCalled();
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED",
        errorCode: "MOCKUP_ASSET_INVALID",
      }),
    );
  });

  it("places artwork at the frozen image coordinates", async () => {
    const { clean, artwork } = await fixture();
    const reference = await makePlacementReference(
      { bytes: clean, mimeType: "image/png" },
      { bytes: artwork, mimeType: "image/png" },
      { centerX: 0.5, centerY: 0.375, widthRatio: 0.3, rotationDegrees: 0 },
    );
    const pixel = await sharp(reference.bytes)
      .extract({ left: 50, top: 30, width: 1, height: 1 })
      .raw()
      .toBuffer();
    expect([...pixel.slice(0, 3)]).toEqual([204, 0, 204]);
  });

  it("accepts a wide sign while checking the unedited wall outside its actual bounds", async () => {
    const { d, claim, clean, artwork, completeJob } = await fixture();
    d.claimJob = vi.fn(async () => ({
      ...claim,
      placement: {
        centerX: 0.5,
        centerY: 0.5,
        widthRatio: 0.9,
        rotationDegrees: 0,
      },
    }));
    const largeArtwork = await sharp(artwork)
      .resize({ width: 90 })
      .png()
      .toBuffer();
    const generated = await sharp(clean)
      .composite([{ input: largeArtwork, left: 5, top: 25 }])
      .png()
      .toBuffer();
    d.fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: generated.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    ) as typeof fetch;

    expect(await executeMockupGenerationJob("9", "trace-wide", d)).toBe(
      "SUCCEEDED",
    );
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({ status: "SUCCEEDED" }),
    );
  });

  it("still rejects background drift outside a wide sign", async () => {
    const { d, claim, completeJob } = await fixture();
    d.claimJob = vi.fn(async () => ({
      ...claim,
      placement: {
        centerX: 0.5,
        centerY: 0.5,
        widthRatio: 0.9,
        rotationDegrees: 0,
      },
    }));
    const drifted = await sharp({
      create: { width: 100, height: 80, channels: 3, background: "#777777" },
    })
      .png()
      .toBuffer();
    d.fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: drifted.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    ) as typeof fetch;

    expect(await executeMockupGenerationJob("9", "trace-drift", d)).toBe(
      "FAILED",
    );
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED",
        errorCode: "MOCKUP_SCENE_DRIFT",
      }),
    );
  });

  it("rejects an output whose near-matching ratio would visibly stretch architecture", async () => {
    const { d, claim, artwork, completeJob } = await fixture();
    const largeClean = new Uint8Array(
      await sharp({
        create: { width: 500, height: 400, channels: 3, background: "#ffffff" },
      })
        .png()
        .toBuffer(),
    );
    d.claimJob = vi.fn(async () => ({
      ...claim,
      cleanPlate: {
        path: `7/project-assets/${hash(largeClean)}`,
        hash: hash(largeClean),
        mimeType: "image/png",
      },
    }));
    d.loadBlob = vi.fn(async (path) =>
      path === `7/project-assets/${hash(largeClean)}` ? largeClean : artwork,
    );
    const nearRatio = await sharp({
      create: { width: 1000, height: 806, channels: 3, background: "#ffffff" },
    })
      .png()
      .toBuffer();
    d.fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: nearRatio.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    ) as typeof fetch;

    expect(await executeMockupGenerationJob("9", "trace-aspect", d)).toBe(
      "FAILED",
    );
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED",
        errorCode: "MOCKUP_OUTPUT_ASPECT_INVALID",
      }),
    );
  });
});
