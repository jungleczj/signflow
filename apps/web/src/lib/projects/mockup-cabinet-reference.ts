import sharp from "sharp";
import {
  type CabinetDraft,
  validCabinet,
} from "@signflow/vertical-signage/mockup-cabinet";

// The reference is the complete front face. Returns and mounting hardware
// are specified separately so they never inflate the confirmed footprint.
export function cabinetFace(
  cabinet: CabinetDraft | undefined,
  shape: string,
  content: (viewport: string) => string,
) {
  if (!cabinet) return content(shape);
  if (!validCabinet(cabinet)) throw new Error("MOCKUP_CABINET_INVALID");
  const { width, height, trim, trimColor, artX, artY, artScale } = cabinet;
  const w = width - 2 * trim;
  const h = height - 2 * trim;
  const scale = artScale / 100;
  const x = ((1 - scale) / 2 + artX / 100) * w;
  const y = ((1 - scale) / 2 + artY / 100) * h;
  // Nested image/SVG viewports default to xMidYMid meet. Only the clear
  // opening clips oversized or shifted graphics, including vector glyphs.
  const art = content(
    `x="${x}" y="${y}" width="${w * scale}" height="${h * scale}"`,
  );
  return `<svg ${shape} viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"><rect width="${width}" height="${height}" fill="${trimColor}"/><svg x="${trim}" y="${trim}" width="${w}" height="${h}" overflow="hidden"><rect width="${w}" height="${h}" fill="${cabinet.faceColor ?? "#ffffff"}"/>${art}</svg></svg>`;
}

export function artworkFace(
  cabinet: CabinetDraft | undefined,
  shape: string,
  png: Buffer,
) {
  return cabinetFace(
    cabinet,
    shape,
    (viewport) =>
      `<image ${viewport} href="data:image/png;base64,${png.toString("base64")}"/>`,
  );
}

/** Accept only previously decoded, orientation-normalized model input. */
export async function standaloneCabinetReference(
  cabinet: CabinetDraft,
  source: Uint8Array,
) {
  const scale = 1536 / Math.max(cabinet.width, cabinet.height);
  const width = Math.round(scale * cabinet.width);
  const height = Math.round(scale * cabinet.height);
  if (!(width >= 1 && height >= 1)) throw new Error("MOCKUP_CABINET_INVALID");
  const png = await sharp(source, { limitInputPixels: 40_000_000 })
    .resize({
      width: width * 2,
      height: height * 2,
      fit: "inside",
      withoutEnlargement: true,
    })
    .png()
    .toBuffer();
  const face = artworkFace(
    cabinet,
    `x="0" y="0" width="${width}" height="${height}"`,
    png,
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${face}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
