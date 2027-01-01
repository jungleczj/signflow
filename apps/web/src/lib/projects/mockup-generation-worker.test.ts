import { createHash } from "node:crypto";
import sharp from "sharp";
import {
  cabinetSpec,
  DEFAULT_CABINET,
} from "@signflow/vertical-signage/mockup-cabinet";
import { describe, expect, it, vi } from "vitest";
import { buildMockupPrompt } from "@signflow/vertical-signage";
vi.mock("server-only", () => ({}));
import {
  executeMockupGenerationJob,
  hasLocalizedNightSignLight,
  hasDaylightEnvironment,
  preservesEnvironmentStructure,
  makePlacementReference,
  placementDistanceField,
  type MockupGenerationClaim,
  type MockupGenerationWorkerDependencies,
} from "./mockup-generation-worker";
import {
  prepareNightSourceSignRegion,
  promptForLocalComposition,
} from "./mockup-night-sign-region";
import { runMockupWithLocalContinuation } from "./mockup-local-continuation";
import { changedMockupRegion } from "./mockup-card-composite";
import * as generatedColorQa from "./mockup-generated-color-qa";
import { prepareMockupTextComposition } from "./mockup-text-prepare";
import type { MockupVisualReviewResult } from "./mockup-visual-review-provider";

const hash = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");

const imageResponse = (bytes: Uint8Array) =>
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
    usageMetadata: { promptTokenCount: 120, totalTokenCount: 140 },
  });

// The supplied magenta artwork must survive even when the provider
// sends an entirely white diffuser on a low-resolution photograph.
async function expectSmallCabinetPrint(
  d: MockupGenerationWorkerDependencies,
  path: string,
) {
  const rgb = await sharp(await d.loadBlob(path))
    .removeAlpha()
    .raw()
    .toBuffer();
  for (const x of [39, 50, 60]) {
    const offset = (30 * 100 + x) * 3;
    expect(rgb[offset]).toBeGreaterThan(215);
    expect(rgb[offset + 1]).toBeLessThan(30);
    expect(rgb[offset + 2]).toBeGreaterThan(215);
  }
}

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
      face: { enabled: true, color: { source: "ARTWORK" } },
      return: { enabled: true, color: { source: "ARTWORK" } },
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
      imageResponse(rendered),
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

it("overlaps input downloads with scene classification and gates rendering on both", async () => {
  const { d, fetcher } = await fixture();
  let release!: () => void;
  const scene = new Promise<never>((_resolve, reject) => {
    release = () => reject(new Error("PHOTO_SCENE_CONTEXT_INVALID"));
  });
  d.resolvePhotoScene = vi.fn(() => scene);
  const job = executeMockupGenerationJob("9", "trace-parallel-inputs", d);
  try {
    await vi.waitFor(() => expect(d.resolvePhotoScene).toHaveBeenCalledOnce());
    expect(d.loadBlob).toHaveBeenCalledTimes(2);
    expect(fetcher).not.toHaveBeenCalled();
  } finally {
    release();
    expect(await job).toBe("FAILED");
    expect(fetcher).not.toHaveBeenCalled();
  }
});

it.each(["standalone", "compound", "replacement"] as const)(
  "submits a single cabinet face at the box aspect and measures the box (%s)",
  async (mode) => {
    const compound = mode === "compound";
    const replacing = mode === "replacement";
    const { d, claim, fetcher } = await fixture();
    const source = await sharp({
      create: { width: 30, height: 30, channels: 4, background: "#cc00cc" },
    })
      .png()
      .toBuffer();
    const spec = cabinetSpec({
      ...DEFAULT_CABINET,
      trim: 3,
      light: "off",
      ...(replacing && { mode: "face-replacement", faceColor: "#7ABBC0" }),
    });
    const placement = { ...claim.placement, heightRatio: 0.125 };
    const prepared = compound
      ? await prepareMockupTextComposition({
          photoWidth: 100,
          photoHeight: 80,
          textLines: [],
          artworkElements: [
            {
              artworkVersionId: "43",
              sourceHash: hash(source),
              placement,
              spec,
              bytes: source,
              mimeType: "image/png",
            },
          ],
        })
      : null;
    const bytes = prepared ? Buffer.from(prepared.svg) : source;
    const path = `7/project-assets/${hash(bytes)}`;
    const load = d.loadBlob;
    d.loadBlob = async (key) => (key === path ? bytes : load(key));
    d.claimJob = async () => ({
      ...claim,
      artwork: {
        hash: hash(bytes),
        path,
        mimeType: prepared ? "image/svg+xml" : "image/png",
      },
      spec: prepared?.spec ?? spec,
      placement: prepared?.placement ?? placement,
      confirmedScale: {
        widthPpi: 5,
        heightPpi: 5,
        accuracy: "FIELD_CALIBRATED",
      },
    });
    await executeMockupGenerationJob("9", "cabinet-artwork", d);
    const result = vi.mocked(d.completeJob).mock.lastCall?.[0];
    expect(
      result?.day?.cardLayers?.[0]?.confirmedDimensions,
      result?.errorCode ?? "",
    ).toMatchObject({
      widthInches: 6,
      heightInches: 2,
      visiblePlacement: placement,
    });
    const parts = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))
      .contents[0].parts;
    const i = parts.findIndex(
      (part: { text?: string }) => part.text === "ARTWORK image:",
    );
    const { data, info } = await sharp(
      Buffer.from(parts[i + 1].inlineData.data, "base64"),
    )
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(info.width).toBe(info.height * 3);
    if (compound) expect(info.width).toBe(30);
    const pixel = (x: number) => {
      const offset = (Math.floor(info.height / 2) * info.width + x) * 3;
      return data.subarray(offset, offset + 3).toString("hex");
    };
    expect(pixel(0)).toBe(replacing ? "7abbc0" : "202a35");
    expect(pixel(Math.floor(info.width / 4))).toBe(
      replacing ? "7abbc0" : "ffffff",
    );
    if (replacing) {
      expect(parts[0].text).toContain("Keep the existing housing");
      expect(result?.status).toBe("MANUAL_REVIEW");
      expect(result?.errorCode).toBe("MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED");
    }
    expect(pixel(Math.floor(info.width / 2))).toBe("cc00cc");
    const guide = parts.findIndex(
      (part: { text?: string }) => part.text === "PLACEMENT_REFERENCE image:",
    );
    const placementPixels = await sharp(
      Buffer.from(parts[guide + 1].inlineData.data, "base64"),
    )
      .removeAlpha()
      .raw()
      .toBuffer();
    const at = (x: number) =>
      placementPixels
        .subarray((30 * 100 + x) * 3, (30 * 100 + x + 1) * 3)
        .toString("hex");
    expect(at(50)).toBe("cc00cc");
    const fitted = await sharp(
      Buffer.from(parts[i + 1].inlineData.data, "base64"),
    )
      .resize({ width: 30, height: 10, fit: "inside" })
      .removeAlpha()
      .raw()
      .toBuffer();
    const midRow = (30 * 100 + 35) * 3;
    expect(placementPixels.subarray(midRow, midRow + 30 * 3)).toEqual(
      fitted.subarray(5 * 30 * 3, 6 * 30 * 3),
    );
    expect(at(65)).toBe("ffffff");
  },
);

it.each(["single", "batch", "unmeasured"] as const)(
  "archives the visible artwork without its transparent margins (%s)",
  async (mode) => {
    const { d, claim, fetcher, clean, artwork } = await fixture();
    // The faint corner is material too. Together with the central graphic
    // it spans 200 x 60 source pixels (20 x 6 on the 30px editor canvas).
    // Measure before resizing: the provider's image is antialiased.
    const pixels = Buffer.alloc(300 * 100 * 4);
    pixels[3] = 16;
    for (let y = 10; y < 60; y++)
      for (let x = 50; x < 200; x++)
        pixels.writeUInt32BE(0xcc00ccff, (y * 300 + x) * 4);
    const source = await sharp(pixels, {
      raw: { width: 300, height: 100, channels: 4 },
    })
      .png()
      .toBuffer();
    const batch = mode === "batch";
    const placement = { ...claim.placement, centerX: batch ? 0.25 : 0.5 };
    const prepared = batch
      ? await prepareMockupTextComposition({
          photoWidth: 100,
          photoHeight: 80,
          textLines: [],
          artworkElements: [source, artwork].map((bytes, index) => ({
            artworkVersionId: index ? "44" : "43",
            sourceHash: hash(bytes),
            placement: index ? { ...placement, centerX: 0.75 } : placement,
            spec: claim.spec,
            bytes,
            mimeType: "image/png",
          })),
        })
      : null;
    const bytes = prepared ? Buffer.from(prepared.svg) : source;
    const path = `7/project-assets/${hash(bytes)}`;
    const load = d.loadBlob;
    d.loadBlob = async (key) => (key === path ? bytes : load(key));
    d.claimJob = async () => ({
      ...claim,
      artwork: {
        hash: hash(bytes),
        path,
        mimeType: prepared ? "image/svg+xml" : "image/png",
      },
      spec: prepared?.spec ?? claim.spec,
      placement: prepared?.placement ?? placement,
      confirmedScale:
        mode === "unmeasured"
          ? null
          : {
              widthPpi: 5,
              heightPpi: 10,
              accuracy: "FIELD_CALIBRATED",
            },
    });
    if (batch) {
      const rendered = await sharp(clean)
        .composite([{ input: bytes, left: 10, top: 25 }])
        .png()
        .toBuffer();
      fetcher.mockImplementation(async () =>
        Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: rendered.toString("base64"),
                    },
                  },
                ],
              },
            },
          ],
        }),
      );
    }
    await executeMockupGenerationJob("9", "visible-artwork", d);
    const result = vi.mocked(d.completeJob).mock.lastCall?.[0];
    const layers = result?.day?.cardLayers;
    expect(layers, result?.errorCode ?? "").toHaveLength(batch ? 2 : 1);
    const card = layers![0]!;
    expect(card.placement).toEqual(placement);
    expect(card.confirmedDimensions).toMatchObject({
      widthInches: mode === "unmeasured" ? null : 4,
      heightInches: mode === "unmeasured" ? null : 0.6,
      accuracy: mode === "unmeasured" ? "VISUAL_ONLY" : "FIELD_CALIBRATED",
      visiblePlacement: {
        centerX: expect.closeTo(placement.centerX - 0.05, 8),
        centerY: expect.closeTo(0.35, 8),
        widthRatio: 0.2,
        heightRatio: 0.075,
        rotationDegrees: 0,
      },
    });
    if (batch)
      expect(layers![1]!.confirmedDimensions).toEqual({
        widthInches: 6,
        heightInches: 1,
        accuracy: "FIELD_CALIBRATED",
        visiblePlacement: { ...placement, centerX: 0.75, heightRatio: 0.125 },
      });
    const parts = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))
      .contents[0].parts;
    const i = parts.findIndex(
      (part: { text?: string }) => part.text === "ARTWORK image:",
    );
    const input = await sharp(
      Buffer.from(parts[i + 1].inlineData.data, "base64"),
    )
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(input.info.width).toBe(batch ? 80 : 300);
    expect(input.data[3]).toBeLessThanOrEqual(16);
    expect(
      input.data[
        ((batch ? 3 : 30) * input.info.width + (batch ? 10 : 100)) * 4 + 3
      ],
    ).toBe(255);
    if (!batch) expect(input.data.equals(pixels)).toBe(true);
  },
);

it("archives the complete text footprints before expanding the edit underlays", async () => {
  const { d, claim } = await separatedCompositionFixture();
  d.claimJob = async () => ({
    ...claim,
    confirmedScale: { widthPpi: 5, heightPpi: 2, accuracy: "FIELD_CALIBRATED" },
  });
  await executeMockupGenerationJob("9", "visible-text", d);
  const day = vi.mocked(d.completeJob).mock.lastCall?.[0].day;
  expect(day?.cardLayers?.map((item) => item.confirmedDimensions)).toEqual(
    claim.spec.composition!.textLines.map(({ placement }) => ({
      widthInches: 16,
      heightInches: 4,
      accuracy: "FIELD_CALIBRATED",
      visiblePlacement: { ...placement, heightRatio: 0.1 },
    })),
  );
});

it.each([true, false])(
  "archives standalone artwork dimensions and a verified edit underlay (calibrated=%s)",
  async (calibrated) => {
    const { d, claim, completeJob } = await fixture();
    d.claimJob = async () => ({
      ...claim,
      confirmedScale: calibrated
        ? { widthPpi: 10, heightPpi: 20, accuracy: "FIELD_CALIBRATED" }
        : null,
    });
    await executeMockupGenerationJob("9", "single-frozen-dimensions", d);
    expect(completeJob).toHaveBeenCalledOnce();
    const saved = vi.mocked(completeJob).mock.calls[0] as unknown as [
      {
        day: {
          cardLayers: readonly {
            confirmedDimensions: unknown;
            underlayHash: string;
            region: { width: number; height: number };
          }[];
        };
      },
    ];
    const layer = saved[0].day.cardLayers[0]!;
    expect(layer.confirmedDimensions).toEqual({
      ...(calibrated
        ? { widthInches: 3, heightInches: 0.5, accuracy: "FIELD_CALIBRATED" }
        : { widthInches: null, heightInches: null, accuracy: "VISUAL_ONLY" }),
      visiblePlacement: { ...claim.placement, heightRatio: 0.125 },
    });
    const bytes = await d.loadBlob(`7/project-assets/${layer.underlayHash}`);
    expect(hash(bytes)).toBe(layer.underlayHash);
    expect(await sharp(bytes).metadata()).toMatchObject({
      width: layer.region.width,
      height: layer.region.height,
    });
  },
);

it("reads the saved DAY once while the dependent NIGHT provider is running", async () => {
  const { d, claim, clean, artwork, rendered, fetcher } = await fixture();
  const night = await sharp(clean)
    .modulate({ brightness: 0.25 })
    .composite([{ input: Buffer.from(artwork), left: 35, top: 25 }])
    .png()
    .toBuffer();
  d.claimJob = async () => ({ ...claim, nightPrompt: "Render at night" });
  d.prepareAttempt = async () => ({
    state: "READY",
    attemptNo: 1,
    phase: "PRIMARY",
    profile: { ...claim.profile, unitCostMicros: 10000 },
    remainingBudgetMicros: 7900000,
    reservedCostMicros: 50000,
  });
  d.completeAttempt = vi.fn(async () => "SUCCEEDED" as const);
  d.loadReviewProfile = vi.fn(async () => {
    throw new Error("MOCKUP_REVIEW_PROFILE_INVALID");
  });
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => {
    release = resolve;
  });
  fetcher
    .mockImplementationOnce(async () => imageResponse(rendered))
    .mockImplementationOnce(async () => {
      await waiting;
      return imageResponse(night);
    });
  const job = executeMockupGenerationJob("9", "overlap-day-read", d);
  const dayReads = () =>
    vi
      .mocked(d.loadBlob)
      .mock.calls.filter(
        ([path]) => path === vi.mocked(d.storeBlob).mock.calls[0]?.[0],
      ).length;
  try {
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    expect(dayReads()).toBe(1);
    expect(d.loadReviewProfile).not.toHaveBeenCalled();
  } finally {
    release();
    await job;
  }
  expect(dayReads()).toBe(1);
  expect(d.loadReviewProfile).toHaveBeenCalledOnce();
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(d.completeAttempt).not.toHaveBeenCalled();
});

it("reads the new render alongside review configuration, with no review call if the profile fails", async () => {
  const { d, claim, fetcher, completeJob } = await fixture();
  d.prepareAttempt = async () => ({
    state: "READY",
    attemptNo: 1,
    phase: "PRIMARY",
    profile: { ...claim.profile, unitCostMicros: 10000 },
    remainingBudgetMicros: 7900000,
    reservedCostMicros: 50000,
  });
  d.completeAttempt = vi.fn(async () => "SUCCEEDED" as const);
  let release!: () => void;
  const profile = new Promise<never>((_resolve, reject) => {
    release = () => reject(new Error("MOCKUP_REVIEW_PROFILE_INVALID"));
  });
  d.loadReviewProfile = vi.fn(() => profile);
  const job = executeMockupGenerationJob("9", "trace-review-reads", d);
  try {
    await vi.waitFor(() => expect(d.loadReviewProfile).toHaveBeenCalledOnce());
    expect(d.loadBlob).toHaveBeenCalledWith(
      vi.mocked(d.storeBlob).mock.calls[0][0],
    );
  } finally {
    release();
    expect(await job).toBe("MANUAL_REVIEW");
    expect(fetcher).toHaveBeenCalledOnce();
    expect(d.completeAttempt).not.toHaveBeenCalled();
    expect(completeJob).toHaveBeenCalledOnce();
  }
});

it.each(["MOCKUP_REVIEW_DEADLINE", "MOCKUP_REVIEW_OUTPUT_INVALID"])(
  "keeps a stored first image readable without approving it when review fails with %s",
  async (code) => {
    const { d, claim, fetcher, completeJob } = await fixture();
    d.prepareAttempt = async () => ({
      state: "READY",
      attemptNo: 1,
      phase: "PRIMARY",
      profile: { ...claim.profile, unitCostMicros: 10000 },
      remainingBudgetMicros: 7900000,
      reservedCostMicros: 50000,
      retainCandidates: true,
    });
    const hashes = new Set<string>();
    d.recordCandidate = async ({ result }) => {
      hashes.add(result.hash);
    };
    d.completeAttempt = vi.fn();
    d.loadReviewProfile = vi.fn(async () => {
      throw new Error(code);
    });
    expect(
      await executeMockupGenerationJob("9", "trace-retained-review", d),
    ).toBe("MANUAL_REVIEW");
    expect(fetcher).toHaveBeenCalledOnce();
    expect(d.completeAttempt).not.toHaveBeenCalled();
    expect(hashes.size).toBe(1);
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        day: expect.objectContaining({ hash: [...hashes][0] }),
        night: null,
        status: "MANUAL_REVIEW",
        errorCode: "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED",
      }),
    );
  },
);

it("keeps WebP artwork while the local sign-region photo becomes a PNG crop", async () => {
  const { claim, d, clean, fetcher } = await fixture();
  const photoJpeg = new Uint8Array(
    await sharp(clean).jpeg({ quality: 95 }).toBuffer(),
  );
  const artworkWebp = new Uint8Array(
    await sharp({
      create: {
        width: 30,
        height: 10,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([
        {
          input: Buffer.from(
            '<svg width="30" height="10"><rect x="5" y="2" width="20" height="6" fill="white"/></svg>',
          ),
        },
      ])
      .webp({ lossless: true })
      .toBuffer(),
  );
  const photoSource = {
    path: `7/project-assets/${hash(photoJpeg)}`,
    hash: hash(photoJpeg),
    mimeType: "image/jpeg",
  };
  const artworkSource = {
    path: `7/project-assets/${hash(artworkWebp)}`,
    hash: hash(artworkWebp),
    mimeType: "image/webp",
  };
  d.claimJob = async () => ({
    ...claim,
    cleanPlate: photoSource,
    artwork: artworkSource,
    dayPrompt: buildMockupPrompt(claim.spec, claim.placement, "DAY").text,
  });
  d.loadBlob = async (blobPath) => {
    if (blobPath === photoSource.path) return photoJpeg;
    if (blobPath === artworkSource.path) return artworkWebp;
    throw new Error("MOCKUP_ASSET_READ_FAILED");
  };
  d.resolvePhotoScene = async () => "DAY";
  let sourceFormats: { photo: string; artwork: string } | null = null;
  let artworkCornerAlpha: number | null = null;
  d.fetcher = vi.fn(async (url, init) => {
    const parts = JSON.parse(String(init?.body)).contents[0].parts;
    const formatAfter = (label: string) => {
      const index = parts.findIndex(
        (part: { text?: string }) => part.text === `${label} image:`,
      );
      return index < 0 ? "MISSING" : parts[index + 1].inlineData.mimeType;
    };
    sourceFormats = {
      photo: formatAfter("CLEAN_PLATE"),
      artwork: formatAfter("ARTWORK"),
    };
    const artworkIndex = parts.findIndex(
      (part: { text?: string }) => part.text === "ARTWORK image:",
    );
    if (artworkIndex >= 0) {
      const encoded = parts[artworkIndex + 1].inlineData.data;
      const pixel = await sharp(Buffer.from(encoded, "base64"))
        .ensureAlpha()
        .raw()
        .toBuffer();
      artworkCornerAlpha = pixel[3] ?? null;
    }
    return fetcher(url, init);
  }) as typeof fetch;
  await executeMockupGenerationJob("9", "trace-source-format", d);
  expect(sourceFormats).toEqual({ photo: "image/png", artwork: "image/webp" });
  expect(artworkCornerAlpha).toBe(0);
});

async function compositionFixture() {
  const base = await fixture();
  const composite = new Uint8Array(
    await sharp(
      Buffer.from(
        '<svg width="80" height="40"><rect x="4" y="8" width="28" height="24" fill="#D92121"/><rect x="48" y="8" width="28" height="24" fill="#2121D9"/></svg>',
      ),
    )
      .png()
      .toBuffer(),
  );
  const placement = {
    centerX: 0.5,
    centerY: 0.375,
    widthRatio: 0.6,
    heightRatio: 0.375,
    rotationDegrees: 0,
  };
  const line = (id: string, faceColor: string, x: number) => ({
    id,
    text: id,
    signType: "Vinyl (Beta)",
    fontFamily: "Inter",
    fontWeight: 400,
    outline: 0,
    spacing: 0,
    lighting: "Non-illuminated",
    mount: "Flush Mount",
    material: "Acrylic",
    faceColor,
    returnColor: "#000000",
    ledColor: faceColor,
    placement: {
      centerX: x + 0.25,
      centerY: 0.375,
      widthRatio: 0.3,
      rotationDegrees: 0,
    },
    fontHash: "a".repeat(64),
    pathHash: "b".repeat(64),
    bounds: { x, y: 0, width: 0.5, height: 1 },
  });
  const draftClaim = {
    ...base.claim,
    artwork: {
      path: `7/project-assets/${hash(composite)}`,
      hash: hash(composite),
      mimeType: "image/png",
    },
    placement,
    spec: {
      ...base.claim.spec,
      face: { enabled: true, color: { source: "CUSTOM", srgb: "#00FF00" } },
      composition: {
        version: 1,
        artworkHash: hash(composite),
        widthPixels: 80,
        heightPixels: 40,
        textLines: [line("RED", "#D92121", 0), line("BLUE", "#2121D9", 0.5)],
        artworkElements: [],
      },
    },
  } as MockupGenerationClaim;
  const claim = {
    ...draftClaim,
    dayPrompt: buildMockupPrompt(draftClaim.spec, draftClaim.placement, "DAY")
      .text,
  };
  const placed = await sharp(composite).resize(60, 30).png().toBuffer();
  const rendered = new Uint8Array(
    await sharp(base.clean)
      .composite([{ input: placed, left: 20, top: 15 }])
      .png()
      .toBuffer(),
  );
  base.d.claimJob = vi.fn(async () => claim);
  base.d.loadBlob = vi.fn(async (path: string) =>
    path === claim.artwork.path ? composite : base.clean,
  );
  base.fetcher.mockImplementation(async () =>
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
  );
  return { ...base, claim, composite, rendered };
}

async function separatedCompositionFixture(removeWindow = false) {
  const base = await compositionFixture();
  const clean = await sharp({
    create: { width: 100, height: 80, channels: 3, background: "#ffffff" },
  })
    .composite([
      {
        input: Buffer.from(
          '<svg width="100" height="80"><rect x="32" y="26" width="36" height="28" fill="#b7c3cc" stroke="#252a30" stroke-width="2"/><path d="M50 27V53M33 40H67" stroke="#252a30" stroke-width="2"/></svg>',
        ),
      },
    ])
    .png()
    .toBuffer();
  const composite = await sharp(
    Buffer.from(
      '<svg width="80" height="60"><rect width="80" height="8" fill="#D92121"/><rect y="52" width="80" height="8" fill="#2121D9"/></svg>',
    ),
  )
    .png()
    .toBuffer();
  const composition = base.claim.spec.composition!;
  const placement = {
    centerX: 0.5,
    centerY: 0.5,
    widthRatio: 0.8,
    heightRatio: 0.75,
    rotationDegrees: 0,
  };
  const spec = {
    ...base.claim.spec,
    composition: {
      ...composition,
      artworkHash: hash(composite),
      widthPixels: 80,
      heightPixels: 60,
      textLines: composition.textLines.map((line, index) => ({
        ...line,
        placement: {
          centerX: 0.5,
          centerY: index === 0 ? 0.175 : 0.825,
          widthRatio: 0.8,
          rotationDegrees: 0,
        },
        bounds: {
          x: 0,
          y: index === 0 ? 0 : 52 / 60,
          width: 1,
          height: 8 / 60,
        },
      })),
    },
  };
  const claim: MockupGenerationClaim = {
    ...base.claim,
    cleanPlate: {
      path: `7/project-assets/${hash(clean)}`,
      hash: hash(clean),
      mimeType: "image/png",
    },
    artwork: {
      path: `7/project-assets/${hash(composite)}`,
      hash: hash(composite),
      mimeType: "image/png",
    },
    placement,
    spec,
    dayPrompt: buildMockupPrompt(spec, placement, "DAY").text,
  };
  const background = removeWindow
    ? await sharp({
        create: { width: 100, height: 80, channels: 3, background: "#ffffff" },
      })
        .png()
        .toBuffer()
    : clean;
  const rendered = await sharp(background)
    .composite([{ input: composite, left: 10, top: 10 }])
    .png()
    .toBuffer();
  base.d.claimJob = vi.fn(async () => claim);
  base.d.loadBlob = vi.fn(async (path: string) =>
    path === claim.artwork.path ? composite : clean,
  );
  base.fetcher.mockImplementation(async () =>
    Response.json({
      candidates: [
        {
          content: {
            parts: [
              {
                inlineData: {
                  mimeType: "image/png",
                  data: rendered.toString("base64"),
                },
              },
            ],
          },
        },
      ],
    }),
  );
  return { ...base, clean, composite, rendered, claim };
}

async function exerciseCardGeneration(
  parentMode:
    | "tracked"
    | "standalone"
    | "legacy"
    | "legacy with unrelated pixel changes",
) {
  const { claim, d, clean: source, artwork } = await fixture();
  const clean = await sharp(source)
    .modulate({ brightness: 0.65 })
    .png()
    .toBuffer();
  const cleanHash = hash(clean);
  const cleanPlate = {
    ...claim.cleanPlate,
    hash: cleanHash,
    path: `7/project-assets/${cleanHash}`,
  };
  const files = new Map<string, Uint8Array>([
    [cleanPlate.path, clean],
    [claim.artwork.path, artwork],
  ]);
  d.loadBlob = async (path) => {
    const value = files.get(path);
    if (!value) throw new Error("MOCKUP_ASSET_READ_FAILED");
    return value;
  };
  d.storeBlob = async (path, bytes) => {
    files.set(path, bytes);
  };
  d.resolvePhotoScene = async () => "DAY";
  const fetcher = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const parts = JSON.parse(String(init?.body)).contents[0].parts;
    const night = String(parts[0]?.text ?? "").includes("UNIFIED NIGHT RENDER");
    const guideIndex = parts.findIndex(
      (part: { text?: string }) => part.text === "PLACEMENT_REFERENCE image:",
    );
    expect(guideIndex).toBeGreaterThan(-1);
    const guide = parts[guideIndex + 1].inlineData;
    const guideWidth = (
      await sharp(Buffer.from(guide.data, "base64")).metadata()
    ).width;
    if (night) expect(guideWidth).toBe(100);
    else expect(guideWidth).toBeLessThan(100);
    let image: Buffer = Buffer.from(guide.data, "base64");
    if (night) {
      const plateIndex = parts.findIndex(
        (part: { text?: string }) => part.text === "CLEAN_PLATE image:",
      );
      const plate = Buffer.from(
        parts[plateIndex + 1].inlineData.data,
        "base64",
      );
      const nextRegion = await changedMockupRegion(image, clean, 100, 80);
      const sign = await sharp(image).extract(nextRegion).png().toBuffer();
      const base = await sharp(plate)
        .modulate({ brightness: 0.8 })
        .png()
        .toBuffer();
      image = await sharp(base)
        .composite([
          { input: sign, left: nextRegion.left, top: nextRegion.top },
        ])
        .png()
        .toBuffer();
    }
    return Response.json({
      candidates: [
        {
          content: {
            parts: [
              {
                inlineData: {
                  mimeType: "image/png",
                  data: image.toString("base64"),
                },
              },
            ],
          },
        },
      ],
    });
  });
  d.fetcher = fetcher;
  const position = (x: number, y = 0.35) => ({
    centerX: x,
    centerY: y,
    widthRatio: 0.18,
    rotationDegrees: 0,
  });
  const spec = {
    ...claim.spec,
    signType: "Vinyl (Beta)" as const,
    return: { ...claim.spec.return, enabled: false },
  };
  const line = await prepareMockupTextComposition({
    photoWidth: 100,
    photoHeight: 80,
    artworkElements: [],
    textLines: [
      {
        id: "line-one",
        text: "OK",
        signType: "Vinyl (Beta)",
        fontFamily: "Inter",
        fontWeight: 400,
        outline: 0,
        spacing: 0,
        lighting: "Non-illuminated",
        mount: "Flush Mount",
        material: "Acrylic",
        faceColor: "#CC00CC",
        returnColor: "#111111",
        ledColor: "#FFFFFF",
        placement: position(0.69),
      },
    ],
  });
  const textBytes = Buffer.from(line.svg);
  const textHash = hash(textBytes);
  const textSource = {
    path: `7/project-assets/${textHash}`,
    hash: textHash,
    mimeType: "image/svg+xml",
  };
  files.set(textSource.path, textBytes);
  type Parent = NonNullable<MockupGenerationClaim["cardBase"]>;
  async function publish(
    jobId: string,
    fields: Pick<
      MockupGenerationClaim,
      | "spec"
      | "placement"
      | "artworkVersionId"
      | "artwork"
      | "cardUpdate"
      | "cardBase"
    >,
  ): Promise<Parent> {
    d.claimJob = async () => ({
      ...claim,
      ...fields,
      ...(parentMode === "standalone"
        ? {
            confirmedScale: {
              widthPpi: 10,
              heightPpi: 10,
              accuracy: "FIELD_CALIBRATED" as const,
            },
          }
        : {}),
      cleanPlate,
      jobId,
      dayPrompt: buildMockupPrompt(fields.spec, fields.placement, "DAY").text,
      nightPrompt: buildMockupPrompt(fields.spec, fields.placement, "NIGHT")
        .text,
    });
    const status = await executeMockupGenerationJob(
      jobId,
      `trace-card-${jobId}`,
      d,
    );
    const completed = vi.mocked(d.completeJob).mock.lastCall?.[0] as
      | Parameters<typeof d.completeJob>[0]
      | undefined;
    expect(completed?.errorCode, `card job ${jobId}`).toBeNull();
    expect(status).toBe("SUCCEEDED");
    return {
      jobId,
      spec: fields.spec,
      artworkVersionId: fields.artworkVersionId,
      placement: fields.placement,
      day: completed!.day!,
      night: completed!.night,
    };
  }
  const first = await publish("9", {
    spec,
    placement: position(0.25),
    artwork: claim.artwork,
    artworkVersionId: "10",
    cardUpdate:
      parentMode === "standalone"
        ? undefined
        : { kind: "artwork", id: "10", expectedCurrentJobId: null },
    cardBase: null,
  });
  if (parentMode === "standalone") {
    expect(first.day.cardLayers?.[0]?.confirmedDimensions).toMatchObject({
      widthInches: 1.8,
      accuracy: "FIELD_CALIBRATED",
    });
  }
  if (
    parentMode === "legacy" ||
    parentMode === "legacy with unrelated pixel changes"
  ) {
    const legacy = (result: Parent["day"]) => ({
      ...result,
      cardLayers: undefined,
    });
    const legacyParent = {
      ...first,
      day: legacy(first.day),
      night: legacy(first.night!),
    };
    const movedPlacement = position(0.25, 0.66);
    const moved = {
      spec,
      placement: movedPlacement,
      artwork: claim.artwork,
      artworkVersionId: "10",
      cardUpdate: {
        kind: "artwork" as const,
        id: "10",
        expectedCurrentJobId: "9",
      },
      cardBase: legacyParent,
    };
    if (parentMode === "legacy with unrelated pixel changes") {
      const changed = await sharp(files.get(first.day.path)!)
        .composite([
          {
            input: Buffer.from([255, 0, 0]),
            raw: { width: 1, height: 1, channels: 3 },
            left: 95,
            top: 75,
          },
        ])
        .png()
        .toBuffer();
      legacyParent.day = {
        ...legacyParent.day,
        hash: hash(changed),
        path: `7/project-assets/${hash(changed)}`,
      };
      files.set(legacyParent.day.path, changed);
      d.claimJob = async () => ({
        ...claim,
        ...moved,
        cleanPlate,
        jobId: "11",
        dayPrompt: buildMockupPrompt(spec, movedPlacement, "DAY").text,
        nightPrompt: buildMockupPrompt(spec, movedPlacement, "NIGHT").text,
      });
      expect(
        await executeMockupGenerationJob("11", "trace-ambiguous-legacy", d),
      ).toBe("FAILED");
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(vi.mocked(d.completeJob).mock.lastCall?.[0]).toMatchObject({
        errorCode: "MOCKUP_CARD_LEGACY_UPDATE_UNSUPPORTED",
        day: null,
        night: null,
      });
      return;
    }
    const updated = await publish("11", moved);
    expect(fetcher).toHaveBeenCalledTimes(4);
    for (const mode of ["day", "night"] as const) {
      const oldRegion = first[mode]!.cardLayers![0]!.region;
      const current = updated[mode]!;
      expect(current.cardLayers).toHaveLength(1);
      if (mode === "day")
        expect(current.cardLayers![0]!.underlayHash).toMatch(/^[a-f0-9]{64}$/);
      else expect(current.cardLayers![0]!.underlayHash).toBeUndefined();
      async function crop(bytes: Uint8Array) {
        return sharp(bytes).extract(oldRegion).removeAlpha().raw().toBuffer();
      }
      if (mode === "day") {
        expect(await crop(files.get(current.path)!)).toEqual(await crop(clean));
        expect(await crop(files.get(first[mode]!.path)!)).not.toEqual(
          await crop(clean),
        );
      } else {
        expect((await sharp(files.get(current.path)!).metadata()).width).toBe(
          100,
        );
        expect(await crop(files.get(current.path)!)).not.toEqual(
          await crop(files.get(first[mode]!.path)!),
        );
      }
    }
    return;
  }

  // This fixture tests publication and pixel conservation. Dedicated color QA
  // tests cover acceptance of real pixels; miniature font pixels are ambiguous.
  const read = d.loadBlob;
  let pendingParentReads = 0;
  let peakParentReads = 0;
  d.loadBlob = async (path) => {
    if (path !== first.day.path && path !== first.night!.path)
      return read(path);
    peakParentReads = Math.max(peakParentReads, ++pendingParentReads);
    try {
      return await read(path);
    } finally {
      pendingParentReads--;
    }
  };
  const colorQa = vi
    .spyOn(generatedColorQa, "verifyGeneratedFaceColor")
    .mockResolvedValueOnce({
      status: "PASS",
      reason: null,
      sampledPixels: 100,
      matchingFraction: 1,
    });
  try {
    const second = await publish("11", {
      spec: line.spec,
      placement: line.placement,
      artwork: textSource,
      artworkVersionId: "12",
      cardUpdate: { kind: "text", id: "line-one", expectedCurrentJobId: "9" },
      cardBase: first,
    });
    expect(peakParentReads).toBe(2);
    d.loadBlob = read;
    const third = await publish("13", {
      spec,
      placement: position(0.25, 0.66),
      artwork: claim.artwork,
      artworkVersionId: "10",
      cardUpdate: { kind: "artwork", id: "10", expectedCurrentJobId: "11" },
      cardBase: second,
    });
    expect(fetcher).toHaveBeenCalledTimes(6);
    for (const mode of ["day", "night"] as const) {
      const a = first[mode]!;
      const b = second[mode]!;
      const c = third[mode]!;
      const oldArtwork = a.cardLayers![0]!;
      const text = b.cardLayers!.find((layer) => layer.kind === "text")!;
      const movedArtwork = c.cardLayers!.find(
        (layer) => layer.kind === "artwork",
      )!;
      expect(c.cardLayers).toHaveLength(2);
      if (parentMode === "standalone") {
        expect(
          b.cardLayers?.find((layer) => layer.id === "10")?.confirmedDimensions,
        ).toEqual(oldArtwork.confirmedDimensions);
        // Moving the card keeps both physical dimensions. Only its visible
        // centre follows the confirmed placement before rasterization.
        expect(movedArtwork.confirmedDimensions).toEqual({
          ...oldArtwork.confirmedDimensions,
          visiblePlacement: {
            ...oldArtwork.confirmedDimensions!.visiblePlacement,
            centerY: 0.66,
          },
        });
      }
      expect(c.cardLayers).toContainEqual(text);
      expect(text.textLine?.text).toBe("OK");
      const isInside = (region: typeof text.region, x: number, y: number) =>
        x >= region.left &&
        y >= region.top &&
        x < region.left + region.width &&
        y < region.top + region.height;
      const [aPixels, bPixels, cPixels] = await Promise.all(
        [a, b, c].map((result) =>
          sharp(files.get(result.path)!).removeAlpha().raw().toBuffer(),
        ),
      );
      const cleanPixels = await sharp(clean).removeAlpha().raw().toBuffer();
      if (mode === "night") {
        expect(a.cardLayers![0]!.underlayHash).toBeUndefined();
        expect(b.cardLayers![1]!.underlayHash).toBeUndefined();
        expect(c.cardLayers![0]!.underlayHash).toBeUndefined();
        // Each model response is a complete scene; a uniform NIGHT exposure
        // can change pixels outside the sign's placement as well.
        expect(cPixels.subarray(0, 3)).not.toEqual(cleanPixels.subarray(0, 3));
        continue;
      }
      for (let y = 0; y < 80; y++)
        for (let x = 0; x < 100; x++) {
          const start = (y * 100 + x) * 3;
          if (!isInside(text.region, x, y))
            expect(bPixels.subarray(start, start + 3)).toEqual(
              aPixels.subarray(start, start + 3),
            );
          if (
            !isInside(oldArtwork.region, x, y) &&
            !isInside(movedArtwork.region, x, y)
          )
            expect(cPixels.subarray(start, start + 3)).toEqual(
              bPixels.subarray(start, start + 3),
            );
          if (isInside(oldArtwork.region, x, y))
            expect(cPixels.subarray(start, start + 3)).toEqual(
              cleanPixels.subarray(start, start + 3),
            );
        }
    }
  } finally {
    colorQa.mockRestore();
  }
}

it("accumulates Artwork and text in DAY and NIGHT and replaces only the edited card", () =>
  exerciseCardGeneration("tracked"));

it("archives a standalone Artwork, appends text and moves the Artwork without losing either frozen specification", () =>
  exerciseCardGeneration("standalone"));

it("moves an Artwork on a localized legacy DAY/NIGHT result", () =>
  exerciseCardGeneration("legacy"));

it("rejects a legacy Artwork update when saved pixels changed outside its original region", () =>
  exerciseCardGeneration("legacy with unrelated pixel changes"));

it.each([
  ["stale-parent", "MOCKUP_CARD_BASE_INVALID"],
  ["invalid-hash", "MOCKUP_CARD_BASE_INVALID"],
  ["overlap", "MOCKUP_CARD_REGION_OVERLAP"],
  ["duplicate-layer", "MOCKUP_CARD_LAYERS_INVALID"],
  ["invalid-underlay", "MOCKUP_CARD_BASE_INVALID"],
] as const)(
  "rejects %s before submitting a card image",
  async (failure, code) => {
    const { claim, d, clean, artwork, fetcher, completeJob } = await fixture();
    const cleanHash = hash(clean);
    const region =
      failure === "overlap"
        ? { left: 35, top: 25, width: 30, height: 10 }
        : { left: 2, top: 2, width: 10, height: 10 };
    const layer = {
      kind: "artwork" as const,
      id: failure === "invalid-underlay" ? "10" : "19",
      artworkVersionId: "19",
      region,
      ...(failure === "invalid-underlay"
        ? { underlayHash: "a".repeat(64) }
        : {}),
    };
    d.loadBlob = async (path) =>
      path === claim.artwork.path ? artwork : clean;
    d.resolvePhotoScene = async () => "DAY";
    d.claimJob = async () => ({
      ...claim,
      dayPrompt: buildMockupPrompt(claim.spec, claim.placement, "DAY").text,
      cardUpdate: { kind: "artwork", id: "10", expectedCurrentJobId: "8" },
      cardBase: {
        jobId: failure === "stale-parent" ? "7" : "8",
        artworkVersionId: "19",
        spec: claim.spec,
        day: {
          hash: failure === "invalid-hash" ? "f".repeat(64) : cleanHash,
          path: `7/project-assets/${failure === "invalid-hash" ? "f".repeat(64) : cleanHash}`,
          mimeType: "image/png",
          widthPixels: 100,
          heightPixels: 80,
          usage: {},
          elapsedMs: 1,
          cardLayers: failure === "duplicate-layer" ? [layer, layer] : [layer],
        },
        night: null,
      },
    });
    expect(await executeMockupGenerationJob("9", `trace-${failure}`, d)).toBe(
      "FAILED",
    );
    expect(fetcher).not.toHaveBeenCalled();
    expect(d.storeBlob).not.toHaveBeenCalled();
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED",
        errorCode: code,
        day: null,
        night: null,
      }),
    );
  },
);

