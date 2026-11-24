import { createHash } from "node:crypto";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { buildMockupPrompt } from "@signflow/vertical-signage";
vi.mock("server-only", () => ({}));
import {
  executeMockupGenerationJob,
  hasLocalizedNightSignLight,
  addNightSignGlow,
  applyNightExposure,
  hasDaylightEnvironment,
  makePlacementReference,
  type MockupGenerationClaim,
  type MockupGenerationWorkerDependencies,
} from "./mockup-generation-worker";
import {
  prepareNightSourceSignRegion,
  promptForLocalComposition,
} from "./mockup-night-sign-region";
import * as generatedColorQa from "./mockup-generated-color-qa";
import { prepareMockupTextComposition } from "./mockup-text-prepare";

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
  parentMode: "tracked" | "legacy" | "legacy with unrelated pixel changes",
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
    const guideIndex = parts.findIndex(
      (part: { text?: string }) => part.text === "PLACEMENT_REFERENCE image:",
    );
    expect(guideIndex).toBeGreaterThan(-1);
    const guide = parts[guideIndex + 1].inlineData;
    expect(
      (await sharp(Buffer.from(guide.data, "base64")).metadata()).width,
    ).toBeLessThan(100);
    return Response.json({
      candidates: [{ content: { parts: [{ inlineData: guide }] } }],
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
    expect(completed?.errorCode).toBeNull();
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
    cardUpdate: { kind: "artwork", id: "10", expectedCurrentJobId: null },
    cardBase: null,
  });
  if (parentMode !== "tracked") {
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
      expect(current.cardLayers![0]!.underlayHash).toMatch(/^[a-f0-9]{64}$/);
      async function crop(bytes: Uint8Array) {
        return sharp(bytes).extract(oldRegion).removeAlpha().raw().toBuffer();
      }
      const base =
        mode === "day"
          ? clean
          : (
              await applyNightExposure({
                bytes: clean,
                mimeType: "image/png",
              })
            ).bytes;
      expect(await crop(files.get(current.path)!)).toEqual(await crop(base));
      expect(await crop(files.get(first[mode]!.path)!)).not.toEqual(
        await crop(base),
      );
    }
    return;
  }

  // This fixture tests publication and pixel conservation. Dedicated color QA
  // tests cover acceptance of real pixels; miniature font pixels are ambiguous.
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
      const base =
        mode === "day"
          ? clean
          : (
              await applyNightExposure({
                bytes: clean,
                mimeType: "image/png",
              })
            ).bytes;
      const cleanPixels = await sharp(base).removeAlpha().raw().toBuffer();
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

