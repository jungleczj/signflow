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

/** A generated image already contains unchanged lines; only drafts need an overlay. */
export function textDraftOverlayIds(
  lines: readonly TextLine[],
  renderedLines: readonly Readonly<TextLine>[] = [],
): string[] {
  const renderedById = new Map(renderedLines.map((line) => [line.id, line]));
  const fields = [
    "text",
    "signType",
    "fontFamily",
    "fontWeight",
    "outline",
    "spacing",
    "lighting",
    "mount",
    "material",
    "faceColor",
    "returnColor",
    "ledColor",
  ] as const;
  return lines
    .filter((line) => {
      if (!line.text.trim()) return false;
      const rendered = renderedById.get(line.id);
      return (
        !rendered ||
        fields.some((field) => {
          const value = line[field];
          const previous = rendered[field];
          return field.endsWith("Color")
            ? String(value).toUpperCase() !== String(previous).toUpperCase()
            : value !== previous;
        })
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
  const spacing = bounded(line.spacing, -0.05, 0.15) * PREVIEW_FONT_SIZE;
  if (spacing !== 0 && !("letterSpacing" in context)) {
    throw new Error("TEXT_PREVIEW_LETTER_SPACING_UNAVAILABLE");
  }
  context.letterSpacing = `${spacing}px`;
  const metrics = context.measureText(text);
  const glyphs = [
    {
      advance: metrics.width,
      left: metrics.actualBoundingBoxLeft ?? 0,
      right: metrics.actualBoundingBoxRight ?? metrics.width,
      ascent: metrics.actualBoundingBoxAscent ?? PREVIEW_FONT_SIZE,
      descent: metrics.actualBoundingBoxDescent ?? PREVIEW_FONT_SIZE / 4,
    },
  ];
  const outline = bounded(line.outline, 0, 10);
  const layout = textPreviewCanvasLayout(glyphs, outline, 0);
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
  // Render a whole run so kerning, ligatures and connected scripts stay intact.
  if (outline > 0) context.strokeText(text, layout.originX, layout.baseline);
  context.fillText(text, layout.originX, layout.baseline);
  return {
    id: `text-line:${line.id}`,
    assetUrl: canvas.toDataURL("image/png"),
    widthPixels: layout.width,
    heightPixels: layout.height,
  };
}