describe("batch card generation", () => {
  it("adds two pending cards around an existing 3D sign and freezes each underlay", async () => {
    const { d, claim, clean, rendered, fetcher } =
      await separatedCompositionFixture();
    const oldRegion = { left: 38, top: 32, width: 24, height: 15 };
    const oldSign = await sharp({
      create: { width: 24, height: 15, channels: 3, background: "#115511" },
    })
      .png()
      .toBuffer();
    const parentBytes = await sharp(clean)
      .composite([{ input: oldSign, left: oldRegion.left, top: oldRegion.top }])
      .png()
      .toBuffer();
    const files = new Map<string, Uint8Array>();
    const load = d.loadBlob;
    d.loadBlob = async (path) => files.get(path) ?? load(path);
    d.storeBlob = vi.fn(async (path, bytes) => {
      files.set(path, bytes);
    });
    const parentHash = hash(parentBytes);
    files.set(`7/project-assets/${parentHash}`, parentBytes);
    const parent = {
      jobId: "8",
      artworkVersionId: "99",
      spec: { ...claim.spec, composition: undefined },
      placement: {
        centerX: 0.5,
        centerY: 0.5,
        widthRatio: 0.24,
        heightRatio: 15 / 80,
        rotationDegrees: 0,
      },
      day: {
        hash: parentHash,
        path: `7/project-assets/${parentHash}`,
        mimeType: "image/png" as const,
        widthPixels: 100,
        heightPixels: 80,
        usage: {},
        elapsedMs: 1,
        cardLayers: [
          {
            kind: "artwork" as const,
            id: "99",
            artworkVersionId: "99",
            region: oldRegion,
          },
        ],
      },
      night: null,
    };
    d.claimJob = async () => ({
      ...claim,
      cardUpdate: { kind: "batch", id: "all", expectedCurrentJobId: "8" },
      cardBase: parent,
    });
    d.resolvePhotoScene = async () => "DAY";
    const { region } = await prepareNightSourceSignRegion({
      sourceWidth: 100,
      sourceHeight: 80,
      bounds: { left: 0.1, top: 0.125, right: 0.9, bottom: 0.875 },
      nightBase: clean,
      dayScene: clean,
      nightPlacementReference: clean,
      dayPlacementReference: clean,
    });
    // The model's rectangular crop repaints the middle. Only the two independent new card areas belong to this command.
    const patch = await sharp(rendered).extract(region).png().toBuffer();
    fetcher.mockImplementation(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: patch.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    );
    const status = await executeMockupGenerationJob(
      "9",
      "trace-batch-around-prior",
      d,
    );
    const completed = vi.mocked(d.completeJob).mock.lastCall?.[0];
    expect(completed?.errorCode).not.toBe("MOCKUP_CARD_REGION_OVERLAP");
    expect(status).not.toBe("FAILED");
    const day = completed!.day!;
    expect(day.cardLayers).toHaveLength(3);
    expect(day.cardLayers!.map((layer) => `${layer.kind}:${layer.id}`)).toEqual(
      ["artwork:99", "text:RED", "text:BLUE"],
    );
    const crop = (bytes: Uint8Array) =>
      sharp(bytes).extract(oldRegion).removeAlpha().raw().toBuffer();
    expect(await crop(files.get(day.path)!)).toEqual(await crop(parentBytes));
    for (const layer of day.cardLayers!.filter(
      (layer) => layer.kind === "text",
    )) {
      expect(layer.underlayHash).toMatch(/^[a-f0-9]{64}$/);
      expect(files.has(`7/project-assets/${layer.underlayHash}`)).toBe(true);
      expect(layer.spec?.signType).toBe(layer.textLine?.signType);
      expect(layer.placement).toEqual(layer.textLine?.placement);
    }
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("keeps complete model NIGHT pixels with an existing sign and independent card sizes", async () => {
    const { d, claim, clean, rendered, fetcher } =
      await separatedCompositionFixture();
    const files = new Map<string, Uint8Array>();
    const load = d.loadBlob;
    d.loadBlob = async (path) => files.get(path) ?? load(path);
    d.storeBlob = vi.fn(async (path, bytes) => {
      files.set(path, bytes);
    });
    const oldRegion = { left: 30, top: 24, width: 40, height: 32 };
    const oldSign = await sharp(
      Buffer.from(
        '<svg width="40" height="32"><rect width="40" height="32" fill="#115511"/><path d="M3 3h7v26H3zM14 3h22v6H14zM14 13h22v6H14zM14 23h22v6H14z" fill="#fff"/></svg>',
      ),
    )
      .png()
      .toBuffer();
    const previousDay = await sharp(clean)
      .composite([{ input: oldSign, left: 30, top: 24 }])
      .png()
      .toBuffer();
    const previousNight = await sharp(previousDay)
      .modulate({ brightness: 0.25 })
      .png()
      .toBuffer();
    const withExisting = await sharp(rendered)
      .composite([{ input: oldSign, left: 30, top: 24 }])
      .png()
      .toBuffer();
    const night = await sharp(withExisting)
      .modulate({ brightness: 0.25 })
      .png()
      .toBuffer();
    const stored = (bytes: Uint8Array) => {
      const contentHash = hash(bytes),
        path = `7/project-assets/${contentHash}`;
      files.set(path, bytes);
      return {
        path,
        hash: contentHash,
        mimeType: "image/png" as const,
        widthPixels: 100,
        heightPixels: 80,
        usage: {},
        elapsedMs: 1,
        cardLayers: [
          {
            kind: "artwork" as const,
            id: "99",
            artworkVersionId: "99",
            region: oldRegion,
          },
        ],
      };
    };
    const parent = {
      jobId: "8",
      artworkVersionId: "99",
      spec: { ...claim.spec, composition: undefined },
      placement: {
        centerX: 0.5,
        centerY: 0.5,
        widthRatio: 0.4,
        heightRatio: 0.4,
        rotationDegrees: 0,
      },
      day: stored(previousDay),
      night: stored(previousNight),
    };
    d.claimJob = async () => ({
      ...claim,
      nightPrompt: buildMockupPrompt(claim.spec, claim.placement, "NIGHT").text,
      cardUpdate: { kind: "batch", id: "all", expectedCurrentJobId: "8" },
      cardBase: parent,
      confirmedDimensionsByCard: {
        "text:RED": {
          widthInches: 40,
          heightInches: 4,
          accuracy: "FIELD_CALIBRATED",
        },
        "text:BLUE": {
          widthInches: 32,
          heightInches: 3,
          accuracy: "CALIBRATION_REVIEW_REQUIRED",
        },
      },
    });
    d.resolvePhotoScene = async () => "DAY";
    fetcher.mockImplementation(async (_url, init) => {
      const parts = JSON.parse(String(init?.body)).contents[0].parts;
      const isNight = String(parts[0].text).includes("UNIFIED NIGHT RENDER");
      const index = parts.findIndex(
        (part: { text?: string }) => part.text === "PLACEMENT_REFERENCE image:",
      );
      const image = isNight
        ? night
        : Buffer.from(parts[index + 1].inlineData.data, "base64");
      return Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: image.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      });
    });
    const status = await executeMockupGenerationJob(
      "9",
      "trace-batch-night-full",
      d,
    );
    const result = vi.mocked(d.completeJob).mock.lastCall?.[0];
    expect(status, result?.errorCode ?? "").not.toBe("FAILED");
    expect(result?.night).toBeTruthy();
    const normalized = (bytes: Uint8Array) =>
      sharp(bytes).removeAlpha().raw().toBuffer();
    expect(await normalized(files.get(result!.night!.path)!)).toEqual(
      await normalized(night),
    );
    expect(result!.night!.cardLayers).toHaveLength(3);
    expect(
      result!.night!.cardLayers!.every(
        (layer) => layer.underlayHash === undefined,
      ),
    ).toBe(true);
    for (const mode of ["day", "night"] as const) {
      expect(
        result![mode]!.cardLayers!.find((layer) => layer.id === "RED")!
          .confirmedDimensions,
      ).toEqual({
        widthInches: 40,
        heightInches: 4,
        accuracy: "FIELD_CALIBRATED",
      });
      expect(
        result![mode]!.cardLayers!.find((layer) => layer.id === "BLUE")!
          .confirmedDimensions,
      ).toEqual({
        widthInches: 32,
        heightInches: 3,
        accuracy: "CALIBRATION_REVIEW_REQUIRED",
      });
    }
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("moves one card after an initial batch and restores only its saved underlay", async () => {
    const { d, claim, clean, fetcher } = await separatedCompositionFixture();
    const files = new Map<string, Uint8Array>();
    const load = d.loadBlob;
    d.loadBlob = async (path) => files.get(path) ?? load(path);
    d.storeBlob = vi.fn(async (path, bytes) => {
      files.set(path, bytes);
    });
    d.resolvePhotoScene = async () => "DAY";
    fetcher.mockImplementation(async (_url, init) => {
      const parts = JSON.parse(String(init?.body)).contents[0].parts;
      const index = parts.findIndex(
        (part: { text?: string }) => part.text === "PLACEMENT_REFERENCE image:",
      );
      return Response.json({
        candidates: [
          { content: { parts: [{ inlineData: parts[index + 1].inlineData }] } },
        ],
      });
    });
    d.claimJob = async () => ({
      ...claim,
      cardUpdate: { kind: "batch", id: "all", expectedCurrentJobId: null },
      cardBase: null,
    });
    await executeMockupGenerationJob("9", "trace-batch-initial-move", d);
    const initial = vi.mocked(d.completeJob).mock.lastCall![0].day!;
    expect(initial.cardLayers).toHaveLength(2);
    const old = initial.cardLayers!.find((layer) => layer.id === "RED")!;
    const blue = initial.cardLayers!.find((layer) => layer.id === "BLUE")!;
    const {
      bounds: _bounds,
      fontHash: _fontHash,
      pathHash: _pathHash,
      ...editableLine
    } = claim.spec.composition!.textLines[0]!;
    const prepared = await prepareMockupTextComposition({
      photoWidth: 100,
      photoHeight: 80,
      artworkElements: [],
      textLines: [
        {
          ...editableLine,
          text: "RED",
          placement: {
            centerX: 0.5,
            centerY: 0.4,
            widthRatio: 0.3,
            rotationDegrees: 0,
          },
        },
      ],
    });
    const source = Buffer.from(prepared.svg);
    const sourceHash = hash(source);
    files.set(`7/project-assets/${sourceHash}`, source);
    d.claimJob = async () => ({
      ...claim,
      jobId: "10",
      spec: prepared.spec,
      placement: prepared.placement,
      artwork: {
        path: `7/project-assets/${sourceHash}`,
        hash: sourceHash,
        mimeType: "image/svg+xml",
      },
      artworkVersionId: "45",
      cardUpdate: { kind: "text", id: "RED", expectedCurrentJobId: "9" },
      cardBase: {
        jobId: "9",
        artworkVersionId: claim.artworkVersionId,
        spec: claim.spec,
        placement: claim.placement,
        day: initial,
        night: null,
      },
      dayPrompt: buildMockupPrompt(prepared.spec, prepared.placement, "DAY")
        .text,
    });
    const color = vi
      .spyOn(generatedColorQa, "verifyGeneratedFaceColor")
      .mockResolvedValue({
        status: "PASS",
        reason: null,
        sampledPixels: 100,
        matchingFraction: 1,
      });
    try {
      const status = await executeMockupGenerationJob(
        "10",
        "trace-batch-moved-one",
        d,
      );
      const completed = vi.mocked(d.completeJob).mock.lastCall![0];
      expect(status, completed.errorCode ?? "").not.toBe("FAILED");
      const updated = completed.day!;
      expect(updated.cardLayers).toHaveLength(2);
      expect(updated.cardLayers).toContainEqual(blue);
      const crop = (bytes: Uint8Array, region: typeof old.region) =>
        sharp(bytes).extract(region).removeAlpha().raw().toBuffer();
      expect(await crop(files.get(updated.path)!, old.region)).toEqual(
        await crop(clean, old.region),
      );
      expect(await crop(files.get(updated.path)!, blue.region)).toEqual(
        await crop(files.get(initial.path)!, blue.region),
      );
      expect(fetcher).toHaveBeenCalledTimes(2);
    } finally {
      color.mockRestore();
    }
  });

  it("stores individual underlays and immutable element specifications for an initial composition", async () => {
    const { d, claim } = await separatedCompositionFixture();
    await executeMockupGenerationJob("9", "trace-initial-underlays", d);
    const day = vi.mocked(d.completeJob).mock.lastCall?.[0].day;
    expect(day?.cardLayers).toHaveLength(2);
    for (const layer of day!.cardLayers!) {
      expect(layer.underlayHash).toMatch(/^[a-f0-9]{64}$/);
      expect(layer.spec?.signType).toBe(layer.textLine?.signType);
      expect(layer.placement).toEqual(
        claim.spec.composition!.textLines.find((line) => line.id === layer.id)!
          .placement,
      );
      expect(layer.confirmedDimensions).toEqual({
        widthInches: null,
        heightInches: null,
        accuracy: "VISUAL_ONLY",
      });
    }
  });
});

describe("text composition generation", () => {
  it("records two independently placed Artworks in the initial saved result", async () => {
    const { d, claim, rendered, fetcher } = await compositionFixture();
    const source = claim.spec.composition!;
    const { composition: _ignored, ...elementSpec } = claim.spec;
    const artworkOnly = {
      ...claim,
      spec: {
        ...claim.spec,
        composition: {
          ...source,
          textLines: [],
          artworkElements: source.textLines.map((line, index) => ({
            artworkVersionId: String(51 + index),
            sourceHash: "a".repeat(64),
            spec: {
              ...elementSpec,
              face: {
                enabled: true,
                color: {
                  source: "CUSTOM" as const,
                  srgb: index === 0 ? "#D92121" : "#2121D9",
                },
              },
            },
            placement: line.placement,
            bounds: line.bounds,
          })),
        },
      },
    };
    d.claimJob = async () => ({
      ...artworkOnly,
      dayPrompt: buildMockupPrompt(
        artworkOnly.spec,
        artworkOnly.placement,
        "DAY",
      ).text,
    });
    d.resolvePhotoScene = async () => "DAY";
    const { region } = await prepareNightSourceSignRegion({
      sourceWidth: 100,
      sourceHeight: 80,
      bounds: { left: 0.2, top: 0.1875, right: 0.8, bottom: 0.5625 },
      nightBase: rendered,
      dayScene: rendered,
      nightPlacementReference: rendered,
      dayPlacementReference: rendered,
    });
    const patch = await sharp(rendered).extract(region).png().toBuffer();
    fetcher.mockImplementationOnce(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: patch.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    );
    const status = await executeMockupGenerationJob(
      "9",
      "trace-two-artworks",
      d,
    );
    expect(status).not.toBe("FAILED");
    expect(
      vi.mocked(d.completeJob).mock.lastCall?.[0].day?.cardLayers,
    ).toMatchObject([
      { kind: "artwork", id: "51", artworkVersionId: "51" },
      { kind: "artwork", id: "52", artworkVersionId: "52" },
    ]);
  });

  it("stores separate regions for an initial composition and appends a new Artwork", async () => {
    const { d, claim, completeJob, artwork, rendered, fetcher } =
      await compositionFixture();
    const saved = new Map<string, Uint8Array>();
    const load = d.loadBlob;
    const store = d.storeBlob;
    d.loadBlob = async (path) => saved.get(path) ?? load(path);
    d.storeBlob = async (path, bytes) => {
      saved.set(path, bytes);
      await store(path, bytes);
    };
    d.resolvePhotoScene = async () => "DAY";
    const { region } = await prepareNightSourceSignRegion({
      sourceWidth: 100,
      sourceHeight: 80,
      bounds: { left: 0.2, top: 0.1875, right: 0.8, bottom: 0.5625 },
      nightBase: rendered,
      dayScene: rendered,
      nightPlacementReference: rendered,
      dayPlacementReference: rendered,
    });
    const initialPatch = await sharp(rendered).extract(region).png().toBuffer();
    fetcher.mockImplementationOnce(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: initialPatch.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    );
    await executeMockupGenerationJob("9", "trace-composition-parent", d);
    const parentDay = vi.mocked(d.completeJob).mock.lastCall?.[0].day;
    expect(parentDay?.cardLayers).toMatchObject([
      { kind: "text", id: "RED" },
      { kind: "text", id: "BLUE" },
    ]);
    expect(parentDay!.cardLayers![0]!.region).not.toEqual(
      parentDay!.cardLayers![1]!.region,
    );

    const newArtwork = {
      path: `7/project-assets/${hash(artwork)}`,
      hash: hash(artwork),
      mimeType: "image/png",
    };
    saved.set(newArtwork.path, artwork);
    const nextPlacement = {
      centerX: 0.78,
      centerY: 0.8,
      widthRatio: 0.12,
      rotationDegrees: 0,
    };
    const nextSpec = { ...claim.spec, composition: undefined };
    d.fetcher = vi.fn(async (_url, init) => {
      const request = JSON.parse(String(init?.body));
      const parts = request.contents[0].parts;
      if (request.generationConfig.responseMimeType === "application/json") {
        const labels = parts
          .filter((part: { text?: string }) =>
            part.text?.startsWith("ELEMENT_"),
          )
          .map((part: { text: string }) => part.text);
        expect(labels).toContain("ELEMENT_1_PRIOR_DAY_DETAIL:");
        expect(labels).toContain("ELEMENT_2_PRIOR_DAY_DETAIL:");
        expect(labels).toContain("ELEMENT_3_DAY_DETAIL:");
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      verdict: "PASS",
                      confidence: 0.96,
                      checks: Object.fromEntries(
                        [
                          "artworkIdentity",
                          "frontFaceShape",
                          "oldSignRemoved",
                          "dayLightsOff",
                          "nightSignPresent",
                          "sceneConsistency",
                          "returnAppearance",
                        ].map((key) => [key, "PASS"]),
                      ),
                    }),
                  },
                ],
              },
            },
          ],
        });
      }
      const index = parts.findIndex(
        (part: { text?: string }) => part.text === "CLEAN_PLATE image:",
      );
      const local = Buffer.from(parts[index + 1].inlineData.data, "base64");
      const metadata = await sharp(local).metadata();
      const sign = await sharp({
        create: { width: 5, height: 3, channels: 3, background: "#00FF00" },
      })
        .png()
        .toBuffer();
      const updated = await sharp(local)
        .composite([
          {
            input: sign,
            left: Math.floor((metadata.width! - 5) / 2),
            top: Math.floor((metadata.height! - 3) / 2),
          },
        ])
        .png()
        .toBuffer();
      return Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: updated.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      });
    }) as typeof fetch;
    d.claimJob = async () => ({
      ...claim,
      jobId: "10",
      artwork: newArtwork,
      artworkVersionId: "44",
      spec: nextSpec,
      placement: nextPlacement,
      dayPrompt: buildMockupPrompt(nextSpec, nextPlacement, "DAY").text,
      cardUpdate: { kind: "artwork", id: "44", expectedCurrentJobId: "9" },
      cardBase: {
        jobId: "9",
        artworkVersionId: claim.artworkVersionId,
        placement: claim.placement,
        spec: claim.spec,
        day: { ...parentDay!, cardLayers: undefined },
        night: null,
      },
    });
    d.prepareAttempt = vi.fn(async () => ({
      state: "READY" as const,
      attemptNo: 1,
      phase: "PRIMARY" as const,
      profile: { ...claim.profile, unitCostMicros: 10000 },
      remainingBudgetMicros: 7_900_000,
      reservedCostMicros: 50_000,
    }));
    d.loadReviewProfile = vi.fn(async () => ({
      routeKey: "image.mockup.visual_review" as const,
      provider: "GOOGLE" as const,
      modelId: "gemini-review-test",
      status: "APPROVED" as const,
      evaluatedAt: "2026-11-20T00:00:00Z",
      endpoint:
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-review-test:generateContent",
      promptTemplate:
        "Review every installed sign element using all seven checks.",
      outputSchema: { type: "OBJECT" },
      timeoutMs: 3000,
      maxInputBytes: 1_000_000,
      maxOutputBytes: 10_000,
      maxOutputTokens: 1024,
      unitCostMicros: 30_000,
    }));
    d.completeAttempt = vi.fn(async () => "SUCCEEDED" as const);
    vi.mocked(completeJob).mockClear();
    const read = vi.spyOn(d, "loadBlob");
    const status = await executeMockupGenerationJob(
      "10",
      "trace-composition-append",
      d,
    );
    expect(status).toBe("SUCCEEDED");
    const nextDay = vi.mocked(d.completeAttempt).mock.lastCall?.[0].day;
    // Reuse the verified parent once per job, but always read back the new upload.
    const paths = read.mock.calls.map(([path]) => path);
    expect(paths.filter((path) => path === parentDay!.path)).toHaveLength(1);
    expect(paths.filter((path) => path === nextDay!.path)).toHaveLength(1);
    expect(nextDay?.cardLayers).toMatchObject([
      { kind: "text", id: "RED" },
      { kind: "text", id: "BLUE" },
      { kind: "artwork", id: "44" },
    ]);
    // This explicitly legacy parent omits its saved layers. Recover the two
    // frozen footprints independently instead of inferring one union from pixels.
    expect(nextDay?.cardLayers?.[0]?.region).toEqual({
      left: 20,
      top: 15,
      width: 30,
      height: 30,
    });
    expect(nextDay?.cardLayers?.[1]?.region).toEqual({
      left: 50,
      top: 15,
      width: 30,
      height: 30,
    });
    expect(nextDay?.hash).not.toBe(parentDay?.hash);
    expect(completeJob).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "sends every initial composition element through the reviewed attempt (retainCandidates=%s)",
    async (retainCandidates) => {
      const { d, claim, rendered, fetcher, completeJob } =
        await compositionFixture();
      const frozenSvg = new Uint8Array(
        Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect x="4" y="8" width="28" height="24" fill="#D92121"/><rect x="48" y="8" width="28" height="24" fill="#2121D9"/></svg>',
        ),
      );
      const svgClaim = {
        ...claim,
        artwork: {
          path: `7/project-assets/${hash(frozenSvg)}`,
          hash: hash(frozenSvg),
          mimeType: "image/svg+xml",
        },
        spec: {
          ...claim.spec,
          composition: {
            ...claim.spec.composition!,
            artworkHash: hash(frozenSvg),
          },
        },
      } as MockupGenerationClaim;
      d.claimJob = vi.fn(async () => svgClaim);
      const saved = new Map<string, Uint8Array>();
      const load = d.loadBlob;
      d.loadBlob = async (path) =>
        saved.get(path) ??
        (path === svgClaim.artwork.path ? frozenSvg : load(path));
      d.storeBlob = async (path, bytes) => {
        saved.set(path, bytes);
      };
      d.resolvePhotoScene = async () => "DAY";
      d.prepareAttempt = vi.fn(async () => ({
        state: "READY" as const,
        attemptNo: 1,
        phase: "PRIMARY" as const,
        profile: { ...claim.profile, unitCostMicros: 10000 },
        remainingBudgetMicros: 7_900_000,
        reservedCostMicros: 50_000,
        retainCandidates,
      }));
      d.recordCandidate = vi.fn(async () => {});
      d.loadReviewProfile = vi.fn(async () => ({
        routeKey: "image.mockup.visual_review" as const,
        provider: "GOOGLE" as const,
        modelId: "gemini-review-test",
        status: "APPROVED" as const,
        evaluatedAt: "2026-11-20T00:00:00Z",
        endpoint:
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-review-test:generateContent",
        promptTemplate:
          "Review every installed sign element using all seven checks.",
        outputSchema: { type: "OBJECT" },
        timeoutMs: 3000,
        maxInputBytes: 1_000_000,
        maxOutputBytes: 10_000,
        maxOutputTokens: 1024,
        unitCostMicros: 30_000,
      }));
      d.completeAttempt = vi.fn(async () => "SUCCEEDED" as const);
      const { region } = await prepareNightSourceSignRegion({
        sourceWidth: 100,
        sourceHeight: 80,
        bounds: { left: 0.2, top: 0.1875, right: 0.8, bottom: 0.5625 },
        nightBase: rendered,
        dayScene: rendered,
        nightPlacementReference: rendered,
        dayPlacementReference: rendered,
      });
      const patch = await sharp(rendered).extract(region).png().toBuffer();
      d.fetcher = vi.fn(async (_url, init) => {
        const request = JSON.parse(String(init?.body));
        if (request.generationConfig.responseMimeType === "application/json") {
          const labels = request.contents[0].parts
            .filter((part: { text?: string }) =>
              part.text?.startsWith("ELEMENT_"),
            )
            .map((part: { text: string }) => part.text);
          expect(labels).toContain("ELEMENT_1_DAY_DETAIL:");
          expect(labels).toContain("ELEMENT_2_DAY_DETAIL:");
          const artworkIndex = request.contents[0].parts.findIndex(
            (part: { text?: string }) => part.text === "ARTWORK:",
          );
          expect(
            request.contents[0].parts[artworkIndex + 1].inlineData.mimeType,
          ).toBe("image/png");
          return Response.json({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        verdict: "PASS",
                        confidence: 0.96,
                        checks: Object.fromEntries(
                          [
                            "artworkIdentity",
                            "frontFaceShape",
                            "oldSignRemoved",
                            "dayLightsOff",
                            "nightSignPresent",
                            "sceneConsistency",
                            "returnAppearance",
                          ].map((key) => [key, "PASS"]),
                        ),
                      }),
                    },
                  ],
                },
              },
            ],
          });
        }
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: patch.toString("base64"),
                    },
                  },
                ],
              },
            },
          ],
        });
      }) as typeof fetch;
      expect(
        await executeMockupGenerationJob("9", "trace-reviewed-composition", d),
      ).toBe("SUCCEEDED");
      expect(d.prepareAttempt).toHaveBeenCalledOnce();
      expect(d.completeAttempt).toHaveBeenCalledWith(
        expect.objectContaining({
          review: expect.objectContaining({
            verdict: "PASS",
            confidence: 0.96,
          }),
          day: expect.objectContaining({
            cardLayers: expect.arrayContaining([
              expect.objectContaining({ kind: "text", id: "RED" }),
              expect.objectContaining({ kind: "text", id: "BLUE" }),
            ]),
          }),
        }),
      );
      if (retainCandidates) {
        const day = vi.mocked(d.completeAttempt).mock.lastCall![0].day;
        const records = vi
          .mocked(d.recordCandidate)
          .mock.calls.map(([record]) => record);
        expect(records.map(({ mode, qaPassed }) => [mode, qaPassed])).toEqual([
          ["DAY", undefined],
          ["DAY", true],
        ]);
        for (const { result } of records) {
          expect(result.hash).toBe(day.hash);
          expect(result.cardLayers).toEqual(day.cardLayers);
        }
      } else expect(d.recordCandidate).not.toHaveBeenCalled();
      expect(completeJob).not.toHaveBeenCalled();
      expect(fetcher).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["DAY", "DAY", "CURRENT_RENDER IS NOT SUPPLIED"],
    ["DAY_FROM_NIGHT", "DAY", "CURRENT_RENDER is this job's NIGHT sign crop"],
    ["INDEPENDENT_NIGHT", "NIGHT", "CURRENT_RENDER IS NOT SUPPLIED"],
    ["CONTROLLED_NIGHT", "NIGHT", "CURRENT_RENDER is this job's DAY sign crop"],
    ["PAIRED_NIGHT", "NIGHT", "CURRENT_RENDER is this job's DAY sign crop"],
  ] as const)(
    "localizes a frozen composition for %s",
    async (stage, mode, paired) => {
      const { claim } = await compositionFixture();
      const full = buildMockupPrompt(claim.spec, claim.placement, mode).text;
      const local = promptForLocalComposition(
        full,
        claim.spec.composition!,
        100,
        80,
        { left: 10, top: 10, width: 80, height: 40 },
        stage,
      );
      expect(local).toContain(paired);
      expect(local).toContain(`LOCAL ${mode} STAGE:`);
      expect(local).toContain(
        "bounds=(0,0,0.5,1); photoPlacement=(0.1875,0.5,0.375,",
      );
      expect(local).toContain(
        "bounds=(0.5,0,0.5,1); photoPlacement=(0.8125,0.5,0.375,",
      );
      for (const line of full
        .split("\n")
        .filter((line) => line.startsWith("SPEC "))) {
        expect(local).toContain(line);
      }
      expect(local).not.toMatch(
        /convert the entire scene|create coherent post-sunset sky/,
      );
    },
  );

  it("requeues a known paid image QA failure through the durable attempt", async () => {
    const { d, claim, completeJob } = await fixture();
    const damaged = await sharp({
      create: { width: 100, height: 80, channels: 3, background: "#000000" },
    })
      .png()
      .toBuffer();
    d.prepareAttempt = vi.fn(async () => ({
      state: "READY" as const,
      attemptNo: 1,
      phase: "PRIMARY" as const,
      profile: { ...claim.profile, unitCostMicros: 10000 },
      remainingBudgetMicros: 7900000,
      reservedCostMicros: 50000,
    }));
    d.loadReviewProfile = vi.fn(async () => {
      throw new Error("UNEXPECTED_REVIEW");
    });
    d.completeAttempt = vi.fn(async () => "SUCCEEDED" as const);
    d.failAttempt = vi.fn(async () => "QUEUED" as const);
    d.recordDayPreview = vi.fn();
    d.fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: damaged.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    ) as typeof fetch;

    expect(await executeMockupGenerationJob("9", "trace-qa-retry", d)).toBe(
      "QUEUED",
    );
    expect(d.recordDayPreview).not.toHaveBeenCalled();
    expect(d.failAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        attemptNo: 1,
        errorCode: "MOCKUP_DAY_SCENE_NOT_TRANSFORMED",
        generationCostMicros: 10000,
      }),
    );
    expect(d.completeAttempt).not.toHaveBeenCalled();
    expect(completeJob).not.toHaveBeenCalled();
  });

  it("preserves the window between vertically separated composition cards", async () => {
    const { d, completeJob } = await separatedCompositionFixture();

    expect(
      await executeMockupGenerationJob("9", "trace-separated-window", d),
    ).toBe("MANUAL_REVIEW");
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "MANUAL_REVIEW",
        day: expect.any(Object),
        errorCode: "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED",
      }),
    );
    // Two independent editable underlays plus the final full-size DAY image.
    expect(d.storeBlob).toHaveBeenCalledTimes(3);
  });

  it("rejects a removed window between vertically separated composition cards", async () => {
    const { d, completeJob } = await separatedCompositionFixture(true);

    expect(
      await executeMockupGenerationJob("9", "trace-separated-window-loss", d),
    ).toBe("FAILED");
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED",
        errorCode: "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
        day: null,
      }),
    );
    expect(d.storeBlob).not.toHaveBeenCalled();
  });

  it("keeps the original window when a local composition patch repaints the gap", async () => {
    const { d, clean, rendered, fetcher, completeJob } =
      await separatedCompositionFixture(true);
    d.resolvePhotoScene = async () => "DAY";
    const { region } = await prepareNightSourceSignRegion({
      sourceWidth: 100,
      sourceHeight: 80,
      bounds: { left: 0.1, top: 0.125, right: 0.9, bottom: 0.875 },
      nightBase: clean,
      dayScene: clean,
      nightPlacementReference: clean,
      dayPlacementReference: clean,
    });
    const patch = await sharp(rendered).extract(region).png().toBuffer();
    fetcher.mockImplementationOnce(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: patch.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    );

    expect(
      await executeMockupGenerationJob("9", "trace-protected-card-gap", d),
    ).toBe("MANUAL_REVIEW");
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "MANUAL_REVIEW",
        day: expect.any(Object),
      }),
    );
    const finalPath = vi.mocked(d.completeJob).mock.lastCall?.[0].day?.path;
    const storedCall = vi
      .mocked(d.storeBlob)
      .mock.calls.find(([path]) => path === finalPath)!;
    const stored = await sharp(storedCall[1])
      .extract({ left: 30, top: 24, width: 40, height: 32 })
      .removeAlpha()
      .raw()
      .toBuffer();
    const source = await sharp(clean)
      .extract({ left: 30, top: 24, width: 40, height: 32 })
      .removeAlpha()
      .raw()
      .toBuffer();
    expect(stored.equals(source)).toBe(true);
  });

  it("submits the localized text composition when the original photo is classified DAY", async () => {
    const { d, fetcher, completeJob } = await compositionFixture();
    d.resolvePhotoScene = async () => "DAY";
    fetcher.mockImplementationOnce(
      async () => new Response(null, { status: 403 }),
    );
    await executeMockupGenerationJob("9", "trace-local-text-day", d);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const body = String(fetcher.mock.calls[0]?.[1]?.body);
    expect(body).toContain("LOCAL DAY STAGE:");
    expect(body).toContain("SPEC text-1:");
    expect(body).toContain("#D92121");
    expect(body).toContain("#2121D9");
    expect(body).not.toContain("photoPlacement=(0.25,0.375,0.3,");
    expect(completeJob).not.toHaveBeenCalledWith(
      expect.objectContaining({
        errorCode: "MOCKUP_SIGN_REGION_PROMPT_INVALID",
      }),
    );
  });

  it("consumes a real frozen font-path SVG at its published dimensions", async () => {
    const { claim, d, clean, fetcher, completeJob } = await fixture();
    const prepared = await prepareMockupTextComposition({
      photoWidth: 100,
      photoHeight: 80,
      textLines: [
        {
          id: "actual",
          text: "OAK",
          signType: "Vinyl (Beta)",
          fontFamily: "Inter",
          fontWeight: 400,
          outline: 0,
          spacing: 0,
          lighting: "Non-illuminated",
          mount: "Flush Mount",
          material: "Acrylic",
          faceColor: "#CC00CC",
          returnColor: "#111111",
          ledColor: "#FFFFFF",
          placement: {
            centerX: 0.5,
            centerY: 0.375,
            widthRatio: 0.5,
            rotationDegrees: 0,
          },
        },
      ],
      artworkElements: [],
    });
    const bytes = new Uint8Array(Buffer.from(prepared.svg));
    const frozenClaim: MockupGenerationClaim = {
      ...claim,
      spec: prepared.spec,
      placement: prepared.placement,
      artwork: {
        path: `7/project-assets/${hash(bytes)}`,
        hash: hash(bytes),
        mimeType: "image/svg+xml",
      },
      dayPrompt: buildMockupPrompt(prepared.spec, prepared.placement, "DAY")
        .text,
    };
    d.claimJob = vi.fn(async () => frozenClaim);
    d.loadBlob = vi.fn(async (path) =>
      path === frozenClaim.artwork.path ? bytes : clean,
    );
    const rendered = await sharp(clean)
      .composite([
        {
          input: Buffer.from(prepared.svg),
          left: 25,
          top: Math.round(30 - prepared.composition.heightPixels / 2),
        },
      ])
      .png()
      .toBuffer();
    fetcher.mockImplementation(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: rendered.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    );
    const result = await executeMockupGenerationJob(
      "9",
      "trace-real-text-svg",
      d,
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result).not.toBe("FAILED");
    expect(completeJob).not.toHaveBeenCalledWith(
      expect.objectContaining({
        errorCode: "MOCKUP_TEXT_COMPOSITION_DIMENSIONS_MISMATCH",
      }),
    );
  });
  it("sends each frozen Artwork with its own Face color alongside independent text", async () => {
    const { claim, d, clean, fetcher } = await fixture();
    const source = await sharp(
      Buffer.from(
        '<svg width="32" height="16"><path fill="#ef2020" d="M0 0h12v14H0z"/><path fill="#2040ef" d="M18 2h14v14H18z"/></svg>',
      ),
    )
      .png()
      .toBuffer();
    const placement = (centerX: number) => ({
      centerX,
      centerY: 0.25,
      widthRatio: 0.25,
      rotationDegrees: 0,
    });
    const elements = ["#F5F5F5", "#12AA44", null].map((color, index) => ({
      artworkVersionId: String(30 + index),
      sourceHash: hash(source),
      placement: placement(0.2 + 0.3 * index),
      spec: {
        ...claim.spec,
        face: {
          enabled: true,
          color: color
            ? { source: "CUSTOM" as const, srgb: color }
            : { source: "ARTWORK" as const },
        },
      },
      bytes: source,
      mimeType: "image/png",
    }));
    const prepared = await prepareMockupTextComposition({
      photoWidth: 100,
      photoHeight: 80,
      textLines: [
        {
          id: "purple",
          text: "OAK",
          signType: "Vinyl (Beta)",
          fontFamily: "Inter",
          fontWeight: 400,
          outline: 0,
          spacing: 0,
          lighting: "Non-illuminated",
          mount: "Flush Mount",
          material: "Acrylic",
          faceColor: "#CC00CC",
          returnColor: "#111111",
          ledColor: "#FFFFFF",
          placement: { ...placement(0.5), centerY: 0.7 },
        },
      ],
      artworkElements: elements,
    });
    const frozen = Buffer.from(prepared.svg);
    const assetHash = hash(frozen);
    const before = await sharp(frozen, { density: 72 })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    d.claimJob = vi.fn(async () => ({
      ...claim,
      spec: prepared.spec,
      placement: prepared.placement,
      artwork: {
        path: `7/project-assets/${assetHash}`,
        hash: assetHash,
        mimeType: "image/svg+xml",
      },
      dayPrompt: buildMockupPrompt(prepared.spec, prepared.placement, "DAY")
        .text,
    }));
    d.loadBlob = vi.fn(async (path) =>
      path.endsWith(assetHash) ? frozen : clean,
    );
    fetcher.mockImplementationOnce(
      async () => new Response(null, { status: 403 }),
    );
    await executeMockupGenerationJob("9", "trace-artwork-face-composition", d);
    expect(fetcher).toHaveBeenCalledOnce();
    const parts = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))
      .contents[0].parts;
    const i = parts.findIndex(
      (part: { text?: string }) => part.text === "ARTWORK image:",
    );
    const after = await sharp(
      Buffer.from(parts[i + 1].inlineData.data, "base64"),
    )
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(after.info.width).toBe(before.info.width);
    expect(after.info.height).toBe(before.info.height);
    const rgbAt = (data: Buffer, x: number, y: number) => [
      ...data.subarray(
        (y * after.info.width + x) * 4,
        (y * after.info.width + x) * 4 + 3,
      ),
    ];
    const colors = [
      [245, 245, 245],
      [18, 170, 68],
    ];
    prepared.composition.artworkElements.forEach(({ bounds }, index) => {
      const y = Math.floor((bounds.y + bounds.height / 2) * after.info.height);
      for (const localX of [0.22, 0.78]) {
        const x = Math.floor(
          (bounds.x + bounds.width * localX) * after.info.width,
        );
        expect(rgbAt(before.data, x, y)).toEqual(
          localX < 0.5 ? [239, 32, 32] : [32, 64, 239],
        );
        expect(rgbAt(after.data, x, y)).toEqual(
          colors[index] ?? rgbAt(before.data, x, y),
        );
      }
    });
    const textStart =
      Math.ceil(
        (prepared.composition.textLines[0]!.bounds.y + 0.01) *
          after.info.height,
      ) *
      after.info.width *
      4;
    expect(
      after.data.subarray(textStart).equals(before.data.subarray(textStart)),
    ).toBe(true);
    for (let offset = 3; offset < after.data.length; offset += 4) {
      expect(after.data[offset]).toBe(before.data[offset]);
    }
    expect(hash(frozen)).toBe(assetHash);
  });

  it.each(["#000000", "#FFFFFF", "#57616B"])(
    "never turns an opaque %s artwork region into a hole when applying an explicit Face color",
    async (background) => {
      const { claim, d, clean, fetcher } = await fixture();
      const source = await sharp({
        create: { width: 30, height: 10, channels: 4, background },
      })
        .composite([
          {
            input: Buffer.from(
              '<svg width="30" height="10"><rect x="10" y="2" width="10" height="6" fill="#F8A622"/></svg>',
            ),
          },
        ])
        .png()
        .toBuffer();
      const sourceHash = hash(source);
      d.claimJob = vi.fn(async () => ({
        ...claim,
        artwork: {
          ...claim.artwork,
          path: `7/project-assets/${sourceHash}`,
          hash: sourceHash,
        },
        spec: {
          ...claim.spec,
          face: {
            enabled: true,
            color: { source: "CUSTOM" as const, srgb: "#12AA44" },
          },
        },
      }));
      d.loadBlob = vi.fn(async (path) =>
        path.endsWith(sourceHash) ? source : clean,
      );
      fetcher.mockImplementationOnce(
        async () => new Response(null, { status: 403 }),
      );
      await executeMockupGenerationJob("9", "trace-opaque-alpha-lock", d);
      expect(fetcher).toHaveBeenCalledOnce();
      const parts = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))
        .contents[0].parts;
      expect(parts[0].text).toContain(
        "SOURCE ALPHA IS THE ONLY CUTOUT AUTHORITY",
      );
      const artworkIndex = parts.findIndex(
        (part: { text?: string }) => part.text === "ARTWORK image:",
      );
      const decoded = await sharp(
        Buffer.from(parts[artworkIndex + 1].inlineData.data, "base64"),
      )
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect([decoded.info.width, decoded.info.height]).toEqual([30, 10]);
      expect(
        [...decoded.data].filter((_value, index) => index % 4 === 3),
      ).toEqual(Array(300).fill(255));
      expect([...decoded.data.subarray(0, 3)]).toEqual([18, 170, 68]);
    },
  );

  it("preserves independently colored lines and verifies each actual photo region without a primary recolor", async () => {
    const { claim, d, fetcher, completeJob } = await compositionFixture();
    const qa = vi.spyOn(generatedColorQa, "verifyGeneratedFaceColor");
    try {
      expect(
        await executeMockupGenerationJob("9", "trace-composition", d),
      ).toBe("SUCCEEDED");
      expect(fetcher).toHaveBeenCalledTimes(1);
      const parts = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))
        .contents[0].parts;
      const artworkIndex = parts.findIndex(
        (part: { text?: string }) => part.text === "ARTWORK image:",
      );
      const { data, info } = await sharp(
        Buffer.from(parts[artworkIndex + 1].inlineData.data, "base64"),
      )
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const pixel = (x: number, y: number) => [
        ...data.subarray(
          (y * info.width + x) * 4,
          (y * info.width + x) * 4 + 3,
        ),
      ];
      expect(pixel(12, 16)).toEqual([217, 33, 33]);
      expect(pixel(60, 16)).toEqual([33, 33, 217]);
      expect(parts[0].text).toContain("#D92121");
      expect(parts[0].text).toContain("#2121D9");
      const colorsIndex = parts.findIndex(
        (part: { text?: string }) =>
          part.text === "COMPONENT_COLOR_REFERENCE image:",
      );
      const swatches = await sharp(
        Buffer.from(parts[colorsIndex + 1].inlineData.data, "base64"),
      )
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const swatch = (y: number) => [
        ...swatches.data.subarray(
          (y * swatches.info.width + 24) * 3,
          (y * swatches.info.width + 24) * 3 + 3,
        ),
      ];
      expect(swatch(24)).toEqual([217, 33, 33]);
      expect(swatch(96)).toEqual([33, 33, 217]);
      expect(
        qa.mock.calls.map(([input]) => ({
          color: input.faceSrgb,
          placement: input.placement,
        })),
      ).toEqual([
        {
          color: "#D92121",
          placement: { left: 20, top: 15, width: 30, height: 30 },
        },
        {
          color: "#2121D9",
          placement: { left: 50, top: 15, width: 30, height: 30 },
        },
      ]);
      expect(
        (await Promise.all(qa.mock.results.map((result) => result.value))).map(
          (result) => result.status,
        ),
      ).toEqual(["PASS", "PASS"]);
      expect(completeJob).toHaveBeenCalledWith(
        expect.objectContaining({ status: "SUCCEEDED", errorCode: null }),
      );
      expect(claim.artwork.hash).toBe(
        hash(await d.loadBlob(claim.artwork.path)),
      );
    } finally {
      qa.mockRestore();
    }
  });

  it("rejects a proven mismatched second face even when the first face matches", async () => {
    const { d, fetcher, completeJob, clean } = await compositionFixture();
    const incorrect = await sharp(
      Buffer.from(
        '<svg width="60" height="30"><rect x="3" y="6" width="21" height="18" fill="#D92121"/><rect x="36" y="6" width="21" height="18" fill="#D92121"/></svg>',
      ),
    )
      .png()
      .toBuffer();
    const rendered = await sharp(clean)
      .composite([{ input: incorrect, left: 20, top: 15 }])
      .png()
      .toBuffer();
    fetcher.mockImplementation(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: rendered.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    );
    expect(
      await executeMockupGenerationJob("9", "trace-composition-second-face", d),
    ).toBe("FAILED");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED",
        day: null,
        errorCode: "MOCKUP_SIGN_FACE_COLOR_MISMATCH",
      }),
    );
  });

  it("rejects a composition hash mismatch before classification or any provider request", async () => {
    const { claim, d, fetcher, completeJob } = await compositionFixture();
    const mismatched = {
      ...claim,
      spec: {
        ...claim.spec,
        composition: {
          ...claim.spec.composition!,
          artworkHash: "c".repeat(64),
        },
      },
    };
    d.claimJob = vi.fn(async () => mismatched);
    d.resolvePhotoScene = vi.fn(async () => "DAY" as const);
    expect(
      await executeMockupGenerationJob("9", "trace-composition-hash", d),
    ).toBe("FAILED");
    expect(fetcher).not.toHaveBeenCalled();
    expect(d.resolvePhotoScene).not.toHaveBeenCalled();
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        errorCode: "MOCKUP_TEXT_COMPOSITION_ARTWORK_MISMATCH",
      }),
    );
  });

  it("keeps mixed lighting element-specific with one DAY and one NIGHT request", async () => {
    const { claim, d, fetcher, completeJob, rendered } =
      await compositionFixture();
    const composition = claim.spec.composition!;
    const textLines = composition.textLines.map((line, index) =>
      index === 0
        ? {
            ...line,
            signType: "Channel Letters" as const,
            lighting: "Front-lit" as const,
          }
        : line,
    );
    const spec = { ...claim.spec, composition: { ...composition, textLines } };
    d.claimJob = vi.fn(async () => ({
      ...claim,
      spec,
      dayPrompt: buildMockupPrompt(spec, claim.placement, "DAY").text,
      nightPrompt: buildMockupPrompt(spec, claim.placement, "NIGHT").text,
    }));
    const dark = await sharp(rendered)
      .modulate({ brightness: 0.25 })
      .png()
      .toBuffer();
    fetcher.mockImplementationOnce(async () =>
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
    );
    fetcher.mockImplementationOnce(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: dark.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    );
    expect(
      await executeMockupGenerationJob("9", "trace-composition-mixed-light", d),
    ).toBe("MANUAL_REVIEW");
    expect(fetcher).toHaveBeenCalledTimes(2);
    const nightPrompt = JSON.parse(String(fetcher.mock.calls[1]?.[1]?.body))
      .contents[0].parts[0].text;
    expect(nightPrompt).toContain("SPEC text-1: Channel Letters");
    expect(nightPrompt).toContain("lighting=Front-lit");
    expect(nightPrompt).toContain("SPEC text-2: Vinyl (Beta)");
    expect(nightPrompt).toContain(
      "Non-illuminated; no LED glow, halo or spill",
    );
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "MANUAL_REVIEW",
        night: expect.objectContaining({ hash: expect.any(String) }),
      }),
    );
  });

  it("rejects unsupported union rotation and a forged composite size before rendering", async () => {
    for (const invalid of ["rotation", "dimensions"] as const) {
      const { claim, d, fetcher, completeJob } = await compositionFixture();
      d.claimJob = vi.fn(async () =>
        invalid === "rotation"
          ? { ...claim, placement: { ...claim.placement, rotationDegrees: 15 } }
          : {
              ...claim,
              spec: {
                ...claim.spec,
                composition: { ...claim.spec.composition!, widthPixels: 81 },
              },
            },
      );
      expect(
        await executeMockupGenerationJob(
          "9",
          `trace-composition-${invalid}`,
          d,
        ),
      ).toBe("FAILED");
      expect(fetcher).not.toHaveBeenCalled();
      expect(completeJob).toHaveBeenCalledWith(
        expect.objectContaining({
          errorCode:
            invalid === "rotation"
              ? "MOCKUP_TEXT_COMPOSITION_ROTATION_UNSUPPORTED"
              : "MOCKUP_TEXT_COMPOSITION_DIMENSIONS_MISMATCH",
        }),
      );
    }
  });
});

