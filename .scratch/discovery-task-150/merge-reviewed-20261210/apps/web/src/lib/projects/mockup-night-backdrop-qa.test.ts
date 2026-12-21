import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { hasBroadDarkBackdrop } from "./mockup-night-backdrop-qa";

const width = 240;
const height = 144;
const bounds = { left: 0.25, top: 0.3, right: 0.75, bottom: 0.7 };

async function scene(
  change: (x: number, y: number, source: number) => number,
): Promise<Uint8Array> {
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const source = 85 + ((x + y) % 5);
      raw.fill(change(x, y, source), (y * width + x) * 3, (y * width + x + 1) * 3);
    }
  }
  return new Uint8Array(await sharp(raw, {
    raw: { width, height, channels: 3 },
  }).png().toBuffer());
}

describe("controlled NIGHT no-backer wall check", () => {
  it("rejects a generated dark rectangle that surrounds otherwise bright lettering", async () => {
    const base = await scene((_x, _y, source) => source);
    const candidate = await scene((x, y, source) => {
      if (x >= 48 && x < 192 && y >= 33 && y < 111) {
        if (x >= 75 && x < 165 && y >= 55 && y < 90) return 180;
        return 36;
      }
      return source;
    });
    expect(await hasBroadDarkBackdrop({ base, candidate, bounds })).toBe(true);
  });

  it("allows local letter contact shadows and a bright rear halo", async () => {
    const base = await scene((_x, _y, source) => source);
    const candidate = await scene((x, y, source) => {
      if (x >= 92 && x < 148 && y >= 54 && y < 88) return 150;
      if (x >= 88 && x < 152 && y >= 50 && y < 92) return 105;
      if (x >= 84 && x < 156 && y >= 47 && y < 95) return 65;
      return source;
    });
    expect(await hasBroadDarkBackdrop({ base, candidate, bounds })).toBe(false);
  });

  it("allows the same textured wall with unlit but physically shaded letters", async () => {
    const base = await scene((_x, _y, source) => source);
    const candidate = await scene((x, y, source) =>
      x >= 70 && x < 170 && y >= 55 && y < 90 ? 58 : source,
    );
    expect(await hasBroadDarkBackdrop({ base, candidate, bounds })).toBe(false);
  });

  it("allows a coherent full-scene night exposure", async () => {
    const base = await scene((_x, _y, source) => source);
    const candidate = await scene((_x, _y, source) => source - 44);
    expect(await hasBroadDarkBackdrop({
      base, candidate, bounds, allowGlobalExposureChange: true,
    })).toBe(false);
  });

  it("rejects an extra dark rectangle even when the entire scene becomes night", async () => {
    const base = await scene((_x, _y, source) => source);
    const candidate = await scene((x, y, source) =>
      x >= 48 && x < 192 && y >= 33 && y < 111
        ? source - 74
        : source - 44,
    );
    expect(await hasBroadDarkBackdrop({
      base, candidate, bounds, allowGlobalExposureChange: true,
    })).toBe(true);
  });
});
