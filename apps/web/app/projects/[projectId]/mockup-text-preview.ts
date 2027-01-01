import { isFlatSign } from "@signflow/vertical-signage/mockup-text-composition";
import {
  cabinetSpec,
  validCabinet,
  type CabinetDraft,
} from "@signflow/vertical-signage/mockup-cabinet";
import { TEXT_FONT_FAMILIES, type TextLine } from "./mockup-text-lines-model";
import type { CleanupAfterArtwork } from "./mockups/new/cleanup-controls";

type PreviewGlyphMetrics = Readonly<{
  advance: number;
  left: number;
  right: number;
  ascent: number;
  descent: number;
}>;

const PREVIEW_FONT_SIZE = 100;
const MAX_PREVIEW_WIDTH = 4096;
const PREVIEW_FONTS: ReadonlySet<string> = new Set(TEXT_FONT_FAMILIES);

// Compare only submitted properties. The editor also keeps inactive supports
// and local controls (night view, grouping) that never change a saved image.
function cabinetChanged(draft?: CabinetDraft, saved?: CabinetDraft): boolean {
  if (!draft || !saved) return false;
  if (!validCabinet(draft) || !validCabinet(saved)) return true;
  const current = cabinetSpec(draft).cabinet!;
  const previous = cabinetSpec(saved).cabinet!;
  const keys = new Set([...Object.keys(current), ...Object.keys(previous)]);
  for (const key of keys as Set<keyof CabinetDraft>) {
    if (key.endsWith("Color")) {
      if (
        String(current[key] ?? "#FFFFFF").toUpperCase() !==
        String(previous[key] ?? "#FFFFFF").toUpperCase()
      ) return true;
    } else if (current[key] !== previous[key]) return true;
  }
  return false;
}

/** A generated image already contains unchanged lines; only drafts need an overlay. */
export function textDraftOverlayIds(
  lines: readonly TextLine[],
  renderedLines: readonly Readonly<TextLine & { cabinet?: CabinetDraft }>[] = [],
  cabinets?: ReadonlyMap<string, { value: CabinetDraft }>,
): string[] {
  const renderedById = new Map(renderedLines.map((line) => [line.id, line]));
  const artworkFields = [
    "text",
    "signType",
    "fontFamily",
    "fontWeight",
    "outline",
    "spacing",
    "stackSpacing",
    "faceColor",
  ] as const;
  const constructionFields = [
    "lighting",
    "mount",
    "material",
    "returnColor",
    "ledColor",
  ] as const;
  return lines
    .filter((line) => {
      if (!line.text.trim()) return false;
      const rendered = renderedById.get(line.id);
      if (!rendered) return true;
      const changed = (field: keyof TextLine) =>
        field.endsWith("Color")
          ? String(line[field]).toUpperCase() !== String(rendered[field]).toUpperCase()
          : line[field] !== rendered[field];
      if (artworkFields.some(changed)) return true;
      // Cabinet submission replaces the generic line's lighting, mount,
      // material, return and LED settings with the actual box configuration.
      if (line.signType === "Cabinet/Lightbox Sign") {
        return cabinetChanged(
          cabinets?.get(`text-line:${line.id}`)?.value,
          rendered.cabinet,
        );
      }
      return (
        line.film?.material !== rendered.film?.material ||
        line.film?.color !== rendered.film?.color ||
        line.film?.width !== rendered.film?.width ||
        line.film?.height !== rendered.film?.height ||
        line.support?.width !== rendered.support?.width ||
        line.support?.height !== rendered.support?.height ||
        line.support?.color !== rendered.support?.color ||
        constructionFields.some(field =>
          !(isFlatSign(line.signType) && (field === "lighting" || field === "mount")) && changed(field)
        )
      );
    })
    .map((line) => `text-line:${line.id}`);
}

/** Raster layout only: these pixels never represent measured or production dimensions. */
export function textPreviewCanvasLayout(
  glyphs: readonly PreviewGlyphMetrics[],
  outline: number,
  spacing: number,
) {
  const padding = Math.max(4, outline / 2 + 4);
  let cursor = 0;
  let minimumX = 0;
  let maximumX = 0;
  let ascent = 1;
  let descent = 1;
  const positions: number[] = [];
  glyphs.forEach((glyph, index) => {
    positions.push(cursor);
    minimumX = Math.min(minimumX, cursor - glyph.left);
    maximumX = Math.max(maximumX, cursor + glyph.right);
    ascent = Math.max(ascent, glyph.ascent);
    descent = Math.max(descent, glyph.descent);
    cursor += glyph.advance + (index < glyphs.length - 1 ? spacing : 0);
    minimumX = Math.min(minimumX, cursor);
    maximumX = Math.max(maximumX, cursor);
  });
  const unscaledWidth = Math.max(
    1,
    Math.ceil(maximumX - minimumX + padding * 2),
  );
  const unscaledHeight = Math.max(1, Math.ceil(ascent + descent + padding * 2));
  const scale = Math.min(1, MAX_PREVIEW_WIDTH / unscaledWidth);
  return {
    width: Math.min(
      MAX_PREVIEW_WIDTH,
      Math.max(1, Math.ceil(unscaledWidth * scale)),
    ),
    height: Math.max(1, Math.ceil(unscaledHeight * scale)),
    scale,
    originX: padding - minimumX,
    baseline: padding + ascent,
    positions,
  };
}