describe("mockup generation worker", () => {
  it("completes using an evaluated image fallback and saves its actual model audit", async () => {
    const { claim, d, fetcher, completeJob } = await fixture();
    const fallback = {
      ...claim.profile,
      routeKey: "image.mockup.generate.fallback.nano-banana-pro",
      modelId: "gemini-3-pro-image",
      endpoint:
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image:generateContent",
      unitCostMicros: 100_000,
    };
    d.claimJob = async () => ({
      ...claim,
      profile: {
        ...claim.profile,
        fallbackMaxUnitCostMicros: 220_000,
        fallbackProfiles: [fallback],
      },
    });
    fetcher.mockResolvedValueOnce(new Response(null, { status: 429 }));
    expect(
      await executeMockupGenerationJob("9", "trace-image-fallback", d),
    ).toBe("SUCCEEDED");
    const completed = vi.mocked(d.completeJob).mock.lastCall?.[0];
    expect(completed).toMatchObject({
      status: "SUCCEEDED",
      night: null,
      day: {
        providerAttempts: [
          {
            modelId: claim.profile.modelId,
            status: "RATE_LIMITED",
            mode: "DAY",
            stage: "SIGN",
          },
          {
            modelId: fallback.modelId,
            status: "SUCCEEDED",
            usage: { totalTokenCount: 140 },
            estimatedCostMicros: 100_000,
          },
        ],
      },
    });
    expect(String(fetcher.mock.calls[1]?.[0])).toBe(fallback.endpoint);
  });

  it("queues quota exhaustion for manual review without saving an image", async () => {
    const { claim, d, completeJob } = await fixture();
    d.claimJob = async () => ({
      ...claim,
      profile: {
        ...claim.profile,
        fallbackMaxUnitCostMicros: 220_000,
        fallbackProfiles: [
          {
            ...claim.profile,
            routeKey: "image.mockup.generate.fallback.nano-banana-pro",
            modelId: "gemini-3-pro-image",
            unitCostMicros: 100_000,
            endpoint:
              "https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image:generateContent",
          },
        ],
      },
    });
    d.fetcher = async () =>
      new Response("private quota details", { status: 429 });
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      expect(await executeMockupGenerationJob("9", "trace-exhausted", d)).toBe(
        "MANUAL_REVIEW",
      );
      expect(completeJob).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "MANUAL_REVIEW",
          day: null,
          night: null,
          errorCode: "MOCKUP_PROVIDER_RATE_LIMITED",
        }),
      );
      expect(d.storeBlob).not.toHaveBeenCalled();
      const attempts = log.mock.calls.filter(
        ([event]) => event === "mockup.generation.provider_attempt",
      );
      expect(attempts.map(([, details]) => details.modelId)).toEqual([
        claim.profile.modelId,
        "gemini-3-pro-image",
      ]);
      expect(JSON.stringify(attempts)).not.toMatch(
        /private quota details|test-key|https:/,
      );
    } finally {
      log.mockRestore();
    }
  });

  it("keeps an unsegmentable custom Face as a candidate instead of claiming a color match", async () => {
    const { d, claim, completeJob } = await fixture();
    d.claimJob = vi.fn(
      async (): Promise<MockupGenerationClaim> => ({
        ...claim,
        spec: {
          ...claim.spec,
          face: { enabled: true, color: { source: "CUSTOM", srgb: "#52D72D" } },
        },
      }),
    );
    expect(await executeMockupGenerationJob("9", "trace-face-review", d)).toBe(
      "MANUAL_REVIEW",
    );
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "MANUAL_REVIEW",
        errorCode: "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED",
      }),
    );
  });

  it("requires visual review for a custom Return whose sidewall cannot be independently segmented", async () => {
    const { d, claim, completeJob, fetcher } = await fixture();
    d.claimJob = vi.fn(
      async (): Promise<MockupGenerationClaim> => ({
        ...claim,
        spec: {
          ...claim.spec,
          return: {
            enabled: true,
            color: { source: "CUSTOM", srgb: "#BCB138" },
          },
        },
      }),
    );
    expect(
      await executeMockupGenerationJob("9", "trace-return-review", d),
    ).toBe("MANUAL_REVIEW");
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "MANUAL_REVIEW",
        errorCode: "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED",
        day: expect.objectContaining({ hash: expect.any(String) }),
      }),
    );
    const payload = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
    expect(payload.contents[0].parts[7]).toEqual({
      text: "COMPONENT_COLOR_REFERENCE image:",
    });
  });

  it("generates a trusted DAY sign locally and discards provider edits at the scene boundary", async () => {
    const { claim, d, clean, completeJob } = await fixture();
    d.resolvePhotoScene = vi.fn(async () => "DAY" as const);
    d.claimJob = vi.fn(async () => ({
      ...claim,
      dayPrompt: buildMockupPrompt(claim.spec, claim.placement, "DAY").text,
    }));
    d.fetcher = vi.fn(async (_url, init) => {
      const parts = JSON.parse(String(init?.body)).contents[0].parts;
      expect(parts[0].text).toContain("SOURCE_SCENE_LABEL: DAY");
      expect(parts[0].text).toContain("LOCAL DAY STAGE:");
      const guide = parts.findIndex(
        (p: { text?: string }) => p.text === "PLACEMENT_REFERENCE image:",
      );
      const buffer = Buffer.from(parts[guide + 1].inlineData.data, "base64");
      const size = await sharp(buffer).metadata();
      expect(size.width!).toBeLessThan(100);
      // The model changes the crop border; the nested merge must preserve it.
      const { data, info } = await sharp(buffer)
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      data.set([0, 0, 0], 0);
      const output = await sharp(data, {
        raw: { width: info.width, height: info.height, channels: 3 },
      })
        .png()
        .toBuffer();
      return Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: output.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      });
    }) as typeof fetch;
    expect(await executeMockupGenerationJob("9", "trace-day-local", d)).toBe(
      "SUCCEEDED",
    );
    const result = vi.mocked(d.storeBlob).mock.calls[0]![1];
    const [original, output] = await Promise.all([
      sharp(clean).removeAlpha().raw().toBuffer(),
      sharp(result).removeAlpha().raw().toBuffer(),
    ]);
    expect(Array.from(output.subarray(0, 30))).toEqual(
      Array.from(original.subarray(0, 30)),
    );
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({ status: "SUCCEEDED", day: expect.any(Object) }),
    );
  });

  it("publishes an uncertain close-up scene only after approved AI review", async () => {
    const { claim, d, completeJob } = await fixture();
    d.resolvePhotoScene = vi.fn(async () => null);
    d.loadReviewProfile = vi.fn(async () => ({
      routeKey: "image.mockup.visual_review" as const,
      provider: "GOOGLE" as const,
      modelId: "gemini-review-test",
      status: "APPROVED" as const,
      evaluatedAt: "2026-11-20T00:00:00Z",
      endpoint:
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-review-test:generateContent",
      promptTemplate:
        "Inspect the frozen image evidence and return the requested visual checks.",
      outputSchema: { type: "OBJECT" },
      timeoutMs: 3_000,
      maxInputBytes: 1_000_000,
      maxOutputBytes: 10_000,
      maxOutputTokens: 1024,
      unitCostMicros: 30_000,
    }));
    const reviewed = vi.fn(async () => "SUCCEEDED" as const);
    d.completeReviewedJob = reviewed;
    d.claimJob = vi.fn(async () => ({
      ...claim,
      dayPrompt: buildMockupPrompt(claim.spec, claim.placement, "DAY").text,
    }));
    d.fetcher = vi.fn(async (_url, init) => {
      const parts = JSON.parse(String(init?.body)).contents[0].parts;
      if (
        JSON.parse(String(init?.body)).generationConfig.responseMimeType ===
        "application/json"
      ) {
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      verdict: "PASS",
                      confidence: 0.99,
                      checks: Object.fromEntries(
                        [
                          "artworkIdentity",
                          "frontFaceShape",
                          "oldSignRemoved",
                          "dayLightsOff",
                          "nightSignPresent",
                          "sceneConsistency",
                          "returnAppearance",
                        ].map((name) => [name, "PASS"]),
                      ),
                    }),
                  },
                ],
              },
            },
          ],
        });
      }
      const guide = parts.findIndex(
        (part: { text?: string }) => part.text === "PLACEMENT_REFERENCE image:",
      );
      const image = parts[guide + 1].inlineData;
      expect(
        (await sharp(Buffer.from(image.data, "base64")).metadata()).width,
      ).toBeLessThan(100);
      return Response.json({
        candidates: [{ content: { parts: [{ inlineData: image }] } }],
      });
    }) as typeof fetch;

    expect(
      await executeMockupGenerationJob("9", "trace-scene-uncertain", d),
    ).toBe("SUCCEEDED");
    expect(d.loadReviewProfile).toHaveBeenCalledTimes(2);
    expect(reviewed).toHaveBeenCalledWith(
      expect.objectContaining({
        review: expect.objectContaining({ verdict: "PASS" }),
      }),
    );
    expect(completeJob).not.toHaveBeenCalled();
  });

  it("does not buy another render when uncertain-scene AI review is unapproved", async () => {
    const { d, completeJob } = await fixture();
    d.resolvePhotoScene = vi.fn(async () => null);
    d.loadReviewProfile = vi.fn(async () => {
      throw new Error("MOCKUP_REVIEW_MODEL_NOT_APPROVED");
    });
    d.completeReviewedJob = vi.fn();

    expect(
      await executeMockupGenerationJob("9", "trace-review-unapproved", d),
    ).toBe("FAILED");
    expect(d.fetcher).not.toHaveBeenCalled();
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED",
        errorCode: "MOCKUP_REVIEW_MODEL_NOT_APPROVED",
        day: null,
        night: null,
      }),
    );
  });

  it("does not submit a paid render for an uncertain dark scene without a DAY base", async () => {
    const { claim, d, clean, artwork, completeJob } = await fixture();
    const dark = new Uint8Array(
      await sharp(clean).modulate({ brightness: 0.18 }).png().toBuffer(),
    );
    const darkSource = {
      ...claim.cleanPlate,
      hash: hash(dark),
      path: `7/project-assets/${hash(dark)}`,
    };
    d.resolvePhotoScene = vi.fn(async () => null);
    d.claimJob = vi.fn(async () => ({ ...claim, cleanPlate: darkSource }));
    d.loadBlob = vi.fn(async (path) =>
      path === darkSource.path ? dark : artwork,
    );

    expect(
      await executeMockupGenerationJob("9", "trace-dark-uncertain", d),
    ).toBe("FAILED");
    expect(d.fetcher).not.toHaveBeenCalled();
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED",
        errorCode: "MOCKUP_PHOTO_SCENE_UNCERTAIN_NIGHT_REQUIRES_DAY_BASE",
        day: null,
        night: null,
      }),
    );
  });

  it("sends the original full scene to one NIGHT model call without a local crop or exposure pass", async () => {
    const { claim, d, clean, completeJob } = await fixture();
    const daytime = new Uint8Array(
      await sharp(clean).modulate({ brightness: 0.85 }).png().toBuffer(),
    );
    const source = {
      ...claim.cleanPlate,
      path: `7/project-assets/${hash(daytime)}`,
      hash: hash(daytime),
    };
    d.resolvePhotoScene = async () => "DAY";
    const originalLoadBlob = d.loadBlob;
    d.loadBlob = async (path) =>
      path === source.path ? daytime : originalLoadBlob(path);
    d.claimJob = async () => ({
      ...claim,
      cleanPlate: source,
      dayPrompt: buildMockupPrompt(claim.spec, claim.placement, "DAY").text,
      nightPrompt: buildMockupPrompt(claim.spec, claim.placement, "NIGHT").text,
    });
    const nightCandidate = await sharp(daytime)
      .modulate({ brightness: 0.62 })
      .png()
      .toBuffer();
    let nightRequest: {
      prompt: string;
      plate: Buffer;
      artwork: Buffer;
    } | null = null;
    let calls = 0;
    d.fetcher = vi.fn(async (_url, init) => {
      calls += 1;
      const parts = JSON.parse(String(init?.body)).contents[0].parts;
      const image = (label: string) => {
        const at = parts.findIndex(
          (part: { text?: string }) => part.text === `${label} image:`,
        );
        return Buffer.from(parts[at + 1].inlineData.data, "base64");
      };
      if (calls === 2) {
        nightRequest = {
          prompt: parts[0].text,
          plate: image("CLEAN_PLATE"),
          artwork: image("ARTWORK"),
        };
      }
      return Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: (calls === 1
                      ? image("PLACEMENT_REFERENCE")
                      : nightCandidate
                    ).toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      });
    }) as typeof fetch;
    await executeMockupGenerationJob("9", "trace-full-night-scene", d);
    expect(calls).toBe(2);
    expect(nightRequest).not.toBeNull();
    expect(nightRequest!.prompt).toContain("UNIFIED NIGHT RENDER");
    expect(
      await sharp(nightRequest!.plate).removeAlpha().raw().toBuffer(),
    ).toEqual(await sharp(daytime).removeAlpha().raw().toBuffer());
    expect((await sharp(nightRequest!.artwork).metadata()).width).toBe(30);
    expect((await sharp(nightRequest!.plate).metadata()).width).toBe(100);
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        day: expect.any(Object),
        night: expect.any(Object),
      }),
    );
    const storedNight = vi.mocked(d.storeBlob).mock.calls.at(-1)![1];
    expect(await sharp(storedNight).removeAlpha().raw().toBuffer()).toEqual(
      await sharp(nightCandidate).removeAlpha().raw().toBuffer(),
    );
  });

  it.each([
    [180_000, 110_000],
    [30_000, 30_000],
  ])(
    "bounds the initial NIGHT wait by the registry limit %i",
    async (registryLimit, expectedLimit) => {
      const { d, claim, fetcher } = await fixture();
      d.resolvePhotoScene = async () => "NIGHT";
      d.claimJob = async () => ({
        ...claim,
        profile: { ...claim.profile, timeoutMs: registryLimit },
        dayPrompt: buildMockupPrompt(claim.spec, claim.placement, "DAY").text,
        nightPrompt: buildMockupPrompt(claim.spec, claim.placement, "NIGHT")
          .text,
      });
      fetcher.mockImplementationOnce(
        async () => new Response(null, { status: 403 }),
      );
      const timer = vi.spyOn(globalThis, "setTimeout");
      try {
        await executeMockupGenerationJob("9", "trace-night-timeout-budget", d);
        const providerWait = timer.mock.calls
          .map(([, delay]) => delay)
          .filter((delay): delay is number => typeof delay === "number");
        expect(
          providerWait.some(
            (delay) => delay <= expectedLimit && delay >= expectedLimit - 1500,
          ),
        ).toBe(true);
        expect(fetcher).toHaveBeenCalledTimes(1);
      } finally {
        timer.mockRestore();
      }
    },
  );

  it("keeps a view-only NIGHT candidate when the subsequent daylight conversion fails", async () => {
    const { d, claim, completeJob } = await fixture();
    d.resolvePhotoScene = vi.fn(async () => "NIGHT" as const);
    const withNight = {
      ...claim,
      dayPrompt: buildMockupPrompt(claim.spec, claim.placement, "DAY").text,
      nightPrompt: buildMockupPrompt(claim.spec, claim.placement, "NIGHT").text,
    };
    d.claimJob = vi.fn(async () => withNight);
    const prompts: string[] = [];
    d.fetcher = vi.fn(async (_url, init) => {
      const payload = JSON.parse(String(init?.body));
      const parts = payload.contents[0].parts;
      prompts.push(parts[0].text);
      const referenceLabel = parts.findIndex(
        (part: { text?: string }) => part.text === "PLACEMENT_REFERENCE image:",
      );
      const image =
        referenceLabel >= 0
          ? parts[referenceLabel + 1].inlineData
          : parts[2].inlineData;
      return Response.json({
        candidates: [{ content: { parts: [{ inlineData: image }] } }],
      });
    }) as typeof fetch;

    expect(await executeMockupGenerationJob("9", "trace-night-first", d)).toBe(
      "MANUAL_REVIEW",
    );
    expect(prompts).toHaveLength(2);
    expect(prompts[0]).toContain("UNIFIED NIGHT RENDER");
    expect(prompts[0]).toContain("No CURRENT_RENDER image is supplied");
    expect(prompts[0]).toContain("wall's perspective and vanishing lines");
    expect(prompts[1]).toContain("late-morning DAY");
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "MANUAL_REVIEW",
        day: null,
        night: expect.objectContaining({ hash: expect.any(String) }),
        errorCode: "MOCKUP_DAY_FAILED_DAY_SCENE_NOT_TRANSFORMED",
      }),
    );
    expect(d.storeBlob).toHaveBeenCalledOnce();
  });

  it("passes a prior daylight scene failure to the next NIGHT-to-DAY relight request", async () => {
    const { d, claim } = await fixture();
    d.resolvePhotoScene = vi.fn(async () => "NIGHT" as const);
    d.claimJob = vi.fn(async () => ({
      ...claim,
      dayPrompt: buildMockupPrompt(claim.spec, claim.placement, "DAY").text,
      nightPrompt: buildMockupPrompt(claim.spec, claim.placement, "NIGHT").text,
    }));
    d.prepareAttempt = vi.fn(async () => ({
      state: "READY" as const,
      attemptNo: 2,
      phase: "PRIMARY" as const,
      profile: { ...claim.profile, unitCostMicros: 10000 },
      remainingBudgetMicros: 7900000,
      reservedCostMicros: 50000,
      previousReview: null,
      previousQaFailure: "MOCKUP_DAY_SCENE_NOT_TRANSFORMED",
    }));
    d.completeAttempt = vi.fn(async () => "QUEUED" as const);
    d.loadReviewProfile = vi.fn(async () => {
      throw new Error("REVIEW_SHOULD_NOT_RUN");
    });
    const prompts: string[] = [];
    d.fetcher = vi.fn(async (_url, init) => {
      const parts = JSON.parse(String(init?.body)).contents[0].parts;
      prompts.push(parts[0].text);
      const referenceLabel = parts.findIndex(
        (part: { text?: string }) => part.text === "PLACEMENT_REFERENCE image:",
      );
      const image =
        referenceLabel >= 0
          ? parts[referenceLabel + 1].inlineData
          : parts[2].inlineData;
      return Response.json({
        candidates: [{ content: { parts: [{ inlineData: image }] } }],
      });
    }) as typeof fetch;

    await executeMockupGenerationJob("9", "trace-day-scene-feedback", d);
    expect(prompts).toHaveLength(2);
    expect(prompts[0]).not.toContain("PREVIOUS DETERMINISTIC QA FAILURE");
    expect(prompts[1]).toContain(
      "PREVIOUS DETERMINISTIC QA FAILURE MOCKUP_DAY_SCENE_NOT_TRANSFORMED",
    );
  });

  it("renders a neutral midtone wall even when its saved scene label is NIGHT", async () => {
    const { d, claim, completeJob } = await fixture();
    const neutral = new Uint8Array(
      await sharp({
        create: { width: 100, height: 80, channels: 3, background: "#999999" },
      })
        .png()
        .toBuffer(),
    );
    const originalLoadBlob = d.loadBlob;
    const neutralPath = `7/project-assets/${hash(neutral)}`;
    d.loadBlob = async (path) =>
      path === neutralPath ? neutral : originalLoadBlob(path);
    d.claimJob = async () => ({
      ...claim,
      cleanPlate: {
        ...claim.cleanPlate,
        path: neutralPath,
        hash: hash(neutral),
      },
      dayPrompt: buildMockupPrompt(claim.spec, claim.placement, "DAY").text,
    });
    d.resolvePhotoScene = async () => "NIGHT";
    d.fetcher = vi.fn(async (_url, init) => {
      const parts = JSON.parse(String(init?.body)).contents[0].parts;
      const guideIndex = parts.findIndex(
        (part: { text?: string }) => part.text === "PLACEMENT_REFERENCE image:",
      );
      const guide = parts[guideIndex + 1].inlineData;
      return Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: guide,
                },
              ],
            },
          },
        ],
      });
    }) as typeof fetch;

    expect(await executeMockupGenerationJob("9", "trace-neutral-wall", d)).toBe(
      "MANUAL_REVIEW",
    );
    expect(d.fetcher).toHaveBeenCalledOnce();
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "MANUAL_REVIEW",
        day: expect.objectContaining({ hash: expect.any(String) }),
        errorCode: "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED",
      }),
    );
  });

  it.each(["DAY", "NIGHT"] as const)(
    "asks one model call to create the whole NIGHT scene and sign from an unchanged wall labeled %s",
    async (label) => {
      const { d, claim } = await fixture();
      const neutral = new Uint8Array(
        await sharp({
          create: {
            width: 100,
            height: 80,
            channels: 3,
            background: "#999999",
          },
        })
          .png()
          .toBuffer(),
      );
      const path = `7/project-assets/${hash(neutral)}`;
      const originalLoadBlob = d.loadBlob;
      d.loadBlob = async (objectPath) =>
        objectPath === path ? neutral : originalLoadBlob(objectPath);
      d.claimJob = async () => ({
        ...claim,
        cleanPlate: { ...claim.cleanPlate, path, hash: hash(neutral) },
        dayPrompt: buildMockupPrompt(claim.spec, claim.placement, "DAY").text,
        nightPrompt: buildMockupPrompt(claim.spec, claim.placement, "NIGHT")
          .text,
      });
      d.resolvePhotoScene = async () => label;
      let calls = 0;
      let nightRequestParts: Array<{
        text?: string;
        inlineData?: { data: string };
      }> | null = null;
      d.fetcher = vi.fn(async (_url, init) => {
        calls += 1;
        const parts = JSON.parse(String(init?.body)).contents[0].parts;
        if (calls === 1) {
          const guideIndex = parts.findIndex(
            (part: { text?: string }) =>
              part.text === "PLACEMENT_REFERENCE image:",
          );
          return Response.json({
            candidates: [
              {
                content: {
                  parts: [{ inlineData: parts[guideIndex + 1].inlineData }],
                },
              },
            ],
          });
        }
        nightRequestParts = parts;
        return new Response(null, { status: 503 });
      }) as typeof fetch;

      await executeMockupGenerationJob(
        "9",
        `trace-neutral-full-frame-${label}`,
        d,
      );
      expect(calls).toBe(2);
      expect(nightRequestParts).not.toBeNull();
      const parts = nightRequestParts!;
      const imageAfter = (imageLabel: string) => {
        const index = parts.findIndex(
          (part) => part.text === `${imageLabel} image:`,
        );
        expect(index).toBeGreaterThanOrEqual(0);
        return Buffer.from(parts[index + 1]!.inlineData!.data, "base64");
      };
      expect((await sharp(imageAfter("CLEAN_PLATE")).metadata()).width).toBe(
        100,
      );
      expect(
        (await sharp(imageAfter("PLACEMENT_REFERENCE")).metadata()).width,
      ).toBe(100);
      expect((await sharp(imageAfter("CURRENT_RENDER")).metadata()).width).toBe(
        100,
      );
      for (const point of [
        { left: 0, top: 0 },
        { left: 99, top: 79 },
      ]) {
        const nightWall = await sharp(imageAfter("CLEAN_PLATE"))
          .extract({ ...point, width: 1, height: 1 })
          .removeAlpha()
          .raw()
          .toBuffer();
        expect(nightWall[0]).toBe(153);
      }
      expect(parts[0]!.text).toContain("one full-frame image-model step");
      expect(parts[0]!.text).toContain(
        "each separately mounted tagline character must have its own rear halo",
      );
      expect(parts[0]!.text).toContain("without a separate exposure pass");
    },
  );

  it.each(["PASS", "UNCERTAIN"] as const)(
    "runs backend visual review for a complete held candidate (%s)",
    async (verdict) => {
      const { d, claim, rendered, completeJob } = await fixture();
      d.claimJob = async () => ({
        ...claim,
        spec: {
          ...claim.spec,
          return: {
            enabled: true,
            color: { source: "CUSTOM", srgb: "#A12BB1" },
          },
        },
      });
      d.loadReviewProfile = async () => ({
        routeKey: "image.mockup.visual_review",
        provider: "GOOGLE",
        modelId: "gemini-review-test",
        status: "APPROVED",
        evaluatedAt: "2026-11-20T00:00:00Z",
        endpoint:
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-review-test:generateContent",
        promptTemplate:
          "Inspect the frozen image evidence and return the requested visual checks.",
        outputSchema: { type: "OBJECT" },
        timeoutMs: 3_000,
        maxInputBytes: 1_000_000,
        maxOutputBytes: 10_000,
        maxOutputTokens: 1024,
        unitCostMicros: 30_000,
      });
      const reviewed = vi.fn(async (input) =>
        input.review.verdict === "PASS" ? "SUCCEEDED" : "MANUAL_REVIEW",
      );
      d.completeReviewedJob = reviewed;
      d.fetcher = vi.fn(async (_url, init) => {
        const request = JSON.parse(String(init?.body));
        if (request.generationConfig.responseMimeType === "application/json") {
          return Response.json({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        verdict,
                        confidence: verdict === "PASS" ? 0.99 : 0.7,
                        checks: Object.fromEntries(
                          [
                            "artworkIdentity",
                            "frontFaceShape",
                            "frontFaceShape",
                            "oldSignRemoved",
                            "dayLightsOff",
                            "nightSignPresent",
                            "sceneConsistency",
                            "returnAppearance",
                          ].map((key) => [key, "PASS"]),
                        ),
                      }),
                    },
                  ],
                },
              },
            ],
          });
        }
        return Response.json({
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
        });
      }) as typeof fetch;

      expect(await executeMockupGenerationJob("9", "trace-ai-review", d)).toBe(
        verdict === "PASS" ? "SUCCEEDED" : "MANUAL_REVIEW",
      );
      expect(reviewed).toHaveBeenCalledWith(
        expect.objectContaining({
          jobId: "9",
          day: expect.objectContaining({ hash: expect.any(String) }),
          review: expect.objectContaining({
            verdict,
            inputHash: expect.stringMatching(/^[0-9a-f]{64}$/),
            outputHash: expect.stringMatching(/^[0-9a-f]{64}$/),
          }),
        }),
      );
      expect(completeJob).not.toHaveBeenCalled();
    },
  );

  it.each([
    {
      confidence: 0.96,
      expected: "SUCCEEDED",
      completionThrows: false,
      night: false,
      previewFails: false,
    },
    {
      confidence: 0.82,
      expected: "QUEUED",
      completionThrows: false,
      night: false,
      previewFails: false,
    },
    {
      confidence: 0.96,
      expected: "MANUAL_REVIEW",
      completionThrows: true,
      night: false,
      previewFails: false,
    },
    {
      confidence: 0.96,
      expected: "SUCCEEDED",
      completionThrows: false,
      night: true,
      previewFails: true,
    },
    {
      confidence: 0.98,
      expected: "SUCCEEDED",
      completionThrows: false,
      night: true,
      previewFails: false,
    },
  ] as const)(
    "persists a reviewed attempt at confidence $confidence as $expected (lost response=$completionThrows, preview failure=$previewFails)",
    async ({ confidence, expected, completionThrows, night, previewFails }) => {
      const { d, claim, clean, artwork, rendered, completeJob } =
        await fixture();
      const nightImage = night
        ? await sharp(rendered).linear(0.25).png().toBuffer()
        : null;
      const churn = night && !previewFails;
      const shiftedWindow = churn
        ? await renderShiftedWindow(clean, artwork)
        : null;
      let attempt = 0;
      if (night)
        d.claimJob = async () => ({
          ...claim,
          nightPrompt: "Build night sign",
          leaseToken: claim.leaseToken.slice(0, -1) + ++attempt,
        });
      const preview = vi.fn(async () => {
        if (previewFails) throw new Error("Preview offline");
      });
      d.recordDayPreview = preview;
      d.failAttempt = vi.fn(async () => "QUEUED" as const);
      d.prepareAttempt = vi.fn(async () => ({
        state: "READY" as const,
        attemptNo: attempt || 1,
        previousQaFailure:
          attempt > 1 ? "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT" : null,
        phase: "PRIMARY" as const,
        profile: { ...claim.profile, unitCostMicros: 10000 },
        remainingBudgetMicros: 7900000,
        reservedCostMicros: 50000,
      }));
      d.loadReviewProfile = vi.fn(async () => ({
        routeKey: "image.mockup.visual_review" as const,
        provider: "GOOGLE" as const,
        modelId: "gemini-review-test",
        status: "APPROVED" as const,
        evaluatedAt: "2026-11-20T00:00:00Z",
        endpoint:
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-review-test:generateContent",
        promptTemplate:
          "Review all six visual requirements of this installed sign image.",
        outputSchema: { type: "OBJECT" },
        timeoutMs: 3000,
        maxInputBytes: 1000000,
        maxOutputBytes: 10000,
        maxOutputTokens: 1024,
        unitCostMicros: 30000,
      }));
      d.completeAttempt = vi.fn(async () => {
        if (completionThrows) throw new Error("MOCKUP_DB_RESPONSE_LOST");
        return expected;
      });
      d.fetcher = vi.fn(async (_url, init) => {
        const request = JSON.parse(String(init?.body));
        if (request.generationConfig.responseMimeType === "application/json") {
          return Response.json({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        verdict: "PASS",
                        confidence,
                        checks: Object.fromEntries(
                          [
                            "artworkIdentity",
                            "frontFaceShape",
                            "oldSignRemoved",
                            "dayLightsOff",
                            "nightSignPresent",
                            "sceneConsistency",
                            "returnAppearance",
                          ].map((name) => [name, "PASS"]),
                        ),
                      }),
                    },
                  ],
                },
              },
            ],
          });
        }
        const output =
          nightImage &&
          request.contents[0].parts[0].text.includes("UNIFIED NIGHT RENDER")
            ? shiftedWindow && attempt < 3
              ? shiftedWindow
              : nightImage
            : rendered;
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: Buffer.from(output).toString("base64"),
                    },
                  },
                ],
              },
            },
          ],
        });
      }) as typeof fetch;
      if (churn) {
        const retry = {};
        const deadlineAt = Date.now() + 270_000;
        expect(
          await runMockupWithLocalContinuation({
            jobId: claim.jobId,
            traceId: "trace-recovery",
            deadlineAt,
            development: false,
            execute: (id, trace) =>
              executeMockupGenerationJob(id, trace, d, deadlineAt, retry),
          }),
        ).toBe("SUCCEEDED");
        expect(preview).toHaveBeenCalledTimes(3);
        expect(preview.mock.invocationCallOrder[0]).toBeLessThan(
          vi.mocked(d.fetcher).mock.invocationCallOrder[1],
        );
        // One DAY, three NIGHT renders, one independent review of the pair.
        expect(d.fetcher).toHaveBeenCalledTimes(5);
        expect(d.storeBlob).toHaveBeenCalledTimes(2);
        expect(
          vi
            .mocked(d.failAttempt)
            .mock.calls.map(([x]) => x.generationCostMicros),
        ).toEqual([20000, 10000]);
        expect(d.completeAttempt).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({
            attemptNo: 3,
            generationCostMicros: 10000,
            day: expect.objectContaining({ hash: hash(rendered) }),
            review: expect.objectContaining({ verdict: "PASS", confidence }),
          }),
        );
        expect(completeJob).not.toHaveBeenCalled();
        return;
      }
      expect(await executeMockupGenerationJob("9", "trace-attempt", d)).toBe(
        expected,
      );
      expect(preview).toHaveBeenCalledOnce();
      expect(preview).toHaveBeenCalledWith({
        jobId: claim.jobId,
        leaseToken: claim.leaseToken,
        attemptNo: 1,
        dayHash: hash(rendered),
      });
      const previewOrder = preview.mock.invocationCallOrder[0]!;
      expect(vi.mocked(d.storeBlob).mock.invocationCallOrder[0]).toBeLessThan(
        previewOrder,
      );
      expect(previewOrder).toBeLessThan(
        vi.mocked(d.fetcher).mock.invocationCallOrder[1]!,
      );
      expect(d.fetcher).toHaveBeenCalledTimes(night ? 3 : 2);
      expect(d.prepareAttempt).toHaveBeenCalledOnce();
      expect(d.completeAttempt).toHaveBeenCalledWith(
        expect.objectContaining({
          attemptNo: 1,
          generationCostMicros: night ? 20000 : 10000,
          review: expect.objectContaining({ verdict: "PASS", confidence }),
        }),
      );
      expect(completeJob).not.toHaveBeenCalled();
    },
  );

  it("feeds only prior failed visual checks into the next generation prompt", async () => {
    const { d, claim, rendered } = await fixture();
    d.prepareAttempt = vi.fn(async () => ({
      state: "READY" as const,
      attemptNo: 2,
      phase: "PRIMARY" as const,
      profile: { ...claim.profile, unitCostMicros: 10000 },
      remainingBudgetMicros: 7900000,
      reservedCostMicros: 50000,
      previousReview: {
        confidence: 0.81,
        checks: {
          artworkIdentity: "PASS" as const,
          frontFaceShape: "PASS" as const,
          oldSignRemoved: "PASS" as const,
          dayLightsOff: "FAIL" as const,
          nightSignPresent: "FAIL" as const,
          sceneConsistency: "UNCERTAIN" as const,
          returnAppearance: "PASS" as const,
        },
      },
    }));
    d.loadReviewProfile = vi.fn(async () => ({
      routeKey: "image.mockup.visual_review" as const,
      provider: "GOOGLE" as const,
      modelId: "gemini-review-test",
      status: "APPROVED" as const,
      evaluatedAt: "2026-11-20T00:00:00Z",
      endpoint:
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-review-test:generateContent",
      promptTemplate:
        "Review all six visual requirements of this installed sign image.",
      outputSchema: { type: "OBJECT" },
      timeoutMs: 3000,
      maxInputBytes: 1000000,
      maxOutputBytes: 10000,
      maxOutputTokens: 1024,
      unitCostMicros: 30000,
    }));
    d.completeAttempt = vi.fn(async () => "QUEUED" as const);
    const imagePrompts: string[] = [];
    d.fetcher = vi.fn(async (_url, init) => {
      const request = JSON.parse(String(init?.body));
      if (request.generationConfig.responseMimeType === "application/json") {
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      verdict: "PASS",
                      confidence: 0.96,
                      checks: Object.fromEntries(
                        [
                          "artworkIdentity",
                          "frontFaceShape",
                          "oldSignRemoved",
                          "dayLightsOff",
                          "nightSignPresent",
                          "sceneConsistency",
                          "returnAppearance",
                        ].map((name) => [name, "PASS"]),
                      ),
                    }),
                  },
                ],
              },
            },
          ],
        });
      }
      imagePrompts.push(request.contents[0].parts[0].text);
      return Response.json({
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
      });
    }) as typeof fetch;

    expect(await executeMockupGenerationJob("9", "trace-feedback", d)).toBe(
      "QUEUED",
    );
    expect(imagePrompts).toHaveLength(1);
    expect(imagePrompts[0]).toContain("PREVIOUS VISUAL REVIEW");
    expect(imagePrompts[0]).toContain("dayLightsOff");
    expect(imagePrompts[0]).toContain("sceneConsistency");
    expect(imagePrompts[0]).not.toContain("nightSignPresent");
    expect(imagePrompts[0]).not.toContain("oldSignRemoved:");
  });

  it("injects stored generator review notes into a user-triggered refinement prompt", async () => {
    const { d, claim, rendered } = await fixture();
    d.prepareAttempt = vi.fn(async () => ({
      state: "READY" as const,
      attemptNo: 2,
      phase: "PRIMARY" as const,
      profile: { ...claim.profile, unitCostMicros: 10000 },
      remainingBudgetMicros: 7900000,
      reservedCostMicros: 50000,
      previousReview: {
        confidence: 0.91,
        verdict: "REJECT" as const,
        checks: {
          artworkIdentity: "PASS" as const,
          frontFaceShape: "PASS" as const,
          oldSignRemoved: "PASS" as const,
          dayLightsOff: "PASS" as const,
          nightSignPresent: "PASS" as const,
          sceneConsistency: "PASS" as const,
          returnAppearance: "PASS" as const,
        },
        generatorFeedback: {
          DAY: {
            verdict: "REJECT" as const,
            confidence: 0.91,
            failedChecks: ["frontFaceShape"] as const,
            failures: [
              {
                check: "frontFaceShape" as const,
                reason: "The rounded corners were squared off.",
                fix: "Restore the confirmed corner radius and footprint.",
              },
            ],
            optimizationNotes:
              "Keep the rounded corners and original footprint.",
            checks: {
              artworkIdentity: "PASS" as const,
              frontFaceShape: "FAIL" as const,
              oldSignRemoved: "PASS" as const,
              dayLightsOff: "PASS" as const,
              nightSignPresent: "PASS" as const,
              sceneConsistency: "PASS" as const,
              returnAppearance: "PASS" as const,
            },
          },
        },
      },
    }));
    d.loadReviewProfile = vi.fn(async () => ({
      routeKey: "image.mockup.visual_review" as const,
      provider: "GOOGLE" as const,
      modelId: "gemini-review-test",
      status: "APPROVED" as const,
      evaluatedAt: "2026-11-20T00:00:00Z",
      endpoint:
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-review-test:generateContent",
      promptTemplate:
        "Review all seven visual requirements of this installed sign image.",
      outputSchema: { type: "OBJECT" },
      timeoutMs: 3000,
      maxInputBytes: 1000000,
      maxOutputBytes: 10000,
      maxOutputTokens: 1024,
      unitCostMicros: 30000,
    }));
    d.completeAttempt = vi.fn(async () => "SUCCEEDED" as const);
    const imagePrompts: string[] = [];
    d.fetcher = vi.fn(async (_url, init) => {
      const request = JSON.parse(String(init?.body));
      if (request.generationConfig.responseMimeType === "application/json") {
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      verdict: "PASS",
                      confidence: 0.96,
                      checks: Object.fromEntries(
                        [
                          "artworkIdentity",
                          "frontFaceShape",
                          "oldSignRemoved",
                          "dayLightsOff",
                          "nightSignPresent",
                          "sceneConsistency",
                          "returnAppearance",
                        ].map((name) => [name, "PASS"]),
                      ),
                    }),
                  },
                ],
              },
            },
          ],
        });
      }
      imagePrompts.push(request.contents[0].parts[0].text);
      return Response.json({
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
                {
                  text: JSON.stringify({
                    verdict: "PASS",
                    confidence: 0.97,
                    failedChecks: [],
                    failures: [],
                    optimizationNotes: "",
                    checks: {
                      artworkIdentity: "PASS",
                      frontFaceShape: "PASS",
                      oldSignRemoved: "PASS",
                      dayLightsOff: "PASS",
                      nightSignPresent: "PASS",
                      sceneConsistency: "PASS",
                      returnAppearance: "PASS",
                    },
                  }),
                },
              ],
            },
          },
        ],
      });
    }) as typeof fetch;

    expect(
      await executeMockupGenerationJob("9", "trace-generator-feedback", d),
    ).toBe("SUCCEEDED");
    expect(imagePrompts).toHaveLength(1);
    expect(imagePrompts[0]).toContain("GENERATOR REVIEW FEEDBACK");
    expect(imagePrompts[0]).toContain("frontFaceShape");
    expect(imagePrompts[0]).toContain("Detailed failures:");
    expect(imagePrompts[0]).toContain(
      "REASON The rounded corners were squared off.",
    );
    expect(imagePrompts[0]).toContain(
      "FIX Restore the confirmed corner radius and footprint.",
    );
  });

  it("passes a failed small-letter lighting review to the next NIGHT image request", async () => {
    const { d, claim } = await fixture();
    d.claimJob = vi.fn(async () => ({
      ...claim,
      spec: {
        ...claim.spec,
        lighting: "Halo" as const,
        led: {
          enabled: true,
          color: { source: "CUSTOM" as const, srgb: "#FF66BB" },
        },
      },
      nightPrompt: "Render the same sign at night",
    }));
    d.resolvePhotoScene = vi.fn(async () => "NIGHT" as const);
    d.prepareAttempt = vi.fn(async () => ({
      state: "READY" as const,
      attemptNo: 2,
      phase: "PRIMARY" as const,
      profile: { ...claim.profile, unitCostMicros: 10000 },
      remainingBudgetMicros: 7900000,
      reservedCostMicros: 50000,
      previousQaFailure: "MOCKUP_NIGHT_BACKER_INVENTED",
      previousReview: {
        confidence: 0.78,
        checks: {
          artworkIdentity: "PASS" as const,
          frontFaceShape: "PASS" as const,
          oldSignRemoved: "PASS" as const,
          dayLightsOff: "PASS" as const,
          nightSignPresent: "FAIL" as const,
          sceneConsistency: "PASS" as const,
          returnAppearance: "PASS" as const,
        },
      },
    }));
    d.completeAttempt = vi.fn(async () => "QUEUED" as const);
    d.loadReviewProfile = vi.fn(async () => {
      throw new Error("REVIEW_SHOULD_NOT_RUN");
    });
    const imagePrompts: string[] = [];
    d.fetcher = vi.fn(async (_url, init) => {
      const request = JSON.parse(String(init?.body));
      imagePrompts.push(request.contents[0].parts[0].text);
      throw new Error("STOP_AFTER_PROMPT_CAPTURE");
    }) as typeof fetch;

    await executeMockupGenerationJob("9", "trace-night-feedback", d);
    expect(imagePrompts).toHaveLength(1);
    expect(imagePrompts[0]).toContain("PREVIOUS VISUAL REVIEW");
    expect(imagePrompts[0]).toContain("nightSignPresent");
    expect(imagePrompts[0]).toContain(
      "EACH small glyph a visible same-hue rear wall halo",
    );
    expect(imagePrompts[0]).not.toContain("Keep bare wall between letters");
    expect(imagePrompts[0]).not.toContain("wall between all glyphs");
    expect(imagePrompts[0]).toContain(
      "Only for separately mounted glyphs with Halo selected",
    );
    expect(imagePrompts[0]).toContain(
      "Keep printed details on the same solid face",
    );
    expect(imagePrompts[0]).not.toContain("dayLightsOff:");

    d.prepareAttempt = vi.fn(async () => ({
      state: "READY" as const,
      attemptNo: 3,
      phase: "PRIMARY" as const,
      profile: { ...claim.profile, unitCostMicros: 10000 },
      remainingBudgetMicros: 7900000,
      reservedCostMicros: 50000,
      previousReview: {
        confidence: 0.4,
        checks: {
          artworkIdentity: "FAIL" as const,
          frontFaceShape: "FAIL" as const,
          oldSignRemoved: "FAIL" as const,
          dayLightsOff: "FAIL" as const,
          nightSignPresent: "FAIL" as const,
          sceneConsistency: "FAIL" as const,
          returnAppearance: "FAIL" as const,
        },
      },
    }));
    imagePrompts.length = 0;
    await executeMockupGenerationJob("9", "trace-night-all-failed", d);
    expect(imagePrompts).toHaveLength(1);
    expect(imagePrompts[0]).toContain("nightSignPresent");
    expect(imagePrompts[0]).toContain("frontFaceShape");
    expect(imagePrompts[0]).toContain("returnAppearance");
  });

  it.each([
    {
      label: "low-confidence seven-check pass",
      previousReview: {
        confidence: 0.72,
        checks: {
          artworkIdentity: "PASS" as const,
          frontFaceShape: "PASS" as const,
          oldSignRemoved: "PASS" as const,
          dayLightsOff: "PASS" as const,
          nightSignPresent: "PASS" as const,
          sceneConsistency: "PASS" as const,
          returnAppearance: "PASS" as const,
        },
      },
      previousQaFailure: null,
      expected: "0.72",
    },
    {
      label: "deterministic wall-structure rejection",
      previousReview: null,
      previousQaFailure: "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
      expected: "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
    },
    {
      label: "reviewer rejection despite six passing check fields",
      previousReview: {
        verdict: "REJECT" as const,
        confidence: 0.99,
        checks: {
          artworkIdentity: "PASS" as const,
          frontFaceShape: "PASS" as const,
          oldSignRemoved: "PASS" as const,
          dayLightsOff: "PASS" as const,
          nightSignPresent: "PASS" as const,
          sceneConsistency: "PASS" as const,
          returnAppearance: "PASS" as const,
        },
      },
      previousQaFailure: null,
      expected: "reviewer did not accept",
    },
  ])(
    "changes the next generation prompt after $label",
    async ({ previousReview, previousQaFailure, expected }) => {
      const { d, claim } = await fixture();
      d.prepareAttempt = vi.fn(async () => ({
        state: "READY" as const,
        attemptNo: 2,
        phase: "PRIMARY" as const,
        profile: { ...claim.profile, unitCostMicros: 10000 },
        remainingBudgetMicros: 7900000,
        reservedCostMicros: 50000,
        previousReview,
        previousQaFailure,
      }));
      d.completeAttempt = vi.fn(async () => "QUEUED" as const);
      d.loadReviewProfile = vi.fn(async () => {
        throw new Error("REVIEW_SHOULD_NOT_RUN");
      });
      const imagePrompts: string[] = [];
      d.fetcher = vi.fn(async (_url, init) => {
        const request = JSON.parse(String(init?.body));
        imagePrompts.push(request.contents[0].parts[0].text);
        throw new Error("STOP_AFTER_PROMPT_CAPTURE");
      }) as typeof fetch;

      await executeMockupGenerationJob("9", "trace-retry-prompt", d);
      expect(imagePrompts).toHaveLength(1);
      expect(imagePrompts[0]).toContain("PREVIOUS");
      expect(imagePrompts[0]).toContain(expected);
      expect(imagePrompts[0]).not.toContain("0.95 early-accept");
      expect(imagePrompts[0]).not.toBe(claim.dayPrompt);
    },
  );

  it.each([false, true])(
    "uses installed DAY geometry when a trusted background exists=%s",
    async (approved) => {
      const { d, claim, clean, artwork, completeJob } = await fixture();
      const dark = new Uint8Array(
        await sharp(clean).linear(0.2).png().toBuffer(),
      );
      const darkSource = {
        path: `7/project-assets/${hash(dark)}`,
        hash: hash(dark),
        mimeType: "image/png",
      };
      d.resolvePhotoScene = vi.fn(async () => "NIGHT" as const);
      d.claimJob = vi.fn(async () => ({
        ...claim,
        cleanPlate: darkSource,
        ...(approved
          ? {
              approvedDayScene: {
                path: `7/project-assets/${hash(clean)}`,
                hash: hash(clean),
                mimeType: "image/png" as const,
                widthPixels: 100,
                heightPixels: 80,
                sourceHash: hash(dark),
              },
            }
          : {}),
        dayPrompt: buildMockupPrompt(claim.spec, claim.placement, "DAY").text,
        nightPrompt: buildMockupPrompt(claim.spec, claim.placement, "NIGHT")
          .text,
      }));
      d.loadBlob = vi.fn(async (path) =>
        path === darkSource.path
          ? dark
          : path === `7/project-assets/${hash(clean)}`
            ? clean
            : artwork,
      );
      const requests: {
        contents: {
          parts: {
            text?: string;
            inlineData?: { mimeType: string; data: string };
          }[];
        }[];
      }[] = [];
      d.fetcher = vi.fn(async (_url, init) => {
        const payload = JSON.parse(String(init?.body));
        requests.push(payload);
        const parts = payload.contents[0].parts;
        const index = parts.findIndex(
          (part: { text?: string }) =>
            part.text === "PLACEMENT_REFERENCE image:",
        );
        const image =
          index >= 0
            ? parts[index + 1].inlineData
            : {
                mimeType: "image/png",
                data: Buffer.from(clean).toString("base64"),
              };
        return Response.json({
          candidates: [{ content: { parts: [{ inlineData: image }] } }],
        });
      }) as typeof fetch;
      expect(
        await executeMockupGenerationJob("9", "trace-reverse-pair", d),
      ).toBe("MANUAL_REVIEW");
      expect(requests).toHaveLength(approved ? 2 : 3);
      expect(
        requests.some((request) =>
          request.contents[0]!.parts[0]!.text?.includes("late-morning DAY"),
        ),
      ).toBe(!approved);
      const dayParts = (approved ? requests[0]! : requests.at(-1)!).contents[0]!
        .parts;
      const nightParts = (approved ? requests.at(-1)! : requests[0]!)
        .contents[0]!.parts;
      if (approved) {
        expect(dayParts[0]!.text).toContain("LOCAL DAY STAGE:");
        expect(
          dayParts.some((part) => part.text === "CURRENT_RENDER image:"),
        ).toBe(false);
        expect(nightParts[0]!.text).toContain("UNIFIED NIGHT RENDER");
        const renderIndex = nightParts.findIndex(
          (part) => part.text === "CURRENT_RENDER image:",
        );
        const dayReference = dayParts.findIndex(
          (part) => part.text === "PLACEMENT_REFERENCE image:",
        );
        expect(renderIndex).toBeGreaterThan(0);
        const [dayRaw, nightRaw] = await Promise.all([
          sharp(
            Buffer.from(dayParts[dayReference + 1]!.inlineData!.data, "base64"),
          )
            .removeAlpha()
            .raw()
            .toBuffer(),
          sharp(
            Buffer.from(
              nightParts[renderIndex + 1]!.inlineData!.data,
              "base64",
            ),
          )
            .removeAlpha()
            .raw()
            .toBuffer(),
        ]);
        expect(nightRaw.byteLength).toBeGreaterThan(dayRaw.byteLength);
      } else {
        expect(dayParts[0]!.text).toContain(
          "CURRENT_RENDER is the NIGHT sign crop generated earlier in this same job",
        );
        expect(
          dayParts.findIndex((part) => part.text === "CURRENT_RENDER image:"),
        ).toBeGreaterThan(0);
        expect(nightParts[0]!.text).toContain("UNIFIED NIGHT RENDER");
      }
      expect(completeJob).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "MANUAL_REVIEW",
          day: expect.any(Object),
          night: expect.any(Object),
          errorCode: "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED",
        }),
      );
    },
  );

  it("references the saved full DAY frame and original full NIGHT photo", async () => {
    const { d, claim, clean, artwork } = await fixture();
    const dark = new Uint8Array(
      await sharp(clean).linear(0.2).png().toBuffer(),
    );
    const darkPath = `7/project-assets/${hash(dark)}`;
    const stored = new Map<string, Uint8Array>();
    let savedDayPath: string | null = null;
    d.completeJob = vi.fn(async (input) => {
      savedDayPath = input.day?.path ?? null;
    });
    d.resolvePhotoScene = vi.fn(async () => "NIGHT" as const);
    d.claimJob = vi.fn(async () => ({
      ...claim,
      cleanPlate: { path: darkPath, hash: hash(dark), mimeType: "image/png" },
      approvedDayScene: {
        path: claim.cleanPlate.path,
        hash: hash(clean),
        mimeType: "image/png" as const,
        widthPixels: 100,
        heightPixels: 80,
        sourceHash: hash(dark),
      },
      dayPrompt: buildMockupPrompt(claim.spec, claim.placement, "DAY").text,
      nightPrompt: buildMockupPrompt(claim.spec, claim.placement, "NIGHT").text,
    }));
    d.loadBlob = vi.fn(async (path) =>
      path === darkPath
        ? dark
        : path === claim.cleanPlate.path
          ? clean
          : artwork,
    );
    d.storeBlob = vi.fn(async (path, bytes) => {
      stored.set(path, bytes);
    });
    let nightReference: Buffer | undefined;
    let nightSource: Buffer | undefined;
    let providerDayPatch: Buffer | undefined;
    d.fetcher = vi.fn(async (_url, init) => {
      const parts = JSON.parse(String(init?.body)).contents[0].parts;
      const placementIndex = parts.findIndex(
        (part: { text?: string }) => part.text === "PLACEMENT_REFERENCE image:",
      );
      let image: Buffer = Buffer.from(
        parts[placementIndex + 1].inlineData.data,
        "base64",
      );
      const renderIndex = parts.findIndex(
        (part: { text?: string }) => part.text === "CURRENT_RENDER image:",
      );
      if (renderIndex >= 0) {
        nightReference = Buffer.from(
          parts[renderIndex + 1].inlineData.data,
          "base64",
        );
        const sourceIndex = parts.findIndex(
          (part: { text?: string }) => part.text === "CLEAN_PLATE image:",
        );
        nightSource = Buffer.from(
          parts[sourceIndex + 1].inlineData.data,
          "base64",
        );
      } else {
        image = await sharp(image)
          .composite([
            {
              input: Buffer.from(
                '<svg width="2" height="2"><rect width="2" height="2" fill="#ff0000"/></svg>',
              ),
              left: 0,
              top: 0,
            },
          ])
          .png()
          .toBuffer();
        providerDayPatch = image;
      }
      return Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: image.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      });
    }) as typeof fetch;

    expect(
      await executeMockupGenerationJob("9", "trace-saved-day-reference", d),
    ).toBe("MANUAL_REVIEW");
    expect(savedDayPath).not.toBeNull();
    const savedPixels = await sharp(stored.get(savedDayPath!)!)
      .removeAlpha()
      .raw()
      .toBuffer();
    const referencePixels = await sharp(nightReference!)
      .removeAlpha()
      .raw()
      .toBuffer();
    const discardedPixels = await sharp(providerDayPatch!)
      .removeAlpha()
      .raw()
      .toBuffer();
    expect(hash(savedPixels)).not.toBe(hash(discardedPixels));
    expect(hash(referencePixels)).toBe(hash(savedPixels));
    expect(await sharp(nightSource!).removeAlpha().raw().toBuffer()).toEqual(
      await sharp(dark).removeAlpha().raw().toBuffer(),
    );
    expect(d.fetcher).toHaveBeenCalledTimes(2);
  });

  it("measures a NIGHT-source Halo against its original scene and retains a failed light review", async () => {
    const { d, claim, clean, artwork, completeJob } = await fixture();
    const dark = new Uint8Array(
      await sharp(clean).linear(0.2).png().toBuffer(),
    );
    const spec = {
      ...claim.spec,
      lighting: "Halo" as const,
      led: {
        enabled: true,
        color: { source: "CUSTOM" as const, srgb: "#C13E3E" },
      },
    };
    d.resolvePhotoScene = vi.fn(async () => "NIGHT" as const);
    d.claimJob = vi.fn(async () => ({
      ...claim,
      spec,
      cleanPlate: {
        ...claim.cleanPlate,
        path: `7/project-assets/${hash(dark)}`,
        hash: hash(dark),
      },
      approvedDayScene: {
        path: `7/project-assets/${hash(clean)}`,
        hash: hash(clean),
        mimeType: "image/png" as const,
        widthPixels: 100,
        heightPixels: 80,
        sourceHash: hash(dark),
      },
      dayPrompt: buildMockupPrompt(spec, claim.placement, "DAY").text,
      nightPrompt: buildMockupPrompt(spec, claim.placement, "NIGHT").text,
    }));
    d.loadBlob = vi.fn(async (path) =>
      path === `7/project-assets/${hash(dark)}`
        ? dark
        : path === `7/project-assets/${hash(clean)}`
          ? clean
          : artwork,
    );
    // Provider returns a flat, unlit sign. The Worker must expose this failure
    // for review, without drawing a Halo to make a light metric pass.
    d.fetcher = vi.fn(async (_url, init) => {
      const parts = JSON.parse(String(init?.body)).contents[0].parts;
      const label = parts.findIndex(
        (part: { text?: string }) => part.text === "PLACEMENT_REFERENCE image:",
      );
      return Response.json({
        candidates: [
          { content: { parts: [{ inlineData: parts[label + 1].inlineData }] } },
        ],
      });
    }) as typeof fetch;
    const log = vi.spyOn(console, "info");
    try {
      expect(
        await executeMockupGenerationJob(
          "9",
          "trace-real-night-wall-baseline",
          d,
        ),
      ).toBe("MANUAL_REVIEW");
      expect(log).toHaveBeenCalledWith(
        "mockup.generation.visual_review_required",
        expect.objectContaining({
          reason: "HALO_INSTALLATION_REQUIRES_VISUAL_REVIEW",
          measuredWallFalloff: false,
        }),
      );
      expect(completeJob).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "MANUAL_REVIEW",
          day: expect.any(Object),
          night: expect.any(Object),
          errorCode: "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED",
        }),
      );
      expect(d.fetcher).toHaveBeenCalledTimes(2);
      const storedNight = vi.mocked(d.storeBlob).mock.calls[1]![1];
      const [source, result] = await Promise.all([
        sharp(dark).removeAlpha().raw().toBuffer(),
        sharp(storedNight).removeAlpha().raw().toBuffer(),
      ]);
      // This point is on the receiving wall, immediately beside the letter.
      expect(
        Array.from(
          result.subarray((30 * 100 + 33) * 3, (30 * 100 + 33) * 3 + 3),
        ),
      ).toEqual(
        Array.from(
          source.subarray((30 * 100 + 33) * 3, (30 * 100 + 33) * 3 + 3),
        ),
      );
    } finally {
      log.mockRestore();
    }
  });

  it.each(["source", "tenant", "dimensions", "bytes"])(
    "rejects an invalid approved DAY %s before any paid request",
    async (invalid) => {
      const { d, claim, clean, fetcher, completeJob } = await fixture();
      d.claimJob = vi.fn(async () => ({
        ...claim,
        approvedDayScene: {
          path: `${invalid === "tenant" ? "8" : "7"}/project-assets/${hash(clean)}`,
          hash: invalid === "bytes" ? "f".repeat(64) : hash(clean),
          mimeType: "image/png" as const,
          sourceHash:
            invalid === "source" ? "f".repeat(64) : claim.cleanPlate.hash,
          widthPixels: invalid === "dimensions" ? 99 : 100,
          heightPixels: 80,
        },
      }));
      expect(
        await executeMockupGenerationJob("9", "trace-invalid-approved", d),
      ).toBe("FAILED");
      expect(fetcher).not.toHaveBeenCalled();
      expect(completeJob).toHaveBeenCalledWith(
        expect.objectContaining({
          errorCode: "MOCKUP_APPROVED_DAY_SCENE_INVALID",
        }),
      );
    },
  );

  it("records a payment-required error and does not make a second render request", async () => {
    const { d, claim, completeJob } = await fixture();
    d.claimJob = vi.fn(async () => ({ ...claim, nightPrompt: "Night view" }));
    const fetcher = vi.fn(
      async () => new Response("private billing body", { status: 402 }),
    );
    d.fetcher = fetcher;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      expect(await executeMockupGenerationJob("9", "trace-billing", d)).toBe(
        "FAILED",
      );
      expect(fetcher).toHaveBeenCalledOnce();
      expect(completeJob).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "FAILED",
          errorCode: "MOCKUP_PROVIDER_PAYMENT_REQUIRED",
          day: null,
          night: null,
        }),
      );
      expect(warn).toHaveBeenCalledWith(
        "mockup.generation.stage",
        expect.objectContaining({ stage: "provider", providerHttpStatus: 402 }),
      );
      expect(JSON.stringify(warn.mock.calls)).not.toContain("private billing");
    } finally {
      warn.mockRestore();
    }
  });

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
        "color_reference",
        "placement_reference",
        "color_reference",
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

  it("uses the selected original photo as the model background when Cleanup was never run", async () => {
    const { d, claim, fetcher, clean, completeJob } = await fixture();
    d.claimJob = vi.fn(async () => ({ ...claim, cleanupVersionId: null }));
    expect(await executeMockupGenerationJob("9", "trace-original", d)).toBe(
      "SUCCEEDED",
    );
    const request = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
    const suppliedBase = Buffer.from(
      request.contents[0].parts[2].inlineData.data,
      "base64",
    );
    const [actualPixels, originalPixels] = await Promise.all([
      sharp(suppliedBase).removeAlpha().raw().toBuffer(),
      sharp(clean).removeAlpha().raw().toBuffer(),
    ]);
    expect(actualPixels.equals(originalPixels)).toBe(true);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({ status: "SUCCEEDED" }),
    );
  });

  it("logs a sanitized provider transport category for a no-Cleanup job failure", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const { d, claim, completeJob } = await fixture();
      d.claimJob = vi.fn(async () => ({ ...claim, cleanupVersionId: null }));
      d.fetcher = vi.fn(async () => {
        throw new TypeError("request included sensitive data", {
          cause: {
            code: "ECONNRESET",
            message: "x-goog-api-key=test-key private customer data",
          },
        });
      }) as typeof fetch;

      expect(await executeMockupGenerationJob("9", "trace-transport", d)).toBe(
        "FAILED",
      );
      const stages = warning.mock.calls
        .filter(([event]) => event === "mockup.generation.stage")
        .map(([, fields]) => fields as Record<string, unknown>);
      expect(stages).toContainEqual(
        expect.objectContaining({
          traceId: "trace-transport",
          stage: "provider",
          status: "failed",
          code: "MOCKUP_PROVIDER_REQUEST_FAILED",
          failurePoint: "FETCH",
          failureCategory: "SOCKET",
        }),
      );
      expect(JSON.stringify(stages)).not.toContain("test-key");
      expect(JSON.stringify(stages)).not.toContain("customer data");
      expect(completeJob).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "FAILED",
          errorCode: "MOCKUP_PROVIDER_FETCH_SOCKET",
        }),
      );
    } finally {
      warning.mockRestore();
    }
  });

  it("marks an attempted request as failed when connection never opened", async () => {
    const { d, claim, completeJob } = await fixture();
    d.prepareAttempt = vi.fn(async () => ({
      state: "READY" as const,
      attemptNo: 1,
      phase: "PRIMARY" as const,
      profile: { ...claim.profile, unitCostMicros: 10000 },
      remainingBudgetMicros: 7900000,
      reservedCostMicros: 50000,
    }));
    d.loadReviewProfile = vi.fn(async () => {
      throw new Error("UNEXPECTED_REVIEW");
    });
    d.completeAttempt = vi.fn(async () => "SUCCEEDED" as const);
    d.fetcher = vi.fn(async () => {
      throw new TypeError("fetch failed", {
        cause: { code: "UND_ERR_CONNECT_TIMEOUT" },
      });
    }) as typeof fetch;

    expect(await executeMockupGenerationJob("9", "trace-connect", d)).toBe(
      "FAILED",
    );
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED",
        errorCode: "MOCKUP_PROVIDER_FETCH_CONNECT",
        day: null,
        night: null,
      }),
    );
  });

  it("does not repeat a paid request for a claimed or completed job", async () => {
    const { d, fetcher } = await fixture();
    d.claimJob = vi.fn(async () => null);
    expect(await executeMockupGenerationJob("9", "trace-1", d)).toBe("SKIPPED");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("anchors illuminated dimensional NIGHT to the finished DAY even on parallel-capable jobs", async () => {
    const { d, claim, fetcher, artwork } = await fixture();
    const spec = {
      ...claim.spec,
      lighting: "Halo" as const,
      led: { ...claim.spec.led, enabled: true },
    };
    d.resolvePhotoScene = async () => "DAY";
    d.completeAttempt = vi.fn(async () => "MANUAL_REVIEW" as const);
    d.loadReviewProfile = vi.fn(async () => {
      throw new Error("No review after provider error");
    });
    d.claimJob = async () => ({
      ...claim,
      parallelViews: true,
      spec,
      dayPrompt: buildMockupPrompt(spec, claim.placement, "DAY").text,
      nightPrompt: buildMockupPrompt(spec, claim.placement, "NIGHT").text,
    });
    d.prepareAttempt = async () => ({
      state: "READY",
      attemptNo: 1,
      phase: "PRIMARY",
      profile: { ...claim.profile, unitCostMicros: 10000 },
      remainingBudgetMicros: 7900000,
      reservedCostMicros: 50000,
    });
    const calls: string[][] = [];
    fetcher.mockImplementation(async (_url, init) => {
      const parts = JSON.parse(String(init?.body)).contents[0].parts;
      calls.push(parts.map((p: { text?: string }) => p.text).filter(Boolean));
      if (calls.length > 1) return new Response(null, { status: 403 });
      const crop = Buffer.from(parts[2].inlineData.data, "base64");
      const { width, height } = await sharp(crop).metadata();
      return imageResponse(
        await sharp(crop)
          .composite([
            {
              input: Buffer.from(artwork),
              left: Math.round(width! / 2) - 15,
              top: Math.round(height! / 2) - 5,
            },
          ])
          .png()
          .toBuffer(),
      );
    });
    await executeMockupGenerationJob("9", "illuminated-views", d);
    expect(calls).toHaveLength(2);
    expect(calls[0]![0]).toContain("DAY");
    expect(calls[1]).toContain("CURRENT_RENDER image:");
    expect(calls[1]![0]).toContain("DAY sign's exact geometry");
  });

  it("starts first-attempt DAY and NIGHT together from the same frozen DAY photo", async () => {
    const { d, claim, fetcher } = await fixture();
    d.resolvePhotoScene = async () => "DAY";
    d.completeAttempt = vi.fn(async () => "MANUAL_REVIEW" as const);
    d.loadReviewProfile = vi.fn(async () => {
      throw new Error("No review after provider error");
    });
    d.claimJob = async () => ({
      ...claim,
      parallelViews: true,
      dayPrompt: buildMockupPrompt(claim.spec, claim.placement, "DAY").text,
      nightPrompt: buildMockupPrompt(claim.spec, claim.placement, "NIGHT").text,
    });
    d.prepareAttempt = async () => ({
      state: "READY",
      attemptNo: 1,
      phase: "PRIMARY",
      profile: { ...claim.profile, unitCostMicros: 10000 },
      remainingBudgetMicros: 7900000,
      reservedCostMicros: 50000,
    });
    let release!: () => void;
    let started = 0;
    const bothStarted = new Promise<void>((resolve) => {
      release = resolve;
    });
    fetcher.mockImplementation(async () => {
      started += 1;
      if (started === 2) release();
      await bothStarted;
      return new Response(null, { status: 403 });
    });
    await executeMockupGenerationJob("9", "parallel-views", d);
    expect(started).toBe(2);
    expect(fetcher).toHaveBeenCalledTimes(2);
    const night = fetcher.mock.calls
      .map(([, init]) => JSON.parse(String(init?.body)).contents[0].parts)
      .find((parts) => parts[0].text.includes("UNIFIED NIGHT RENDER"));
    expect(night[0].text).not.toContain(
      "CURRENT_RENDER is the accepted DAY output",
    );
    expect(night[0].text).toContain("No CURRENT_RENDER image is supplied");
  });

  it.each([
    "bright ink",
    "diffuser on",
    "weak diffuser",
    "dim compound",
    "dim compound ink",
  ] as const)(
    "distinguishes illuminated cabinet substrate from %s",
    async (kind) => {
      const { d, claim, clean, fetcher, rendered } = await fixture();
      const spec = cabinetSpec({ ...DEFAULT_CABINET, faceColor: "#6e4e4f" });
      const compound = kind.startsWith("dim compound");
      const prepared = compound
        ? await prepareMockupTextComposition({
            photoWidth: 100,
            photoHeight: 80,
            artworkElements: [],
            textLines: [
              {
                id: "muse",
                text: "Muse Coffee",
                fontFamily: "Inter",
                fontWeight: 700,
                outline: 0,
                spacing: 0,
                lighting: "Front-lit",
                material: "Acrylic",
                mount: "Flush Mount",
                faceColor: "#599aca",
                returnColor: DEFAULT_CABINET.bodyColor,
                ledColor: "#FFFFFF",
                cabinet: spec.cabinet,
                signType: "Cabinet/Lightbox Sign",
                placement: claim.placement,
              },
            ],
          })
        : null;
      const bytes = Buffer.from(prepared?.svg ?? "");
      const path = "7/project-assets/" + hash(bytes);
      const load = d.loadBlob;
      d.loadBlob = async (key) => (key === path ? bytes : load(key));
      const chosen = prepared?.spec ?? spec;
      const placement = prepared?.placement ?? claim.placement;
      d.claimJob = async () => ({
        ...claim,
        spec: chosen,
        placement,
        artwork: prepared
          ? { hash: hash(bytes), path, mimeType: "image/svg+xml" }
          : claim.artwork,
        dayPrompt: buildMockupPrompt(chosen, placement, "DAY").text,
        nightPrompt: buildMockupPrompt(chosen, placement, "NIGHT").text,
      });
      const face = Buffer.from(
        `<svg width="30" height="10"><rect width="30" height="10" fill="${kind === "diffuser on" ? "#e5a4a6" : kind === "weak diffuser" ? "#a5797a" : "#6e4e4f"}"/>${kind === "dim compound" ? "" : '<path fill="#599aca" d="M8 2h4v6H8z M18 2h4v6h-4z"/>'}</svg>`,
      );
      const night = await sharp(clean)
        .modulate({ brightness: 0.23 })
        .composite([{ input: face, left: 35, top: 25 }])
        .png()
        .toBuffer();
      fetcher.mockImplementationOnce(async () => imageResponse(rendered));
      fetcher.mockImplementation(async () => imageResponse(night));
      await executeMockupGenerationJob("9", "cabinet-tinted", d);
      const result = vi.mocked(d.completeJob).mock.lastCall?.[0];
      if (kind === "diffuser on") {
        expect(result?.night, result?.errorCode ?? "").toBeTruthy();
        await expectSmallCabinetPrint(d, result!.night!.path);
      } else expect(result?.errorCode).toEqual("MOCKUP_NIGHT_SIGN_NOT_LIT");
    },
  );

  it.each([
    ["DAY", 38, 25, 24, 10],
    ["DAY", 35, 27, 30, 6],
    ["DAY", 31, 25, 38, 10],
    ["NIGHT", 39, 25, 30, 10],
    ["NIGHT", 35, 23, 30, 14],
  ] as const)(
    "rejects %s cabinet drift at (%i,%i) with size %ix%i",
    async (view, left, top, width, height) => {
      const { d, claim, rendered, clean, fetcher } = await fixture();
      const spec = cabinetSpec(DEFAULT_CABINET);
      d.resolvePhotoScene = async () => "DAY";
      const night = view === "NIGHT";
      d.claimJob = async () => ({
        ...claim,
        spec,
        dayPrompt: buildMockupPrompt(spec, claim.placement, "DAY").text,
        nightPrompt: night
          ? buildMockupPrompt(spec, claim.placement, "NIGHT").text
          : null,
      });
      const input = await sharp({
        create: {
          width,
          height,
          channels: 3,
          background: night ? "#fcfcfc" : "#446688",
        },
      })
        .png()
        .toBuffer();
      const drift = await sharp(clean)
        .modulate({ brightness: night ? 0.22 : 1 })
        .composite([{ input, left, top }])
        .png()
        .toBuffer();
      if (night)
        fetcher.mockImplementationOnce(async () => imageResponse(rendered));
      fetcher.mockImplementation(async () => imageResponse(drift));
      await executeMockupGenerationJob("9", "cabinet-drift", d);
      expect(vi.mocked(d.completeJob).mock.lastCall?.[0].errorCode).toBe(
        "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
      );
    },
  );

  it.each([
    "aligned",
    "inset DAY",
    "inset NIGHT",
    "flush fascia",
    "flush fascia bad night",
    "flush fascia lights off",
    "flush fascia moved window",
    "oversized shell",
  ] as const)(
    "locks a text cabinet to all four facade edges, including a near-photo-edge placement (%s)",
    async (variant) => {
      const { d, claim, fetcher } = await fixture();
      const placement = {
        centerX: 178 / 780,
        centerY: 112.5 / 585,
        widthRatio: 347.92 / 780,
        rotationDegrees: 0,
      };
      const prepared = await prepareMockupTextComposition({
        photoWidth: 780,
        photoHeight: 585,
        artworkElements: [],
        textLines: [
          {
            id: "panel",
            text: "WEST",
            fontFamily: "Inter",
            fontWeight: 700,
            outline: 0,
            spacing: 0,
            lighting:
              variant === "flush fascia lights off"
                ? "Non-illuminated"
                : "Front-lit",
            material: "Acrylic",
            mount: "Flush Mount",
            faceColor: "#333333",
            returnColor: DEFAULT_CABINET.bodyColor,
            ledColor: "#FFFFFF",
            cabinet: {
              ...DEFAULT_CABINET,
              width: 51.8,
              height: 14.5,
              light: variant === "flush fascia lights off" ? "off" : "internal",
            },
            signType: "Cabinet/Lightbox Sign",
            placement,
          },
        ],
      });
      const scene = (night: boolean, inset: boolean) =>
        sharp(
          Buffer.from(
            `<svg width="780" height="585">
              <rect width="780" height="585" fill="${night ? "#424242" : "#cccccc"}"/>
              <path stroke="#111" stroke-width="5" d="M0 210h780M0 465h780M${night && variant === "flush fascia moved window" ? 540 : 500} 0v585"/>
              <rect x="4" y="64" width="${variant === "oversized shell" ? 390 : 348}" height="97" fill="#15181c"/>
              <rect x="${inset ? 24 : 11}" y="${inset ? 76 : 71}"
                width="${inset ? 300 : 334}" height="${inset ? 75 : 83}"
                fill="${night ? "#fcfcfc" : "#e8e8e8"}"/>
            </svg>`,
          ),
        )
          .png()
          .toBuffer();
      const fascia = variant.startsWith("flush fascia");
      const plate = await sharp(await scene(false, false))
        .composite([
          {
            input: Buffer.from(
              `<svg width="348" height="97"><rect width="348" height="97" fill="${fascia ? "#747474" : "#cccccc"}"/></svg>`,
            ),
            left: 4,
            top: 64,
          },
        ])
        .png()
        .toBuffer();
      const svg = Buffer.from(prepared.svg);
      const file = (bytes: Buffer) => ({
        hash: hash(bytes),
        path: "7/project-assets/" + hash(bytes),
      });
      const load = d.loadBlob;
      d.loadBlob = async (path) =>
        path === file(plate).path
          ? plate
          : path === file(svg).path
            ? svg
            : load(path);
      d.resolvePhotoScene = async () => "DAY";
      const { spec } = prepared;
      d.claimJob = async () => ({
        ...claim,
        cleanPlate: { ...file(plate), mimeType: "image/png" },
        artwork: { ...file(svg), mimeType: "image/svg+xml" },
        placement: prepared.placement,
        spec,
        dayPrompt: buildMockupPrompt(spec, prepared.placement, "DAY").text,
        nightPrompt: buildMockupPrompt(spec, prepared.placement, "NIGHT").text,
      });
      const day = await scene(false, variant === "inset DAY");
      const night = await scene(
        true,
        variant === "inset NIGHT" || variant === "flush fascia bad night",
      );
      if (!fascia)
        fetcher.mockImplementationOnce(async () => imageResponse(day));
      fetcher.mockImplementation(async () => imageResponse(night));
      await executeMockupGenerationJob("9", "cabinet-alignment", d);
      const result = vi.mocked(d.completeJob).mock.lastCall?.[0];
      expect(fetcher.mock.calls.length, result?.errorCode ?? "").toBe(
        variant === "oversized shell" || fascia ? 1 : 2,
      );
      if (fascia) {
        const { parts } = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))
          .contents[0];
        expect(parts[0].text).toContain("UNIFIED NIGHT RENDER");
        const current = parts.findIndex(
          (p: { text?: string }) => p.text === "CURRENT_RENDER image:",
        );
        const mounted = Buffer.from(
          parts[current + 1].inlineData.data,
          "base64",
        );
        expect(hash(mounted)).toBe(result?.day?.hash);
        expect(result?.day?.providerAttempts).toEqual([]);
        expect(result?.day?.usage).toEqual({});
        const samples = await sharp(mounted).greyscale().raw().toBuffer();
        for (const [x, y] of [
          [4, 83],
          [351, 83],
          [80, 64],
          [80, 160],
        ] as const)
          expect(samples[y * 780 + x]).toBeLessThan(95);
        expect(samples[85 * 780 + 16]).toBeGreaterThan(195);
        expect(samples[162 * 780 + 140]).toBeLessThan(150); // return behind front
        expect(samples[185 * 780 + 140]).toBe(204); // untouched wall
      }
      for (const [, init] of fetcher.mock.calls) {
        const parts = JSON.parse(String(init?.body)).contents[0].parts;
        expect(parts[0].text).toContain(
          "x=4..352, y=64..161, width=348, height=97",
        );
        const idx = parts.findIndex(
          (p: { text?: string }) => p.text === "PLACEMENT_REFERENCE image:",
        );
        const guide = await sharp(
          Buffer.from(parts[idx + 1].inlineData.data, "base64"),
        )
          .greyscale()
          .raw()
          .toBuffer();
        for (const [x, y] of [
          [4, 86],
          [351, 86],
          [80, 64],
          [80, 160],
        ] as const)
          expect(guide[y * 780 + x]).toBeLessThan(70);
        expect(guide[85 * 780 + 16]).toBeGreaterThan(240);
      }
      if (variant === "oversized shell") {
        expect(result?.errorCode).toBe("MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT");
        expect(result?.night).toBeNull();
        return;
      }
      const off = variant === "flush fascia lights off";
      for (const mode of ["day", "night"] as const) {
        const stored = result?.[mode];
        expect(stored, result?.errorCode ?? mode).toBeTruthy();
        const pixels = await sharp(await d.loadBlob(stored!.path))
          .greyscale()
          .raw()
          .toBuffer();
        const at = (x: number, y: number) => pixels[y * 780 + x]!;
        const lit = mode === "night" && !off;
        // Use the upper quartile of the row so text strokes do not
        // contribute to the substrate measurement.
        const substrate = (y: number) =>
          [...pixels.subarray(y * 780 + 30, y * 780 + 325)].sort(
            (a, b) => a - b,
          )[221]!;
        // Verify both lips, the entire width of the opening AND ink. The
        // provider only returned a blank panel, sometimes far too small.
        for (const [x, y] of [
          [4, 90],
          [351, 90],
          [90, 64],
          [90, 160],
          [10, 90],
          [345, 90],
          [90, 70],
          [90, 154],
        ] as const)
          expect(at(x, y), mode + " trim " + x + "," + y).toBeLessThan(140);
        for (const [x, y] of [
          [11, 90],
          [344, 90],
          [46, 71],
          [46, 153],
        ] as const)
          expect(at(x, y), mode + " opening " + x + "," + y).toBeGreaterThan(
            lit ? 215 : mode === "day" ? 185 : 88,
          );
        expect(
          [...pixels.subarray(112 * 780 + 60, 112 * 780 + 300)].filter(
            (value) => value < 90,
          ).length,
        ).toBeGreaterThan(24);
        if (mode === "day") {
          expect(substrate(79) - substrate(71)).toBeGreaterThan(8);
          // The folded metal retainer catches light on its upper bevel.
          expect(at(130, 64) - at(130, 69)).toBeGreaterThan(14);
          expect(at(130, 65) - at(130, 159)).toBeGreaterThan(5);
        }
        if (mode === "night") {
          if (off) expect(at(33, 112)).toBe(122);
          else {
            expect(at(33, 112)).toBeGreaterThan(220);
            // Broad, luminous interior and darker edges, not a clipped
            // empty white slab.
            expect(substrate(79) - substrate(71)).toBeGreaterThan(12);
            const white = [...pixels.subarray(79 * 780 + 30, 79 * 780 + 325)];
            expect(white.filter((value) => value >= 254).length).toBeLessThan(
              25,
            );
          }
          // The unlit return stays at or below ambient. Internal LEDs
          // reflect light on the underside without lighting the retainer.
          const ambient = at(130, 200);
          if (off) expect(at(130, 170)).toBeLessThanOrEqual(ambient);
          else expect(at(130, 170) - ambient).toBeGreaterThan(9);
          // The full-frame illumination grid averages neighboring returns
          // and wall. The undisturbed wall stays at the model exposure.
          expect(at(630, 330)).toBe(67);
          if (variant === "flush fascia moved window") {
            expect(at(500, 330)).toBeLessThan(18);
            expect(at(540, 330)).toBeGreaterThan(50);
          }
        }
      }
    },
  );

  it.each(["DAY", "NIGHT", "dim NIGHT"] as const)(
    "keeps invalid %s cabinet geometry or lighting out of retained previews",
    async (mode) => {
      const { d, claim, rendered, clean, fetcher } = await fixture();
      const spec = cabinetSpec(DEFAULT_CABINET);
      d.resolvePhotoScene = async () => "DAY";
      d.claimJob = async () => ({
        ...claim,
        spec,
        dayPrompt: buildMockupPrompt(spec, claim.placement, "DAY").text,
        nightPrompt: buildMockupPrompt(spec, claim.placement, "NIGHT").text,
      });
      d.prepareAttempt = async () => ({
        state: "READY",
        attemptNo: 1,
        phase: "PRIMARY",
        profile: { ...claim.profile, unitCostMicros: 10000 },
        remainingBudgetMicros: 7900000,
        reservedCostMicros: 50000,
        retainCandidates: true,
      });
      d.loadReviewProfile = vi.fn(async () => {
        throw new Error("unexpected review");
      });
      d.completeAttempt = vi.fn(async () => "MANUAL_REVIEW" as const);
      d.recordCandidate = vi.fn(async () => {});
      d.failAttempt = vi.fn(async () => "MANUAL_REVIEW" as const);
      const dim = mode === "dim NIGHT";
      const input = await sharp({
        create: {
          width: dim ? 30 : 22,
          height: 10,
          channels: 3,
          background: dim ? "#bdbdbd" : "#778899",
        },
      })
        .png()
        .toBuffer();
      const bad = await sharp(clean)
        .modulate({ brightness: mode === "DAY" ? 1 : 0.22 })
        .composite([{ input, left: dim ? 35 : 39, top: 25 }])
        .png()
        .toBuffer();
      if (mode !== "DAY")
        fetcher.mockImplementationOnce(async () => imageResponse(rendered));
      fetcher.mockImplementation(async () => imageResponse(bad));
      await executeMockupGenerationJob("9", "cabinet-preview", d);
      expect(
        vi.mocked(d.recordCandidate).mock.calls.map(([record]) => record.mode),
      ).toEqual(mode === "DAY" ? [] : ["DAY", "DAY"]);
      expect(d.failAttempt).toHaveBeenCalledWith(
        expect.objectContaining({
          errorCode: dim
            ? "MOCKUP_NIGHT_SIGN_NOT_LIT"
            : "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
        }),
      );
      expect(fetcher).toHaveBeenCalledTimes(mode === "DAY" ? 1 : 2);
    },
  );

  it("does not feed shrunken cabinet candidates back into Refine", async () => {
    const { d, claim, rendered, clean, fetcher } = await fixture();
    const spec = cabinetSpec(DEFAULT_CABINET);
    const old = await sharp(clean)
      .composite([
        {
          input: Buffer.from(
            '<svg width="22" height="8"><rect width="22" height="8" fill="#555"/></svg>',
          ),
          left: 39,
          top: 26,
        },
      ])
      .png()
      .toBuffer();
    const frame = {
      hash: hash(old),
      path: "7/project-assets/" + hash(old),
      mimeType: "image/png" as const,
      widthPixels: 100,
      heightPixels: 80,
      usage: {},
      elapsedMs: 1,
    };
    await d.storeBlob(frame.path, old);
    d.resolvePhotoScene = async () => "DAY";
    d.claimJob = async () => ({
      ...claim,
      spec,
      dayPrompt: buildMockupPrompt(spec, claim.placement, "DAY").text,
      nightPrompt: buildMockupPrompt(spec, claim.placement, "NIGHT").text,
      refinement: {
        parentJobId: "8",
        currentDay: frame,
        currentNight: frame,
        required: { day: true, night: true },
        previousQaFailure: "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
        currentReview: null,
        previousReview: null,
      },
    });
    fetcher.mockImplementationOnce(async () => imageResponse(rendered));
    fetcher.mockImplementation(async () => imageResponse(old));
    await executeMockupGenerationJob("9", "cabinet-refine", d);
    expect(fetcher).toHaveBeenCalledTimes(2);
    for (const [, init] of fetcher.mock.calls)
      expect(String(init?.body)).not.toContain(old.toString("base64"));
    expect(String(fetcher.mock.calls[1]![1]!.body)).toContain(
      "PAIRED_DAY_REFERENCE image:",
    );
    expect(vi.mocked(d.completeJob).mock.lastCall?.[0]).toMatchObject({
      status: "MANUAL_REVIEW",
      errorCode: "MOCKUP_REFINEMENT_UNCHANGED",
      day: frame,
      night: frame,
    });
  });

  it("keeps the cabinet filled beside outline-only dimensional letters", async () => {
    const { d, claim, artwork, fetcher } = await fixture();
    const prepared = await prepareMockupTextComposition({
      photoWidth: 100,
      photoHeight: 80,
      textLines: [],
      artworkElements: [cabinetSpec(DEFAULT_CABINET), claim.spec].map(
        (spec, i) => ({
          artworkVersionId: i ? "44" : "43",
          sourceHash: hash(artwork),
          bytes: artwork,
          mimeType: "image/png" as const,
          placement: { ...claim.placement, centerX: i ? 0.75 : 0.25 },
          spec,
        }),
      ),
    });
    const svg = Buffer.from(prepared.svg);
    const path = "7/project-assets/" + hash(svg);
    await d.storeBlob(path, svg);
    d.claimJob = async () => ({
      ...claim,
      spec: prepared.spec,
      placement: prepared.placement,
      artwork: { path, hash: hash(svg), mimeType: "image/svg+xml" },
      dayPrompt: buildMockupPrompt(prepared.spec, prepared.placement, "DAY")
        .text,
    });
    await executeMockupGenerationJob("9", "mixed-cabinet", d);
    const parts = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))
      .contents[0].parts;
    const idx = parts.findIndex(
      (p: { text?: string }) => p.text === "PLACEMENT_REFERENCE image:",
    );
    const guide = await sharp(
      Buffer.from(parts[idx + 1].inlineData.data, "base64"),
    )
      .removeAlpha()
      .raw()
      .toBuffer();
    const center = (x: number) =>
      guide
        .subarray((30 * 100 + x) * 3, (30 * 100 + x + 1) * 3)
        .toString("hex");
    expect(center(25)).toBe("cc00cc");
    expect(center(75)).toBe("ffffff");
  });

  it("retains facade context and uses the mounted DAY for a new cabinet card", async () => {
    const { d, claim, rendered, clean, fetcher } = await fixture();
    const spec = cabinetSpec(DEFAULT_CABINET);
    d.resolvePhotoScene = async () => "DAY";
    d.claimJob = async () => ({
      ...claim,
      spec,
      parallelViews: true,
      cardUpdate: {
        kind: "artwork",
        id: claim.artworkVersionId,
        expectedCurrentJobId: null,
      },
      cardBase: null,
      dayPrompt: buildMockupPrompt(spec, claim.placement, "DAY").text,
      nightPrompt: buildMockupPrompt(spec, claim.placement, "NIGHT").text,
    });
    const day = await sharp(rendered)
      .composite([
        {
          input: Buffer.from(
            '<svg width="100" height="80"><rect x="37" y="35" width="24" height="1" opacity=".35"/><rect x="5" y="70" width="4" height="4"/></svg>',
          ),
        },
      ])
      .png()
      .toBuffer();
    const night = await sharp(clean)
      .modulate({ brightness: 0.25 })
      .composite([
        {
          input: Buffer.from(
            '<svg width="30" height="10"><rect width="30" height="10" fill="#fdfdfd"/></svg>',
          ),
          left: 35,
          top: 25,
        },
      ])
      .png()
      .toBuffer();
    fetcher.mockImplementationOnce(async () => imageResponse(day));
    fetcher.mockImplementation(async () => imageResponse(night));
    await executeMockupGenerationJob("9", "cabinet-wall", d);
    const result = vi.mocked(d.completeJob).mock.lastCall?.[0];
    expect(fetcher.mock.calls.length, result?.errorCode ?? "").toBe(2);
    const requests = fetcher.mock.calls.map(
      ([, init]) => JSON.parse(String(init?.body)).contents[0].parts,
    );
    const frame = Buffer.from(requests[0][2].inlineData.data, "base64");
    const { width, height } = await sharp(frame).metadata();
    expect([width, height]).toEqual([100, 80]);
    expect(await sharp(frame).raw().toBuffer()).toEqual(
      await sharp(clean).raw().toBuffer(),
    );
    expect(result?.night, result?.errorCode ?? "").toBeTruthy();
    await expectSmallCabinetPrint(d, result!.night!.path);
    const saved = await d.loadBlob(result!.day!.path);
    const pixels = await sharp(saved).removeAlpha().raw().toBuffer();
    expect(pixels[(35 * 100 + 45) * 3]).toBeLessThan(240);
    expect(pixels[(70 * 100 + 5) * 3]).toBe(255);
    expect(requests[1][0].text).toContain("DAY sign's exact geometry");
    expect(requests[1][0].text).toContain("diffuser");
    expect(requests[1][0].text).toContain("LIGHT ON");
    expect(requests[0][0].text).not.toContain("LIGHT ON");
    const [dayPalette, nightPalette] = await Promise.all(
      requests.map((parts) => {
        const slot = parts.findIndex((p: { text?: string }) => p.text === "COMPONENT_COLOR_REFERENCE image:");
        return sharp(Buffer.from(parts[slot + 1].inlineData.data, "base64")).metadata();
      }),
    );
    expect(nightPalette!.height!).toBeGreaterThan(dayPalette!.height!);
    for (const parts of requests) {
      expect(parts[0].text).toContain(
        "x=35..65, y=25..35, width=30, height=10",
      );
    }
    const index = requests[1].findIndex(
      (p: { text?: string }) => p.text === "CURRENT_RENDER image:",
    );
    expect(index).toBeGreaterThan(0);
    expect(
      hash(Buffer.from(requests[1][index + 1].inlineData.data, "base64")),
    ).toBe(hash(saved));
  });

  it.each([
    "diffuser",
    "rim",
    "weak white",
    "bright stripe",
    "red replacement",
  ])(
    "checks cabinet illumination inside the opening without requiring wall glow (%s)",
    async (light) => {
      const { d, claim, rendered, clean, fetcher } = await fixture();
      const spec = cabinetSpec(
        light === "red replacement"
          ? {
              ...DEFAULT_CABINET,
              mode: "face-replacement",
              faceColor: "#FF0000",
            }
          : DEFAULT_CABINET,
      );
      d.claimJob = async () => ({
        ...claim,
        spec,
        dayPrompt: buildMockupPrompt(spec, claim.placement, "DAY").text,
        nightPrompt: buildMockupPrompt(spec, claim.placement, "NIGHT").text,
      });
      const face = Buffer.from(
        `<svg width="30" height="10"><rect width="30" height="10" fill="#fff"/><rect x="1" y="1" width="28" height="8" fill="${light === "diffuser" ? "#fdfdfd" : light === "red replacement" ? "#ff0000" : light === "weak white" ? "#bdbdbd" : "#222"}"/>${light === "bright stripe" ? '<rect x="1" y="3" width="28" height="4" fill="#fff"/>' : ""}</svg>`,
      );
      const night = await sharp(clean)
        .modulate({ brightness: 0.25 })
        .composite([{ input: face, left: 35, top: 25 }])
        .png()
        .toBuffer();
      fetcher.mockImplementationOnce(async () => imageResponse(rendered));
      fetcher.mockImplementation(async () => imageResponse(night));
      await executeMockupGenerationJob("9", "cabinet-night", d);
      const result = vi.mocked(d.completeJob).mock.lastCall?.[0];
      if (light === "red replacement") {
        expect(result?.night?.hash, result?.errorCode ?? "").toBe(hash(night));
      } else if (light === "diffuser") {
        expect(result?.night, result?.errorCode ?? "").toBeTruthy();
        await expectSmallCabinetPrint(d, result!.night!.path);
      } else {
        expect(result?.errorCode).toBe("MOCKUP_NIGHT_SIGN_NOT_LIT");
      }
    },
  );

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

  async function renderShiftedWindow(clean: Uint8Array, artwork: Uint8Array) {
    return sharp(clean)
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
  }

  it.each([
    { approved: false, rejected: "NIGHT", reviewPass: false },
    { approved: true, rejected: "NIGHT", reviewPass: false },
    { approved: true, rejected: "DAY", reviewPass: false },
    { approved: true, rejected: "NIGHT", reviewPass: true },
  ])(
    "retains NIGHT-source frames before QA rejects $rejected (approved background=$approved, independent PASS=$reviewPass)",
    async ({ approved, rejected, reviewPass }) => {
      const { d, claim, clean, fetcher, completeJob } = await fixture();
      const rejectDay = rejected === "DAY";
      const panel = Buffer.from(
        '<svg width="100" height="80"><rect width="22" height="80" fill="#666"/></svg>',
      );
      const dayBase = await sharp(clean)
        .composite([{ input: panel }])
        .png()
        .toBuffer();
      const dark = await sharp(dayBase).linear(0.45).png().toBuffer();
      const darkSource = {
        ...claim.cleanPlate,
        hash: hash(dark),
        path: `7/project-assets/${hash(dark)}`,
      };
      const base = {
        ...claim.cleanPlate,
        hash: hash(dayBase),
        path: `7/project-assets/${hash(dayBase)}`,
      };
      await d.storeBlob(base.path, dayBase);
      await d.storeBlob(darkSource.path, dark);
      // A transparent margin makes the face mask measurable for real color QA.
      const sign = await sharp(
        Buffer.from(
          '<svg width="30" height="10"><rect x="1" y="1" width="28" height="8" fill="#cc00cc"/></svg>',
        ),
      )
        .png()
        .toBuffer();
      const artwork = {
        ...claim.artwork,
        hash: hash(sign),
        path: `7/project-assets/${hash(sign)}`,
      };
      await d.storeBlob(artwork.path, sign);
      const spec = rejectDay
        ? {
            ...claim.spec,
            face: {
              enabled: true as const,
              color: { source: "CUSTOM" as const, srgb: "#00CC00" },
            },
          }
        : claim.spec;
      vi.mocked(d.storeBlob).mockClear();
      // Move the entire window to the opposite wall without changing exposure.
      const nightOutput = await sharp(dark)
        .flop(!rejectDay)
        .composite([{ input: sign, left: 35, top: 25 }])
        .png()
        .toBuffer();
      // Supply a real filled magenta face, not the placement guide's outline.
      const dayOutput = await sharp(dayBase)
        .composite([{ input: sign, left: 35, top: 25 }])
        .png()
        .toBuffer();
      const { region } = await prepareNightSourceSignRegion({
        sourceWidth: 100,
        sourceHeight: 80,
        bounds: {
          left: 35 / 100,
          top: 25 / 80,
          right: 65 / 100,
          bottom: 35 / 80,
        },
        nightBase: dark,
        dayScene: dayBase,
        nightPlacementReference: dark,
        dayPlacementReference: dayOutput,
      });
      const dayPatch = await sharp(dayOutput).extract(region).png().toBuffer();
      d.resolvePhotoScene = async () => "NIGHT";
      d.claimJob = async () => ({
        ...claim,
        artwork,
        spec,
        cleanPlate: darkSource,
        ...(approved
          ? {
              approvedDayScene: {
                ...base,
                mimeType: "image/png" as const,
                widthPixels: 100,
                heightPixels: 80,
                sourceHash: hash(dark),
              },
            }
          : {}),
        dayPrompt: buildMockupPrompt(spec, claim.placement, "DAY").text,
        nightPrompt: buildMockupPrompt(spec, claim.placement, "NIGHT").text,
      });
      d.prepareAttempt = async () => ({
        state: "READY",
        attemptNo: 1,
        phase: "PRIMARY",
        profile: { ...claim.profile, unitCostMicros: 10000 },
        remainingBudgetMicros: 7900000,
        reservedCostMicros: 50000,
        retainCandidates: true,
      });
      const events: string[] = [];
      const retained = new Map<string, string>();
      d.recordCandidate = async ({ mode, result, qaPassed, attemptNo }) => {
        expect(attemptNo).toBe(1);
        expect(hash(await d.loadBlob(result.path))).toBe(result.hash);
        expect(result).toMatchObject({ widthPixels: 100, heightPixels: 80 });
        if (qaPassed) expect(result.hash).toBe(retained.get(mode));
        else retained.set(mode, result.hash);
        events.push(`${mode}-${qaPassed ? "passed" : "stored"}`);
      };
      d.recordDayPreview = async ({ dayHash }) => {
        expect(dayHash).toBe(retained.get("DAY"));
        events.push("preview");
      };
      d.loadReviewProfile = vi.fn(async () => {
        if (!reviewPass) throw new Error("Unexpected review");
        return {
          routeKey: "image.mockup.visual_review" as const,
          provider: "GOOGLE" as const,
          modelId: "gemini-review-test",
          status: "APPROVED" as const,
          evaluatedAt: "2026-11-20T00:00:00Z",
          endpoint:
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-review-test:generateContent",
          promptTemplate:
            "Review the frozen candidate against all seven acceptance rules.",
          outputSchema: { type: "OBJECT" },
          timeoutMs: 3000,
          maxInputBytes: 1000000,
          maxOutputBytes: 10000,
          maxOutputTokens: 1024,
          unitCostMicros: 30000,
        };
      });
      d.completeAttempt = vi.fn(async ({ day, night, review }) => {
        if (!reviewPass) throw new Error("Unexpected publish");
        expect(day.qaFailureCode).toBeUndefined();
        expect(night?.qaFailureCode).toBe("MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT");
        expect(review.verdict).toBe("PASS");
        events.push("reviewed-with-qa-feedback");
        return "MANUAL_REVIEW" as const;
      });
      d.failAttempt = async ({ errorCode }) => {
        events.push(errorCode);
        return "QUEUED";
      };
      const dayReferences: boolean[] = [];
      fetcher.mockImplementation(async (_url, init) => {
        const request = JSON.parse(String(init?.body));
        if (request.generationConfig.responseMimeType === "application/json") {
          expect(reviewPass).toBe(true);
          return Response.json({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        verdict: "PASS",
                        confidence: 0.97,
                        checks: Object.fromEntries(
                          [
                            "artworkIdentity",
                            "frontFaceShape",
                            "oldSignRemoved",
                            "dayLightsOff",
                            "nightSignPresent",
                            "sceneConsistency",
                            "returnAppearance",
                          ].map((key) => [key, "PASS"]),
                        ),
                      }),
                    },
                  ],
                },
              },
            ],
          });
        }
        const parts = request.contents[0].parts;
        const index = parts.findIndex(
          (p: { text?: string }) => p.text === "PLACEMENT_REFERENCE image:",
        );
        const isNight = parts[0].text.includes("UNIFIED NIGHT RENDER");
        if (index >= 0 && !isNight) {
          dayReferences.push(
            parts.some(
              (p: { text?: string }) => p.text === "CURRENT_RENDER image:",
            ),
          );
        }
        const output = isNight ? nightOutput : index < 0 ? dayBase : dayPatch;
        const inlineData = {
          mimeType: "image/png",
          data: output.toString("base64"),
        };
        return Response.json({
          candidates: [{ content: { parts: [{ inlineData }] } }],
        });
      });
      expect(
        await executeMockupGenerationJob("9", "trace-retained-night-source", d),
      ).toBe(reviewPass ? "MANUAL_REVIEW" : "QUEUED");
      expect(events).toEqual(
        rejectDay
          ? [
              "DAY-stored",
              "NIGHT-stored",
              "NIGHT-passed",
              "MOCKUP_SIGN_FACE_COLOR_MISMATCH",
            ]
          : [
              ...(!approved ? ["NIGHT-stored"] : []),
              "DAY-stored",
              "DAY-passed",
              "preview",
              ...(approved ? ["NIGHT-stored"] : []),
              reviewPass
                ? "reviewed-with-qa-feedback"
                : "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
            ],
      );
      expect(retained.get("NIGHT")).toBe(hash(nightOutput));
      expect(dayReferences).toEqual([false]);
      expect(fetcher).toHaveBeenCalledTimes(
        (approved ? 2 : 3) + Number(reviewPass),
      );
      expect(d.storeBlob).toHaveBeenCalledTimes(2);
      expect(d.loadReviewProfile).toHaveBeenCalledOnce();
      expect(d.completeAttempt).toHaveBeenCalledTimes(Number(reviewPass));
      expect(completeJob).not.toHaveBeenCalled();
    },
  );

  it.each(["same", "new prompt", "missing feedback", "bad hash", "retained"])(
    "reuses a stored DAY across three leases only after confirmed NIGHT drift (%s)",
    async (scenario) => {
      const { d, claim, clean, artwork, rendered, completeJob } =
        await fixture();
      const shiftedWindow = await renderShiftedWindow(clean, artwork);
      let attempt = 0;
      const sequence: string[] = [];
      const candidates: { attemptNo: number; mode: string; hash: string }[] =
        [];
      d.claimJob = vi.fn(async () => ({
        ...claim,
        dayPrompt:
          scenario === "new prompt" ? "New day " + attempt : claim.dayPrompt,
        nightPrompt: "Night view",
        leaseToken: claim.leaseToken.slice(0, -1) + ++attempt,
      }));
      d.prepareAttempt = async () => ({
        state: "READY",
        attemptNo: attempt,
        phase: "PRIMARY",
        profile: { ...claim.profile, unitCostMicros: 10000 },
        remainingBudgetMicros: 7900000,
        reservedCostMicros: 50000,
        previousQaFailure:
          attempt > 1 && scenario !== "missing feedback"
            ? "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT"
            : null,
        retainCandidates: scenario === "retained",
      });
      d.recordCandidate = vi.fn(async ({ attemptNo, mode, result }) => {
        expect(hash(await d.loadBlob(result.path))).toBe(result.hash);
        const next = { attemptNo, mode, hash: result.hash };
        const existing = candidates.findIndex(
          (c) => c.attemptNo === attemptNo && c.mode === mode,
        );
        if (existing >= 0) {
          expect(candidates[existing].hash).toBe(result.hash);
        } else {
          candidates.push(next);
        }
      });
      d.loadReviewProfile = vi.fn(async () => {
        throw new Error("Unexpected review");
      });
      d.completeAttempt = vi.fn(async () => {
        throw new Error("Unexpected publish");
      });
      d.recordDayPreview = async ({ attemptNo, leaseToken, dayHash }) => {
        sequence.push(
          `preview-${attemptNo}-${leaseToken.slice(-1)}-${dayHash}`,
        );
      };
      d.failAttempt = async ({
        attemptNo,
        leaseToken,
        errorCode,
        generationCostMicros,
      }) => {
        sequence.push(
          `${errorCode}-${attemptNo}-${leaseToken.slice(-1)}-${generationCostMicros}`,
        );
        return attemptNo < 3 ? "QUEUED" : "MANUAL_REVIEW";
      };
      d.fetcher = vi.fn(async (_input, init) => {
        const night = String(init?.body).includes("UNIFIED NIGHT RENDER");
        sequence.push(night ? "night" : "day");
        const inlineData = {
          mimeType: "image/png",
          data: Buffer.from(night ? shiftedWindow : rendered).toString(
            "base64",
          ),
        };
        return Response.json({
          candidates: [{ content: { parts: [{ inlineData }] } }],
        });
      }) as typeof fetch;
      const prior = {};
      const originalLoad = d.loadBlob;
      if (scenario === "bad hash") {
        d.loadBlob = async (path) =>
          path.endsWith(hash(rendered)) ? clean : originalLoad(path);
      }
      const deadlineAt = Date.now() + 270_000;
      const result = await runMockupWithLocalContinuation({
        jobId: claim.jobId,
        traceId: "trace-night-queue",
        development: false,
        deadlineAt,
        execute: (id, trace) =>
          executeMockupGenerationJob(id, trace, d, deadlineAt, prior),
      });
      if (scenario === "bad hash") {
        expect(d.fetcher).toHaveBeenCalledTimes(2);
        expect(completeJob).toHaveBeenCalledWith(
          expect.objectContaining({
            errorCode: "MOCKUP_ASSET_INVALID",
            status: "MANUAL_REVIEW",
            day: null,
          }),
        );
        return;
      }
      const reuse = scenario === "same" || scenario === "retained";
      expect(sequence).toEqual(
        [1, 2, 3].flatMap((n) => [
          ...(reuse && n > 1 ? [] : ["day"]),
          `preview-${n}-${n}-${hash(rendered)}`,
          "night",
          `MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT-${n}-${n}-${reuse && n > 1 ? 10000 : 20000}`,
        ]),
      );
      if (scenario === "retained") {
        expect(candidates).toEqual(
          [1, 2, 3].flatMap((attemptNo) => [
            { attemptNo, mode: "DAY", hash: hash(rendered) },
            { attemptNo, mode: "NIGHT", hash: hash(shiftedWindow) },
          ]),
        );
        // Preserve a rejected NIGHT before QA completes, but do not upload the
        // exact same output again merely to publish its reference. DAY is
        // generated once, with one NIGHT output for each of the three rounds.
        expect(d.storeBlob).toHaveBeenCalledTimes(4);
      } else expect(d.storeBlob).toHaveBeenCalledTimes(reuse ? 1 : 3);
      expect(result).toBe("MANUAL_REVIEW");
      expect(d.claimJob).toHaveBeenCalledTimes(3);
      if (scenario === "retained")
        expect(d.loadReviewProfile).toHaveBeenCalledTimes(3);
      else expect(d.loadReviewProfile).not.toHaveBeenCalled();
      expect(d.completeAttempt).not.toHaveBeenCalled();
      expect(completeJob).not.toHaveBeenCalled();
    },
  );

  it.each([
    "same",
    "last rejected",
    "wrong input hash",
    "wrong output hash",
    "wrong reviewer",
    "wrong round",
    "missing identity",
    "shared failure",
    "day failure",
    "changed prompt",
    "lost completion",
  ])(
    "reuses DAY only for an authenticated NIGHT-only review rejection (%s)",
    async (scenario) => {
      const { d, claim, rendered, completeJob } = await fixture();
      const night = await sharp(rendered).linear(0.25).png().toBuffer();
      let attempt = 0;
      let previous: MockupVisualReviewResult | null = null;
      const sequence: string[] = [];
      d.claimJob = vi.fn(async () => ({
        ...claim,
        nightPrompt: "Build night sign",
        dayPrompt:
          scenario === "changed prompt"
            ? "Changed day " + attempt
            : claim.dayPrompt,
        leaseToken: claim.leaseToken.slice(0, -1) + ++attempt,
      }));
      d.prepareAttempt = vi.fn(async () => ({
        state: "READY" as const,
        attemptNo: attempt,
        phase: "PRIMARY" as const,
        profile: { ...claim.profile, unitCostMicros: 10000 },
        remainingBudgetMicros: 7900000,
        reservedCostMicros: 50000,
        previousReview: previous && {
          ...previous,
          attemptNo: scenario === "wrong round" ? 1 : attempt - 1,
          ...(scenario === "wrong input hash"
            ? { inputHash: "f".repeat(64) }
            : {}),
          ...(scenario === "wrong output hash"
            ? { outputHash: "f".repeat(64) }
            : {}),
          ...(scenario === "wrong reviewer"
            ? { modelId: "other-reviewer" }
            : {}),
          ...(scenario === "missing identity" ? { outputHash: undefined } : {}),
        },
      }));
      d.loadReviewProfile = vi.fn(async () => ({
        routeKey: "image.mockup.visual_review" as const,
        provider: "GOOGLE" as const,
        modelId: "gemini-review-test",
        status: "APPROVED" as const,
        evaluatedAt: "2026-11-20T00:00:00Z",
        endpoint:
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-review-test:generateContent",
        promptTemplate:
          "Review all six visual requirements of the installed sign image.",
        outputSchema: { type: "OBJECT" },
        timeoutMs: 3000,
        maxInputBytes: 1000000,
        maxOutputBytes: 10000,
        maxOutputTokens: 1024,
        unitCostMicros: 30000,
      }));
      d.recordDayPreview = vi.fn(async () => {
        sequence.push("preview");
      });
      d.completeAttempt = vi.fn(async ({ review }) => {
        if (scenario === "lost completion")
          throw new Error("MOCKUP_DB_RESPONSE_LOST");
        previous = review;
        return attempt < 3
          ? "QUEUED"
          : review.verdict === "PASS"
            ? "SUCCEEDED"
            : "MANUAL_REVIEW";
      });
      d.failAttempt = vi.fn(async () => {
        throw new Error("Unexpected program QA failure");
      });
      d.fetcher = vi.fn(async (_url, init) => {
        const request = JSON.parse(String(init?.body));
        if (request.generationConfig.responseMimeType === "application/json") {
          sequence.push("review");
          const rejected = attempt < 3 || scenario === "last rejected";
          const checks = Object.fromEntries(
            [
              "artworkIdentity",
              "frontFaceShape",
              "oldSignRemoved",
              "dayLightsOff",
              "nightSignPresent",
              "sceneConsistency",
              "returnAppearance",
            ].map((name) => [
              name,
              rejected &&
              (name === "nightSignPresent" ||
                (scenario === "shared failure" &&
                  name === "sceneConsistency") ||
                (scenario === "day failure" && name === "dayLightsOff"))
                ? "FAIL"
                : "PASS",
            ]),
          );
          return Response.json({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        verdict: rejected ? "REJECT" : "PASS",
                        confidence: 0.97,
                        checks,
                      }),
                    },
                  ],
                },
              },
            ],
          });
        }
        const isNight = request.contents[0].parts[0].text.includes(
          "UNIFIED NIGHT RENDER",
        );
        sequence.push(isNight ? "night" : "day");
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: Buffer.from(isNight ? night : rendered).toString(
                        "base64",
                      ),
                    },
                  },
                ],
              },
            },
          ],
        });
      }) as typeof fetch;
      const retry = {};
      const deadlineAt = Date.now() + 270000;
      const result = await runMockupWithLocalContinuation({
        jobId: claim.jobId,
        traceId: "trace-review-retry",
        deadlineAt,
        development: false,
        execute: (id, trace) =>
          executeMockupGenerationJob(id, trace, d, deadlineAt, retry),
      });
      const rounds = scenario === "lost completion" ? 1 : 3;
      const reuse = ["same", "last rejected"].includes(scenario);
      const dayRounds =
        scenario === "wrong round"
          ? [1, 3]
          : reuse
            ? [1]
            : Array.from({ length: rounds }, (_, i) => i + 1);
      expect(result).toBe(
        scenario === "last rejected" || scenario === "lost completion"
          ? "MANUAL_REVIEW"
          : "SUCCEEDED",
      );
      expect(sequence).toEqual(
        Array.from({ length: rounds }, (_, i) => [
          ...(dayRounds.includes(i + 1) ? ["day"] : []),
          "preview",
          "night",
          "review",
        ]).flat(),
      );
      expect(d.claimJob).toHaveBeenCalledTimes(rounds);
      expect(d.completeAttempt).toHaveBeenCalledTimes(rounds);
      expect(
        vi
          .mocked(d.completeAttempt)
          .mock.calls.map(([x]) => x.generationCostMicros),
      ).toEqual(
        Array.from({ length: rounds }, (_, i) =>
          dayRounds.includes(i + 1) ? 20000 : 10000,
        ),
      );
      expect(d.failAttempt).not.toHaveBeenCalled();
      expect(completeJob).not.toHaveBeenCalled();
    },
  );

  it.each([
    "DAY",
    "NIGHT",
    "BOTH",
    "APPENDED_BOTH",
    "APPENDED_WRONG_SOURCE",
    "APPENDED_NIGHT",
    "EMPTY",
    "NO_CONFIG",
    "NIGHT_SOURCE_DAY",
    "MISSING_NIGHT",
  ])(
    "runs one paid Refine and preserves qualified frames (%s)",
    async (scenario) => {
      const { d, claim, clean, rendered, completeJob } = await fixture();
      const promptRecords: import("./image-model-request-record").ScopedImageModelRequestRecord[] =
        [];
      d.recordProviderRequest = vi.fn(async (record) => {
        promptRecords.push(record);
      });
      const appended = scenario.startsWith("APPENDED_");
      const both = scenario === "BOTH" || scenario === "APPENDED_BOTH";
      const previousRegion = { left: 72, top: 12, width: 12, height: 6 };
      const targetRegion = { left: 35, top: 25, width: 30, height: 10 };
      const previous = {
        kind: "artwork" as const,
        id: "42",
        artworkVersionId: "42",
        region: previousRegion,
        placement: {
          ...claim.placement,
          centerX: 0.78,
          centerY: 0.1875,
          widthRatio: 0.12,
        },
        spec: claim.spec,
        confirmedDimensions: {
          widthInches: 36,
          heightInches: 18,
          accuracy: "FIELD_CALIBRATED" as const,
        },
      };
      const target = {
        kind: "artwork" as const,
        id: "43",
        artworkVersionId: "43",
        region: targetRegion,
        placement: claim.placement,
        spec: claim.spec,
        confirmedDimensions: {
          widthInches: 12,
          heightInches: 4,
          accuracy: "FIELD_CALIBRATED" as const,
        },
      };
      const parentDay = appended
        ? await sharp(rendered)
            .composite([
              {
                input: Buffer.from(
                  '<svg width="12" height="6"><rect width="12" height="6" fill="red"/></svg>',
                ),
                left: previousRegion.left,
                top: previousRegion.top,
              },
            ])
            .png()
            .toBuffer()
        : rendered;
      const night = await sharp(parentDay).linear(0.25).png().toBuffer();
      const frame = (bytes: Uint8Array) => ({
        hash: hash(bytes),
        path: `7/project-assets/${hash(bytes)}`,
        mimeType: "image/png" as const,
        widthPixels: 100,
        heightPixels: 80,
        usage: {},
        elapsedMs: 1,
      });
      const underlay = await sharp(clean)
        .extract(targetRegion)
        .png()
        .toBuffer();
      const underlayHash = hash(underlay);
      if (appended) await d.storeBlob(frame(underlay).path, underlay);
      const dayFrame = {
        ...frame(parentDay),
        ...(appended
          ? { cardLayers: [previous, { ...target, underlayHash }] }
          : {}),
      };
      const nightFrame = {
        ...frame(night),
        ...(appended
          ? {
              cardLayers: [
                scenario === "APPENDED_WRONG_SOURCE"
                  ? { ...previous, artworkVersionId: "99" }
                  : previous,
                target,
              ],
            }
          : {}),
      };
      await d.storeBlob(dayFrame.path, parentDay);
      await d.storeBlob(nightFrame.path, night);
      const nightSource = scenario === "NIGHT_SOURCE_DAY";
      const dayOnly = scenario === "DAY" || nightSource;
      const plate = nightSource
        ? await sharp(clean).linear(0.2).png().toBuffer()
        : clean;
      if (nightSource) {
        d.resolvePhotoScene = async () => "NIGHT";
        await d.storeBlob(frame(plate).path, plate);
      }
      const passed = {
        artworkIdentity: "PASS",
        frontFaceShape: "PASS",
        oldSignRemoved: "PASS",
        dayLightsOff: "PASS",
        nightSignPresent: "PASS",
        sceneConsistency: "PASS",
        returnAppearance: "PASS",
      } as const;
      const currentReview = {
        verdict: "REJECT" as const,
        confidence: 0.9,
        checks: { ...passed, nightSignPresent: "FAIL" as const },
        failures: [
          {
            check: "nightSignPresent" as const,
            reason: "The lower tagline remains dark.",
            fix: "Give each small tagline glyph its own selected LED halo without changing its face.",
          },
        ],
        optimizationNotes: "Repair only the missing tagline illumination.",
      };
      d.claimJob = vi.fn(async () => ({
        ...claim,
        cleanPlate: frame(plate),
        nightPrompt: buildMockupPrompt(claim.spec, claim.placement, "NIGHT")
          .text,
        refinement: {
          parentJobId: "8",
          currentDay: dayFrame,
          currentNight: scenario === "MISSING_NIGHT" ? null : nightFrame,
          currentReview,
          previousReview: currentReview,
          previousQaFailure:
            scenario === "NIGHT" ? "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT" : null,
          required: { day: dayOnly || both, night: !dayOnly },
        },
      }));
      d.recordCandidate = vi.fn(async () => {});
      d.prepareAttempt = async () => ({
        retainCandidates: true,
        state: "READY",
        attemptNo: 1,
        phase: "PRIMARY",
        profile: { ...claim.profile, unitCostMicros: 10000 },
        remainingBudgetMicros: 7900000,
        reservedCostMicros: 50000,
      });
      const schema = {
        type: "OBJECT",
        properties: {
          verdict: { type: "STRING", enum: ["PASS", "REJECT", "UNCERTAIN"] },
          confidence: { type: "NUMBER" },
          checks: { type: "OBJECT" },
        },
        required: ["verdict", "checks", "confidence"],
      };
      d.loadReviewProfile = async () => ({
        routeKey: "image.mockup.visual_review",
        provider: "GOOGLE",
        modelId: "gemini-review-test",
        status: "APPROVED",
        evaluatedAt: "2026-11-20T00:00:00Z",
        endpoint:
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-review-test:generateContent",
        promptTemplate:
          "Review the physical installed sign using the six requirements.",
        outputSchema: schema,
        ...(scenario === "NO_CONFIG"
          ? {}
          : {
              refinement: {
                promptTemplate:
                  "Compare the candidate pair against the current pair without changing passing requirements.",
                outputSchema: {
                  ...schema,
                  required: [...schema.required, "currentReview", "comparison"],
                  properties: {
                    ...schema.properties,
                    currentReview: schema,
                    comparison: {
                      type: "OBJECT",
                      required: ["verdict", "confidence"],
                      properties: {
                        verdict: {
                          type: "STRING",
                          enum: ["BETTER", "SAME", "WORSE", "UNCERTAIN"],
                        },
                        confidence: { type: "NUMBER" },
                      },
                    },
                  },
                },
              },
            }),
        timeoutMs: 3000,
        maxInputBytes: 1000000,
        maxOutputBytes: 10000,
        maxOutputTokens: 1024,
        unitCostMicros: 30000,
      });
      const modes: string[] = [];
      const requests: {
        prompt: string;
        plateHash: string;
        currentHash: string;
        pairedDayHash: string;
      }[] = [];
      d.fetcher = vi.fn(async (_url, init) => {
        const request = JSON.parse(String(init?.body));
        if (request.generationConfig.responseMimeType === "application/json") {
          modes.push("REVIEW");
          const labels = request.contents[0].parts
            .map((p: { text?: string }) => p.text)
            .filter(Boolean)
            .join("\n");
          expect(labels).toContain("CURRENT_DAY");
          expect(labels).toContain("CURRENT_NIGHT");
          expect(labels).toContain("PLACEMENT_REFERENCE:");
          if (appended) expect(labels).toContain("EXISTING");
          return Response.json({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        verdict: "PASS",
                        confidence: 0.97,
                        checks: passed,
                        currentReview,
                        comparison: { verdict: "BETTER", confidence: 0.95 },
                      }),
                    },
                  ],
                },
              },
            ],
          });
        }
        const isNight = request.contents[0].parts[0].text.includes(
          "UNIFIED NIGHT RENDER",
        );
        if (isNight || nightSource) {
          const parts = request.contents[0].parts;
          const imageHash = (label: string) => {
            const index = parts.findIndex(
              (p: { text?: string }) => p.text === `${label} image:`,
            );
            return index < 0
              ? ""
              : hash(Buffer.from(parts[index + 1].inlineData.data, "base64"));
          };
          requests.push({
            prompt: parts[0].text,
            plateHash: imageHash("CLEAN_PLATE"),
            currentHash: imageHash("CURRENT_RENDER"),
            pairedDayHash: imageHash("PAIRED_DAY_REFERENCE"),
          });
        }
        modes.push(isNight ? "NIGHT" : "DAY");
        if (scenario === "EMPTY") return Response.json({ candidates: [] });
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: Buffer.from(isNight ? night : rendered).toString(
                        "base64",
                      ),
                    },
                  },
                ],
              },
            },
          ],
        });
      }) as typeof fetch;
      d.completeAttempt = vi.fn(async () => "SUCCEEDED" as const);
      d.recordDayPreview = vi.fn(async () => {});
      if (scenario === "APPENDED_WRONG_SOURCE") {
        expect(await executeMockupGenerationJob("9", "refine-trace", d)).toBe(
          "MANUAL_REVIEW",
        );
        expect(d.fetcher).not.toHaveBeenCalled();
        expect(d.completeAttempt).not.toHaveBeenCalled();
        expect(completeJob).toHaveBeenCalledWith(
          expect.objectContaining({ day: dayFrame, night: nightFrame }),
        );
        return;
      }
      expect(await executeMockupGenerationJob("9", "refine-trace", d)).toBe(
        scenario === "EMPTY" || scenario === "NO_CONFIG"
          ? "MANUAL_REVIEW"
          : "SUCCEEDED",
      );
      if (scenario === "NO_CONFIG") expect(modes).toEqual([]);
      else if (scenario === "EMPTY") expect(modes).toEqual(["NIGHT"]);
      else {
        const saved = vi.mocked(d.completeAttempt).mock.calls[0]![0];
        const loads = vi.mocked(d.loadBlob).mock;
        const stores = vi.mocked(d.storeBlob).mock;
        for (const [frame, edited] of [
          [saved.day, dayOnly || both],
          [saved.night!, !dayOnly],
        ] as const) {
          const reads = loads.invocationCallOrder.filter(
            (_, i) => loads.calls[i]![0] === frame.path,
          );
          if (edited) {
            // Even identical model pixels must be read back after storage.
            const write = stores.invocationCallOrder
              .filter((_, i) => stores.calls[i]![0] === frame.path)
              .at(-1);
            expect(write).toBeDefined();
            expect(reads.at(-1)).toBeGreaterThan(write!);
          } else {
            expect(reads).toHaveLength(1);
          }
        }
        if (scenario === "DAY" || scenario === "NIGHT")
          expect(d.recordCandidate).toHaveBeenCalledWith(
            expect.objectContaining({
              mode: dayOnly ? "NIGHT" : "DAY",
              result: dayOnly ? nightFrame : dayFrame,
              qaPassed: true,
            }),
          );
        expect(modes).toEqual([
          ...(dayOnly || both ? ["DAY"] : []),
          ...(!dayOnly ? ["NIGHT"] : []),
          "REVIEW",
        ]);
        if (scenario !== "DAY") {
          expect(requests).toHaveLength(1);
          const { prompt, plateHash, currentHash } = requests[0]!;
          if (!nightSource) {
            expect(requests[0]!.pairedDayHash).toBe(
              appended
                ? vi.mocked(d.completeAttempt).mock.calls[0]![0].day.hash
                : dayFrame.hash,
            );
            expect(prompt).toContain("PAIRED DAY GEOMETRY LOCK");
          }
          expect(plateHash).toBe(hash(plate));
          expect(currentHash).toBe(
            nightSource || scenario === "MISSING_NIGHT"
              ? dayFrame.hash
              : nightFrame.hash,
          );
          if (nightSource) {
            expect(prompt).toContain(
              "CLEAN_PLATE is the original NIGHT photograph",
            );
            expect(prompt).toContain("complete scene as natural DAY");
            expect(prompt).toMatch(/CURRENT_RENDER[^.]+DAY candidate/);
            expect(prompt).not.toContain(
              "CLEAN_PLATE has already been converted",
            );
          } else if (scenario === "MISSING_NIGHT") {
            expect(prompt).toContain(
              "CURRENT_RENDER only for the DAY sign's exact geometry",
            );
          } else {
            expect(prompt).toMatch(
              /CURRENT_RENDER[^.]+NIGHT photograph being refined/,
            );
            expect(prompt).not.toContain("CURRENT_RENDER only for the DAY");
            expect(prompt).not.toContain(
              "CURRENT_RENDER is the accepted DAY output",
            );
            expect(prompt).not.toContain("replace only the selected card");
            expect(prompt).toContain(
              "TARGETED REPAIR PLAN FOR THIS NIGHT REFINE",
            );
            if (scenario === "NIGHT") {
              expect(prompt).toContain("sceneConsistency");
              expect(prompt).toContain("CLEAN_PLATE");
              expect(prompt).toContain("added fixtures");
              expect(prompt).not.toContain(
                "nightSignPresent, sceneConsistency",
              );
            }
            expect(prompt).toContain("The lower tagline remains dark.");
            expect(prompt).toContain(
              "Give each small tagline glyph its own selected LED halo",
            );
            expect(prompt).toContain(
              "PRESERVE PASSING CHECKS: artworkIdentity, frontFaceShape",
            );
          }
        }
        if (appended) {
          expect(requests[0]!.prompt).toContain(
            "Retain every other installed sign",
          );
          expect(saved.day.cardLayers).toMatchObject([
            previous,
            {
              id: "43",
              confirmedDimensions: target.confirmedDimensions,
              underlayHash: expect.stringMatching(/^[a-f0-9]{64}$/),
            },
          ]);
          expect(saved.night!.cardLayers).toMatchObject([previous, target]);
          const crop = (bytes: Uint8Array) =>
            sharp(bytes).extract(previousRegion).ensureAlpha().raw().toBuffer();
          expect(await crop(await d.loadBlob(saved.day.path))).toEqual(
            await crop(parentDay),
          );
          expect(saved.night!.hash).toBe(nightFrame.hash);
        }
        expect(d.completeAttempt).toHaveBeenCalledWith(
          expect.objectContaining({
            day: expect.objectContaining({
              hash: appended && both ? expect.any(String) : dayFrame.hash,
            }),
            night: expect.objectContaining({ hash: nightFrame.hash }),
            review: expect.objectContaining({
              comparison: { verdict: "BETTER", confidence: 0.95 },
              currentReview,
            }),
          }),
        );
        expect(
          promptRecords.map((record) => [record.stage, record.mode]),
        ).toEqual([
          ...(dayOnly || both ? [["REFINE", "DAY"]] : []),
          ...(!dayOnly ? [["REFINE", "NIGHT"]] : []),
          ["REVIEW", "PAIR"],
        ]);
        for (const record of promptRecords)
          expect(record).toMatchObject({
            jobKind: "MOCKUP",
            jobId: "9",
            leaseToken: claim.leaseToken,
            attemptNo: 1,
          });
        expect(completeJob).not.toHaveBeenCalled();
      }
      if (scenario === "EMPTY" || scenario === "NO_CONFIG")
        expect(completeJob).toHaveBeenCalledWith(
          expect.objectContaining({
            status: "MANUAL_REVIEW",
            day: dayFrame,
            night: nightFrame,
            errorCode: "MOCKUP_REFINEMENT_UNCHANGED",
          }),
        );
      expect(d.claimJob).toHaveBeenCalledOnce();
      expect(d.recordDayPreview).not.toHaveBeenCalled();
    },
  );

  async function texturedFacade(
    lighting: "uniform" | "offset" | "horizontal" | "vertical",
    edit: "none" | "shift" | "remove" | "add",
  ) {
    const width = 384;
    const clean = Buffer.alloc(width * width);
    const night = Buffer.alloc(width * width);
    for (let y = 0; y < width; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        // A repeating grille can have an edge within two pixels in *both*
        // directions even after the window moves relative to its neighbors.
        const panel = x >= 38 && x < 146 && y >= 80 && y < 303;
        const value = panel
          ? 62 + (x % 6 < 3 ? 136 : 0)
          : 150 + (x % 29 < 3 || y % 19 < 2 ? 58 : 0);
        clean[i] = value;
        const moved =
          edit === "shift" && x >= 43 && x < 150 && y >= 80 && y < 303;
        const surface = moved ? clean[i - 3] : value;
        if (lighting === "offset")
          night[i] = Math.round(value * 0.23 + 17 + x * 0.08);
        else if (lighting === "uniform") night[i] = Math.round(surface * 0.5);
        else {
          const gain =
            lighting === "horizontal"
              ? 0.16 + (0.47 * x) / (width - 1)
              : 0.13 + (0.37 * y) / (width - 1);
          night[i] = Math.round(17 + surface * gain);
          if (edit === "remove" && panel)
            night[i] = Math.round(17 + 150 * gain);
          if (edit === "add" && x >= 200 && x < 204 && y > 120 && y < 350)
            night[i] = 235;
        }
      }
    }
    const photo = (bytes: Buffer) =>
      sharp(bytes, { raw: { width, height: width, channels: 1 } })
        .png()
        .toBuffer();
    return Promise.all([photo(clean), photo(night)]);
  }

  it.each([
    { lighting: "offset", edit: "none" },
    { lighting: "uniform", edit: "shift" },
    { lighting: "horizontal", edit: "none" },
    { lighting: "vertical", edit: "none" },
    { lighting: "horizontal", edit: "shift" },
    { lighting: "horizontal", edit: "remove" },
    { lighting: "vertical", edit: "add" },
  ] as const)(
    "checks position and direction on a textured facade under uneven light ($lighting, $edit)",
    async ({ lighting, edit }) => {
      const bounds = { left: 0.6, top: 0.1, right: 0.8, bottom: 0.22 };
      const [reference, candidate] = await texturedFacade(lighting, edit);
      expect(
        await preservesEnvironmentStructure(reference, candidate, bounds, {
          relighting: true,
        }),
      ).toBe(edit === "none");
      if (lighting === "horizontal" || lighting === "vertical") {
        expect(
          await preservesEnvironmentStructure(reference, candidate, bounds),
        ).toBe(false);
      }
    },
  );

  it.each(["none", "shift"] as const)(
    "runs a paired render under side lighting without accepting a moved grille (%s)",
    async (edit) => {
      const { d, claim, artwork, fetcher, completeJob } = await fixture();
      const [plate, night] = await texturedFacade("horizontal", edit);
      const source = {
        ...claim.cleanPlate,
        hash: hash(plate),
        path: `7/project-assets/${hash(plate)}`,
      };
      const load = d.loadBlob;
      d.loadBlob = async (path) => (path === source.path ? plate : load(path));
      d.claimJob = async () => ({
        ...claim,
        cleanPlate: source,
        nightPrompt: "Build night sign",
        placement: {
          ...claim.placement,
          centerX: 0.7,
          centerY: 0.16,
          widthRatio: 0.1875,
        },
      });
      const face = await sharp(artwork).resize(72, 24).png().toBuffer();
      const render = (scene: Buffer) =>
        sharp(scene)
          .composite([{ input: face, left: 233, top: 49 }])
          .png()
          .toBuffer();
      fetcher
        .mockImplementationOnce(async () => imageResponse(await render(plate)))
        .mockImplementationOnce(async () => imageResponse(await render(night)));
      const status = await executeMockupGenerationJob(
        "9",
        "trace-side-light",
        d,
      );
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(status).toBe(edit === "none" ? "SUCCEEDED" : "FAILED");
      expect(completeJob).toHaveBeenCalledWith(
        expect.objectContaining({
          status,
          errorCode:
            edit === "none" ? null : "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
        }),
      );
    },
  );

  it("rejects a NIGHT result that shifts an existing scene object", async () => {
    const { d, claim, clean, artwork, rendered, completeJob } = await fixture();
    d.claimJob = vi.fn(async () => ({ ...claim, nightPrompt: "Night view" }));
    const shiftedWindow = await renderShiftedWindow(clean, artwork);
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

  it.each(["proportional", "ambient offset", "low contrast"])(
    "accepts NIGHT relighting when the same environment structure stays fixed (%s)",
    async (lighting) => {
      const { d, claim, clean, artwork, rendered, completeJob } =
        await fixture();
      d.claimJob = vi.fn(async () => ({ ...claim, nightPrompt: "Night view" }));
      const exposed =
        lighting === "proportional"
          ? sharp(clean).modulate({ brightness: 0.25 })
          : lighting === "ambient offset"
            ? sharp(clean).linear(0.22, 31)
            : sharp(clean).linear(0.17, 58);
      const night = await exposed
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
    },
  );

  it.each([true, false])(
    "routes a sparse-wall NIGHT with a new light edge to AI review when available=%s",
    async (reviewAvailable) => {
      const { d, claim, artwork, completeJob } = await fixture();
      const clean = new Uint8Array(
        await sharp({
          create: {
            width: 100,
            height: 80,
            channels: 3,
            background: "#eeeeee",
          },
        })
          .png()
          .toBuffer(),
      );
      const sourcePath = `7/project-assets/${hash(clean)}`;
      const originalLoadBlob = d.loadBlob;
      d.loadBlob = async (path) =>
        path === sourcePath ? clean : originalLoadBlob(path);
      d.claimJob = async () => ({
        ...claim,
        cleanPlate: {
          ...claim.cleanPlate,
          path: sourcePath,
          hash: hash(clean),
        },
        dayPrompt: buildMockupPrompt(claim.spec, claim.placement, "DAY").text,
        nightPrompt: buildMockupPrompt(claim.spec, claim.placement, "NIGHT")
          .text,
      });
      d.resolvePhotoScene = async () => "DAY";
      const night = await sharp({
        create: { width: 100, height: 80, channels: 3, background: "#505050" },
      })
        .composite([
          {
            // A soft edge of model-created ambient light outside the sign.
            input: Buffer.from(
              '<svg width="100" height="80"><defs><linearGradient id="g"><stop stop-color="#707070"/><stop offset="1" stop-color="#505050"/></linearGradient></defs><rect x="4" y="3" width="18" height="70" fill="url(#g)"/></svg>',
            ),
          },
          { input: Buffer.from(artwork), left: 35, top: 25 },
        ])
        .png()
        .toBuffer();
      if (reviewAvailable) {
        d.loadReviewProfile = async () => ({
          routeKey: "image.mockup.visual_review",
          provider: "GOOGLE",
          modelId: "gemini-review-test",
          status: "APPROVED",
          evaluatedAt: "2026-11-20T00:00:00Z",
          endpoint:
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-review-test:generateContent",
          promptTemplate: "Review full-frame scene and sign identity.",
          outputSchema: { type: "OBJECT" },
          timeoutMs: 3_000,
          maxInputBytes: 1_000_000,
          maxOutputBytes: 10_000,
          maxOutputTokens: 1024,
          unitCostMicros: 30_000,
        });
        d.completeReviewedJob = vi.fn(async () => "SUCCEEDED" as const);
      }
      let imageCalls = 0;
      let reviewCalled = false;
      d.fetcher = vi.fn(async (_url, init) => {
        const request = JSON.parse(String(init?.body));
        if (request.generationConfig.responseMimeType === "application/json") {
          reviewCalled = true;
          return Response.json({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        verdict: "PASS",
                        confidence: 0.99,
                        checks: Object.fromEntries(
                          [
                            "artworkIdentity",
                            "frontFaceShape",
                            "oldSignRemoved",
                            "dayLightsOff",
                            "nightSignPresent",
                            "sceneConsistency",
                            "returnAppearance",
                          ].map((key) => [key, "PASS"]),
                        ),
                      }),
                    },
                  ],
                },
              },
            ],
          });
        }
        imageCalls += 1;
        const parts = request.contents[0].parts;
        const guideIndex = parts.findIndex(
          (part: { text?: string }) =>
            part.text === "PLACEMENT_REFERENCE image:",
        );
        const image =
          imageCalls === 1
            ? parts[guideIndex + 1].inlineData
            : { mimeType: "image/png", data: night.toString("base64") };
        return Response.json({
          candidates: [{ content: { parts: [{ inlineData: image }] } }],
        });
      }) as typeof fetch;

      const result = await executeMockupGenerationJob(
        "9",
        `trace-sparse-night-review-${reviewAvailable}`,
        d,
      );
      expect(imageCalls).toBe(2);
      expect(reviewCalled).toBe(reviewAvailable);
      if (reviewAvailable) {
        expect(result).toBe("SUCCEEDED");
        expect(d.completeReviewedJob).toHaveBeenCalledWith(
          expect.objectContaining({
            review: expect.objectContaining({ verdict: "PASS" }),
            night: expect.objectContaining({ hash: expect.any(String) }),
          }),
        );
        expect(completeJob).not.toHaveBeenCalled();
      } else {
        expect(result).toBe("FAILED");
        expect(completeJob).toHaveBeenCalledWith(
          expect.objectContaining({
            status: "FAILED",
            errorCode: "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
          }),
        );
      }
    },
  );

  it("keeps an unlit Halo provider result for review without fabricating a passing glow", async () => {
    const { d, claim, clean, artwork, completeJob } = await fixture();
    d.claimJob = vi.fn(async () => ({
      ...claim,
      spec: {
        ...claim.spec,
        lighting: "Halo" as const,
        led: {
          enabled: true,
          color: { source: "CUSTOM" as const, srgb: "#00AFFF" },
        },
      },
      nightPrompt: "Convert to night and illuminate the sign locally",
    }));
    const uniformNight = await sharp(clean)
      .modulate({ brightness: 0.25 })
      .composite([{ input: Buffer.from(artwork), left: 35, top: 25 }])
      .png()
      .toBuffer();
    const day = await sharp(clean)
      .composite([{ input: Buffer.from(artwork), left: 35, top: 25 }])
      .png()
      .toBuffer();
    const responses = [day, uniformNight];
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
      await executeMockupGenerationJob("9", "trace-uniform-night-light", d),
    ).toBe("MANUAL_REVIEW");
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "MANUAL_REVIEW",
        errorCode: "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED",
        night: expect.objectContaining({ mimeType: "image/png" }),
      }),
    );
    const nightOutput = vi.mocked(d.storeBlob).mock.calls.at(-1)?.[1];
    if (!nightOutput) throw new Error("NIGHT_OUTPUT_MISSING");
    const [baselinePixels, outputPixels] = await Promise.all([
      sharp(uniformNight).removeAlpha().raw().toBuffer(),
      sharp(nightOutput).removeAlpha().raw().toBuffer(),
    ]);
    // Missing model light must stay visible as a review problem. A flat mask
    // must not manufacture light and then certify its own falloff as success.
    expect(hash(outputPixels)).toBe(hash(baselinePixels));
    expect(d.fetcher).toHaveBeenCalledTimes(2);
  });

  it("retains a model-lit Halo scene for installation review without repainting it", async () => {
    const { d, claim, clean, artwork, completeJob } = await fixture();
    d.claimJob = vi.fn(async () => ({
      ...claim,
      spec: {
        ...claim.spec,
        lighting: "Halo" as const,
        led: { ...claim.spec.led, enabled: true },
      },
      nightPrompt: "Convert to night and illuminate the sign locally",
    }));
    const day = await sharp(clean)
      .composite([{ input: Buffer.from(artwork), left: 35, top: 25 }])
      .png()
      .toBuffer();
    const { data: cleanPixels, info } = await sharp(clean)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const relitPixels = Buffer.from(cleanPixels);
    for (let y = 0; y < info.height; y += 1) {
      for (let x = 0; x < info.width; x += 1) {
        const nx = x / info.width;
        const ny = y / info.height;
        const dx = nx < 0.35 ? 0.35 - nx : nx > 0.65 ? nx - 0.65 : 0;
        const dy = ny < 0.3125 ? 0.3125 - ny : ny > 0.4375 ? ny - 0.4375 : 0;
        const distance = Math.max(dx, dy);
        const brightness =
          distance <= 0.1
            ? 0.55
            : distance >= 0.16
              ? 0.25
              : 0.55 - ((distance - 0.1) / 0.06) * 0.3;
        const offset = (y * info.width + x) * info.channels;
        for (let channel = 0; channel < 3; channel += 1) {
          relitPixels[offset + channel] = Math.round(
            cleanPixels[offset + channel] * brightness,
          );
        }
      }
    }
    const night = await sharp(relitPixels, {
      raw: { width: info.width, height: info.height, channels: 3 },
    })
      .composite([{ input: Buffer.from(artwork), left: 35, top: 25 }])
      .png()
      .toBuffer();
    const responses = [day, night];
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
      await executeMockupGenerationJob("9", "trace-localized-night-light", d),
    ).toBe("MANUAL_REVIEW");
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "MANUAL_REVIEW",
        errorCode: "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED",
        night: expect.any(Object),
      }),
    );
    const stored = vi.mocked(d.storeBlob).mock.calls.at(-1)![1];
    expect(hash(await sharp(stored).removeAlpha().raw().toBuffer())).toBe(
      hash(await sharp(night).removeAlpha().raw().toBuffer()),
    );
  });

  it("rejects a hard model light cutoff that changes environment structure", async () => {
    const { d, claim, clean, artwork, completeJob } = await fixture();
    d.claimJob = vi.fn(async () => ({
      ...claim,
      spec: {
        ...claim.spec,
        lighting: "Halo" as const,
        led: { ...claim.spec.led, enabled: true },
      },
      nightPrompt: "Convert to night and illuminate the sign locally",
    }));
    const day = await sharp(clean)
      .composite([{ input: Buffer.from(artwork), left: 35, top: 25 }])
      .png()
      .toBuffer();
    const { data: cleanPixels, info } = await sharp(clean)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const abruptPixels = Buffer.from(cleanPixels);
    for (let y = 0; y < info.height; y += 1) {
      for (let x = 0; x < info.width; x += 1) {
        const nx = x / info.width;
        const ny = y / info.height;
        const dx = nx < 0.35 ? 0.35 - nx : nx > 0.65 ? nx - 0.65 : 0;
        const dy = ny < 0.3125 ? 0.3125 - ny : ny > 0.4375 ? ny - 0.4375 : 0;
        const distance = Math.max(dx, dy);
        const brightness = distance <= 0.1 ? 0.55 : 0.25;
        const offset = (y * info.width + x) * info.channels;
        for (let channel = 0; channel < 3; channel += 1) {
          abruptPixels[offset + channel] = Math.round(
            cleanPixels[offset + channel] * brightness,
          );
        }
      }
    }
    const abruptNight = await sharp(abruptPixels, {
      raw: { width: info.width, height: info.height, channels: 3 },
    })
      .composite([{ input: Buffer.from(artwork), left: 35, top: 25 }])
      .png()
      .toBuffer();
    const responses = [day, abruptNight];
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
      await executeMockupGenerationJob("9", "trace-abrupt-night-falloff", d),
    ).toBe("FAILED");
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED",
        errorCode: "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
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

  it("renders a small SVG directly into a detailed transparent model reference without scaling the placement", async () => {
    const { claim, d, fetcher } = await fixture();
    const bytes = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><rect x="1" width="14" height="16" fill="#171003" rx="2"/><path fill="#df8210" d="M3 3h8v1H3z"/></svg>',
    );
    const path = `7/project-assets/${hash(bytes)}`;
    await d.storeBlob(path, bytes);
    d.claimJob = async () => ({
      ...claim,
      artwork: { path, hash: hash(bytes), mimeType: "image/svg+xml" },
    });
    await executeMockupGenerationJob("9", "svg-detail", d);
    const parts = JSON.parse(String(fetcher.mock.calls[0]![1]?.body))
      .contents[0].parts;
    const png = (label: string) =>
      sharp(
        Buffer.from(
          parts[
            parts.findIndex(
              (p: { text?: string }) => p.text === label + " image:",
            ) + 1
          ].inlineData.data,
          "base64",
        ),
      );
    const { data, info } = await png("ARTWORK")
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(info.width).toBe(512);
    expect(data[3]).toBe(0);
    expect([
      ...data.slice((256 * 512 + 256) * 4, (256 * 512 + 256) * 4 + 4),
    ]).toEqual([23, 16, 3, 255]);
    expect(await png("PLACEMENT_REFERENCE").metadata()).toMatchObject({
      width: 100,
      height: 80,
    });
  });

  it("submits the outline guide on the actual dimensional generation request", async () => {
    const { d, fetcher } = await fixture();
    expect(
      await executeMockupGenerationJob("9", "trace-model-layout-guide", d),
    ).toBe("SUCCEEDED");
    const parts = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))
      .contents[0].parts;
    const guideIndex = parts.findIndex(
      (part: { text?: string }) => part.text === "PLACEMENT_REFERENCE image:",
    );
    const artworkIndex = parts.findIndex(
      (part: { text?: string }) => part.text === "ARTWORK image:",
    );
    const guide = await sharp(
      Buffer.from(parts[guideIndex + 1].inlineData.data, "base64"),
    )
      .extract({ left: 50, top: 30, width: 1, height: 1 })
      .removeAlpha()
      .raw()
      .toBuffer();
    const artwork = await sharp(
      Buffer.from(parts[artworkIndex + 1].inlineData.data, "base64"),
    )
      .extract({ left: 15, top: 5, width: 1, height: 1 })
      .removeAlpha()
      .raw()
      .toBuffer();
    expect([...guide]).toEqual([255, 255, 255]);
    expect([...artwork]).toEqual([204, 0, 204]);
  });

  it("gives the model a placement outline instead of a prepainted flat face", async () => {
    const { clean, artwork } = await fixture();
    const placement = {
      centerX: 0.5,
      centerY: 0.375,
      widthRatio: 0.3,
      rotationDegrees: 0,
    };
    const layout = await makePlacementReference(
      { bytes: clean, mimeType: "image/png" },
      { bytes: artwork, mimeType: "image/png" },
      placement,
      true,
    );
    const [original, guide] = await Promise.all([
      sharp(clean).removeAlpha().raw().toBuffer(),
      sharp(layout.bytes).removeAlpha().raw().toBuffer(),
    ]);
    const point = (data: Uint8Array, x: number, y: number) =>
      Array.from(data.subarray((y * 100 + x) * 3, (y * 100 + x) * 3 + 3));
    expect(point(guide, 50, 30)).toEqual(point(original, 50, 30));
    expect(point(guide, 35, 25)).not.toEqual(point(original, 35, 25));
    expect(point(guide, 10, 10)).toEqual(point(original, 10, 10));
    expect(
      guide.some(
        (_, i) =>
          i % 3 === 0 &&
          guide[i] === 204 &&
          guide[i + 1] === 0 &&
          guide[i + 2] === 204,
      ),
    ).toBe(false);
  });

  it("fits artwork inside the explicit photo-height bound without stretching its aspect ratio", async () => {
    const { clean, artwork } = await fixture();
    const reference = await makePlacementReference(
      { bytes: clean, mimeType: "image/png" },
      { bytes: artwork, mimeType: "image/png" },
      {
        centerX: 0.5,
        centerY: 0.375,
        widthRatio: 0.6,
        heightRatio: 0.125,
        rotationDegrees: 0,
      },
    );
    const { data, info } = await sharp(reference.bytes)
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const colored = [];
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        const offset = (y * info.width + x) * 3;
        if (
          data[offset] === 204 &&
          data[offset + 1] === 0 &&
          data[offset + 2] === 204
        )
          colored.push({ x, y });
      }
    }
    expect(
      Math.max(...colored.map((p) => p.x)) -
        Math.min(...colored.map((p) => p.x)) +
        1,
    ).toBe(30);
    expect(
      Math.max(...colored.map((p) => p.y)) -
        Math.min(...colored.map((p) => p.y)) +
        1,
    ).toBe(10);
    expect(Math.min(...colored.map((p) => p.x))).toBe(35);
    expect(Math.min(...colored.map((p) => p.y))).toBe(25);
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
        errorCode: "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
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

