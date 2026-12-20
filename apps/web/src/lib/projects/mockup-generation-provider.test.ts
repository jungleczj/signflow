import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  generateMockupImage,
  generateSceneRelightImage,
  mockupProviderTransportDiagnostics,
  mockupProviderHttpStatus,
  type MockupModelProfile,
  type MockupProviderImage,
} from "./mockup-generation-provider";

const profile: MockupModelProfile = {
  routeKey: "image.mockup.generate",
  provider: "GOOGLE",
  modelId: "gemini-3.1-flash-image",
  status: "APPROVED",
  evaluatedAt: "2026-10-30T00:00:00Z",
  endpoint:
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-image:generateContent",
  timeoutMs: 1_000,
  maxInputBytes: 1_000_000,
  maxOutputBytes: 1_000_000,
  unitCostMicros: 500_000,
};

async function image(): Promise<MockupProviderImage> {
  return {
    bytes: new Uint8Array(
      await sharp({
        create: { width: 32, height: 24, channels: 3, background: "#ffffff" },
      })
        .png()
        .toBuffer(),
    ),
    mimeType: "image/png",
  };
}

async function input(fetcher: typeof fetch) {
  const source = await image();
  return {
    profile,
    apiKey: "test-key",
    prompt: "Create the selected sign",
    cleanPlate: source,
    artwork: source,
    placementReference: source,
    fetcher,
  } as const;
}

const passingReviewPart = {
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
};

