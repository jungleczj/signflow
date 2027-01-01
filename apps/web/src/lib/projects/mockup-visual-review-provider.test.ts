import { createHash } from "node:crypto";
import sharp from "sharp";
import {
  cabinetSpec,
  DEFAULT_CABINET,
} from "@signflow/vertical-signage/mockup-cabinet";
import { describe, expect, it, vi } from "vitest";
import { shouldReplaceRefinement } from "./mockup-refinement-selection";

vi.mock("server-only", () => ({}));

import {
  readMockupReviewNotes,
  mockupReviewTransportCategory,
  reviewMockupCandidate,
  type MockupVisualReviewInput,
  type MockupVisualReviewProfile,
} from "./mockup-visual-review-provider";

const hash = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");

const schema = {
  type: "OBJECT",
  properties: {
    verdict: { type: "STRING", enum: ["PASS", "REJECT", "UNCERTAIN"] },
    confidence: { type: "NUMBER" },
    checks: { type: "OBJECT" },
  },
  required: ["verdict", "confidence", "checks"],
};

const profile: MockupVisualReviewProfile = {
  routeKey: "image.mockup.visual_review",
  provider: "GOOGLE",
  modelId: "gemini-review-test",
  status: "APPROVED",
  evaluatedAt: "2026-11-20T00:00:00Z",
  endpoint:
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-review-test:generateContent",
  promptTemplate:
    "Inspect these frozen source and generated sign images. Return the requested checks.",
  outputSchema: schema,
  timeoutMs: 1000,
  maxInputBytes: 1_000_000,
  maxOutputBytes: 10_000,
  maxOutputTokens: 1024,
  unitCostMicros: 30_000,
};

const passingChecks = {
  artworkIdentity: "PASS",
  frontFaceShape: "PASS",
  oldSignRemoved: "PASS",
  dayLightsOff: "PASS",
  nightSignPresent: "PASS",
  sceneConsistency: "PASS",
  returnAppearance: "PASS",
};

const refinement = {
  promptTemplate:
    "Compare the full current frames with the new sign candidates.",
  outputSchema: {
    ...schema,
    properties: {
      ...schema.properties,
      currentReview: schema,
      comparison: {
        type: "OBJECT",
        properties: {
          verdict: {
            type: "STRING",
            enum: ["BETTER", "SAME", "WORSE", "UNCERTAIN"],
          },
          confidence: { type: "NUMBER" },
        },
        required: ["verdict", "confidence"],
      },
    },
    required: [...schema.required, "currentReview", "comparison"],
  },
};

const compared = {
  verdict: "PASS",
  confidence: 0.96,
  checks: passingChecks,
  currentReview: {
    verdict: "REJECT",
    confidence: 0.99,
    checks: { ...passingChecks, nightSignPresent: "FAIL" },
  },
  comparison: { verdict: "BETTER", confidence: 0.89 },
};

async function fixture() {
  const cleanPlate = new Uint8Array(
    await sharp({
      create: { width: 64, height: 48, channels: 3, background: "#dadada" },
    })
      .png()
      .toBuffer(),
  );
  const artwork = new Uint8Array(
    await sharp({
      create: { width: 16, height: 8, channels: 3, background: "#d12a2a" },
    })
      .png()
      .toBuffer(),
  );
  const day = new Uint8Array(
    await sharp({
      create: { width: 64, height: 48, channels: 3, background: "#f4f4f4" },
    })
      .png()
      .toBuffer(),
  );
  const night = new Uint8Array(
    await sharp({
      create: { width: 64, height: 48, channels: 3, background: "#555555" },
    })
      .png()
      .toBuffer(),
  );
  const input: MockupVisualReviewInput = {
    profile,
    apiKey: "unit-test-key",
    cleanPlate,
    artwork,
    day,
    night,
    hashes: {
      cleanPlate: hash(cleanPlate),
      artwork: hash(artwork),
      day: hash(day),
      night: hash(night),
    },
    spec: {
      signType: "Channel Letters",
      fabrication: "Channel Letters",
      material: "Acrylic",
      mounting: "Flush Mount",
      lighting: "Halo",
      face: { enabled: true, color: { source: "CUSTOM", srgb: "#a12bb1" } },
      return: { enabled: true, color: { source: "CUSTOM", srgb: "#eeeeee" } },
      led: { enabled: true, color: { source: "CUSTOM", srgb: "#da2b2b" } },
      backer: { enabled: false },
    },
    placement: {
      centerX: 0.5,
      centerY: 0.5,
      widthRatio: 0.25,
      rotationDegrees: 0,
    },
  };
  return input;
}

function response(
  answer: Record<string, unknown> = {
    verdict: "PASS",
    confidence: 0.99,
    checks: passingChecks,
  },
) {
  return Response.json({
    candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }],
    usageMetadata: {
      promptTokenCount: 100,
      candidatesTokenCount: 20,
      totalTokenCount: 120,
      ignoredString: "do not retain",
    },
  });
}

it.each(["new", "replacement"])(
  "checks the original hash and reviews a fitted cabinet face with internal light (%s)",
  async (mode) => {
    const input = await fixture();
    const replacing = mode === "replacement";
    const spec = cabinetSpec(
      replacing
        ? { ...DEFAULT_CABINET, mode: "face-replacement", faceColor: "#7ABBC0" }
        : { ...DEFAULT_CABINET, mount: "raceway" },
    );
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    const request = { ...input, spec, fetcher: fetcher as typeof fetch };
    await expect(
      reviewMockupCandidate({
        ...request,
        artwork: input.cleanPlate,
      }),
    ).rejects.toThrow("MOCKUP_REVIEW_INPUT_INVALID");
    expect(fetcher).not.toHaveBeenCalled();
    await reviewMockupCandidate(request);
    const parts = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))
      .contents[0].parts;
    expect(parts[0].text).toContain(
      replacing ? '"mode":"face-replacement"' : '"mount":"raceway"',
    );
    if (replacing)
      expect(parts[0].text).toContain("preserve the existing housing");
    expect(parts[0].text).toContain("internal illumination");
    expect(parts[0].text).toContain("isolated bright lettering");
    expect(parts[0].text).toContain("detached shadow");
    expect(parts[0].text).toContain("changed width, height or center");
    expect(parts[0].text).toContain("weakly lit");
    expect(parts[0].text).toContain(
      "Compare DAY_CANDIDATE and NIGHT_CANDIDATE at full photograph scale",
    );
    expect(parts[0].text).toContain("entire clear opening");
    expect(parts[0].text).toContain("clearly brighter than the nearby unlit wall");
    expect(parts[0].text).toContain("DAY face copied onto a darker scene");
    expect(parts[0].text).toContain("bright perimeter ring");
    expect(parts[0].text).toContain("Exclude opaque ink and trim");
    expect(parts[0].text).toContain("A wall halo is never required");
    expect(parts[0].text).toContain("nightSignPresent UNCERTAIN");
    if (replacing)
      expect(parts[0].text).toContain(
        "only the visible opening for replacements",
      );
    const i = parts.findIndex(
      (part: { text?: string }) => part.text === "ARTWORK:",
    );
    const { data, info } = await sharp(
      Buffer.from(parts[i + 1].inlineData.data, "base64"),
    )
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(info.width / info.height).toBeCloseTo(3, 1);
    expect(data.subarray(0, 3).toString("hex")).toBe(
      replacing ? "7abbc0" : "202a35",
    );
  },
);