describe("night light falloff on uneven surfaces", () => {
  it.each(["gradual", "wrong-color", "abrupt", "far-brighter"])(
    "checks recovered light rather than raw pixel deltas: %s",
    async (kind) => {
      const width = 640,
        height = 400;
      const before = Buffer.alloc(width * height * 3),
        after = Buffer.alloc(width * height * 3);
      const placement = {
        left: 195,
        top: 125,
        width: 250,
        height: 50,
        bytes: new Uint8Array(
          await sharp({
            create: {
              width: 250,
              height: 50,
              channels: 4,
              background: "#ffffff",
            },
          })
            .png()
            .toBuffer(),
        ),
      };
      const color = kind === "wrong-color" ? [62, 193, 62] : [193, 62, 62];
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const distance = Math.hypot(
            Math.max(195 - x, 0, x - 444),
            Math.max(125 - y, 0, y - 174),
          );
          const ambient = distance < 18 ? 190 : 60;
          const strength =
            kind === "abrupt"
              ? distance < 35
                ? 0.8
                : 0
              : kind === "far-brighter"
                ? Math.min(0.9, distance / 75)
                : 0.9 * Math.exp(-distance / 38);
          for (let channel = 0; channel < 3; channel++) {
            const offset = (y * width + x) * 3 + channel;
            before[offset] = ambient;
            after[offset] = Math.round(
              ambient + ((255 - ambient) * strength * color[channel]!) / 193,
            );
          }
        }
      const [original, generated] = await Promise.all([
        sharp(before, { raw: { width, height, channels: 3 } })
          .png()
          .toBuffer(),
        sharp(after, { raw: { width, height, channels: 3 } })
          .png()
          .toBuffer(),
      ]);
      expect(
        await hasLocalizedNightSignLight(original, generated, placement, {
          source: "CUSTOM",
          srgb: "#C13E3E",
        }),
      ).toBe(kind === "gradual");
    },
  );
});

