import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { DEFAULT_CABINET } from "@signflow/vertical-signage/mockup-cabinet";
import { renderCabinetFace } from "./mockup-cabinet-light";

describe("frozen cabinet material", () => {
  it("keeps the selected metal, tinted substrate and print at the same coordinates under both exposures", async () => {
    const source = await sharp(
      Buffer.from(
        '<svg width="288" height="96"><rect width="288" height="96" fill="#6e4e4f"/><rect x="60" y="20" width="9" height="54" fill="#133567"/></svg>',
      ),
    )
      .png()
      .toBuffer();
    const options = {
      ...DEFAULT_CABINET,
      trimColor: "#b0b9c3",
      faceColor: "#6e4e4f",
    };
    const day = await renderCabinetFace(source, options, "DAY");
    expect(day.equals(await renderCabinetFace(source, options, "DAY"))).toBe(
      true,
    );
    const matte = await renderCabinetFace(
      source,
      { ...options, material: "Polycarbonate" },
      "DAY",
    );
    expect(day.equals(matte)).toBe(false);

    for (const face of [
      day,
      matte,
      await renderCabinetFace(source, options, "NIGHT"),
    ]) {
      const { data, info } = await sharp(face)
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect([info.width, info.height, info.channels]).toEqual([288, 96, 4]);
      const sample = (x: number, y: number) => {
        const i = (y * 288 + x) * 4;
        return [...data.subarray(i, i + 4)] as [number, number, number, number];
      };
      for (const x of [0, 3, 284, 287]) {
        const [red, , blue, alpha] = sample(x, 40);
        expect(alpha).toBe(255);
        expect(blue).toBeGreaterThan(red);
      }
      for (const x of [4, 59, 69, 283]) {
        const [red, , blue] = sample(x, 40);
        expect(red).toBeGreaterThan(blue);
        if (face !== day && face !== matte) expect(red).toBeGreaterThan(220);
      }
      for (const x of [60, 68]) {
        const [red, , blue] = sample(x, 40);
        expect(blue - red).toBeGreaterThan(60);
      }
    }
  });
});