it.each(["day only", "off", "replacement off"])(
  "does not demand internal emission for a cabinet with no night lighting (%s)",
  async (mode) => {
    const input = await fixture();
    const dayOnly = mode === "day only";
    const spec = cabinetSpec({
      ...DEFAULT_CABINET,
      light: dayOnly ? "internal" : "off",
      ...(mode === "replacement off" ? { mode: "face-replacement" } : {}),
    });
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    await reviewMockupCandidate({
      ...input,
      spec,
      ...(dayOnly
        ? { night: null, hashes: { ...input.hashes, night: null } }
        : {}),
      fetcher: fetcher as typeof fetch,
    });
    const prompt = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))
      .contents[0].parts[0].text;
    expect(prompt).toContain("All cabinet LEDs stay off in DAY");
    expect(prompt).not.toContain("For internal illumination");
    expect(prompt).not.toContain("DAY face copied onto a darker scene");
    if (!dayOnly)
      expect(prompt).toContain("Cabinets with light off remain unlit");
  },
);

it("checks each light switch when only the second cabinet is internally lit", async () => {
  const input = await fixture();
  const off = cabinetSpec({ ...DEFAULT_CABINET, light: "off" });
  const lit = cabinetSpec({ ...DEFAULT_CABINET, faceColor: "#5A3742" });
  const composition = {
    version: 1 as const,
    artworkHash: hash(input.artwork),
    widthPixels: 16,
    heightPixels: 8,
    textLines: [],
    artworkElements: [off, lit].map((spec, i) => ({
      artworkVersionId: String(i + 1),
      sourceHash: "a".repeat(64),
      placement: { ...input.placement, centerX: 0.25 + i * 0.5 },
      bounds: { x: i * 0.5, y: 0, width: 0.5, height: 1 },
      spec,
    })),
  };
  const fetcher = vi.fn(
    async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
  );
  await reviewMockupCandidate({
    ...input,
    spec: { ...off, composition },
    expectedElements: composition.artworkElements.map((item, i) => ({
      kind: "artwork" as const,
      id: item.artworkVersionId,
      role: "NEW" as const,
      region: { left: 8 + i * 32, top: 10, width: 16, height: 8 },
    })),
    fetcher: fetcher as typeof fetch,
  });
  const prompt = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))
    .contents[0].parts[0].text;
  expect(prompt).toContain("each element's own cabinet.light");
  expect(prompt).toContain("Cabinets with light off remain unlit");
  expect(prompt).toContain("For internal illumination");
  expect(prompt).toContain("Only for cabinets with internal light enabled");
  expect(prompt).toContain("A wall halo is never required");
  expect(prompt).toContain('"light":"off"');
  expect(prompt).toContain('"light":"internal"');
});

async function refinementFixture() {
  const input = await fixture();
  const current = {
    day: input.cleanPlate,
    night: input.day,
    hashes: { day: input.hashes.cleanPlate, night: input.hashes.day },
  };
  return { ...input, current, profile: { ...profile, refinement } };
}