describe("scene exposure from trusted labels", () => {
  it("measures daylight in the gap between separate card bounds using the existing four arguments", async () => {
    const width = 384;
    const clean = await sharp({
      create: { width, height: width, channels: 3, background: "#282828" },
    })
      .png()
      .toBuffer();
    const day = await sharp({
      create: { width, height: width, channels: 3, background: "#5a5a5a" },
    })
      .composite([
        {
          input: Buffer.from(
            '<svg width="384" height="384"><rect x="48" y="67" width="288" height="231" fill="#b4b4b4"/></svg>',
          ),
        },
      ])
      .png()
      .toBuffer();
    const bounds = [
      { left: 0.1, top: 0.1, right: 0.9, bottom: 0.15 },
      { left: 0.1, top: 0.85, right: 0.9, bottom: 0.9 },
    ] as const;

    expect(await hasDaylightEnvironment(clean, day, bounds, "NIGHT")).toBe(
      true,
    );
    expect(await hasDaylightEnvironment(clean, clean, bounds, "NIGHT")).toBe(
      false,
    );
    expect(
      await hasDaylightEnvironment(
        clean,
        day,
        { left: 0.1, top: 0.1, right: 0.9, bottom: 0.9 },
        "NIGHT",
      ),
    ).toBe(false);
  });

  it("preserves a dark material in a labelled DAY facade instead of requiring night conversion", async () => {
    const image = await sharp({
      create: { width: 100, height: 80, channels: 3, background: "#383838" },
    })
      .png()
      .toBuffer();
    const bounds = { left: 0.35, top: 0.3, right: 0.65, bottom: 0.45 };
    expect(await hasDaylightEnvironment(image, image, bounds, "DAY")).toBe(
      true,
    );
    expect(await hasDaylightEnvironment(image, image, bounds, "NIGHT")).toBe(
      false,
    );
    const crushed = await sharp(image).linear(0.25).png().toBuffer();
    expect(await hasDaylightEnvironment(image, crushed, bounds, "DAY")).toBe(
      false,
    );
  });
});