describe("Gemini mockup image provider", () => {
  it("updates only the frozen assessment rule before recording and sending a Refine request", async () => {
    const currentRender = await image();
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: Buffer.from(currentRender.bytes).toString("base64"),
                    },
                  },
                  passingReviewPart,
                ],
              },
            },
          ],
        }),
    );
    const records: string[] = [];
    await generateMockupImage({
      ...(await input(fetcher)),
      currentRender,
      prompt:
        "Scale 0.95. verdict PASS requires confidence at least 0.95 and all seven checks PASS. When any check is not PASS or the 90-second target is missed, use verdict REJECT or UNCERTAIN. Preserve all opaque graphics.",
      recordRequest: async (record) => {
        records.push(record.promptText);
      },
    });
    const text = JSON.parse(String(fetcher.mock.calls[0]![1]?.body)).contents[0]
      .parts[0].text;
    expect(text).toContain(
      "Scale 0.95. Return PASS if and only if all seven checks are PASS.",
    );
    expect(text).not.toContain("confidence at least 0.95");
    expect(text).toContain(
      "When any check is not PASS, use verdict REJECT or UNCERTAIN. Preserve all opaque graphics.",
    );
    expect(text).toContain(
      "ATTACHED IMAGES IN ORDER: CLEAN_PLATE, ARTWORK, PLACEMENT_REFERENCE, CURRENT_RENDER.",
    );
    expect(records[0]).toContain(text);
  });

  it.each([
    [{}, true],
    [{ frontFaceShape: "UNCERTAIN" }, false],
    [{ artworkIdentity: "FAIL" }, false],
    [{ extraCheck: "PASS" }, false],
  ] as const)(
    "keeps low-confidence self-assessment PASS only for exactly seven passing checks %j",
    async (overrides, valid) => {
      const source = await image();
      const review = JSON.parse(passingReviewPart.text);
      review.confidence = 0.42;
      Object.assign(review.checks, overrides);
      const result = await generateMockupImage(
        await input(async () =>
          Response.json({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: "image/png",
                        data: Buffer.from(source.bytes).toString("base64"),
                      },
                    },
                    { text: JSON.stringify(review) },
                  ],
                },
              },
            ],
          }),
        ),
      );
      expect(result.bytes).toEqual(source.bytes);
      expect(result.selfAssessment).toEqual(valid ? review : undefined);
    },
  );

  it("durably records the exact final body before submitting a paid request", async () => {
    const source = await image();
    const records: import("./image-model-request-record").ImageModelRequestRecord[] =
      [];
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) => {
        expect(records).toHaveLength(1);
        const body = String(init?.body),
          parsed = JSON.parse(body);
        expect(records[0].requestHash).toBe(
          (await import("node:crypto"))
            .createHash("sha256")
            .update(body)
            .digest("hex"),
        );
        expect(records[0].textParts.map((part) => part.text)).toEqual(
          parsed.contents[0].parts
            .filter((part: { text?: string }) => typeof part.text === "string")
            .map((part: { text: string }) => part.text),
        );
        expect(records[0].promptText).toContain(
          "Final failed-check repair instruction",
        );
        expect(JSON.stringify(records)).not.toContain("test-key");
        return Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: Buffer.from(source.bytes).toString("base64"),
                    },
                  },
                ],
              },
            },
          ],
        });
      },
    );
    await generateMockupImage({
      ...(await input(fetcher)),
      prompt:
        "Final failed-check repair instruction\nPreserve the source outline.",
      recordRequest: async (record) => {
        records.push(record);
      },
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("does not pay for an image when durable prompt recording fails", async () => {
    const fetcher = vi.fn();
    await expect(
      generateMockupImage({
        ...(await input(fetcher)),
        recordRequest: async () => {
          throw new Error("AI_PROMPT_WRITE_UNCONFIRMED");
        },
      }),
    ).rejects.toThrow("AI_PROMPT_WRITE_UNCONFIRMED");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "stops before dispatch when prompt recording consumes the deadline (fallback: %s)",
    async (fallback) => {
      const onAttempt = vi.fn();
      const costState = { estimatedCostMicros: 0, hasUnknownCost: false };
      const fetcher = vi.fn(async () => {
        vi.advanceTimersByTime(600);
        return new Response(null, { status: 429 });
      });
      const base = await input(fetcher);
      const backup = {
        ...profile,
        modelId: "backup",
        routeKey: "image.mockup.generate.fallback.backup",
        endpoint: profile.endpoint.replace(profile.modelId, "backup"),
      };
      const recordRequest = vi.fn(async () => {
        if (!fallback || fetcher.mock.calls.length > 0)
          vi.advanceTimersByTime(fallback ? 400 : 1000);
      });
      vi.useFakeTimers({ now: Date.parse("2026-12-20T00:00:00Z") });
      try {
        await expect(
          generateMockupImage({
            ...base,
            profile: {
              ...profile,
              fallbackMaxUnitCostMicros: 500_000,
              fallbackProfiles: [backup],
            },
            recordRequest,
            costState,
            onAttempt,
          }),
        ).rejects.toThrow("MOCKUP_WORKER_DEADLINE");
        expect(recordRequest).toHaveBeenCalledTimes(fallback ? 2 : 1);
        expect(fetcher).toHaveBeenCalledTimes(fallback ? 1 : 0);
        expect(onAttempt).toHaveBeenCalledTimes(fallback ? 1 : 0);
        expect(costState).toEqual({
          estimatedCostMicros: 0,
          hasUnknownCost: false,
        });
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("only gives generation the time left after prompt recording", async () => {
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) => {
        vi.advanceTimersByTime(100);
        init?.signal?.throwIfAborted();
        return new Response(null, { status: 503 });
      },
    );
    const base = await input(fetcher);
    vi.useFakeTimers();
    try {
      await expect(
        generateMockupImage({
          ...base,
          recordRequest: async () => {
            vi.advanceTimersByTime(900);
          },
        }),
      ).rejects.toThrow("MOCKUP_PROVIDER_TIMEOUT");
      expect(fetcher).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it("sends only the source photograph for scene relighting", async () => {
    const source = await image();
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: Buffer.from(source.bytes).toString("base64"),
                    },
                  },
                ],
              },
            },
          ],
          usageMetadata: { promptTokenCount: 8, totalTokenCount: 10 },
        }),
    );
    const result = await generateSceneRelightImage({
      ...(await input(fetcher as typeof fetch)),
      prompt: "Convert the night scene to daylight",
    });

    expect(result.bytes).toEqual(source.bytes);
    expect(result.usage).toEqual({ promptTokenCount: 8, totalTokenCount: 10 });
    const [url, request] = fetcher.mock.calls[0];
    expect(String(url)).toBe(profile.endpoint);
    const payload = JSON.parse(String(request?.body));
    expect(payload.contents[0].parts).toEqual([
      { text: "Convert the night scene to daylight" },
      { text: "CLEAN_PLATE image:" },
      { inlineData: { mimeType: "image/png", data: expect.any(String) } },
    ]);
    expect(payload.generationConfig).toEqual({
      responseModalities: ["IMAGE"],
      imageConfig: { aspectRatio: "4:3" },
    });
  });

  it("validates scene relighting before and after its provider request", async () => {
    const fetcher = vi.fn(async () => Response.json({ candidates: [] }));
    const base = await input(fetcher as typeof fetch);

    await expect(
      generateSceneRelightImage({
        ...base,
        profile: { ...profile, endpoint: "https://example.test/steal" },
      }),
    ).rejects.toThrow("MOCKUP_MODEL_ENDPOINT_INVALID");
    expect(fetcher).not.toHaveBeenCalled();
    await expect(generateSceneRelightImage(base)).rejects.toThrow(
      "MOCKUP_PROVIDER_OUTPUT_INVALID",
    );
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("accounts for a complete paid image response rejected for its aspect ratio", async () => {
    const cleanPlate: MockupProviderImage = {
      bytes: new Uint8Array(
        await sharp({
          create: {
            width: 500,
            height: 397,
            channels: 3,
            background: "#ffffff",
          },
        })
          .png()
          .toBuffer(),
      ),
      mimeType: "image/png",
    };
    const wrongAspect = await sharp({
      create: { width: 1000, height: 806, channels: 3, background: "#ffffff" },
    })
      .png()
      .toBuffer();
    const fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: wrongAspect.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    ) as typeof fetch;
    const costState = { estimatedCostMicros: 0, hasUnknownCost: false };
    const onAttempt = vi.fn();

    await expect(
      generateSceneRelightImage({
        profile,
        apiKey: "test-key",
        prompt: "Convert the scene to daylight",
        cleanPlate,
        fetcher,
        costState,
        onAttempt,
      }),
    ).rejects.toThrow("MOCKUP_OUTPUT_ASPECT_INVALID");
    expect(costState.estimatedCostMicros).toBe(profile.unitCostMicros);
    expect(onAttempt).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "FAILED",
        httpStatus: 200,
        estimatedCostMicros: profile.unitCostMicros,
      }),
    );
  });

  it("submits the frozen prompt and three images to the approved route", async () => {
    const source = await image();
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: Buffer.from(source.bytes).toString("base64"),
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
          usageMetadata: { promptTokenCount: 10, totalTokenCount: 12 },
        }),
    );
    const result = await generateMockupImage(
      await input(fetcher as typeof fetch),
    );
    expect(result.bytes).toEqual(source.bytes);
    expect(result.usage).toEqual({ promptTokenCount: 10, totalTokenCount: 12 });
    const [url, request] = fetcher.mock.calls[0];
    expect(String(url)).toBe(profile.endpoint);
    expect(request?.headers).toEqual(
      expect.objectContaining({ "x-goog-api-key": "test-key" }),
    );
    const payload = JSON.parse(String(request?.body));
    expect(payload.contents[0].parts).toEqual([
      {
        text: "Create the selected sign\nATTACHED IMAGES IN ORDER: CLEAN_PLATE, ARTWORK, PLACEMENT_REFERENCE. Each label identifies only the image immediately after it.",
      },
      { text: "CLEAN_PLATE image:" },
      { inlineData: { mimeType: "image/png", data: expect.any(String) } },
      { text: "ARTWORK image:" },
      { inlineData: { mimeType: "image/png", data: expect.any(String) } },
      { text: "PLACEMENT_REFERENCE image:" },
      { inlineData: { mimeType: "image/png", data: expect.any(String) } },
    ]);
    expect(payload.generationConfig.responseModalities).toEqual([
      "TEXT",
      "IMAGE",
    ]);
  });

  it("parses the image model's seven-check review without changing the image", async () => {
    const source = await image();
    const fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: Buffer.from(source.bytes).toString("base64"),
                  },
                },
                {
                  text: JSON.stringify({
                    verdict: "PASS",
                    confidence: 0.96,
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
      }),
    ) as typeof fetch;

    const result = await generateMockupImage(await input(fetcher));
    expect(result.bytes).toEqual(source.bytes);
    expect(result.selfAssessment).toEqual({
      verdict: "PASS",
      confidence: 0.96,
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
    });
  });

  it("rejects a response that omits the required image", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    verdict: "REJECT",
                    confidence: 0.91,
                    failedChecks: ["frontFaceShape"],
                    failures: [
                      {
                        check: "frontFaceShape",
                        reason:
                          "The original rounded corners were squared off.",
                        fix: "Restore the confirmed corner radius and footprint.",
                      },
                    ],
                    optimizationNotes:
                      "Keep the rounded corners and original size.",
                    checks: {
                      artworkIdentity: "PASS",
                      frontFaceShape: "FAIL",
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
      }),
    ) as typeof fetch;

    await expect(generateMockupImage(await input(fetcher))).rejects.toThrow(
      "MOCKUP_PROVIDER_OUTPUT_INVALID",
    );
  });

  it("keeps an image whose own review did not pass and exposes the feedback", async () => {
    const source = await image();
    const fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: Buffer.from(source.bytes).toString("base64"),
                  },
                },
                {
                  text: JSON.stringify({
                    verdict: "UNCERTAIN",
                    confidence: 0.7,
                    failedChecks: ["sceneConsistency"],
                    failures: [
                      {
                        check: "sceneConsistency",
                        reason:
                          "The wall texture was replaced by a dark patch.",
                        fix: "Preserve the original facade texture and wall seams.",
                      },
                    ],
                    optimizationNotes: "Restore the original wall texture.",
                    checks: {
                      artworkIdentity: "PASS",
                      frontFaceShape: "PASS",
                      oldSignRemoved: "PASS",
                      dayLightsOff: "PASS",
                      nightSignPresent: "PASS",
                      sceneConsistency: "UNCERTAIN",
                      returnAppearance: "PASS",
                    },
                  }),
                },
              ],
            },
          },
        ],
      }),
    ) as typeof fetch;

    const result = await generateMockupImage(await input(fetcher));
    expect(result.bytes).toEqual(source.bytes);
    expect(result.selfAssessment).toMatchObject({
      verdict: "UNCERTAIN",
      failedChecks: ["sceneConsistency"],
      failures: [
        {
          check: "sceneConsistency",
          reason: "The wall texture was replaced by a dark patch.",
          fix: "Preserve the original facade texture and wall seams.",
        },
      ],
      optimizationNotes: "Restore the original wall texture.",
    });
  });

  it("keeps the image when an optional structured review is malformed", async () => {
    const source = await image();
    const fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: '{"confidence": 1, "checks": {"artworkIdentity": "PASS"}}',
                },
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: Buffer.from(source.bytes).toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    ) as typeof fetch;

    const result = await generateMockupImage(await input(fetcher));
    expect(result.bytes).toEqual(source.bytes);
    expect(result.selfAssessment).toBeUndefined();
  });

  it("keeps each model input in its supplied PNG, JPEG or WebP format", async () => {
    const source = await image();
    const cleanPlate: MockupProviderImage = {
      bytes: new Uint8Array(await sharp(source.bytes).jpeg().toBuffer()),
      mimeType: "image/jpeg",
    };
    const artwork: MockupProviderImage = {
      bytes: new Uint8Array(
        await sharp(source.bytes).ensureAlpha().webp().toBuffer(),
      ),
      mimeType: "image/webp",
    };
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: Buffer.from(source.bytes).toString("base64"),
                    },
                  },
                  passingReviewPart,
                ],
              },
            },
          ],
        }),
    );
    await generateMockupImage({
      ...(await input(fetcher as typeof fetch)),
      cleanPlate,
      artwork,
    });
    const payload = JSON.parse(String(fetcher.mock.calls[0]![1]?.body));
    expect(payload.contents[0].parts[2].inlineData.mimeType).toBe("image/jpeg");
    expect(payload.contents[0].parts[4].inlineData.mimeType).toBe("image/webp");
    expect(payload.contents[0].parts[6].inlineData.mimeType).toBe("image/png");
  });

  it("submits prompts longer than 12,000 characters without modifying them", async () => {
    const source = await image();
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: Buffer.from(source.bytes).toString("base64"),
                    },
                  },
                  passingReviewPart,
                ],
              },
            },
          ],
        }),
    );
    const prompt = "x".repeat(12_001);

    await generateMockupImage({
      ...(await input(fetcher as typeof fetch)),
      prompt,
    });

    const payload = JSON.parse(String(fetcher.mock.calls[0][1]?.body));
    expect(payload.contents[0].parts[0]).toEqual({
      text:
        prompt +
        "\nATTACHED IMAGES IN ORDER: CLEAN_PLATE, ARTWORK, PLACEMENT_REFERENCE. Each label identifies only the image immediately after it.",
    });
  });

  it("labels the optional latest render after the frozen reference images", async () => {
    const source = await image();
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        Response.json({
          candidates: [
            {
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: "image/png",
                      data: Buffer.from(source.bytes).toString("base64"),
                    },
                  },
                  passingReviewPart,
                ],
              },
            },
          ],
        }),
    );
    await generateMockupImage({
      ...(await input(fetcher as typeof fetch)),
      currentRender: source,
    });
    const payload = JSON.parse(String(fetcher.mock.calls[0][1]?.body));
    expect(payload.contents[0].parts.slice(-2)).toEqual([
      { text: "CURRENT_RENDER image:" },
      { inlineData: { mimeType: "image/png", data: expect.any(String) } },
    ]);
  });

  it("rejects unapproved or wrong-endpoint profiles before a paid request", async () => {
    const fetcher = vi.fn(async () => Response.json({}));
    const base = await input(fetcher as typeof fetch);
    await expect(
      generateMockupImage({
        ...base,
        profile: {
          ...profile,
          status: "DISABLED",
        } as unknown as MockupModelProfile,
      }),
    ).rejects.toThrow("MOCKUP_MODEL_NOT_APPROVED");
    await expect(
      generateMockupImage({
        ...base,
        profile: { ...profile, endpoint: "https://example.test/steal" },
      }),
    ).rejects.toThrow("MOCKUP_MODEL_ENDPOINT_INVALID");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("allows the pending candidate route for result QA after generation", async () => {
    const source = await image();
    const fetcher = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/png",
                    data: Buffer.from(source.bytes).toString("base64"),
                  },
                },
                passingReviewPart,
              ],
            },
          },
        ],
      }),
    );
    await expect(
      generateMockupImage({
        ...(await input(fetcher as typeof fetch)),
        profile: {
          ...profile,
          modelId: "gemini-nano-banana-2.1",
          status: "PENDING_EVALUATION",
          evaluatedAt: null,
          endpoint:
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent",
        },
      }),
    ).resolves.toMatchObject({ bytes: source.bytes });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("does not use a different pending model as a candidate", async () => {
    const fetcher = vi.fn(async () => Response.json({}));
    await expect(
      generateMockupImage({
        ...(await input(fetcher as typeof fetch)),
        profile: {
          ...profile,
          status: "PENDING_EVALUATION",
          evaluatedAt: null,
        },
      }),
    ).rejects.toThrow("MOCKUP_MODEL_NOT_APPROVED");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("classifies provider rate limiting and malformed output without exposing body", async () => {
    const rateLimited = vi.fn(
      async () => new Response("sensitive provider body", { status: 429 }),
    );
    await expect(
      generateMockupImage(await input(rateLimited as typeof fetch)),
    ).rejects.toThrow("MOCKUP_PROVIDER_RATE_LIMITED");
    const malformed = vi.fn(async () => Response.json({ candidates: [] }));
    await expect(
      generateMockupImage(await input(malformed as typeof fetch)),
    ).rejects.toThrow("MOCKUP_PROVIDER_OUTPUT_INVALID");
  });

  it.each([400, 402, 403, 429, 500, 503])(
    "retains only the safe HTTP %s diagnostic without reading a failed body",
    async (status) => {
      const response = new Response("sensitive provider body with token", {
        status,
      });
      const text = vi.spyOn(response, "text");
      let caught: unknown;
      try {
        await generateMockupImage(
          await input(vi.fn(async () => response) as typeof fetch),
        );
      } catch (error) {
        caught = error;
      }
      expect(mockupProviderHttpStatus(caught)).toBe(status);
      expect(caught).toMatchObject({
        message:
          status === 402
            ? "MOCKUP_PROVIDER_PAYMENT_REQUIRED"
            : status === 429
              ? "MOCKUP_PROVIDER_RATE_LIMITED"
              : "MOCKUP_PROVIDER_FAILED",
      });
      expect(text).not.toHaveBeenCalled();
      expect(JSON.stringify(caught)).not.toContain("sensitive");
      expect(mockupProviderHttpStatus(new Error("secret"))).toBeNull();
    },
  );

  it("keeps only a safe transport category and failure point from fetch errors", async () => {
    const fetchFailure = new TypeError("request failed with secret details", {
      cause: {
        code: "ECONNRESET",
        message: "x-goog-api-key=test-key and user data",
      },
    });
    let caught: unknown;
    try {
      await generateMockupImage(
        await input(
          vi.fn(async () => Promise.reject(fetchFailure)) as typeof fetch,
        ),
      );
    } catch (error) {
      caught = error;
    }

    expect(caught).toMatchObject({ message: "MOCKUP_PROVIDER_REQUEST_FAILED" });
    expect(mockupProviderTransportDiagnostics(caught)).toEqual({
      failurePoint: "FETCH",
      failureCategory: "SOCKET",
    });
    expect(
      JSON.stringify(mockupProviderTransportDiagnostics(caught)),
    ).not.toContain("test-key");
  });

  it("classifies response body stream errors separately from fetch errors", async () => {
    const bodyFailure = new TypeError("sensitive stream details", {
      cause: { code: "ENOTFOUND", message: "private hostname" },
    });
    const fetcher = vi.fn(async () => {
      const response = new Response();
      vi.spyOn(response, "text").mockRejectedValue(bodyFailure);
      return response;
    });
    let caught: unknown;
    try {
      await generateMockupImage(await input(fetcher as typeof fetch));
    } catch (error) {
      caught = error;
    }

    expect(caught).toMatchObject({ message: "MOCKUP_PROVIDER_REQUEST_FAILED" });
    expect(mockupProviderTransportDiagnostics(caught)).toEqual({
      failurePoint: "RESPONSE_BODY",
      failureCategory: "DNS",
    });
    expect(
      JSON.stringify(mockupProviderTransportDiagnostics(caught)),
    ).not.toContain("private hostname");
  });

  it("aborts a slow provider request after the configured timeout", async ({
    onTestFinished,
  }) => {
    // Freeze preparation time, leaving the actual fetch abort timer live.
    vi.useFakeTimers({ toFake: ["Date"] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const waiting = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("aborted", "AbortError"));
          });
        }),
    );
    const base = await input(waiting as typeof fetch);
    await expect(
      generateMockupImage({
        ...base,
        profile: { ...profile, timeoutMs: 5 },
      }),
    ).rejects.toThrow("MOCKUP_PROVIDER_TIMEOUT");
    expect(waiting).toHaveBeenCalledOnce();
  });

  it("aborts a response that stalls while streaming its image body", async ({
    onTestFinished,
  }) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const streaming = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) => {
        const body = new ReadableStream({
          start(controller) {
            init?.signal?.addEventListener("abort", () => {
              controller.error(new DOMException("aborted", "AbortError"));
            });
          },
        });
        return new Response(body, { status: 200 });
      },
    );
    const base = await input(streaming as typeof fetch);
    await expect(
      generateMockupImage({
        ...base,
        profile: { ...profile, timeoutMs: 5 },
      }),
    ).rejects.toThrow("MOCKUP_PROVIDER_TIMEOUT");
  });
});