export function stackedTextPreviewLayout(
  glyphs: readonly PreviewGlyphMetrics[],
  outline: number,
  step: number,
) {
  const padding = 4 + outline / 2;
  const positions = glyphs.map((glyph) => -glyph.advance / 2);
  const halfWidth = Math.max(
    ...glyphs.map((g) =>
      Math.max(g.advance / 2, g.advance / 2 + g.left, g.right - g.advance / 2),
    ),
  );
  const top = Math.min(0, ...glyphs.map((g, i) => i * step - g.ascent));
  const bottom = Math.max(0, ...glyphs.map((g, i) => i * step + g.descent));
  const width = Math.ceil(halfWidth * 2 + padding * 2);
  const height = Math.ceil(bottom - top + padding * 2);
  const scale = Math.min(
    1,
    MAX_PREVIEW_WIDTH / width,
    MAX_PREVIEW_WIDTH / height,
  );
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    scale,
    originX: width / 2,
    baseline: padding - top,
    positions,
  };
}

function bounded(value: number, minimum: number, maximum: number): number {
  return Number.isFinite(value)
    ? Math.min(maximum, Math.max(minimum, value))
    : minimum;
}

/** Local 2D artwork, deliberately separate from persisted generation candidates. */
export async function textLinePreviewArtwork(
  line: TextLine,
): Promise<CleanupAfterArtwork | null> {
  if (!line.text.trim()) return null;
  if (typeof document === "undefined") {
    throw new Error("TEXT_PREVIEW_CANVAS_UNAVAILABLE");
  }
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("TEXT_PREVIEW_CANVAS_UNAVAILABLE");
  const family = PREVIEW_FONTS.has(line.fontFamily) ? line.fontFamily : "Arial";
  const weight = [300, 400, 500, 600, 700, 800, 900].includes(line.fontWeight)
    ? line.fontWeight
    : 400;
  const font = `${weight} ${PREVIEW_FONT_SIZE}px "${family}"`;
  const text = line.text.slice(0, 200);
  await document.fonts?.load(font, text);
  context.font = font;
  context.textBaseline = "alphabetic";
  const stacked = line.stackSpacing !== undefined;
  const spacing = stacked
    ? 0
    : bounded(line.spacing, -0.05, 0.15) * PREVIEW_FONT_SIZE;
  if (spacing !== 0 && !("letterSpacing" in context)) {
    throw new Error("TEXT_PREVIEW_LETTER_SPACING_UNAVAILABLE");
  }
  context.letterSpacing = `${spacing}px`;
  const runs = stacked
    ? Array.from(
        new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(
          text,
        ),
        (item) => item.segment,
      )
    : [text];
  const glyphs = runs.map((run) => {
    const metrics = context.measureText(run);
    return {
      advance: metrics.width,
      left: metrics.actualBoundingBoxLeft ?? 0,
      right: metrics.actualBoundingBoxRight ?? metrics.width,
      ascent: metrics.actualBoundingBoxAscent ?? PREVIEW_FONT_SIZE,
      descent: metrics.actualBoundingBoxDescent ?? PREVIEW_FONT_SIZE / 4,
    };
  });
  const outline = bounded(line.outline, 0, 10);
  const step = (line.stackSpacing ?? 0) * PREVIEW_FONT_SIZE;
  const layout = stacked
    ? stackedTextPreviewLayout(glyphs, outline, step)
    : textPreviewCanvasLayout(glyphs, outline, 0);
  canvas.width = layout.width;
  canvas.height = layout.height;
  context.scale(layout.scale, layout.scale);
  context.font = font;
  context.textBaseline = "alphabetic";
  context.letterSpacing = `${spacing}px`;
  context.fillStyle = /^#[0-9a-f]{6}$/i.test(line.faceColor)
    ? line.faceColor
    : "#171717";
  context.strokeStyle = context.fillStyle;
  context.lineWidth = outline;
  context.lineJoin = "round";
  // Horizontal text stays in a single run for kerning and ligatures.
  runs.forEach((run, index) => {
    const x = layout.originX + (layout.positions[index] ?? 0);
    const y = layout.baseline + index * step;
    if (outline > 0) context.strokeText(run, x, y);
    context.fillText(run, x, y);
  });
  return {
    id: `text-line:${line.id}`,
    assetUrl: canvas.toDataURL("image/png"),
    ...(stacked ? { stacked: true } : {}),
    widthPixels: layout.width,
    heightPixels: layout.height,
  };
}