describe("bounded regeneration after image QA rejection", () => {
  const retryFixture = async () => {
    const f = await fixture();
    f.d.claimJob = vi.fn(async () => ({
      ...f.claim,
      profile: {
        ...f.claim.profile,
        unitCostMicros: 50_000,
        fallbackMaxUnitCostMicros: 220_000,
      },
    }));
    return f;
  };
  const wrongAspect = async () =>
    new Uint8Array(
      await sharp({
        create: { width: 100, height: 100, channels: 3, background: "#ffffff" },
      })
        .png()
        .toBuffer(),
    );

  it("regenerates a rejected DAY from identical frozen inputs and accounts for both calls", async () => {
    const { d, fetcher, completeJob } = await retryFixture();
    const invalid = await wrongAspect();
    fetcher.mockImplementationOnce(async () => imageResponse(invalid));
    expect(await executeMockupGenerationJob("9", "trace-retry-day", d)).toBe(
      "SUCCEEDED",
    );
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(d.claimJob).toHaveBeenCalledOnce();
    expect(d.storeBlob).toHaveBeenCalledOnce();
    expect(completeJob).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[1][1]?.body).toBe(fetcher.mock.calls[0][1]?.body);
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "SUCCEEDED",
        errorCode: null,
        day: expect.objectContaining({
          usage: { promptTokenCount: 240, totalTokenCount: 280 },
          providerAttempts: expect.arrayContaining([
            expect.objectContaining({ mode: "DAY", status: "SUCCEEDED" }),
          ]),
        }),
      }),
    );
  });

  it("stops after one additional quality attempt and publishes no rejected image", async () => {
    const { d, fetcher, completeJob } = await retryFixture();
    const invalid = await wrongAspect();
    fetcher.mockImplementation(async () => imageResponse(invalid));
    expect(
      await executeMockupGenerationJob("9", "trace-retry-exhausted", d),
    ).toBe("FAILED");
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(d.storeBlob).not.toHaveBeenCalled();
    expect(completeJob).toHaveBeenCalledOnce();
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED",
        errorCode: "MOCKUP_OUTPUT_ASPECT_INVALID",
        day: null,
        night: null,
      }),
    );
  });

  it("regenerates NIGHT without repeating the accepted DAY", async () => {
    const { d, fetcher, completeJob, rendered, clean, artwork } =
      await retryFixture();
    const ready = await d.claimJob("9");
    d.claimJob = vi.fn(async () => ({
      ...ready!,
      nightPrompt: "Build night sign",
    }));
    const night = await sharp(clean)
      .modulate({ brightness: 0.25 })
      .composite([{ input: Buffer.from(artwork), left: 35, top: 25 }])
      .png()
      .toBuffer();
    const invalid = await wrongAspect();
    fetcher
      .mockImplementationOnce(async () => imageResponse(rendered))
      .mockImplementationOnce(async () => imageResponse(invalid))
      .mockImplementationOnce(async () => imageResponse(night));
    expect(await executeMockupGenerationJob("9", "trace-retry-night", d)).toBe(
      "SUCCEEDED",
    );
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(fetcher.mock.calls[2][1]?.body).toBe(fetcher.mock.calls[1][1]?.body);
    expect(d.storeBlob).toHaveBeenCalledTimes(2);
    expect(completeJob).toHaveBeenCalledOnce();
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        day: expect.objectContaining({
          usage: { promptTokenCount: 120, totalTokenCount: 140 },
        }),
        night: expect.objectContaining({
          usage: { promptTokenCount: 240, totalTokenCount: 280 },
        }),
      }),
    );
  });

  it("shares one extra attempt across DAY and NIGHT", async () => {
    const { d, fetcher, completeJob, rendered } = await retryFixture();
    const ready = await d.claimJob("9");
    d.claimJob = vi.fn(async () => ({
      ...ready!,
      nightPrompt: "Build night sign",
    }));
    const invalid = await wrongAspect();
    fetcher
      .mockImplementationOnce(async () => imageResponse(invalid))
      .mockImplementationOnce(async () => imageResponse(rendered))
      .mockImplementation(async () => imageResponse(invalid));
    expect(await executeMockupGenerationJob("9", "trace-retry-shared", d)).toBe(
      "FAILED",
    );
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(d.storeBlob).toHaveBeenCalledOnce();
    expect(completeJob).toHaveBeenCalledOnce();
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED",
        day: expect.any(Object),
        night: null,
      }),
    );
  });

  it("uses accumulated provider cost to refuse an over-budget regeneration", async () => {
    const { d, fetcher } = await retryFixture();
    const ready = await d.claimJob("9");
    d.claimJob = vi.fn(async () => ({
      ...ready!,
      profile: { ...ready!.profile, fallbackMaxUnitCostMicros: 75_000 },
    }));
    const invalid = await wrongAspect();
    fetcher.mockImplementation(async () => imageResponse(invalid));
    expect(await executeMockupGenerationJob("9", "trace-retry-cost", d)).toBe(
      "FAILED",
    );
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("regenerates a proven Face mismatch but does not auto-pass unknown colors", async () => {
    const { d, fetcher, completeJob } = await retryFixture();
    const ready = await d.claimJob("9");
    d.claimJob = vi.fn(async () => ({
      ...ready!,
      spec: {
        ...ready!.spec,
        face: {
          enabled: true,
          color: { source: "CUSTOM" as const, srgb: "#CC00CC" },
        },
      },
    }));
    const check = vi
      .spyOn(generatedColorQa, "verifyGeneratedFaceColor")
      .mockResolvedValueOnce({
        status: "FAIL",
        reason: "FACE_COLOR_MISMATCH",
        sampledPixels: 40,
        matchingFraction: 0,
      })
      .mockResolvedValue({
        status: "INDETERMINATE",
        reason: "FACE_COLOR_UNDETERMINED",
        sampledPixels: 40,
        matchingFraction: null,
      });
    try {
      expect(await executeMockupGenerationJob("9", "trace-retry-face", d)).toBe(
        "MANUAL_REVIEW",
      );
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(completeJob).toHaveBeenCalledOnce();
      expect(completeJob).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "MANUAL_REVIEW",
          errorCode: "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED",
        }),
      );
    } finally {
      check.mockRestore();
    }
  });

  it.each([false, true])(
    "recovers the NIGHT-source DAY stage with approved background=%s while retaining review",
    async (approved) => {
      const { d, fetcher, completeJob, clean, artwork } = await retryFixture();
      const ready = await d.claimJob("9");
      const dark = await sharp(clean).linear(0.2).png().toBuffer();
      const darkPath = `7/project-assets/${hash(dark)}`;
      d.resolvePhotoScene = async () => "NIGHT";
      d.claimJob = vi.fn(async () => ({
        ...ready!,
        cleanPlate: { path: darkPath, hash: hash(dark), mimeType: "image/png" },
        ...(approved
          ? {
              approvedDayScene: {
                path: `7/project-assets/${hash(clean)}`,
                hash: hash(clean),
                mimeType: "image/png" as const,
                widthPixels: 100,
                heightPixels: 80,
                sourceHash: hash(dark),
              },
            }
          : {}),
        dayPrompt: buildMockupPrompt(ready!.spec, ready!.placement, "DAY").text,
      }));
      d.loadBlob = vi.fn(async (path) =>
        path === darkPath
          ? dark
          : path === `7/project-assets/${hash(clean)}`
            ? clean
            : artwork,
      );
      const invalid = await wrongAspect();
      fetcher.mockImplementationOnce(async () => imageResponse(invalid));
      fetcher.mockImplementation(async (_url, init) => {
        const payload = JSON.parse(String(init?.body));
        const parts = payload.contents[0].parts;
        const index = parts.findIndex(
          (part: { text?: string }) =>
            part.text === "PLACEMENT_REFERENCE image:",
        );
        const bytes =
          index < 0
            ? clean
            : Buffer.from(parts[index + 1].inlineData.data, "base64");
        return imageResponse(bytes);
      });
      expect(
        await executeMockupGenerationJob("9", "trace-retry-night-source", d),
      ).toBe("MANUAL_REVIEW");
      expect(fetcher).toHaveBeenCalledTimes(approved ? 2 : 3);
      expect(completeJob).toHaveBeenCalledOnce();
      expect(completeJob).toHaveBeenCalledWith(
        expect.objectContaining({
          status: "MANUAL_REVIEW",
          errorCode: "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED",
          day: expect.objectContaining({
            usage: {
              promptTokenCount: 120 * (approved ? 2 : 3),
              totalTokenCount: 140 * (approved ? 2 : 3),
            },
          }),
        }),
      );
    },
  );

  it.each([401, 402, 429, 500])(
    "does not regenerate a provider HTTP %s failure",
    async (status) => {
      const { d, fetcher } = await retryFixture();
      fetcher.mockImplementation(async () => new Response(null, { status }));
      await executeMockupGenerationJob("9", "trace-no-retry-http", d);
      expect(fetcher).toHaveBeenCalledOnce();
      expect(d.storeBlob).not.toHaveBeenCalled();
    },
  );

  it("does not make another paid request after an uncertain storage write", async () => {
    const { d, fetcher, completeJob } = await retryFixture();
    d.storeBlob = vi.fn(async () => {
      throw new Error("MOCKUP_ASSET_WRITE_FAILED");
    });
    expect(
      await executeMockupGenerationJob("9", "trace-no-retry-storage", d),
    ).toBe("FAILED");
    expect(fetcher).toHaveBeenCalledOnce();
    expect(completeJob).toHaveBeenCalledOnce();
  });

  it("does not regenerate after a completion response is lost", async () => {
    const { d, fetcher, completeJob } = await retryFixture();
    completeJob.mockRejectedValue(new Error("MOCKUP_COMPLETE_FAILED"));
    await executeMockupGenerationJob("9", "trace-no-retry-complete", d);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("retains the original QA failure when the worker has no time for regeneration", async () => {
    const { d, fetcher, completeJob } = await retryFixture();
    const invalid = await wrongAspect();
    let now = Date.now();
    const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
    try {
      fetcher.mockImplementation(async () => {
        now += 260_000;
        return imageResponse(invalid);
      });
      expect(
        await executeMockupGenerationJob("9", "trace-retry-time-budget", d),
      ).toBe("FAILED");
      expect(fetcher).toHaveBeenCalledOnce();
      expect(completeJob).toHaveBeenCalledWith(
        expect.objectContaining({ errorCode: "MOCKUP_OUTPUT_ASPECT_INVALID" }),
      );
    } finally {
      clock.mockRestore();
    }
  });
});

