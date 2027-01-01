import sharp from "sharp";
import type { CabinetDraft } from "@signflow/vertical-signage/mockup-cabinet";

// Illuminate the original print at its native coordinates. The metal lip
// stays passive. Ink on the diffuser attenuates the transmitted light.
export async function renderCabinetFace(
  face: Uint8Array,
  cabinet: CabinetDraft,
  mode: "DAY" | "NIGHT",
) {
  const { data, info } = await sharp(face)
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const trim = cabinet.mode === "face-replacement" ? 0 : cabinet.trim;
  const tx = (width * trim) / cabinet.width;
  const ty = (height * trim) / cabinet.height;
  const pigment = cabinet.faceColor ?? "#ffffff";
  const rgb = [1, 3, 5].map((i) =>
    Number.parseInt(pigment.slice(i, i + 2), 16),
  );
  const metal = [1, 3, 5].map((i) =>
    Number.parseInt(cabinet.trimColor.slice(i, i + 2), 16),
  );
  const peak = Math.max(1, ...rgb);
  const clearWidth = width - 2 * tx;
  const clearHeight = height - 2 * ty;
  const short = Math.min(clearWidth, clearHeight);
  const acrylic = cabinet.material === "Acrylic";
  const edge = Math.max(1, short * (acrylic ? 0.034 : 0.05));
  const day = mode === "DAY";
  const lit = !day && cabinet.light === "internal";
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  // Stable fine finish at source resolution. Keep surface variation below
  // print contrast, with no random changes between views or retries.
  let seed = 17;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5 - ty) / clearHeight;
    const lipY = Math.min(y + 0.5, height - y - 0.5);
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const u = (x + 0.5 - tx) / clearWidth;
      const lipX = Math.min(x + 0.5, width - x - 0.5);
      const d = Math.min(lipX - tx, lipY - ty);
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const grain = seed / 4294967296 - 0.5;
      // The retainer is inside the selected footprint. Model four folded
      // edges with a narrow bevel and a mitred joint at each corner.
      data[i + 3] = 255;
      if (d < 0) {
        const horizontal = lipY / ty < lipX / tx;
        const top = horizontal && y < height / 2;
        const bottom = horizontal && !top;
        const outer = Math.exp(-Math.min(lipX, lipY) / 0.78);
        const inner = Math.exp(d / 0.95);
        const joint = Math.max(0, 1 - Math.abs(lipX - lipY) * 1.3);
        const slope = top ? 1 : bottom ? -1 : x < width / 2 ? 0.48 : -0.38;
        const ambient =
          0.92 + 0.08 * slope + 0.05 * Math.cos(u * 4) - 0.19 * joint;
        const glint = (top ? 11 : 4) + 60 * outer * slope - 24 * inner * slope;
        const bounce = lit ? (bottom ? 46 : 30) * Math.exp(d / edge) : 0;
        for (let k = 0; k < 3; k++) {
          const paint = metal[k]! * ambient + glint + grain * 4;
          data[i + k] = byte(day ? paint : paint * 0.43 + bounce);
        }
        continue;
      }
      if (!day && !lit) {
        for (let k = 0; k < 3; k++) data[i + k] = byte(data[i + k]! * 0.48);
        continue;
      }
      const inset = trim > 0 ? Math.exp(-d / edge) : 0;
      const vertical = (v - 0.5) ** 2 * 4;
      const horizontal = (u - 0.5) ** 2 * 4;
      if (day) {
        // Diffuse skylight, a broad reflection on the plastic and a narrow
        // shadow just inside the upper ledge of the recessed diffuser.
        const shade =
          0.916 -
          0.032 * vertical -
          0.02 * horizontal -
          inset * (v < 0.5 ? 0.075 : 0.042);
        const reflection = Math.exp(
          -(((v - 0.36 + 0.12 * u) / (acrylic ? 0.27 : 0.44)) ** 2),
        );
        const gloss = reflection * (acrylic ? 7 : 4);
        for (let k = 0; k < 3; k++) {
          const value = data[i + k]!;
          const skylight = ((k - 1) * 5 * value) / 255;
          data[i + k] = byte(value * shade + skylight + gloss + grain * 2);
        }
        continue;
      }
      // The diffuser is the emitter. Its central band transmits more than
      // the corners. Leave tonal headroom so the lens still has curvature.
      const transmission =
        1 -
        0.083 * vertical -
        0.032 * horizontal -
        0.065 * inset +
        0.018 * Math.exp(-((vertical - 0.6) ** 2) / 0.045);
      let difference = 0;
      for (let k = 0; k < 3; k++)
        difference = Math.max(difference, Math.abs(rgb[k]! - data[i + k]!));
      const substrate = Math.max(0, 1 - difference / 55);
      for (let k = 0; k < 3; k++) {
        const value = data[i + k]!;
        const illuminated = 58 + (197 * rgb[k]!) / peak;
        const ink = Math.min(255, value * (1.06 + (0.18 * value) / 255));
        const tint = (1 - k) * 6 * (vertical + 0.7 * horizontal) * substrate;
        data[i + k] = byte(
          transmission * (illuminated * substrate + ink * (1 - substrate)) +
            tint +
            grain * 1.5,
        );
      }
    }
  }
  return sharp(data, { raw: info }).png().toBuffer();
}