describe("side-by-side refinement review", () => {
  it.each([900, 1000])(
    "charges %i ms of prompt recording to the review deadline",
    async (recordMs) => {
      const input = await refinementFixture();
      const fetcher = vi.fn(
        async (_url: RequestInfo | URL, init?: RequestInit) => {
          vi.advanceTimersByTime(100);
          init?.signal?.throwIfAborted();
          return response(compared);
        },
      );
      vi.useFakeTimers();
      try {
        await expect(
          reviewMockupCandidate({
            ...input,
            fetcher,
            recordRequest: async () => {
              vi.advanceTimersByTime(recordMs);
            },
          }),
        ).rejects.toThrow(
          recordMs === 1000
            ? "MOCKUP_REVIEW_DEADLINE"
            : "MOCKUP_REVIEW_TIMEOUT",
        );
        expect(fetcher).toHaveBeenCalledTimes(recordMs === 1000 ? 0 : 1);
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it.each([true, false])(
    "names only supplied evidence when a placement image is present: %s",
    async (present) => {
      const input = await fixture();
      const fetcher = vi.fn(
        async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
      );
      await reviewMockupCandidate({
        ...input,
        fetcher,
        placementReference: present ? input.cleanPlate : undefined,
        profile: {
          ...profile,
          promptTemplate:
            "Compare only the labeled frozen CLEAN_PLATE, ARTWORK, DAY_CANDIDATE and optional NIGHT_CANDIDATE. Compare with locked PLACEMENT_REFERENCE. Keep all seven checks.",
        },
      });
      const parts = JSON.parse(String(fetcher.mock.calls[0]![1]?.body))
        .contents[0].parts;
      const prompt = parts[0].text;
      expect(prompt).not.toContain("Compare only the labeled frozen");
      expect(prompt.includes("PLACEMENT_REFERENCE")).toBe(present);
      expect(prompt).toContain(
        present ? "locked PLACEMENT_REFERENCE" : "TARGET.placement",
      );
      expect(prompt).toContain("Keep all seven checks.");
      expect(prompt).toContain(
        "ATTACHED IMAGES IN ORDER: " +
          parts
            .flatMap((p: { inlineData?: unknown }, index: number) =>
              p.inlineData ? [parts[index - 1].text.slice(0, -1)] : [],
            )
            .join(", "),
      );
    },
  );

  it.each([true, false])(
    "preserves solid printed graphics in inherited Halo review rules (durable=%s)",
    async (durable) => {
      const input = await refinementFixture();
      const legacy = "For Halo, the opaque face may stay unlit, but each large and small glyph must cast visible localized rear/wall light. A bright main word with an unlit tagline fails.";
      const threshold = "Overall PASS requires all seven checks to be PASS and confidence at least 0.95.";
      const fetcher = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
        response(compared),
      );
      await reviewMockupCandidate({
        ...input,
        profile: { ...profile, refinement: { ...refinement, promptTemplate: legacy + " " + threshold } },
        ...(durable ? { selectionMode: "COLLECT_ALL_PASS" as const } : {}),
        fetcher,
      });
      const text = JSON.parse(String(fetcher.mock.calls[0]![1]?.body)).contents[0].parts[0].text;
      expect(text).not.toContain(legacy);
      expect(text).toContain("Printed details share the solid face");
      expect(text).toContain("separately mounted");
      expect(text.includes(threshold)).toBe(!durable);
    },
  );

  it.each(["initial", "refinement"])(
    "hashes and sends the effective seven-check template only for durable %s review",
    async (kind) => {
      const input =
        kind === "initial" ? await fixture() : await refinementFixture();
      const legacy =
        "Overall PASS requires all seven checks to be PASS and confidence at least 0.95.";
      const run = async (rule: string, collect: boolean) => {
        const template = "Inspect the sign. " + rule + " Preserve 0.95 scale.";
        const fetcher = vi.fn(
          async (_url: RequestInfo | URL, _init?: RequestInit) =>
            response({ ...compared, confidence: 0.42 }),
        );
        const result = await reviewMockupCandidate({
          ...input,
          profile: {
            ...profile,
            promptTemplate: template,
            refinement: { ...refinement, promptTemplate: template },
          },
          ...(collect ? { selectionMode: "COLLECT_ALL_PASS" as const } : {}),
          fetcher,
        });
        const text: string = JSON.parse(String(fetcher.mock.calls[0]![1]?.body))
          .contents[0].parts[0].text;
        return { result, text };
      };
      const original = await run(legacy, false);
      expect(original.text).toContain(legacy);
      expect(original.result.verdict).toBe("UNCERTAIN");
      const updated = await run(legacy, true);
      expect(updated.text).not.toContain(legacy);
      expect(updated.text).toContain(
        "Return PASS if and only if all seven checks are PASS.",
      );
      expect(updated.text).toContain("Preserve 0.95 scale.");
      expect(updated.result.verdict).toBe("PASS");
      const effective = updated.text
        .split("Inspect the sign. ")[1]!
        .split(" Preserve 0.95 scale.")[0]!;
      const canonical = await run(effective, true);
      expect(canonical.text).toBe(updated.text);
      expect(canonical.result.inputHash).toBe(updated.result.inputHash);
    },
  );

  it.each(["REJECT", "UNCERTAIN"])(
    "keeps an explicit %s even when every individual check is PASS",
    async (verdict) => {
      const result = await reviewMockupCandidate({
        ...(await fixture()),
        selectionMode: "COLLECT_ALL_PASS",
        fetcher: async () =>
          response({ verdict, confidence: 0.42, checks: passingChecks }),
      });
      expect(result.verdict).toBe(verdict);
    },
  );

  it("accepts structured JSON split across non-thought text parts", async () => {
    const input = await refinementFixture();
    const json = JSON.stringify(compared);
    const fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            finishReason: "STOP",
            content: {
              parts: [
                {
                  thought: true,
                  text: "internal reasoning is not the JSON answer",
                },
                { text: json.slice(0, 37) },
                { text: json.slice(37) },
              ],
            },
          },
        ],
      }),
    );
    const result = await reviewMockupCandidate({ ...input, fetcher });
    expect(result).toMatchObject(compared);
    expect(result.outputHash).toBe(hash(new TextEncoder().encode(json)));
  });

  it("counts the review JSON separately from provider signatures and thought metadata", async () => {
    const input = await refinementFixture();
    const answer = { ...compared, failures: [], optimizationNotes: "" };
    const json = JSON.stringify(answer);
    const fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            finishReason: "STOP",
            content: {
              parts: [
                { thought: true, text: "ignored" },
                { thoughtSignature: "x".repeat(9000), text: json },
              ],
            },
          },
        ],
      }),
    );
    const review = await reviewMockupCandidate({
      ...input,
      profile: {
        ...input.profile,
        maxOutputBytes: 8192,
        maxOutputTokens: 2048,
      },
      fetcher,
    });
    expect(review).toMatchObject(answer);
    expect(review.outputHash).toBe(hash(Buffer.from(json)));
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("bounds UTF-8 bytes across all answer parts and caps response overhead", async () => {
    const input = await refinementFixture();
    const json = JSON.stringify({
      ...compared,
      verdict: "REJECT",
      checks: { ...passingChecks, frontFaceShape: "FAIL" },
      failures: [
        { check: "frontFaceShape", reason: "圆角变方", fix: "恢复原圆角" },
      ],
      optimizationNotes: "恢复原圆角",
    });
    const bytes = Buffer.byteLength(json);
    const read = (maxOutputBytes: number, signature = "") =>
      reviewMockupCandidate({
        ...input,
        profile: { ...input.profile, maxOutputBytes },
        fetcher: async () =>
          Response.json({
            candidates: [
              {
                finishReason: "STOP",
                content: {
                  parts: [
                    { thoughtSignature: signature, text: json.slice(0, 100) },
                    { text: json.slice(100) },
                  ],
                },
              },
            ],
          }),
      });
    await expect(read(bytes)).resolves.toMatchObject({ verdict: "REJECT" });
    await expect(read(bytes - 1)).rejects.toThrow(
      "MOCKUP_REVIEW_OUTPUT_INVALID",
    );
    await expect(read(bytes, "x".repeat(70_000))).rejects.toThrow(
      "MOCKUP_REVIEW_OUTPUT_INVALID",
    );
  });

  it("diagnoses truncation without logging provider or user content", async () => {
    const input = await fixture();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await expect(
        reviewMockupCandidate({
          ...input,
          fetcher: async () =>
            Response.json({
              candidates: [
                {
                  finishReason: "MAX_TOKENS",
                  finishMessage: "private explanation",
                  content: {
                    parts: [
                      {
                        text: "private answer",
                        thoughtSignature: "private signature",
                      },
                    ],
                  },
                },
              ],
              usageMetadata: { candidatesTokenCount: 2048, other: "private" },
            }),
        }),
      ).rejects.toThrow("MOCKUP_REVIEW_OUTPUT_INVALID");
      expect(warn).toHaveBeenCalledWith(
        "mockup.review.invalid_output",
        expect.objectContaining({
          reason: "MAX_TOKENS",
          responseBytes: expect.any(Number),
          candidatesTokenCount: 2048,
        }),
      );
      const log = JSON.stringify(warn.mock.calls);
      expect(log).not.toContain("private");
      expect(log).not.toContain(input.apiKey);
      expect(log).not.toContain(input.profile.promptTemplate);
    } finally {
      warn.mockRestore();
    }
  });

  it.each(["MAX_TOKENS", "SAFETY"])(
    "rejects %s even if its partial text looks like a valid review",
    async (finishReason) => {
      const input = await refinementFixture();
      const fetcher = vi.fn(async () =>
        Response.json({
          candidates: [
            {
              finishReason,
              content: { parts: [{ text: JSON.stringify(compared) }] },
            },
          ],
        }),
      );
      await expect(
        reviewMockupCandidate({ ...input, fetcher }),
      ).rejects.toThrow("MOCKUP_REVIEW_OUTPUT_INVALID");
    },
  );
  it("reviews the current and candidate frames in one call with the registry's comparison schema", async () => {
    const input = await refinementFixture();
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        response(compared),
    );
    const result = await reviewMockupCandidate({ ...input, fetcher });
    expect(fetcher).toHaveBeenCalledOnce();
    const body = JSON.parse(String(fetcher.mock.calls[0]![1]?.body));
    expect(body.generationConfig.responseSchema).toEqual(
      refinement.outputSchema,
    );
    const parts = body.contents[0].parts;
    expect(parts[0].text).toContain(refinement.promptTemplate);
    expect(parts[0].text).not.toContain(profile.promptTemplate);
    const labels = parts.map((part: { text?: string }) => part.text);
    expect(labels).toContain("DAY_SIGN_DETAIL:");
    expect(labels).toContain("NIGHT_SIGN_DETAIL:");
    for (const [label, expectedPixel] of [
      ["CURRENT_DAY:", 0xda],
      ["CURRENT_NIGHT:", 0xf4],
      ["DAY_CANDIDATE:", 0xf4],
      ["NIGHT_CANDIDATE:", 0x55],
    ] as const) {
      expect(labels).toContain(label);
      const frame = Buffer.from(
        parts[labels.indexOf(label) + 1].inlineData.data,
        "base64",
      );
      const { data, info } = await sharp(frame)
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect(info).toMatchObject({ width: 64, height: 48 });
      expect(data[0]).toBe(expectedPixel);
    }
    expect(result).toMatchObject({
      ...compared,
      estimatedCostMicros: profile.unitCostMicros,
    });
    expect(
      shouldReplaceRefinement({
        current: result.currentReview,
        candidate: result,
        comparison: result.comparison,
      }).replace,
    ).toBe(false);

    const bytes = parts.reduce(
      (total: number, part: { inlineData?: { data: string } }) =>
        total +
        (part.inlineData
          ? Buffer.from(part.inlineData.data, "base64").length
          : 0),
      0,
    );
    await expect(
      reviewMockupCandidate({
        ...input,
        profile: { ...input.profile, maxInputBytes: bytes - 1 },
        fetcher,
      }),
    ).rejects.toThrow("MOCKUP_REVIEW_INPUT_INVALID");
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it.each([true, false])(
    "uses verified current crops for every retained card in Refine without duplicate frames (night %s)",
    async (night) => {
      const input = await refinementFixture();
      const fetcher = vi.fn(
        async (_url: RequestInfo | URL, _init?: RequestInit) =>
          response(compared),
      );
      const expectedElements = [
        {
          kind: "artwork",
          id: "41",
          role: "EXISTING",
          region: { left: 8, top: 9, width: 12, height: 10 },
        },
        {
          kind: "text",
          id: "line-old",
          role: "EXISTING",
          region: { left: 9, top: 31, width: 15, height: 6 },
        },
        {
          kind: "artwork",
          id: "52",
          role: "NEW",
          region: { left: 32, top: 9, width: 12, height: 10 },
        },
      ] as const;
      const request: MockupVisualReviewInput = {
        ...input,
        selectionMode: "COLLECT_ALL_PASS",
        ...(!night && {
          night: null,
          hashes: { ...input.hashes, night: null },
          current: {
            day: input.current.day,
            night: null,
            hashes: { day: input.current.hashes.day, night: null },
          },
        }),
        spec: {
          ...input.spec,
          composition: {
            version: 1,
            artworkHash: hash(input.artwork),
            widthPixels: 16,
            heightPixels: 8,
            textLines: [],
            artworkElements: [
              {
                artworkVersionId: "52",
                sourceHash: "d".repeat(64),
                placement: input.placement,
                bounds: { x: 0, y: 0, width: 1, height: 1 },
                spec: input.spec,
              },
            ],
          },
        },
        expectedElements,
        fetcher,
      };
      for (const patch of [
        { current: undefined },
        { current: { ...input.current, day: input.day } },
        { expectedElements: expectedElements.slice(0, 2) },
        { expectedElements: [...expectedElements, expectedElements[0]] },
        {
          expectedElements: [
            { ...expectedElements[0], id: "bad id" },
            ...expectedElements.slice(1),
          ],
        },
        {
          expectedElements: [
            ...expectedElements.slice(0, 2),
            { ...expectedElements[2], id: "53" },
          ],
        },
      ]) {
        await expect(
          reviewMockupCandidate({ ...request, ...patch }),
        ).rejects.toThrow("MOCKUP_REVIEW_INPUT_INVALID");
      }
      expect(fetcher).not.toHaveBeenCalled();
      const result = await reviewMockupCandidate(request);
      expect(result).toMatchObject(compared);
      expect(fetcher).toHaveBeenCalledOnce();
      const parts = JSON.parse(String(fetcher.mock.calls[0]![1]?.body))
        .contents[0].parts;
      const labels = parts.map((part: { text?: string }) => part.text);
      expect(parts[0].text).toContain("Keep every EXISTING element unchanged");
      expect(
        labels.filter((label?: string) => label === "CURRENT_DAY:"),
      ).toHaveLength(1);
      expect(
        labels.filter((label?: string) => label === "CURRENT_NIGHT:"),
      ).toHaveLength(night ? 1 : 0);
      expect(labels).not.toContain("PRIOR_DAY_FULL_FRAME:");
      expect(labels).not.toContain("PRIOR_NIGHT_FULL_FRAME:");
      expect(labels).toContain("ELEMENT_3_SOURCE_ARTWORK_DETAIL:");
      expect(labels).not.toContain("ELEMENT_3_PRIOR_DAY_DETAIL:");
      for (const index of [1, 2]) {
        for (const [mode, color] of [
          ["DAY", 0xda],
          ["NIGHT", 0xf4],
        ] as const) {
          const label = `ELEMENT_${index}_PRIOR_${mode}_DETAIL:`;
          if (!night && mode === "NIGHT") {
            expect(labels).not.toContain(label);
            continue;
          }
          expect(labels).toContain(label);
          const crop = Buffer.from(
            parts[labels.indexOf(label) + 1].inlineData.data,
            "base64",
          );
          const { data, info } = await sharp(crop)
            .raw()
            .toBuffer({ resolveWithObject: true });
          expect(data[0]).toBe(color);
          expect(info.width).toBeLessThan(64);
        }
      }
    },
  );

  it("keeps card history separate from a day-only current image without inventing a night frame", async () => {
    const input = await refinementFixture();
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        response(compared),
    );
    await reviewMockupCandidate({
      ...input,
      fetcher,
      current: {
        day: input.current.day,
        night: null,
        hashes: { day: input.current.hashes.day, night: null },
      },
      prior: {
        day: input.day,
        night: input.night,
        hashes: { day: input.hashes.day, night: input.hashes.night },
      },
      expectedElements: [
        {
          kind: "artwork",
          id: "old",
          role: "EXISTING",
          region: { left: 8, top: 9, width: 12, height: 10 },
        },
        {
          kind: "artwork",
          id: "new",
          role: "NEW",
          region: { left: 27, top: 9, width: 12, height: 10 },
        },
      ],
    });
    const parts = JSON.parse(String(fetcher.mock.calls[0]![1]?.body))
      .contents[0].parts;
    const labels = parts.map((part: { text?: string }) => part.text);
    expect(labels).not.toContain("CURRENT_NIGHT:");
    expect(labels).toEqual(
      expect.arrayContaining([
        "CURRENT_DAY:",
        "DAY_CANDIDATE:",
        "NIGHT_CANDIDATE:",
        "PRIOR_DAY_FULL_FRAME:",
        "PRIOR_NIGHT_FULL_FRAME:",
        "ELEMENT_1_PRIOR_DAY_DETAIL:",
        "ELEMENT_1_PRIOR_NIGHT_DETAIL:",
        "ELEMENT_2_NIGHT_DETAIL:",
      ]),
    );
    const priorCrop = Buffer.from(
      parts[labels.indexOf("ELEMENT_1_PRIOR_DAY_DETAIL:") + 1].inlineData.data,
      "base64",
    );
    expect((await sharp(priorCrop).raw().toBuffer())[0]).toBe(0xf4);
  });

  it("refuses incomplete registry profiles and mismatched current image hashes before spending", async () => {
    const input = await refinementFixture();
    const fetcher = vi.fn(async () => response(compared));
    for (const invalid of [
      undefined,
      { ...refinement, promptTemplate: " " },
      { ...refinement, outputSchema: schema },
    ]) {
      await expect(
        reviewMockupCandidate({
          ...input,
          profile: { ...profile, refinement: invalid },
          fetcher,
        }),
      ).rejects.toThrow("MOCKUP_REVIEW_MODEL_NOT_APPROVED");
    }
    for (const patch of [
      { day: input.day },
      { night: input.night },
      { night: null },
    ]) {
      await expect(
        reviewMockupCandidate({
          ...input,
          current: { ...input.current, ...patch },
          fetcher,
        }),
      ).rejects.toThrow("MOCKUP_REVIEW_INPUT_INVALID");
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("binds the current evidence and effective prompt and schema into the input hash only in Refine", async () => {
    const input = await refinementFixture();
    const fetcher = vi.fn(async () => response(compared));
    const review = (patch: Partial<MockupVisualReviewInput>) =>
      reviewMockupCandidate({ ...input, ...patch, fetcher });
    const original = await review({});
    for (const mode of ["day", "night"] as const) {
      const current = {
        ...input.current,
        [mode]: input.night,
        hashes: { ...input.current.hashes, [mode]: input.hashes.night },
      };
      expect((await review({ current })).inputHash).not.toBe(
        original.inputHash,
      );
    }
    for (const changed of [
      {
        ...refinement,
        promptTemplate: refinement.promptTemplate + " Compare carefully.",
      },
      {
        ...refinement,
        outputSchema: { ...refinement.outputSchema, description: "new" },
      },
    ]) {
      const result = await review({
        profile: { ...profile, refinement: changed },
      });
      expect(result.inputHash).not.toBe(original.inputHash);
    }
    const regular = await review({ current: undefined });
    expect(regular.inputHash).toBe(
      (await review({ current: undefined, profile })).inputHash,
    );
    expect(regular.comparison).toBeUndefined();
    expect(regular.currentReview).toBeUndefined();
  });

  it.each(["SAME", "WORSE", "UNCERTAIN"])(
    "preserves a %s comparison even when all candidate checks pass",
    async (verdict) => {
      const input = await refinementFixture();
      const comparison = { verdict, confidence: 0.99 };
      const result = await reviewMockupCandidate({
        ...input,
        fetcher: async () => response({ ...compared, comparison }),
      });
      expect(result.comparison).toEqual(comparison);
      expect(
        shouldReplaceRefinement({
          current: result.currentReview,
          candidate: result,
          comparison: result.comparison,
        }).replace,
      ).toBe(false);
    },
  );

  it("rejects missing or malformed comparison evidence on either side", async () => {
    const input = await refinementFixture();
    for (const invalid of [
      { comparison: undefined },
      { comparison: { verdict: "PASS", confidence: 1 } },
      { comparison: { verdict: "BETTER", confidence: 1.1 } },
      { comparison: { verdict: ["BETTER"], confidence: 1 } },
      { comparison: { verdict: "BETTER", confidence: "1" } },
      { currentReview: undefined },
      { currentReview: { ...compared.currentReview, checks: {} } },
      { currentReview: { ...compared.currentReview, confidence: -1 } },
      { checks: { ...passingChecks, sceneConsistency: ["PASS"] } },
      { checks: { ...passingChecks, artworkIdentity: undefined } },
    ]) {
      await expect(
        reviewMockupCandidate({
          ...input,
          fetcher: async () => response({ ...compared, ...invalid }),
        }),
      ).rejects.toThrow("MOCKUP_REVIEW_OUTPUT_INVALID");
    }
  });
});

describe("mockup visual review provider", () => {
  it("keeps connection failures diagnosable without retaining private request data", async () => {
    const input = await fixture();
    const fetcher = vi.fn(async () => {
      throw Object.assign(new Error("private request data"), {
        cause: Object.assign(new Error("private host detail"), {
          code: "UND_ERR_CONNECT_TIMEOUT",
        }),
      });
    });
    let failure: unknown;
    try {
      await reviewMockupCandidate({
        ...input,
        fetcher: fetcher as typeof fetch,
      });
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toBe(
      "MOCKUP_REVIEW_PROVIDER_REQUEST_FAILED",
    );
    expect(mockupReviewTransportCategory(failure)).toBe("CONNECT_TIMEOUT");
    expect(JSON.stringify(failure)).not.toContain("private");
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it("sends bounded image evidence and returns an auditable passing result", async () => {
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    const input = await fixture();
    const result = await reviewMockupCandidate({
      ...input,
      fetcher: fetcher as typeof fetch,
    });

    expect(result).toMatchObject({
      verdict: "PASS",
      confidence: 0.99,
      checks: passingChecks,
      routeKey: "image.mockup.visual_review",
      modelId: profile.modelId,
      inputHash: expect.stringMatching(/^[0-9a-f]{64}$/),
      outputHash: expect.stringMatching(/^[0-9a-f]{64}$/),
      usage: {
        promptTokenCount: 100,
        candidatesTokenCount: 20,
        totalTokenCount: 120,
      },
      estimatedCostMicros: 30_000,
      elapsedMs: expect.any(Number),
    });
    const [url, options] = fetcher.mock.calls[0]!;
    expect(url).toBe(profile.endpoint);
    const body = JSON.parse(String(options?.body));
    expect(body.generationConfig).toEqual({
      temperature: 0,
      maxOutputTokens: profile.maxOutputTokens,
      responseMimeType: "application/json",
      responseSchema: schema,
    });
    expect(body.contents[0].parts).toHaveLength(14);
    expect(body.contents[0].parts[0].text).toContain("#eeeeee");
    expect(body.contents[0].parts[0].text).toContain(
      '"backer":{"enabled":false}',
    );
    expect(body.contents[0].parts[1]).toEqual({ text: "CLEAN_PLATE:" });
    expect(body.contents[0].parts[2].inlineData.mimeType).toBe("image/png");
    expect(body.contents[0].parts[7]).toEqual({ text: "NIGHT_CANDIDATE:" });
    expect(body.contents[0].parts[9].text).toContain(
      "A bright main word with a dark lower line fails",
    );
    expect(body.contents[0].parts[10]).toEqual({ text: "DAY_SIGN_DETAIL:" });
    expect(body.contents[0].parts[12]).toEqual({ text: "NIGHT_SIGN_DETAIL:" });
    const detail = Buffer.from(
      body.contents[0].parts[13].inlineData.data,
      "base64",
    );
    const detailSize = await sharp(detail).metadata();
    expect(detailSize.width).toBeLessThan(64);
    expect(detailSize.height).toBeLessThan(48);
  });

  it("keeps transparent white artwork distinct from its empty background", async () => {
    const input = await fixture();
    const artwork = new Uint8Array(
      await sharp({
        create: {
          width: 16,
          height: 8,
          channels: 4,
          background: { r: 255, g: 255, b: 255, alpha: 0 },
        },
      })
        .composite([
          {
            input: {
              create: {
                width: 4,
                height: 4,
                channels: 4,
                background: "#ffffffff",
              },
            },
            left: 6,
            top: 2,
          },
        ])
        .png()
        .toBuffer(),
    );
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    await reviewMockupCandidate({
      ...input,
      artwork,
      hashes: { ...input.hashes, artwork: hash(artwork) },
      fetcher: fetcher as typeof fetch,
    });
    const body = JSON.parse(String(fetcher.mock.calls[0]![1]?.body));
    const encoded = body.contents[0].parts[4].inlineData;
    expect(encoded.mimeType).toBe("image/png");
    const { data } = await sharp(Buffer.from(encoded.data, "base64"))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(data[3]).toBe(0);
    expect([...data.subarray(4 * (2 * 16 + 6), 4 * (2 * 16 + 6) + 4)]).toEqual([
      255, 255, 255, 255,
    ]);
  });

  it("keeps a JPEG candidate in JPEG format for review", async () => {
    const input = await fixture();
    const day = new Uint8Array(await sharp(input.day).jpeg().toBuffer());
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    await reviewMockupCandidate({
      ...input,
      day,
      hashes: { ...input.hashes, day: hash(day) },
      fetcher: fetcher as typeof fetch,
    });
    const body = JSON.parse(String(fetcher.mock.calls[0]![1]?.body));
    expect(body.contents[0].parts[6].inlineData.mimeType).toBe("image/jpeg");
    expect(body.contents[0].parts[11].inlineData.mimeType).toBe("image/jpeg");
  });

  it("keeps a transparent WebP artwork in WebP format for review", async () => {
    const input = await fixture();
    const artwork = new Uint8Array(
      await sharp(input.artwork).ensureAlpha().webp().toBuffer(),
    );
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    await reviewMockupCandidate({
      ...input,
      artwork,
      hashes: { ...input.hashes, artwork: hash(artwork) },
      fetcher: fetcher as typeof fetch,
    });
    const body = JSON.parse(String(fetcher.mock.calls[0]![1]?.body));
    expect(body.contents[0].parts[4].inlineData.mimeType).toBe("image/webp");
  });

  it("does not make a model request for a pending reviewer route", async () => {
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    const input = await fixture();
    await expect(
      reviewMockupCandidate({
        ...input,
        profile: {
          ...profile,
          status: "PENDING_EVALUATION",
          evaluatedAt: null,
        },
        fetcher: fetcher as typeof fetch,
      }),
    ).rejects.toThrow("MOCKUP_REVIEW_MODEL_NOT_APPROVED");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("accepts an explicitly approved reviewer without inventing an evaluation date", async () => {
    const input = await fixture();
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    const result = await reviewMockupCandidate({
      ...input,
      profile: { ...profile, evaluatedAt: null },
      fetcher: fetcher as typeof fetch,
    });
    expect(result.verdict).toBe("PASS");
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it.each(["invalid", "2999-01-01T00:00:00Z"])(
    "rejects an invalid reviewer evaluation date: %s",
    async (evaluatedAt) => {
      const input = await fixture();
      const fetcher = vi.fn(async () => response());
      await expect(
        reviewMockupCandidate({
          ...input,
          profile: { ...profile, evaluatedAt },
          fetcher: fetcher as typeof fetch,
        }),
      ).rejects.toThrow("MOCKUP_REVIEW_MODEL_NOT_APPROVED");
      expect(fetcher).not.toHaveBeenCalled();
    },
  );

  it("requires exact element inventory and sends separate evidence for each Artwork and text", async () => {
    const input = await fixture();
    const textLine = {
      id: "line-1",
      text: "Test",
      signType: "Channel Letters" as const,
      fontFamily: "Inter" as const,
      fontWeight: 400 as const,
      outline: 0,
      spacing: 0,
      lighting: "Halo" as const,
      mount: "Flush Mount" as const,
      material: "Acrylic" as const,
      faceColor: "#ffffff",
      returnColor: "#dddddd",
      ledColor: "#eeeeee",
      placement: input.placement,
      fontHash: "b".repeat(64),
      pathHash: "c".repeat(64),
      bounds: { x: 0, y: 0, width: 0.5, height: 1 },
    };
    const composition = {
      version: 1 as const,
      artworkHash: hash(input.artwork),
      widthPixels: 16,
      heightPixels: 8,
      textLines: [textLine],
      artworkElements: [
        {
          artworkVersionId: "52",
          sourceHash: "d".repeat(64),
          placement: input.placement,
          bounds: { x: 0.5, y: 0, width: 0.5, height: 1 },
          spec: input.spec,
        },
      ],
    };
    const expectedElements = [
      {
        kind: "text" as const,
        id: "line-1",
        role: "NEW" as const,
        region: { left: 8, top: 9, width: 12, height: 10 },
      },
      {
        kind: "artwork" as const,
        id: "52",
        role: "NEW" as const,
        region: { left: 27, top: 9, width: 12, height: 10 },
      },
    ];
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    await expect(
      reviewMockupCandidate({
        ...input,
        spec: { ...input.spec, composition },
        expectedElements: expectedElements.slice(0, 1),
        fetcher: fetcher as typeof fetch,
      }),
    ).rejects.toThrow("MOCKUP_REVIEW_INPUT_INVALID");
    expect(fetcher).not.toHaveBeenCalled();
    const result = await reviewMockupCandidate({
      ...input,
      spec: { ...input.spec, composition },
      expectedElements,
      fetcher: fetcher as typeof fetch,
    });
    expect(result.verdict).toBe("PASS");
    const body = JSON.parse(String(fetcher.mock.calls[0]![1]?.body));
    const parts = body.contents[0].parts;
    expect(parts[0].text).toContain(
      "a check is PASS only if every applicable element passes",
    );
    expect(parts[0].text).toContain('"ledColor":"#eeeeee"');
    expect(parts[0].text).toContain('"role":"NEW"');
    expect(parts.map((part: { text?: string }) => part.text)).toContain(
      "ELEMENT_1_SOURCE_ARTWORK_DETAIL:",
    );
    expect(parts.map((part: { text?: string }) => part.text)).toContain(
      "ELEMENT_2_SOURCE_ARTWORK_DETAIL:",
    );
    expect(parts.map((part: { text?: string }) => part.text)).toContain(
      "ELEMENT_2_NIGHT_DETAIL:",
    );
  });

  it("compares retained signs with the prior full frame during an incremental addition", async () => {
    const input = await fixture();
    const priorDay = input.day;
    const priorNight = input.night;
    const expectedElements = [
      {
        kind: "artwork" as const,
        id: "old",
        role: "EXISTING" as const,
        region: { left: 8, top: 9, width: 12, height: 10 },
      },
      {
        kind: "artwork" as const,
        id: "new",
        role: "NEW" as const,
        region: { left: 27, top: 9, width: 12, height: 10 },
      },
    ];
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    await expect(
      reviewMockupCandidate({
        ...input,
        expectedElements,
        fetcher: fetcher as typeof fetch,
      }),
    ).rejects.toThrow("MOCKUP_REVIEW_INPUT_INVALID");
    const result = await reviewMockupCandidate({
      ...input,
      expectedElements,
      prior: {
        day: priorDay,
        night: priorNight,
        hashes: { day: hash(priorDay), night: hash(priorNight!) },
      },
      fetcher: fetcher as typeof fetch,
    });
    expect(result.verdict).toBe("PASS");
    const body = JSON.parse(String(fetcher.mock.calls.at(-1)![1]?.body));
    const parts = body.contents[0].parts;
    expect(parts.map((part: { text?: string }) => part.text)).toContain(
      "PRIOR_DAY_FULL_FRAME:",
    );
    expect(parts.map((part: { text?: string }) => part.text)).toContain(
      "ELEMENT_1_PRIOR_NIGHT_DETAIL:",
    );
    expect(parts[0].text).toContain(
      "do not treat a prior sign as an old sign to remove",
    );
  });

  it("reviews a new text composition alongside an inherited Artwork layer", async () => {
    const input = await fixture();
    const composition = {
      version: 1 as const,
      artworkHash: hash(input.artwork),
      widthPixels: 16,
      heightPixels: 8,
      textLines: [
        {
          id: "line-new",
          text: "New",
          signType: "Channel Letters" as const,
          fontFamily: "Inter" as const,
          fontWeight: 400 as const,
          outline: 0,
          spacing: 0,
          lighting: "Halo" as const,
          mount: "Flush Mount" as const,
          material: "Acrylic" as const,
          faceColor: "#ffffff",
          returnColor: "#dddddd",
          ledColor: "#eeeeee",
          placement: input.placement,
          fontHash: "b".repeat(64),
          pathHash: "c".repeat(64),
          bounds: { x: 0, y: 0, width: 1, height: 1 },
        },
      ],
      artworkElements: [],
    };
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    const result = await reviewMockupCandidate({
      ...input,
      spec: { ...input.spec, composition },
      expectedElements: [
        {
          kind: "artwork",
          id: "old",
          role: "EXISTING",
          region: { left: 6, top: 8, width: 12, height: 10 },
        },
        {
          kind: "text",
          id: "line-new",
          role: "NEW",
          region: { left: 28, top: 9, width: 12, height: 10 },
        },
      ],
      prior: {
        day: input.day,
        night: input.night,
        hashes: { day: input.hashes.day, night: input.hashes.night },
      },
      fetcher: fetcher as typeof fetch,
    });
    expect(result.verdict).toBe("PASS");
    const parts = JSON.parse(String(fetcher.mock.calls[0]![1]?.body))
      .contents[0].parts;
    expect(parts.map((part: { text?: string }) => part.text)).toContain(
      "ELEMENT_2_SOURCE_ARTWORK_DETAIL:",
    );
    expect(parts.map((part: { text?: string }) => part.text)).not.toContain(
      "ELEMENT_1_SOURCE_ARTWORK_DETAIL:",
    );
    expect(parts.map((part: { text?: string }) => part.text)).toContain(
      "ELEMENT_1_PRIOR_DAY_DETAIL:",
    );
  });

  it("reviews two frozen Artwork elements from their original SVG composition", async () => {
    const input = await fixture();
    const square = await sharp({
      create: {
        width: 4,
        height: 4,
        channels: 4,
        background: "#ef2020ff",
      },
    })
      .png()
      .toBuffer();
    const artwork = new Uint8Array(
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="8"><image x="0" y="0" width="8" height="8" href="data:image/png;base64,${square.toString("base64")}"/><image x="8" y="0" width="8" height="8" href="data:image/png;base64,${square.toString("base64")}"/></svg>`,
      ),
    );
    const elements = ["52", "53"].map((artworkVersionId, index) => ({
      artworkVersionId,
      sourceHash: hash(square),
      placement: input.placement,
      bounds: { x: index / 2, y: 0, width: 0.5, height: 1 },
      spec: input.spec,
    }));
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    const result = await reviewMockupCandidate({
      ...input,
      artwork,
      hashes: { ...input.hashes, artwork: hash(artwork) },
      spec: {
        ...input.spec,
        composition: {
          version: 1,
          artworkHash: hash(artwork),
          widthPixels: 16,
          heightPixels: 8,
          textLines: [],
          artworkElements: elements,
        },
      },
      expectedElements: elements.map((element, index) => ({
        kind: "artwork" as const,
        id: element.artworkVersionId,
        role: "NEW" as const,
        region: { left: 8 + index * 20, top: 9, width: 12, height: 10 },
      })),
      fetcher: fetcher as typeof fetch,
    });
    expect(result.verdict).toBe("PASS");
    const parts = JSON.parse(String(fetcher.mock.calls[0]![1]?.body))
      .contents[0].parts;
    expect(parts[4].inlineData.mimeType).toBe("image/png");
    expect(
      await sharp(Buffer.from(parts[4].inlineData.data, "base64")).metadata(),
    ).toMatchObject({ format: "png", width: 16, height: 8 });
    expect(parts.map((part: { text?: string }) => part.text)).toContain(
      "ELEMENT_2_SOURCE_ARTWORK_DETAIL:",
    );
  });

  it("reviews a pure text SVG without changing the frozen input hash", async () => {
    const input = await fixture();
    const artwork = new Uint8Array(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="8"><path d="M2 1h12v6H2z" fill="#fff"/></svg>',
      ),
    );
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    const result = await reviewMockupCandidate({
      ...input,
      artwork,
      hashes: { ...input.hashes, artwork: hash(artwork) },
      spec: {
        ...input.spec,
        composition: {
          version: 1,
          artworkHash: hash(artwork),
          widthPixels: 16,
          heightPixels: 8,
          textLines: [
            {
              id: "line-one",
              text: "A",
              signType: "Channel Letters",
              fontFamily: "Inter",
              fontWeight: 400,
              outline: 0,
              spacing: 0,
              lighting: "Halo",
              mount: "Flush Mount",
              material: "Acrylic",
              faceColor: "#ffffff",
              returnColor: "#dddddd",
              ledColor: "#eeeeee",
              placement: input.placement,
              fontHash: "b".repeat(64),
              pathHash: "c".repeat(64),
              bounds: { x: 0, y: 0, width: 1, height: 1 },
            },
          ],
          artworkElements: [],
        },
      },
      expectedElements: [
        {
          kind: "text",
          id: "line-one",
          role: "NEW",
          region: { left: 8, top: 9, width: 12, height: 10 },
        },
      ],
      fetcher: fetcher as typeof fetch,
    });
    expect(result.verdict).toBe("PASS");
    const parts = JSON.parse(String(fetcher.mock.calls[0]![1]?.body))
      .contents[0].parts;
    expect(parts[4].inlineData.mimeType).toBe("image/png");
    expect(result.inputHash).toMatch(/^[0-9a-f]{64}$/);
    await expect(
      reviewMockupCandidate({
        ...input,
        artwork,
        hashes: input.hashes,
        fetcher: fetcher as typeof fetch,
      }),
    ).rejects.toThrow("MOCKUP_REVIEW_INPUT_INVALID");
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("reviews an uploaded SVG with local fill styles without changing its format or hash", async () => {
    const input = await fixture();
    const artwork = new Uint8Array(
      Buffer.from(
        '<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="16" height="8"><style>.mark{fill:#fff}</style><path class="mark" d="M2 1h12v6H2z"/></svg>',
      ),
    );
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    const result = await reviewMockupCandidate({
      ...input,
      artwork,
      hashes: { ...input.hashes, artwork: hash(artwork) },
      fetcher: fetcher as typeof fetch,
    });

    expect(result.verdict).toBe("PASS");
    expect(fetcher).toHaveBeenCalledOnce();
    const parts = JSON.parse(String(fetcher.mock.calls[0]![1]?.body))
      .contents[0].parts;
    expect(parts[4].inlineData.mimeType).toBe("image/png");
    const raster = await sharp(
      Buffer.from(parts[4].inlineData.data, "base64"),
    ).metadata();
    expect(raster.width).toBeGreaterThanOrEqual(256);
    expect(raster.width).toBe(2 * raster.height!);
    expect(Buffer.from(artwork).toString()).toContain("<style>");
  });

  it("rejects SVG external references before sending any image", async () => {
    const input = await fixture();
    const artwork = new Uint8Array(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="8"><image href="https://example.com/private.png" width="16" height="8"/></svg>',
      ),
    );
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    await expect(
      reviewMockupCandidate({
        ...input,
        artwork,
        hashes: { ...input.hashes, artwork: hash(artwork) },
        fetcher: fetcher as typeof fetch,
      }),
    ).rejects.toThrow("MOCKUP_REVIEW_INPUT_INVALID");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects external CSS resources in an otherwise local SVG", async () => {
    const input = await fixture();
    const artwork = new Uint8Array(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="8"><style>.mark{fill:url(https://example.com/pattern.svg)}</style><path class="mark" d="M2 1h12v6H2z"/></svg>',
      ),
    );
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) => response(),
    );
    await expect(
      reviewMockupCandidate({
        ...input,
        artwork,
        hashes: { ...input.hashes, artwork: hash(artwork) },
        fetcher: fetcher as typeof fetch,
      }),
    ).rejects.toThrow("MOCKUP_REVIEW_INPUT_INVALID");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects an image hash mismatch before sending source bytes", async () => {
    const fetcher = vi.fn(async () => response());
    const input = await fixture();
    await expect(
      reviewMockupCandidate({
        ...input,
        hashes: { ...input.hashes, day: input.hashes.cleanPlate },
        fetcher: fetcher as typeof fetch,
      }),
    ).rejects.toThrow("MOCKUP_REVIEW_INPUT_INVALID");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("cannot pass uncertain or failed visual checks even when the model claims PASS", async () => {
    const input = await fixture();
    const uncertain = await reviewMockupCandidate({
      ...input,
      fetcher: vi.fn(async () =>
        response({
          verdict: "PASS",
          confidence: 0.99,
          checks: { ...passingChecks, returnAppearance: "UNCERTAIN" },
        }),
      ) as typeof fetch,
    });
    expect(uncertain.verdict).toBe("UNCERTAIN");
    const rejected = await reviewMockupCandidate({
      ...input,
      fetcher: vi.fn(async () =>
        response({
          verdict: "PASS",
          confidence: 0.99,
          checks: { ...passingChecks, sceneConsistency: "FAIL" },
        }),
      ) as typeof fetch,
    });
    expect(rejected.verdict).toBe("REJECT");
  });

  it("requires every check and retains low-confidence PASS only for the durable selection path", async () => {
    const input = await fixture();
    await expect(
      reviewMockupCandidate({
        ...input,
        fetcher: vi.fn(async () =>
          response({
            verdict: "PASS",
            confidence: 0.99,
            checks: { ...passingChecks, oldSignRemoved: undefined },
          }),
        ) as typeof fetch,
      }),
    ).rejects.toThrow("MOCKUP_REVIEW_OUTPUT_INVALID");
    const fetcher = vi.fn(async () =>
      response({ verdict: "PASS", confidence: 0.8, checks: passingChecks }),
    ) as typeof fetch;
    const legacy = await reviewMockupCandidate({
      ...input,
      fetcher,
    });
    expect(legacy.verdict).toBe("UNCERTAIN");
    const lowConfidence = await reviewMockupCandidate({
      ...input,
      selectionMode: "COLLECT_ALL_PASS",
      fetcher,
    });
    expect(lowConfidence.verdict).toBe("PASS");
    expect(lowConfidence.confidence).toBe(0.8);
  });
});

it("keeps a concrete reason and fix for each failed acceptance rule and clears every PASS note", () => {
  const failed = { ...passingChecks, frontFaceShape: "FAIL" };
  const failures = [
    {
      check: "frontFaceShape",
      reason: "The rounded front corners became square",
      fix: "Restore the original rounded corner radius and confirmed width and height",
    },
  ];
  expect(
    readMockupReviewNotes({
      verdict: "REJECT",
      checks: failed,
      failures,
      optimizationNotes: "Restore the confirmed front outline",
    }),
  ).toEqual({
    failures,
    optimizationNotes: "Restore the confirmed front outline",
  });
  expect(
    readMockupReviewNotes({
      verdict: "PASS",
      checks: passingChecks,
      failures,
      optimizationNotes: "unrequested redesign",
    }),
  ).toEqual({ failures: [], optimizationNotes: "" });
  expect(
    readMockupReviewNotes({
      verdict: "REJECT",
      checks: failed,
      failures: [...failures, ...failures],
      optimizationNotes: "duplicate",
    }),
  ).toEqual({});
});

it("retains valid 1024-character repair evidence instead of silently losing all notes", () => {
  const reason = "NIGHT corner drift. " + "x".repeat(1004);
  expect(reason).toHaveLength(1024);
  const failures = [
    {
      check: "frontFaceShape",
      reason,
      fix: "Restore the original rounded corners in NIGHT only.",
    },
  ];
  expect(
    readMockupReviewNotes({
      verdict: "REJECT",
      checks: { ...passingChecks, frontFaceShape: "FAIL" },
      failures,
      optimizationNotes: "Restore source corners.",
    }),
  ).toEqual({ failures, optimizationNotes: "Restore source corners." });
});