it("does not call an image model or reviewer when a cancelled job is finalized during prepare", async () => {
  const { d, fetcher, completeJob } = await fixture();
  d.prepareAttempt = vi.fn(async () => ({
    state: "TERMINAL" as const,
    status: "MANUAL_REVIEW" as const,
  }));
  d.completeAttempt = vi.fn();
  d.loadReviewProfile = vi.fn();
  expect(
    await executeMockupGenerationJob("9", "cancel-before-next-round", d),
  ).toBe("MANUAL_REVIEW");
  expect(d.prepareAttempt).toHaveBeenCalledOnce();
  expect(fetcher).not.toHaveBeenCalled();
  expect(d.loadReviewProfile).not.toHaveBeenCalled();
  expect(d.completeAttempt).not.toHaveBeenCalled();
  expect(completeJob).not.toHaveBeenCalled();
});

it.each([255, 1, 0])(
  "uses only source alpha for QA even with matching opaque corners (alpha %i)",
  async (alpha) => {
    const pixels = Buffer.alloc(20 * 20 * 4, 255);
    for (let y = 5; y < 15; y++)
      for (let x = 5; x < 15; x++)
        pixels.writeUInt32BE(0x111111ff, (y * 20 + x) * 4);
    pixels[(10 * 20 + 10) * 4 + 3] = alpha;
    const bytes = await sharp(pixels, {
      raw: { width: 20, height: 20, channels: 4 },
    })
      .png()
      .toBuffer();
    const field = await placementDistanceField(
      { bytes, left: 0, top: 0, width: 20, height: 20 },
      256,
      256,
    );
    expect(field?.mask[0]).toBe(1);
    expect(field?.mask[10 * 256 + 10]).toBe(alpha > 0 ? 1 : 0);
    expect(field?.mask.reduce((sum, v) => sum + v, 0)).toBe(
      alpha > 0 ? 400 : 399,
    );
  },
);

