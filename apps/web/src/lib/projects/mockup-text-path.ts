import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { create } from "fontkit";
import type { MockupTextLineInput } from "@signflow/vertical-signage";
import displayFonts from "../../../public/fonts/display-fonts.json";

const FONT_SIZE = 100;
const MAX_PIXELS = 4096;
const FONT_HASHES = new Map<number, string>([
  [400, "1b08e7fc267a5c7e1d614100f604b83e7e8a0be241f0f288faa2b3ac93a683ba"],
  [500, "8c883f63b2c4157d997319f2c8bc6995ed4357ef371940d31ca159004a4aae63"],
  [600, "e7a1aaf7eda9f2fad4131725fa556265ec75ca7b2d756260173a040363e8d4f7"],
  [700, "b37284b5701b6b168dfc770aa1a4ac492106422fd3ba76bc7641e37434e8019c"],
]);

type BundledFont = Readonly<{ file: string; sha256: string }>;

/**
 * Real, hash-pinned font binaries that are the only bytes fontkit ever reads.
 * Inter and the five display faces are OFL (see display-fonts.json / LICENSE.txt).
 * Arial and Georgia were bundled from the Product Owner's local macOS system
 * fonts on 2026-12-13 with explicit authorization to package them. A family's
 * entries are the ONLY real cuts available for it; no face is synthesized.
 */
const FONT_FILES = new Map<string, BundledFont>([
  ...Array.from(
    FONT_HASHES,
    ([weight, sha256]) =>
      [`Inter:${weight}`, { file: `inter/inter-${weight}.ttf`, sha256 }] as const,
  ),
  ...displayFonts.fonts.map(
    (font) => [`${font.family}:${font.weight}`, font] as const,
  ),
  [
    "Arial:400",
    {
      file: "arial/Arial-Regular.ttf",
      sha256:
        "525979822591a3447cfc49d943d6f7683508e25543407871c0ed8fed05fd2bd9",
    },
  ],
  [
    "Arial:700",
    {
      file: "arial/Arial-Bold.ttf",
      sha256:
        "d72db21f9242aedd6b917d8549ad5921766b24d5f8d0becfda2ff4c620b3c2e0",
    },
  ],
  [
    "Arial:900",
    {
      file: "arial/Arial-Black.ttf",
      sha256:
        "7d7db3ad96a31373c1437c6ab14266f6605495544c8e663558b047521174c42e",
    },
  ],
  [
    "Georgia:400",
    {
      file: "georgia/Georgia-Regular.ttf",
      sha256:
        "4f54eb299fccea7f103edeb0d92437359bfd4441811d53222b82b335369f6218",
    },
  ],
  [
    "Georgia:700",
    {
      file: "georgia/Georgia-Bold.ttf",
      sha256:
        "1cfa9abd55be746c798c22ef4eba88fce82257934897404be2dae53ed0a4142a",
    },
  ],
]);
const fontBytes = new Map<string, Promise<Uint8Array>>();
const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
const RTL_CHARACTERS =
  /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff\u{10800}-\u{10fff}\u{1e800}-\u{1eeff}]/u;

function fail(code: string): never {
  throw new Error(code);
}

function hash(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Resolve a family + requested weight to the nearest REAL bundled cut of that
 * same family. No synthetic weight or cross-family fallback: the returned key
 * always points at real hash-pinned bytes, so the frozen fontHash still binds
 * the exact glyph outlines that fontkit will render.
 * Ties round toward the heavier cut (e.g. 800 -> 900 when both exist).
 */
function resolveFont(family: string, weight: number): {
  key: string;
  file: BundledFont;
} {
  if (typeof family !== "string" || !family.trim())
    return fail("MOCKUP_TEXT_FONT_UNAVAILABLE");
  if (!FONT_FILES.has(`${family}:400`) &&
      !Array.from(FONT_FILES.keys()).some((key) => key.startsWith(`${family}:`)))
    return fail("MOCKUP_TEXT_FONT_UNAVAILABLE");
  const cuts = Array.from(FONT_FILES.entries())
    .filter(([key]) => key.startsWith(`${family}:`))
    .map(([key, file]) => ({
      key,
      file,
      weight: Number(key.slice(family.length + 1)),
    }))
    .sort((a, b) => {
      const delta =
        Math.abs(a.weight - weight) - Math.abs(b.weight - weight);
      return delta !== 0 ? delta : b.weight - a.weight;
    });
  const chosen = cuts[0];
  if (!chosen) return fail("MOCKUP_TEXT_FONT_UNAVAILABLE");
  return { key: chosen.key, file: chosen.file };
}

async function loadFontBytes(
  family: string,
  weight: number,
): Promise<Uint8Array> {
  const { key, file } = resolveFont(family, weight);
  const read = async () => {
    // Both supported launch directories resolve to the same allowlisted files.
    // Neither the family nor an arbitrary request path reaches the filesystem.
    for (const directory of [
      resolve(process.cwd(), "public/fonts"),
      resolve(process.cwd(), "apps/web/public/fonts"),
    ]) {
      let bytes: Uint8Array;
      try {
        bytes = await readFile(resolve(directory, file.file));
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === "ENOENT" || code === "ENOTDIR") continue;
        return fail("MOCKUP_TEXT_FONT_UNAVAILABLE");
      }
      if (hash(bytes) !== file.sha256) {
        return fail("MOCKUP_TEXT_FONT_UNAVAILABLE");
      }
      return bytes;
    }
    return fail("MOCKUP_TEXT_FONT_UNAVAILABLE");
  };
  const existing = fontBytes.get(key);
  if (existing) return existing;
  const pending = read();
  fontBytes.set(key, pending);
  try {
    return await pending;
  } catch (error) {
    fontBytes.delete(key);
    throw error;
  }
}