describe("text composition generation", () => {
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
    expect(d.storeBlob).toHaveBeenCalledOnce();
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
    const stored = await sharp(vi.mocked(d.storeBlob).mock.calls[0]![1])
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

  it("keeps a DAY upload's night background fixed and crops the paired DAY geometry", async () => {
    const { claim, d, clean, artwork, completeJob } = await fixture();
    const daytime = new Uint8Array(
      await sharp(clean).modulate({ brightness: 0.65 }).png().toBuffer(),
    );
    const spec = {
      ...claim.spec,
      lighting: "Halo" as const,
      led: { enabled: true, color: { source: "ARTWORK" as const } },
    };
    d.resolvePhotoScene = vi.fn(async () => "DAY" as const);
    d.loadBlob = vi.fn(async (path) =>
      path !== claim.artwork.path ? daytime : artwork,
    );
    d.claimJob = vi.fn(async () => ({
      ...claim,
      spec,
      cleanPlate: {
        ...claim.cleanPlate,
        path: `7/project-assets/${hash(daytime)}`,
        hash: hash(daytime),
      },
      dayPrompt: buildMockupPrompt(spec, claim.placement, "DAY").text,
      nightPrompt: buildMockupPrompt(spec, claim.placement, "NIGHT").text,
    }));
    let calls = 0;
    d.fetcher = vi.fn(async (_url, init) => {
      const parts = JSON.parse(String(init?.body)).contents[0].parts;
      const getImage = (label: string) => {
        const index = parts.findIndex(
          (part: { text?: string }) => part.text === `${label} image:`,
        );
        return Buffer.from(parts[index + 1].inlineData.data, "base64");
      };
      const base = getImage("CLEAN_PLATE");
      const size = await sharp(base).metadata();
      expect(size.width!).toBeLessThan(100);
      if (calls === 1) {
        expect(parts[0].text).toContain("SOURCE_SCENE_LABEL: DAY");
        expect(parts[0].text).toContain(
          "already darkened NIGHT environment crop",
        );
        expect(parts[0].text).not.toContain(
          "CLEAN_PLATE is the original NIGHT crop",
        );
        const geometry = getImage("CURRENT_RENDER");
        expect((await sharp(geometry).metadata()).width).toBe(size.width);
        const savedDay = vi.mocked(d.storeBlob).mock.calls[0]![1];
        const reference = await prepareNightSourceSignRegion({
          sourceWidth: 100,
          sourceHeight: 80,
          bounds: { left: 0.35, top: 0.3125, right: 0.65, bottom: 0.4375 },
          nightBase: daytime,
          dayScene: savedDay,
          nightPlacementReference: daytime,
          dayPlacementReference: daytime,
        });
        expect(await sharp(geometry).removeAlpha().raw().toBuffer()).toEqual(
          await sharp(reference.dayScene.bytes).removeAlpha().raw().toBuffer(),
        );
        expect(
          (await sharp(geometry).stats()).channels[0]!.mean,
        ).toBeGreaterThan((await sharp(base).stats()).channels[0]!.mean);
      }
      // Simulate model drift at the crop edge; bounded merging must discard it.
      const { data, info } = await sharp(base)
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      data.set([255, 0, 0], 0);
      // A distinct sign patch makes the actual replacement observable.
      for (
        let y = Math.floor(info.height * 0.4);
        y < Math.ceil(info.height * 0.6);
        y++
      )
        for (
          let x = Math.floor(info.width * 0.4);
          x < Math.ceil(info.width * 0.6);
          x++
        )
          data.set([100, 0, 100], (y * info.width + x) * 3);
      const output = await sharp(data, {
        raw: { width: info.width, height: info.height, channels: 3 },
      })
        .png()
        .toBuffer();
      calls++;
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
    expect(
      await executeMockupGenerationJob("9", "trace-day-night-local", d),
    ).toBe("MANUAL_REVIEW");
    expect(calls).toBe(2);
    const night = vi.mocked(d.storeBlob).mock.calls[1]![1];
    const graded = await applyNightExposure({
      bytes: daytime,
      mimeType: "image/png",
    });
    const [actual, expected] = await Promise.all([
      sharp(night).removeAlpha().raw().toBuffer(),
      sharp(graded.bytes).removeAlpha().raw().toBuffer(),
    ]);
    // Far from the sign: exact graded pixels, including no second darkening.
    expect(actual.subarray(0, 300)).toEqual(expected.subarray(0, 300));
    expect(completeJob).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "MANUAL_REVIEW",
        day: expect.any(Object),
        night: expect.any(Object),
      }),
    );
  });

  it.each([
    [180_000, 120_000],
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
        expect(timer.mock.calls.map(([, delay]) => delay)).toContain(
          expectedLimit,
        );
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
    expect(prompts[0]).toContain("CURRENT_RENDER IS NOT SUPPLIED");
    expect(prompts[0]).not.toContain("NIGHT PAIRED INPUT — HARD REQUIREMENT");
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
        expect(nightParts[0]!.text).toContain(
          "CURRENT_RENDER is the paired generated DAY sign crop",
        );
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
        expect(hash(nightRaw)).toBe(hash(dayRaw));
      } else {
        expect(dayParts[0]!.text).toContain(
          "CURRENT_RENDER is the NIGHT sign crop generated earlier in this same job",
        );
        expect(
          dayParts.findIndex((part) => part.text === "CURRENT_RENDER image:"),
        ).toBeGreaterThan(0);
        expect(nightParts[0]!.text).toContain("CURRENT_RENDER IS NOT SUPPLIED");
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

  it("references the saved DAY crop rather than discarded provider pixels when generating NIGHT", async () => {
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
    const { region } = await prepareNightSourceSignRegion({
      sourceWidth: 100,
      sourceHeight: 80,
      bounds: { left: 0.35, top: 0.3125, right: 0.65, bottom: 0.4375 },
      nightBase: dark,
      dayScene: clean,
      nightPlacementReference: dark,
      dayPlacementReference: clean,
    });
    const savedCrop = await sharp(stored.get(savedDayPath!)!)
      .extract(region)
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
    expect(hash(savedCrop)).not.toBe(hash(discardedPixels));
    expect(hash(referencePixels)).toBe(hash(savedCrop));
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
        sharp(
          (await applyNightExposure({ bytes: dark, mimeType: "image/png" }))
            .bytes,
        )
          .removeAlpha()
          .raw()
          .toBuffer(),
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
          errorCode: "MOCKUP_PROVIDER_REQUEST_FAILED",
        }),
      );
    } finally {
      warning.mockRestore();
    }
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
      sharp(
        (
          await applyNightExposure({
            bytes: uniformNight,
            mimeType: "image/png",
          })
        ).bytes,
      )
        .removeAlpha()
        .raw()
        .toBuffer(),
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
      hash(
        await sharp(
          (await applyNightExposure({ bytes: night, mimeType: "image/png" }))
            .bytes,
        )
          .removeAlpha()
          .raw()
          .toBuffer(),
      ),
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

describe("lighting construction in deterministic glow", () => {
  it.each(["Halo", "Front-lit", "Combination"] as const)(
    "respects the %s emitting surfaces and preserves Halo contact",
    async (lighting) => {
      const { claim } = await fixture();
      const artwork = await sharp({
        create: { width: 200, height: 60, channels: 4, background: "#52D72D" },
      })
        .png()
        .toBuffer();
      const source = await sharp({
        create: { width: 640, height: 400, channels: 3, background: "#202830" },
      })
        .composite([{ input: artwork, left: 220, top: 120 }])
        .png()
        .toBuffer();
      const output = await addNightSignGlow({
        image: { bytes: source, mimeType: "image/png" },
        artwork: { bytes: artwork, mimeType: "image/png" },
        placedArtwork: {
          bytes: artwork,
          left: 220,
          top: 120,
          width: 200,
          height: 60,
        },
        spec: {
          ...claim.spec,
          lighting,
          led: { enabled: true, color: { source: "CUSTOM", srgb: "#C13E3E" } },
        },
      });
      const original = await sharp(source).removeAlpha().raw().toBuffer(),
        generated = await sharp(output.bytes).removeAlpha().raw().toBuffer();
      const pixel = (data: Uint8Array, x: number, y: number) =>
        Array.from(data.subarray((y * 640 + x) * 3, (y * 640 + x) * 3 + 3));
      if (lighting === "Halo") {
        expect(pixel(generated, 320, 150)).toEqual(pixel(original, 320, 150));
        expect(pixel(generated, 218, 150)).toEqual(pixel(original, 218, 150));
        expect(hash(generated)).toBe(hash(original));
        expect(output.bytes).toBe(source);
      } else
        expect(pixel(generated, 320, 150)).not.toEqual(
          pixel(original, 320, 150),
        );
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
  it("darkens ambient materials while retaining brighter practical lights and RGB hue", async () => {
    const pixels = Buffer.from([90, 90, 90, 240, 240, 240, 60, 180, 30]);
    const image = {
      bytes: await sharp(pixels, { raw: { width: 3, height: 1, channels: 3 } })
        .png()
        .toBuffer(),
      mimeType: "image/png" as const,
    };
    const output = await applyNightExposure(image);
    const result = await sharp(output.bytes).removeAlpha().raw().toBuffer();
    expect(result[0]).toBe(54);
    expect(result[3]).toBeGreaterThan(220);
    expect(result[7]!).toBeGreaterThan(result[6]!);
    expect(result[6]!).toBeGreaterThan(result[8]!);
    expect((await sharp(output.bytes).metadata()).width).toBe(3);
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