it.each([true, false])(
  "archives exact fractional dimensions without rounding to raster pixels (alpha channel %s)",
  async (hasAlpha) => {
    const { d, claim, artwork } = await fixture();
    const source = hasAlpha
      ? artwork
      : await sharp(artwork).removeAlpha().png().toBuffer();
    const path = `7/project-assets/${hash(source)}`;
    const read = d.loadBlob;
    d.loadBlob = async (key) => (key === path ? source : read(key));
    d.claimJob = async () => ({
      ...claim,
      artwork: { ...claim.artwork, path, hash: hash(source) },
      placement: { ...claim.placement, widthRatio: 0.304 },
      confirmedScale: {
        widthPpi: 5,
        heightPpi: 10,
        accuracy: "FIELD_CALIBRATED",
      },
    });
    await executeMockupGenerationJob("9", "fractional-artwork", d);
    const saved = vi.mocked(d.completeJob).mock.lastCall?.[0].day
      ?.cardLayers?.[0]?.confirmedDimensions;
    expect(saved?.widthInches).toBeCloseTo(30.4 / 5, 8);
    expect(saved?.heightInches).toBeCloseTo(30.4 / 30, 8);
    expect(saved?.visiblePlacement?.widthRatio).toBeCloseTo(0.304, 8);
  },
);

it.each([false, true])("uses both flat dimensions for the actual model artwork and measured face (compound %s)", async compound => {
  const { d, claim, artwork, fetcher } = await fixture();
  const placement = { ...claim.placement, heightRatio: 0.25 };
  const spec = {
    ...claim.spec, signType: "Banner (Beta)" as const,
    return: { ...claim.spec.return, enabled: false },
  };
  const prepared = compound ? await prepareMockupTextComposition({
    photoWidth: 100, photoHeight: 80, textLines: [],
    artworkElements: [{
      artworkVersionId: "43", sourceHash: hash(artwork), bytes: artwork,
      mimeType: "image/png", spec, placement,
    }],
  }) : null;
  const source = prepared ? Buffer.from(prepared.svg) : artwork;
  const path = `7/project-assets/${hash(source)}`;
  const read = d.loadBlob;
  d.loadBlob = async key => key === path ? source : read(key);
  d.claimJob = async () => ({
    ...claim,
    artwork: { path, hash: hash(source), mimeType: prepared ? "image/svg+xml" : "image/png" },
    placement, spec: prepared?.spec ?? spec,
    confirmedScale: { widthPpi: 5, heightPpi: 2, accuracy: "FIELD_CALIBRATED" },
  });
  await executeMockupGenerationJob("9", "flat-sizing", d);
  const result = vi.mocked(d.completeJob).mock.lastCall?.[0];
  expect(result?.day?.cardLayers?.[0]?.confirmedDimensions, result?.errorCode ?? "").toMatchObject({
    widthInches: 6, heightInches: 10, visiblePlacement: placement,
  });
  const parts = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)).contents[0].parts;
  const index = parts.findIndex((part: {text?: string}) => part.text === "ARTWORK image:");
  const { data, info } = await sharp(Buffer.from(parts[index+1].inlineData.data, "base64"))
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(info).toMatchObject({ width: 30, height: 20 });
  // The original 30×10 image must reach both edges without letterboxing.
  expect(data[3]).toBe(255);
  expect(data[data.length-1]).toBe(255);
});