function number(value: number): string {
  if (!Number.isFinite(value)) return fail("MOCKUP_TEXT_LAYOUT_UNSUPPORTED");
  return String(Number(value.toFixed(9)));
}

function validateInput(line: MockupTextLineInput): void {
  if (
    !line ||
    typeof line.text !== "string" ||
    !line.text.trim() ||
    line.text.length > 200 ||
    !Number.isFinite(line.outline) ||
    line.outline < 0 ||
    line.outline > 10 ||
    !Number.isFinite(line.spacing) ||
    line.spacing < -0.05 ||
    line.spacing > 0.15 ||
    (line.stackSpacing !== undefined &&
      (!Number.isFinite(line.stackSpacing) ||
        line.stackSpacing < 0.8 ||
        line.stackSpacing > 2.5)) ||
    typeof line.faceColor !== "string" ||
    !/^#[0-9a-f]{6}$/i.test(line.faceColor)
  ) {
    return fail("MOCKUP_TEXT_INPUT_INVALID");
  }
  // Any bundled family is publishable; an unavailable weight falls back to the
  // nearest real cut of that same family (see resolveFont). Only a wholly
  // unbundled family is still rejected without substitution.
  if (
    !Array.from(FONT_FILES.keys()).some((key) =>
      key.startsWith(`${line.fontFamily}:`),
    )
  ) {
    return fail("MOCKUP_TEXT_FONT_UNAVAILABLE");
  }
  if (/[\p{Cc}\p{Cf}]/u.test(line.text)) {
    return fail("MOCKUP_TEXT_CONTROL_UNSUPPORTED");
  }
  if (RTL_CHARACTERS.test(line.text)) {
    return fail("MOCKUP_TEXT_DIRECTION_UNSUPPORTED");
  }
}