// Transfer broad illumination, never the provider's windows, lettering or
// building edges. Use the installed DAY as the reflectance reference. Mask
// the face on both small grids so shrinking or dimming it cannot change the
// ambient estimate. The full-resolution DAY pixels never move.
export async function relightMountedScene(
  day: Uint8Array,
  reference: Uint8Array,
  box: { left: number; top: number; width: number; height: number },
) {
  const { data, info } = await sharp(day)
    .toColourspace("srgb")
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const lightGrid = async (input: Uint8Array) => {
    const { data: grid, info: size } = await sharp(input)
      .resize({
        width: 192,
        height: 192,
        fit: "inside",
        withoutEnlargement: true,
        kernel: "linear",
      })
      .toColourspace("srgb")
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width, height, channels } = size;
    const sx = width / info.width;
    const sy = height / info.height;
    const left = Math.floor(box.left * sx);
    const right = Math.ceil((box.left + box.width) * sx);
    const bottom = Math.ceil((box.top + box.height) * sy);
    for (let y = Math.floor(box.top * sy); y < bottom; y++)
      grid.fill(0, (y * width + left) * 3, (y * width + right) * 3);
    return sharp(grid, { raw: { width, height, channels } })
      .blur(6)
      .raw()
      .toBuffer({ resolveWithObject: true });
  };
  const [base, target] = await Promise.all([
    lightGrid(day),
    lightGrid(reference),
  ]);
  // Store per-channel gain at 1/128 precision, bounded to preserve texture.
  for (let i = 0; i < base.data.length; i++) {
    const ratio = (target.data[i]! + 1) / (base.data[i]! + 1);
    base.data[i] = Math.round(128 * Math.max(0.125, Math.min(1.8, ratio)));
  }
  const exposure = await sharp(base.data, { raw: base.info })
    .resize(info.width, info.height, { fit: "fill", kernel: "linear" })
    .raw()
    .toBuffer();
  for (let i = 0; i < data.length; i++)
    data[i] = Math.min(255, Math.round((data[i]! * exposure[i]!) / 128));
  return sharp(data, { raw: info }).png().toBuffer();
}

// Preserve the provider's full-frame illumination and surface texture.
// Light reflected from the opening falls off rapidly below the housing.
// Never resize, sample or reposition a provider-generated sign.
export async function renderMountedCabinet(
  environment: Uint8Array,
  scene: { width: number; height: number },
  box: {
    left: number;
    top: number;
    width: number;
    height: number;
    bytes: Uint8Array;
  },
  cabinet: CabinetDraft,
  mode: "DAY" | "NIGHT",
) {
  const { left, top, width, height } = box;
  const face = await renderCabinetFace(box.bytes, cabinet, mode);
  const layers: sharp.OverlayOptions[] = [];
  if (mode === "NIGHT" && cabinet.light === "internal") {
    const pad = Math.min(96, Math.ceil(Math.min(width, height) * 0.34));
    const region = {
      left: Math.max(0, left - pad),
      top: Math.max(0, top - pad),
      width:
        Math.min(scene.width, left + width + pad) - Math.max(0, left - pad),
      height:
        Math.min(scene.height, top + height + pad) - Math.max(0, top - pad),
    };
    const { data, info } = await sharp(environment)
      .extract(region)
      .toColourspace("srgb")
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const pigment = cabinet.faceColor ?? "#FFFFFF";
    const tint = [1, 3, 5].map((i) =>
      Number.parseInt(pigment.slice(i, i + 2), 16),
    );
    const peak = Math.max(1, ...tint);
    for (let y = 0; y < info.height; y++) {
      const v = region.top + y + 0.5 - top;
      for (let x = 0; x < info.width; x++) {
        const u = region.left + x + 0.5 - left;
        const d = Math.hypot(
          Math.max(0, -u, u - width),
          Math.max(0, -v, v - height),
        );
        if (d === 0 || d >= pad) continue;
        const strength = (v >= height ? 0.19 : 0.045) * (1 - d / pad) ** 2;
        for (let k = 0; k < 3; k++) {
          const i = (y * info.width + x) * 3 + k;
          const value = data[i]!;
          data[i] = Math.round(
            value + (255 - value) * strength * (0.3 + (0.7 * tint[k]!) / peak),
          );
        }
      }
    }
    layers.push({ input: data, raw: info, left: region.left, top: region.top });
  }
  layers.push({
    input: face,
    left,
    top,
  });
  return sharp(environment).composite(layers).png().toBuffer();
}

// This is an isolated material swatch for the provider, never a site
// photograph or a generated candidate. Only the swatch can be downsampled.
export async function cabinetLightSample(
  face: Uint8Array,
  cabinet: CabinetDraft,
) {
  const panel = await sharp(await renderCabinetFace(face, cabinet, "NIGHT"))
    .resize({
      width: 480,
      height: 180,
      fit: "inside",
      withoutEnlargement: true,
    })
    .png()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = panel.info;
  const pad = Math.max(18, Math.round(height * 0.42));
  const surface = Buffer.alloc((width + pad * 2) * (height + pad * 2) * 3);
  for (let y = -pad; y < height + pad; y++) {
    for (let x = -pad; x < width + pad; x++) {
      const dx = Math.max(0, -x, x - width);
      const dy = Math.max(0, -y, y - height);
      const falloff = Math.exp((-Math.hypot(dx, dy) * 3) / pad);
      const reflection =
        cabinet.light === "internal" ? (y >= height ? 95 : 56) * falloff : 0;
      const i = ((y + pad) * (width + pad * 2) + x + pad) * 3;
      surface[i] = 13 + reflection;
      surface[i + 1] = 20 + reflection;
      surface[i + 2] = 32 + reflection;
    }
  }
  return sharp(surface, {
    raw: { width: width + 2 * pad, height: height + 2 * pad, channels: 3 },
  })
    .composite([{ input: panel.data, left: pad, top: pad }])
    .png()
    .toBuffer();
}
