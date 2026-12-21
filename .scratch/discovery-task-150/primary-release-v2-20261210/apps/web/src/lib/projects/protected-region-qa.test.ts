import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { verifyProtectedPixels } from "./protected-region-qa";

async function png(pixels: readonly number[]): Promise<Uint8Array> {
  return new Uint8Array(
    await sharp(Buffer.from(pixels), {
      raw: { width: 2, height: 2, channels: 4 },
    })
      .png()
      .toBuffer(),
  );
}

describe("protected-region cleanup QA", () => {
  it("accepts changes inside the white remove mask while protected pixels stay exact", async () => {
    const source = await png([
      100, 100, 100, 255, 100, 100, 100, 255, 100, 100, 100, 255, 100, 100, 100,
      255,
    ]);
    const output = await png([
      240, 240, 240, 255, 100, 100, 100, 255, 100, 100, 100, 255, 100, 100, 100,
      255,
    ]);
    const mask = await png([
      255, 255, 255, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255,
    ]);

    await expect(
      verifyProtectedPixels({ source, output, removeMask: mask }),
    ).resolves.toMatchObject({ accepted: true, protectedChangedPixelRatio: 0 });
  });

  it("rejects a structural change outside the selected remove mask", async () => {
    const source = await png([
      100, 100, 100, 255, 100, 100, 100, 255, 100, 100, 100, 255, 100, 100, 100,
      255,
    ]);
    const output = await png([
      240, 240, 240, 255, 220, 220, 220, 255, 100, 100, 100, 255, 100, 100, 100,
      255,
    ]);
    const mask = await png([
      255, 255, 255, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255,
    ]);

    await expect(
      verifyProtectedPixels({ source, output, removeMask: mask }),
    ).resolves.toMatchObject({ accepted: false });
  });

  it.each([0, 1, 2, 3])(
    "rejects a one-byte change in protected RGBA channel %i",
    async (channel) => {
      const pixels = [
        100, 100, 100, 255, 100, 100, 100, 255, 100, 100, 100, 255, 100, 100,
        100, 255,
      ];
      const outputPixels = [...pixels];
      outputPixels[4 + channel] -= 1;
      await expect(
        verifyProtectedPixels({
          source: await png(pixels),
          output: await png(outputPixels),
          removeMask: await png([
            255, 255, 255, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255,
          ]),
        }),
      ).resolves.toMatchObject({
        accepted: false,
        protectedChangedPixelRatio: 1 / 3,
      });
    },
  );

  it.each(
    [
      [0, 0, 0, 0],
      [255, 255, 255, 255],
      [255, 128, 0, 0],
      [255, 254, 0, 0],
    ].map((values) => ({ values })),
  )("rejects empty, full or nonbinary masks %#", async ({ values }) => {
    const source = await png(Array(16).fill(255));
    await expect(
      verifyProtectedPixels({
        source,
        output: source,
        removeMask: await png(
          values.flatMap((value) => [value, value, value, 255]),
        ),
      }),
    ).resolves.toMatchObject({ accepted: false });
  });

  it("fails closed for corrupt bytes and mismatched dimensions", async () => {
    const source = await png(Array(16).fill(255));
    const small = new Uint8Array(
      await sharp({
        create: { width: 1, height: 1, channels: 4, background: "white" },
      })
        .png()
        .toBuffer(),
    );
    for (const output of [small, new Uint8Array([1, 2, 3])]) {
      await expect(
        verifyProtectedPixels({ source, output, removeMask: source }),
      ).resolves.toMatchObject({ accepted: false });
    }
  });

  it("does not treat transparent white pixels as authorization", async () => {
    const source = await png(Array(16).fill(255));
    const mask = await png([
      255, 255, 255, 0, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255,
    ]);
    await expect(
      verifyProtectedPixels({ source, output: source, removeMask: mask }),
    ).resolves.toMatchObject({ accepted: false });
  });
});