/** Fixed-font geometry for publication; these pixels do not establish measurements. */
export async function renderMockupTextPath(line: MockupTextLineInput): Promise<{
  svg: string;
  widthPixels: number;
  heightPixels: number;
  fontHash: string;
  pathHash: string;
}> {
  validateInput(line);
  const bytes = await loadFontBytes(line.fontFamily, line.fontWeight);
  // Keep Glyph caches local to this run: Fontkit 2 caches each glyph's first
  // codePoints, which must not become another request's cluster metadata.
  const font = create(bytes);
  for (const character of line.text) {
    if (!font.hasGlyphForCodePoint(character.codePointAt(0)!)) {
      return fail("MOCKUP_TEXT_GLYPH_UNAVAILABLE");
    }
  }
  if (!Number.isFinite(font.unitsPerEm) || font.unitsPerEm <= 0) {
    return fail("MOCKUP_TEXT_LAYOUT_UNSUPPORTED");
  }
  const clusters = Array.from(segmenter.segment(line.text));
  const stacked = line.stackSpacing !== undefined;
  const rows = stacked ? clusters.map(({ segment }) => segment) : [line.text];
  const baselineStep = (line.stackSpacing ?? 0) * font.unitsPerEm;
  const spacing = stacked ? 0 : line.spacing * font.unitsPerEm;
  const fontScale = FONT_SIZE / font.unitsPerEm;
  let minimumX = 0;
  let maximumX = 0;
  let minimumY = 0;
  let maximumY = 0;
  let leadingRows = 0;
  let trailingRows = 0;
  const paths: string[] = [];
  rows.forEach((text, row) => {
    if (stacked && !text.trim()) return;
    if (!paths.length) leadingRows = row;
    trailingRows = rows.length - row - 1;
    const run = font.layout(
      text,
      spacing === 0 ? {} : { liga: false, clig: false },
    );
    if (run.direction !== "ltr" || run.glyphs.length !== run.positions.length) {
      return fail("MOCKUP_TEXT_LAYOUT_UNSUPPORTED");
    }
    // Center each independently shaped grapheme by its advance. Font space
    // points up, so successive baselines descend along the negative y axis.
    let cursorX = stacked
      ? -run.positions.reduce((sum, position) => sum + position.xAdvance, 0) / 2
      : 0;
    const cursorY = (leadingRows - row) * baselineStep;
    minimumX = Math.min(minimumX, cursorX);
    minimumY = Math.min(minimumY, cursorY);
    let cluster = -1;
    run.glyphs.forEach((glyph, index) => {
      const position = run.positions[index];
      if (
        glyph.id === 0 ||
        ![
          position.xAdvance,
          position.yAdvance,
          position.xOffset,
          position.yOffset,
        ].every(Number.isFinite) ||
        position.xAdvance < 0 ||
        position.yAdvance !== 0
      ) {
        return fail("MOCKUP_TEXT_LAYOUT_UNSUPPORTED");
      }
      // In the supported LTR runs, an advancing base starts a grapheme;
      // its zero-advance marks keep that base's exact shaped offsets. The count
      // check below rejects any run that cannot prove this tracking contract.
      if (position.xAdvance > 0) cluster += 1;
      if (spacing !== 0 && cluster < 0) {
        return fail("MOCKUP_TEXT_LAYOUT_UNSUPPORTED");
      }
      const tracking = spacing === 0 ? 0 : cluster * spacing;
      const x = cursorX + position.xOffset + tracking;
      const y = cursorY + position.yOffset;
      const path = glyph.path.toSVG();
      if (path) {
        const bounds = glyph.bbox;
        if (!Object.values(bounds).every(Number.isFinite)) {
          return fail("MOCKUP_TEXT_LAYOUT_UNSUPPORTED");
        }
        minimumX = Math.min(minimumX, x + bounds.minX);
        maximumX = Math.max(maximumX, x + bounds.maxX);
        minimumY = Math.min(minimumY, y + bounds.minY);
        maximumY = Math.max(maximumY, y + bounds.maxY);
        paths.push(
          `<path d="${path}" transform="translate(${number(x)} ${number(y)})"/>`,
        );
      }
      cursorX += position.xAdvance;
    });
    if (spacing !== 0 && cluster + 1 !== clusters.length) {
      return fail("MOCKUP_TEXT_LAYOUT_UNSUPPORTED");
    }
    const advance = cursorX + spacing * (clusters.length - 1);
    minimumX = Math.min(minimumX, advance);
    maximumX = Math.max(maximumX, advance);
  });
  if (!paths.length) return fail("MOCKUP_TEXT_LAYOUT_UNSUPPORTED");
  // Blank edge rows reserve a full baseline step outside the ink bounds.
  maximumY += leadingRows * baselineStep;
  minimumY -= trailingRows * baselineStep;
  const padding = 4 + line.outline / 2;
  const unscaledWidth = Math.max(
    1,
    Math.ceil((maximumX - minimumX) * fontScale + padding * 2),
  );
  const unscaledHeight = Math.max(
    1,
    Math.ceil((maximumY - minimumY) * fontScale + padding * 2),
  );
  const scale = Math.min(
    1,
    MAX_PIXELS / unscaledWidth,
    MAX_PIXELS / unscaledHeight,
  );
  const widthPixels = Math.max(1, Math.ceil(unscaledWidth * scale));
  const heightPixels = Math.max(1, Math.ceil(unscaledHeight * scale));
  const fontHash = hash(bytes);
  const color = line.faceColor.toUpperCase();
  // Composition embeds SVGs using their pixel dimensions as the viewBox.
  // For a tall stack, scale the paths too so its last row survives embedding.
  const viewWidth = stacked ? widthPixels : unscaledWidth;
  const viewHeight = stacked ? heightPixels : unscaledHeight;
  const pathScale = stacked ? scale : 1;
  const x = (padding - minimumX * fontScale) * pathScale;
  const y = (padding + maximumY * fontScale) * pathScale;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${widthPixels}" height="${heightPixels}" viewBox="0 0 ${viewWidth} ${viewHeight}" data-font-hash="${fontHash}"><g fill="${color}" stroke="${line.outline > 0 ? color : "none"}" stroke-width="${number(line.outline / fontScale)}" stroke-linejoin="round" transform="matrix(${number(fontScale * pathScale)} 0 0 ${number(-fontScale * pathScale)} ${number(x)} ${number(y)})">${paths.join("")}</g></svg>`;
  return { svg, widthPixels, heightPixels, fontHash, pathHash: hash(svg) };
}
