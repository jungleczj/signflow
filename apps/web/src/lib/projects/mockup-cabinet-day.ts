import sharp from "sharp";
import { renderCabinetFace } from "./mockup-cabinet-light";
import type { CabinetDraft } from "@signflow/vertical-signage/mockup-cabinet";

type Size = Readonly<{ width: number; height: number }>;
type Face = Size & Readonly<{ left: number; top: number; bytes: Uint8Array }>;

// Only use a front elevation where both horizontal fascia edges can be
// established independently. Never snap the design to the detected seams.
async function frontElevation(
  base: Uint8Array,
  scene: Size,
  box: Face,
): Promise<boolean> {
  const radius = Math.min(24, Math.ceil(box.height * 0.08));
  const top = Math.max(0, box.top - radius - 1);
  const bottom = Math.min(scene.height, box.top + box.height + radius + 1);
  const gray = await sharp(base)
    .extract({ left: box.left, top, width: box.width, height: bottom - top })
    .greyscale()
    .raw()
    .toBuffer();
  for (const edge of [box.top, box.top + box.height]) {
    let continuous = false;
    for (let y = edge - radius; y <= edge + radius; y++) {
      if (y <= top || y >= bottom - 1) continue;
      let rising = 0,
        falling = 0;
      for (let i = 1; i <= 32; i++) {
        const k = (y - top) * box.width + Math.floor((i * box.width) / 33);
        const step = gray[k + box.width]! - gray[k - box.width]!;
        if (step > 18) rising++;
        if (step < -18) falling++;
      }
      if (Math.max(rising, falling) >= 24) {
        continuous = true;
        break;
      }
    }
    if (!continuous) return false;
  }
  return true;
}

/** Render directly from the frozen print at its photo resolution. No model
 * output is used here. The front stays fixed while the rear corners recede
 * toward the principal point. This is a visual estimate, never a survey. */
export async function renderFlushCabinetDay(
  base: Uint8Array,
  scene: Size,
  box: Face,
  cabinet: CabinetDraft,
): Promise<Buffer | null> {
  const { left, top, width, height } = box;
  if (
    cabinet.mode ||
    cabinet.mount !== "flush" ||
    Math.min(width, height) < 24 ||
    !/^#[0-9a-f]{6}$/i.test(cabinet.bodyColor) ||
    !(await frontElevation(base, scene, box))
  )
    return null;
  const pxDepth = (cabinet.depth * width) / cabinet.width;
  const focal = Math.max(scene.width, scene.height) * 1.15;
  const recession = pxDepth / (focal + pxDepth);
  const cx = scene.width / 2 - left,
    cy = scene.height / 2 - top;
  const x0 = cx * recession,
    x1 = width + (cx - width) * recession;
  const y0 = cy * recession,
    y1 = height + (cy - height) * recession;
  // Strong parallax requires the full photographed-perspective path.
  if (
    Math.max(-x0, x1 - width, -y0, y1 - height) >
    Math.min(width, height) * 0.12
  )
    return null;
  const pad = Math.ceil(Math.min(width, height) * 0.2);
  const x = Math.max(0, left - pad),
    y = Math.max(0, top - pad);
  const w = Math.min(scene.width, left + width + pad) - x;
  const h = Math.min(scene.height, top + height + pad) - y;
  const svg = (content: string) =>
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g transform="translate(${left - x} ${top - y})">${content}</g></svg>`,
    );
  const side = (points: string, shade: number) =>
    `<polygon points="${points}" fill="${cabinet.bodyColor}"/><polygon points="${points}" fill="black" opacity="${shade}"/>`;
  const returns = [
    side(`0,0 ${width},0 ${x1},${y0} ${x0},${y0}`, 0.05),
    side(`0,0 0,${height} ${x0},${y1} ${x0},${y0}`, 0.16),
    side(`${width},0 ${width},${height} ${x1},${y1} ${x1},${y0}`, 0.24),
    side(`0,${height} ${width},${height} ${x1},${y1} ${x0},${y1}`, 0.46),
  ].join("");
  const cast = Math.min(pxDepth * 0.12, pad * 0.35);
  const shadow = await sharp(
    svg(
      `<rect x="${x0 + cast / 2}" y="${y0 + cast}" width="${x1 - x0}" height="${y1 - y0}" fill="#100e0a" opacity=".38"/>`,
    ),
  )
    .blur(Math.max(0.5, cast * 0.6))
    .png()
    .toBuffer();
  // The back of the housing meets the wall. Keep the front edge crisp,
  // the lower return darker, and a thin reflected highlight on the fold.
  const seam = svg(
    `<path d="M0 ${height}H${width}" stroke="#b9c3cd" stroke-opacity=".29" stroke-width="${Math.min(1.4, pxDepth * 0.05)}" />`,
  );
  return sharp(base)
    .composite([
      { input: shadow, left: x, top: y },
      { input: svg(returns), left: x, top: y },
      { input: await renderCabinetFace(box.bytes, cabinet, "DAY"), left, top },
      { input: seam, left: x, top: y },
    ])
    .png()
    .toBuffer();
}
