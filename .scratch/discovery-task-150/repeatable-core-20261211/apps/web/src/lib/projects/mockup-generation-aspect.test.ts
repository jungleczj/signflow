import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  generateMockupImage,
  generateSceneRelightImage,
  type MockupModelProfile,
  type MockupProviderImage,
} from "./mockup-generation-provider";

const profile: MockupModelProfile = {
  routeKey: "image.mockup.generate",
  provider: "GOOGLE",
  modelId: "gemini-nano-banana-2.1",
  status: "APPROVED",
  evaluatedAt: "2026-10-30T00:00:00Z",
  endpoint:
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent",
  timeoutMs: 5_000,
  maxInputBytes: 8_000_000,
  maxOutputBytes: 8_000_000,
  unitCostMicros: 100_000,
};

type Payload = {
  contents: {
    parts: { text?: string; inlineData?: { mimeType: string; data: string } }[];
  }[];
  generationConfig: { imageConfig?: { aspectRatio: string } };
};

const markers = [
  { left: 15, top: 15, color: [255, 0, 0] },
  { left: 514, top: 15, color: [0, 0, 255] },
  { left: 15, top: 905, color: [0, 255, 0] },
  { left: 514, top: 905, color: [255, 255, 0] },
  { left: 264, top: 460, color: [0, 255, 255] },
];

async function photograph(): Promise<MockupProviderImage> {
  const pixels = Buffer.alloc(609 * 1000 * 3, 255);
  for (const marker of markers) {
    for (let y = marker.top; y < marker.top + 80; y += 1) {
      for (let x = marker.left; x < marker.left + 80; x += 1) {
        const offset = (y * 609 + x) * 3;
        for (let channel = 0; channel < 3; channel += 1)
          pixels[offset + channel] = marker.color[channel]!;
      }
    }
  }
  return {
    bytes: new Uint8Array(
      await sharp(pixels, { raw: { width: 609, height: 1000, channels: 3 } })
        .png()
        .toBuffer(),
    ),
    mimeType: "image/png",
  };
}

function imagePart(payload: Payload, label: string): Buffer {
  const parts = payload.contents[0]!.parts;
  const index = parts.findIndex((part) => part.text === `${label} image:`);
  expect(index).toBeGreaterThanOrEqual(0);
  return Buffer.from(parts[index + 1]!.inlineData!.data, "base64");
}

function imageResponse(bytes: Uint8Array): Response {
  return Response.json({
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
    usageMetadata: { promptTokenCount: 8, totalTokenCount: 10 },
  });
}

async function rawPixels(bytes: Uint8Array): Promise<Buffer> {
  return sharp(bytes).removeAlpha().raw().toBuffer();
}

