declare module "fontkit" {
  export type GlyphBounds = Readonly<{
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  }>;

  export type Glyph = Readonly<{
    id: number;
    bbox: GlyphBounds;
    path: Readonly<{ toSVG(): string }>;
  }>;

  export type GlyphPosition = Readonly<{
    xAdvance: number;
    yAdvance: number;
    xOffset: number;
    yOffset: number;
  }>;

  export type GlyphRun = Readonly<{
    glyphs: readonly Glyph[];
    positions: readonly GlyphPosition[];
    direction: string;
  }>;

  export type Font = Readonly<{
    unitsPerEm: number;
    hasGlyphForCodePoint(codePoint: number): boolean;
    layout(
      text: string,
      features?: Readonly<Record<string, boolean>>,
    ): GlyphRun;
  }>;

  export function create(buffer: Uint8Array): Font;
}
