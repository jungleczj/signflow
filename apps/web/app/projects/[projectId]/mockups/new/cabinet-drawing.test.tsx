import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { DEFAULT_CABINET, type CabinetDraft } from "./cabinet-draft";
import { CabinetDrawing } from "./cabinet-drawing";

const draft: CabinetDraft = {
  ...DEFAULT_CABINET,
  width: 96,
  height: 36,
  trim: 2,
};
const props = { value: draft, artworkUrl: "/artwork/logo.svg", night: false };
const render = (
  changes: Partial<CabinetDraft> = {},
  section = false,
  night = false,
) =>
  renderToStaticMarkup(
    <CabinetDrawing
      {...props}
      value={{ ...draft, ...changes }}
      section={section}
      night={night}
    />,
  );

describe("Cabinet drawing", () => {
  it("never draws invalid draft geometry", () => {
    expect(render({ height: NaN })).toBe("");
    expect(render({ trim: 18 }, true)).toBe("");
    expect(render({ mount: "raceway", railDepth: 0 })).toBe("");
  });
  it("clips artwork to the visible opening while leaving the enclosure unchanged", () => {
    const normal = render();
    const shifted = render({ artScale: 150, artX: 25, artY: -25 });
    expect(normal).toContain('href="/artwork/logo.svg"');
    expect(normal).toContain('preserveAspectRatio="xMidYMid meet"');
    expect(normal).toContain('clip-path="url(#');
    expect(normal).toContain('x="-46" y="-16" width="92" height="32"');
    expect(shifted).toContain('x="-46" y="-32" width="138" height="48"');
    expect(shifted.split("<image")[0]).toEqual(normal.split("<image")[0]);
    expect(render({ trim: 3 })).toContain(
      'x="-45" y="-15" width="90" height="30"',
    );
  });

  it("lights the diffuser from inside and keeps opaque artwork separate", () => {
    expect(render({}, false, true)).toContain('data-lit="true"');
    expect(render({}, false, true)).toContain('data-part="diffuser"');
    expect(render({}, true, true)).toContain('data-part="light-path"');
    expect(render({}, true, false)).toContain('data-part="led"');
    expect(render({}, true, false)).not.toContain('data-part="light-path"');
    expect(render({ light: "off" }, true, true)).not.toContain(
      'data-part="led"',
    );
    expect(render({ light: "off" }, false, true)).toContain('data-lit="false"');
    expect(render({}, true, true)).not.toContain("<image");
  });

  it.each([true, false])(
    "renders only the selected support (section %s)",
    (section) => {
      expect(render({}, section)).not.toContain("data-support=");
      expect(render({ mount: "backer" }, section)).toContain(
        'data-support="backer"',
      );
      expect(render({ mount: "raceway" }, section)).toContain(
        'data-support="raceway"',
      );
      expect(render({ mount: "raceway" }, section)).not.toEqual(
        render({ mount: "raceway", railHeight: 11 }, section),
      );
      const withBoard = render({ mount: "backer" }, section);
      const thickBoard = render({ mount: "backer", boardDepth: 4 }, section);
      const deepBody = render({ depth: 8 }, section);
      if (section) {
        expect(thickBoard).not.toEqual(withBoard);
        expect(deepBody).not.toEqual(render({}, true));
      } else {
        expect(thickBoard).toEqual(withBoard);
        expect(deepBody).toEqual(render());
      }
    },
  );

  it.each([true, false])(
    "keeps front artwork planar with exact support offsets (on photo %s)",
    (onPhoto) => {
      const front = (depth: number) =>
        renderToStaticMarkup(
          <CabinetDrawing
            {...props}
            value={{ ...draft, depth, mount: "raceway", mountX: 3, mountY: -1 }}
            onPhoto={onPhoto}
          />,
        );
      expect(front(6)).toContain('data-part="trim"');
      expect(front(6)).toContain(
        'data-support="raceway" transform="translate(3 -1)"',
      );
      expect(front(6)).not.toContain('data-part="body"');
      expect(front(6)).not.toContain("<path");
      expect(front(6)).toBe(front(12));
    },
  );

  it("lights the tinted opening, with no spill on the trim or outside the draft", async () => {
    const pixels = async (night: boolean, light: CabinetDraft["light"]) => {
      const svg = renderToStaticMarkup(
        <CabinetDrawing
          value={{
            ...draft,
            light,
            faceColor: "#6e4e4f",
            trimColor: "#226ec2",
          }}
          night={night}
        />,
      );
      // Render at 10 pixels per inch. At 1 px/in the fractional viewBox
      // blends the 2-inch trim with the aperture in a single pixel.
      const scale = 10;
      const { data, info } = await sharp(Buffer.from(svg), {density:72 * scale})
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      return (x: number, y: number) => {
        const index =
          (Math.round(info.height / 2 + y * scale) * info.width +
            Math.round(info.width / 2 + x * scale)) *
          4;
        return Array.from(data.subarray(index, index + 4));
      };
    };
    const day = await pixels(false, "internal");
    const night = await pixels(true, "internal");
    const off = await pixels(true, "off");
    for (const x of [-39, 0, 39]) {
      expect(day(x, 0)).toEqual([110, 78, 79, 255]);
      expect(night(x, 0)[0]).toBeGreaterThan(220);
      expect(night(x, 0)[1]).toBeGreaterThan(153);
      expect(night(x, 0)[0]).toBeGreaterThan(night(x, 0)[1]!);
      expect(off(x, 0)[0]).toBeLessThan(day(x, 0)[0]!);
    }
    expect(night(0, -17)).toEqual(off(0, -17));
    for (const sample of [day, night, off]) {
      expect(sample(-51, 0)[3]).toBe(0);
      expect(sample(0, 21)[3]).toBe(0);
    }
  });

  it("scopes SVG IDs to each instance, preserving the supplied text as text", () => {
    const html = renderToStaticMarkup(
      <>
        <CabinetDrawing value={draft} night={false} artworkText="Deli & Co" />
        <CabinetDrawing value={draft} night={true} artworkText="Deli & Co" />
      </>,
    );
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
    expect(ids.length).toBeGreaterThan(1);
    expect(new Set(ids).size).toBe(ids.length);
    expect(html.match(/Deli &amp; Co/g)).toHaveLength(2);
    expect(html).not.toContain("<image");
  });
});