describe("provider canvas restoration for the Sign 3 photograph", () => {
  it("pads the 609×1000 scene and removes only that padding after generation", async () => {
    const source = await photograph();
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) => {
        const payload = JSON.parse(String(init?.body)) as Payload;
        expect(payload.generationConfig.imageConfig?.aspectRatio).toBe("9:16");
        const canvas = imagePart(payload, "CLEAN_PLATE");
        expect(await sharp(canvas).metadata()).toMatchObject({
          width: 612,
          height: 1088,
        });
        const unpadded = await sharp(canvas)
          .extract({ left: 1, top: 44, width: 609, height: 1000 })
          .png()
          .toBuffer();
        expect(
          (await rawPixels(unpadded)).equals(await rawPixels(source.bytes)),
        ).toBe(true);
        return imageResponse(canvas);
      },
    );

    const result = await generateSceneRelightImage({
      profile,
      apiKey: "test-key",
      prompt: "Relight this frozen scene",
      cleanPlate: source,
      fetcher,
    });

    expect(await sharp(result.bytes).metadata()).toMatchObject({
      width: 609,
      height: 1000,
    });
    expect(
      (await rawPixels(result.bytes)).equals(await rawPixels(source.bytes)),
    ).toBe(true);
    expect(result.usage).toEqual({ promptTokenCount: 8, totalTokenCount: 10 });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("keeps legacy noncanonical multi-image inputs and their placement coordinates unchanged", async () => {
    const source = await photograph();
    // Matching dimensions must not make a standalone reference a scene image.
    const artwork = source;
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) => {
        const payload = JSON.parse(String(init?.body)) as Payload;
        expect(payload.generationConfig.imageConfig).toBeUndefined();
        const scene = imagePart(payload, "CLEAN_PLATE");
        expect(scene.equals(Buffer.from(source.bytes))).toBe(true);
        for (const label of ["PLACEMENT_REFERENCE", "CURRENT_RENDER"])
          expect(
            imagePart(payload, label).equals(Buffer.from(source.bytes)),
          ).toBe(true);
        for (const label of ["ARTWORK", "COMPONENT_COLOR_REFERENCE"])
          expect(
            imagePart(payload, label).equals(Buffer.from(artwork.bytes)),
          ).toBe(true);
        return imageResponse(scene);
      },
    );

    const result = await generateMockupImage({
      profile,
      apiKey: "test-key",
      prompt: "Make this sign on the frozen scene",
      cleanPlate: source,
      artwork,
      placementReference: source,
      currentRender: source,
      componentColorReference: artwork,
      fetcher,
    });

    expect(
      (await rawPixels(result.bytes)).equals(await rawPixels(source.bytes)),
    ).toBe(true);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("restores all four photo corners and square markers after a nominal 9:16 output", async () => {
    const source = await photograph();
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) => {
        const payload = JSON.parse(String(init?.body)) as Payload;
        const output = await sharp(imagePart(payload, "CLEAN_PLATE"))
          .resize(768, 1376, { fit: "cover" })
          .png()
          .toBuffer();
        return imageResponse(output);
      },
    );

    const result = await generateSceneRelightImage({
      profile,
      apiKey: "test-key",
      prompt: "Relight this frozen scene",
      cleanPlate: source,
      fetcher,
    });

    expect(await sharp(result.bytes).metadata()).toMatchObject({
      width: 609,
      height: 1000,
    });
    const pixels = await rawPixels(result.bytes);
    for (const marker of markers) {
      const matching: { x: number; y: number }[] = [];
      for (let y = 0; y < 1000; y += 1) {
        for (let x = 0; x < 609; x += 1) {
          const offset = (y * 609 + x) * 3;
          if (
            marker.color.every(
              (value, channel) =>
                Math.abs(pixels[offset + channel]! - value) < 30,
            )
          )
            matching.push({ x, y });
        }
      }
      expect(matching.length).toBeGreaterThan(5_500);
      const xs = matching.map((point) => point.x);
      const ys = matching.map((point) => point.y);
      const left = Math.min(...xs);
      const right = Math.max(...xs);
      const top = Math.min(...ys);
      const bottom = Math.max(...ys);
      expect(Math.abs(left - marker.left)).toBeLessThanOrEqual(4);
      expect(Math.abs(top - marker.top)).toBeLessThanOrEqual(4);
      expect(Math.abs(right - left + 1 - 80)).toBeLessThanOrEqual(3);
      expect(Math.abs(bottom - top + 1 - 80)).toBeLessThanOrEqual(3);
    }
  });

  it("restores canonical multi-image output while preserving its reference coordinates", async () => {
    const source: MockupProviderImage = {
      bytes: new Uint8Array(
        await sharp({
          create: {
            width: 360,
            height: 640,
            channels: 3,
            background: "#123456",
          },
        })
          .png()
          .toBuffer(),
      ),
      mimeType: "image/png",
    };
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, init?: RequestInit) => {
        const payload = JSON.parse(String(init?.body)) as Payload;
        expect(payload.generationConfig.imageConfig?.aspectRatio).toBe("9:16");
        const sourceImage = imagePart(payload, "CLEAN_PLATE");
        expect(sourceImage.equals(Buffer.from(source.bytes))).toBe(true);
        for (const label of [
          "PLACEMENT_REFERENCE",
          "CURRENT_RENDER",
          "ARTWORK",
          "COMPONENT_COLOR_REFERENCE",
        ])
          expect(
            imagePart(payload, label).equals(Buffer.from(source.bytes)),
          ).toBe(true);
        const output = await sharp(sourceImage)
          .resize(768, 1376, { fit: "cover" })
          .png()
          .toBuffer();
        return imageResponse(output);
      },
    );

    const result = await generateMockupImage({
      profile,
      apiKey: "test-key",
      prompt: "Relight this frozen scene",
      cleanPlate: source,
      artwork: source,
      placementReference: source,
      currentRender: source,
      componentColorReference: source,
      fetcher,
    });

    expect(await sharp(result.bytes).metadata()).toMatchObject({
      width: 360,
      height: 640,
    });
    expect(
      (await rawPixels(result.bytes)).equals(await rawPixels(source.bytes)),
    ).toBe(true);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it.each([
    [1024, 1024],
    [1000, 806],
  ])(
    "rejects a %i×%i output that cannot preserve the requested canvas",
    async (width, height) => {
      const source = await photograph();
      const wrongShape = await sharp({
        create: { width, height, channels: 3, background: "white" },
      })
        .png()
        .toBuffer();
      const fetcher = vi.fn(async () => imageResponse(wrongShape));

      await expect(
        generateSceneRelightImage({
          profile,
          apiKey: "test-key",
          prompt: "Relight this frozen scene",
          cleanPlate: source,
          fetcher,
        }),
      ).rejects.toThrow("MOCKUP_OUTPUT_ASPECT_INVALID");
      expect(fetcher).toHaveBeenCalledOnce();
    },
  );

  it("checks the padded PNG byte limit before sending a paid request", async () => {
    const pixels = Buffer.alloc(609 * 1000 * 3);
    for (let i = 0; i < pixels.length; i += 1)
      pixels[i] = (i * 31 + Math.floor(i / 181)) % 256;
    const jpeg = await sharp(pixels, {
      raw: { width: 609, height: 1000, channels: 3 },
    })
      .jpeg({ quality: 45 })
      .toBuffer();
    const fetcher = vi.fn(async () => imageResponse(jpeg));

    await expect(
      generateSceneRelightImage({
        profile: { ...profile, maxInputBytes: jpeg.length },
        apiKey: "test-key",
        prompt: "Relight this frozen scene",
        cleanPlate: { bytes: new Uint8Array(jpeg), mimeType: "image/jpeg" },
        fetcher,
      }),
    ).rejects.toThrow("MOCKUP_MODEL_INPUT_INVALID");
    expect(fetcher).not.toHaveBeenCalled();
  });
});
