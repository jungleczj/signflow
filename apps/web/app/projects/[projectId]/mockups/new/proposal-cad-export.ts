import {
  formatProposalDimension,
  validProposalDimension,
} from "./proposal-details-model";
import type { ProposalDetailsProps } from "./proposal-details";

type Rect = Readonly<{ x: number; y: number; width: number; height: number }>;
type FrontRect = Rect & Readonly<{ text: string; element?: ProposalElement }>;
type ArtworkSegment = Readonly<{
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}>;

const cleanText = (value: string | null | undefined): string =>
  String(value ?? "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);

const pair = (code: number, value: string | number): string =>
  `${code}\n${value}\n`;

function line(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  layer: string,
): string {
  return (
    pair(0, "LINE") +
    pair(8, layer) +
    pair(10, x1.toFixed(4)) +
    pair(20, y1.toFixed(4)) +
    pair(30, 0) +
    pair(11, x2.toFixed(4)) +
    pair(21, y2.toFixed(4)) +
    pair(31, 0)
  );
}

function text(x: number, y: number, value: string, layer = "NOTES"): string {
  return (
    pair(0, "TEXT") +
    pair(8, layer) +
    pair(10, x.toFixed(4)) +
    pair(20, y.toFixed(4)) +
    pair(30, 0) +
    pair(40, 2.5) +
    pair(1, cleanText(value))
  );
}

/** R12 TEXT with group codes 72/73 so the value is centred on its point. */
function centeredText(
  x: number,
  y: number,
  value: string,
  height: number,
  layer: string,
): string {
  const px = x.toFixed(4);
  const py = y.toFixed(4);
  return (
    pair(0, "TEXT") +
    pair(8, layer) +
    pair(10, px) +
    pair(20, py) +
    pair(30, 0) +
    pair(40, height.toFixed(4)) +
    pair(1, cleanText(value)) +
    pair(72, 1) +
    pair(73, 2) +
    pair(11, px) +
    pair(21, py) +
    pair(31, 0)
  );
}

/** Rotated dimension text for the vertical size line. */
function rotatedText(
  x: number,
  y: number,
  value: string,
  layer = "DIMS",
): string {
  return (
    pair(0, "TEXT") +
    pair(8, layer) +
    pair(10, x.toFixed(4)) +
    pair(20, y.toFixed(4)) +
    pair(30, 0) +
    pair(40, 2) +
    pair(1, cleanText(value)) +
    pair(50, 90)
  );
}

function rectLines(rect: Rect, layer: string): string {
  const { x, y, width, height } = rect;
  return (
    line(x, y, x + width, y, layer) +
    line(x + width, y, x + width, y + height, layer) +
    line(x + width, y + height, x, y + height, layer) +
    line(x, y + height, x, y, layer)
  );
}

/** Horizontal dimension line below a rect, with extension lines and arrows. */
function horizontalDimension(rect: Rect): string {
  const y = rect.y - 8;
  const tick = Math.max(0.6, Math.min(2, rect.width * 0.05));
  return (
    line(rect.x, rect.y - 1, rect.x, y - tick, "DIMS") +
    line(
      rect.x + rect.width,
      rect.y - 1,
      rect.x + rect.width,
      y - tick,
      "DIMS",
    ) +
    line(rect.x, y, rect.x + rect.width, y, "DIMS") +
    line(rect.x, y, rect.x + tick, y + tick * 0.35, "DIMS") +
    line(rect.x, y, rect.x + tick, y - tick * 0.35, "DIMS") +
    line(
      rect.x + rect.width,
      y,
      rect.x + rect.width - tick,
      y + tick * 0.35,
      "DIMS",
    ) +
    line(
      rect.x + rect.width,
      y,
      rect.x + rect.width - tick,
      y - tick * 0.35,
      "DIMS",
    ) +
    centeredText(
      rect.x + rect.width / 2,
      y - 3,
      formatProposalDimension(rect.width),
      2,
      "DIMS",
    )
  );
}

/** Vertical dimension line to the right of a rect. */
function verticalDimension(rect: Rect): string {
  const x = rect.x + rect.width + 8;
  const tick = Math.max(0.6, Math.min(2, rect.height * 0.05));
  return (
    line(rect.x + rect.width + 1, rect.y, x + tick, rect.y, "DIMS") +
    line(
      rect.x + rect.width + 1,
      rect.y + rect.height,
      x + tick,
      rect.y + rect.height,
      "DIMS",
    ) +
    line(x, rect.y, x, rect.y + rect.height, "DIMS") +
    line(x, rect.y, x + tick * 0.35, rect.y + tick, "DIMS") +
    line(x, rect.y, x - tick * 0.35, rect.y + tick, "DIMS") +
    line(
      x,
      rect.y + rect.height,
      x + tick * 0.35,
      rect.y + rect.height - tick,
      "DIMS",
    ) +
    line(
      x,
      rect.y + rect.height,
      x - tick * 0.35,
      rect.y + rect.height - tick,
      "DIMS",
    ) +
    rotatedText(
      x + 3,
      rect.y + rect.height / 2,
      formatProposalDimension(rect.height),
    )
  );
}

function layer(name: string, color: number): string {
  return (
    pair(0, "LAYER") +
    pair(2, name) +
    pair(70, 0) +
    pair(62, color) +
    pair(6, "CONTINUOUS")
  );
}

type ProposalElement = NonNullable<ProposalDetailsProps["elements"]>[number];

/** The actual lettering saved on the mockup, not a generic element label. */
function elementDisplayText(element: ProposalElement): string {
  if (element.textLabel) return cleanText(element.textLabel);
  const match = element.label?.match(/^Line\s+\d+:\s*(.*)$/);
  return match?.[1] ? cleanText(match[1]) : "";
}

/** Use the same measured cards for the button and the downloaded DXF. */
export function proposalCadInput(
  props: ProposalDetailsProps,
): ProposalDetailsProps {
  if (!props.elements?.length) return props;
  const elements = props.elements.filter(
    (element) =>
      (!element.draftArtwork || props.hasReferenceScale === true) &&
      validProposalDimension(element.widthInches) &&
      validProposalDimension(element.heightInches),
  );
  // Do not fall back to an unrelated overall/Primary size after filtering.
  return {
    ...props,
    elements,
    widthInches: elements[0]?.widthInches ?? null,
    heightInches: elements[0]?.heightInches ?? null,
  };
}

function frontRects(props: ProposalDetailsProps): readonly FrontRect[] {
  if (props.elements?.length) {
    let cursor = 0;
    const rects: FrontRect[] = [];
    for (const element of props.elements) {
      if (
        !validProposalDimension(element.widthInches) ||
        !validProposalDimension(element.heightInches)
      )
        continue;
      rects.push({
        x: cursor,
        y: 0,
        width: element.widthInches!,
        height: element.heightInches!,
        text: elementDisplayText(element),
        element,
      });
      cursor += element.widthInches! + 12;
    }
    return rects;
  }
  if (
    validProposalDimension(props.widthInches) &&
    validProposalDimension(props.heightInches)
  ) {
    return [
      {
        x: 0,
        y: 0,
        width: props.widthInches!,
        height: props.heightInches!,
        text: cleanText(props.textLabel),
      },
    ];
  }
  return [];
}

function noteLines(props: ProposalDetailsProps): string[] {
  const notes: string[] = [];
  const materials = [
    props.faceMaterial && `FACE ${props.faceMaterial}`,
    props.returnMaterial && `RETURN ${props.returnMaterial}`,
    props.backingMaterial && `BACKER ${props.backingMaterial}`,
    props.frameMaterial && `FRAME ${props.frameMaterial}`,
  ].filter((value): value is string => Boolean(value));
  if (materials.length) notes.push(materials.join(" | "));
  const colors = [
    props.colors?.face && `FACE ${props.colors.face.toUpperCase()}`,
    props.colors?.return && `RETURN ${props.colors.return.toUpperCase()}`,
    props.colors?.led && `LED ${props.colors.led.toUpperCase()}`,
  ].filter((value): value is string => Boolean(value));
  if (colors.length) notes.push(colors.join(" | "));
  if (props.illumination) notes.push(`ILLUMINATION ${props.illumination}`);
  if (props.mounting) notes.push(`MOUNTING ${props.mounting}`);
  return notes;
}

/**
 * Vectorise the saved artwork's opaque pixels into horizontal scan-line
 * segments. DXF cannot embed a raster image, so tracing the alpha mask is the
 * only way to make the actual sign artwork visible inside a CAD viewer.
 */
export async function readArtworkSegments(
  props: ProposalDetailsProps,
  rect: Rect,
  signal?: AbortSignal,
  crop?: ProposalElement["artworkCrop"],
): Promise<readonly ArtworkSegment[]> {
  if (typeof window === "undefined" || typeof document === "undefined")
    return [];
  if (
    crop &&
    (![crop.left, crop.top, crop.width, crop.height].every(Number.isFinite) ||
      crop.left < 0 ||
      crop.top < 0 ||
      crop.width <= 0 ||
      crop.height <= 0 ||
      crop.left + crop.width > 1.000001 ||
      crop.top + crop.height > 1.000001)
  )
    return [];
  const sources = [props.artworkUrl, props.artworkFallbackUrl].filter(
    (url): url is string => Boolean(url),
  );
  for (const source of new Set(sources)) {
    let objectUrl: string | null = null;
    try {
      const parsed = new URL(source, window.location.origin);
      if (!["http:", "https:", "blob:"].includes(parsed.protocol)) continue;
      // A stalled asset request must not leave the Export CAD button hanging.
      // Bound each source fetch and fall through to the next saved asset.
      const timeout = new AbortController();
      const timer = window.setTimeout(() => timeout.abort(), 4_000);
      const combinedSignal = signal
        ? AbortSignal.any([signal, timeout.signal])
        : timeout.signal;
      let response: Response;
      try {
        response = await fetch(source, {
          credentials: "same-origin",
          signal: combinedSignal,
        });
      } finally {
        window.clearTimeout(timer);
      }
      if (!response.ok || response.type === "opaque") continue;
      const blob = await response.blob();
      objectUrl = URL.createObjectURL(blob);
      const image = new window.Image();
      image.src = objectUrl;
      await image.decode();
      if (signal?.aborted) return [];
      if (!image.naturalWidth || !image.naturalHeight) continue;

      const left = crop ? Math.floor(crop.left * image.naturalWidth) : 0;
      const top = crop ? Math.floor(crop.top * image.naturalHeight) : 0;
      const right = crop
        ? Math.min(
            image.naturalWidth,
            Math.ceil((crop.left + crop.width) * image.naturalWidth),
          )
        : image.naturalWidth;
      const bottom = crop
        ? Math.min(
            image.naturalHeight,
            Math.ceil((crop.top + crop.height) * image.naturalHeight),
          )
        : image.naturalHeight;
      const sourceWidth = right - left;
      const sourceHeight = bottom - top;
      if (sourceWidth < 1 || sourceHeight < 1) continue;
      // Avoid averaging fine cutouts into the surrounding face at preview size.
      // Keep the raster and worst-case scan-line work bounded on mobile.
      const maxSide = 2048;
      const scale = Math.min(1, maxSide / Math.max(sourceWidth, sourceHeight));
      const width = Math.max(1, Math.round(sourceWidth * scale));
      const height = Math.max(1, Math.round(sourceHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) continue;
      context.drawImage(
        image,
        left,
        top,
        sourceWidth,
        sourceHeight,
        0,
        0,
        width,
        height,
      );
      const pixels = context.getImageData(0, 0, width, height).data;

      let minX = width;
      let minY = height;
      let maxX = -1;
      let maxY = -1;
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          if (pixels[(y * width + x) * 4 + 3]! === 0) continue;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      if (maxX < minX || maxY < minY) continue;

      const inkWidth = maxX - minX + 1;
      const inkHeight = maxY - minY + 1;
      // Each confirmed axis has its own reference scale (a photographed face
      // may be foreshortened). Map its ink bounds to both physical dimensions.
      const drawWidth = rect.width;
      const drawHeight = rect.height;
      const originX = rect.x;
      const originY = rect.y;
      const stepX = drawWidth / inkWidth;
      // The outer sampled rows reach the confirmed top/bottom bounds. Visual
      // diagram padding must not shrink the real CAD lettering dimensions.
      const stepY = drawHeight / Math.max(1, inkHeight - 1);

      const segments: ArtworkSegment[] = [];
      for (let y = minY; y <= maxY; y += 1) {
        let runStart: number | null = null;
        for (let x = minX; x <= maxX + 1; x += 1) {
          const opaque = x <= maxX && pixels[(y * width + x) * 4 + 3]! > 0;
          if (opaque && runStart === null) runStart = x;
          if (!opaque && runStart !== null) {
            const cadY = originY + (maxY - y) * stepY;
            if (segments.length >= 60_000)
              throw new Error("CAD_TRACE_TOO_COMPLEX");
            segments.push({
              x1: originX + (runStart - minX) * stepX,
              y1: cadY,
              x2: originX + (x - minX) * stepX,
              y2: cadY,
            });
            if (inkHeight === 1)
              segments.push({
                x1: originX + (runStart - minX) * stepX,
                y1: originY + drawHeight,
                x2: originX + (x - minX) * stepX,
                y2: originY + drawHeight,
              });
            runStart = null;
          }
        }
      }
      if (segments.length) return segments;
    } catch {
      // Try the next saved asset when one source is unreadable.
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (signal?.aborted) return [];
    }
  }
  return [];
}

export function canExportProposalDxf(props: ProposalDetailsProps): boolean {
  return frontRects(props).length > 0;
}

export function proposalDxfFilename(props: ProposalDetailsProps): string {
  const slug = cleanText(props.signName || "sign")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "sign"}-specification.dxf`;
}

/** ASCII DXF R12: front outlines with lettering, dimension lines, section outline and notes. */
export function buildProposalDxf(
  props: ProposalDetailsProps,
  artworkSegments: readonly ArtworkSegment[] = [],
): string {
  const fronts = frontRects(props);
  const maxHeight = Math.max(0, ...fronts.map((rect) => rect.height));
  const maxX = Math.max(0, ...fronts.map((rect) => rect.x + rect.width));
  const sectionX = maxX + 24;
  const sectionY = -maxHeight - 30;
  const depthValue = props.depthInches ?? null;
  const depth = validProposalDimension(depthValue) ? depthValue : null;

  let entities = "";
  for (const rect of fronts) {
    entities += rectLines(rect, "FRONT");
    entities += horizontalDimension(rect);
    entities += verticalDimension(rect);
    if (rect.text) {
      const textHeight = Math.max(
        0.6,
        Math.min(
          rect.height * 0.6,
          (rect.width * 0.9) / Math.max(1, rect.text.length * 0.62),
        ),
      );
      entities += centeredText(
        rect.x + rect.width / 2,
        rect.y + rect.height / 2,
        rect.text,
        textHeight,
        "LETTERS",
      );
    }
  }
  for (const segment of artworkSegments) {
    entities += line(segment.x1, segment.y1, segment.x2, segment.y2, "ARTWORK");
  }
  if (depth !== null && maxHeight > 0) {
    entities += rectLines(
      { x: sectionX, y: sectionY, width: depth, height: maxHeight },
      "SECTION",
    );
    entities += line(
      sectionX - 3,
      sectionY,
      sectionX - 3,
      sectionY + maxHeight,
      "SECTION",
    );
  }

  entities += text(
    0,
    maxHeight + 8,
    `${props.signName || "Sign"} | ${props.signType || "Sign type not specified"}`,
  );
  if (fronts.length) {
    const width = fronts.reduce((sum, rect) => sum + rect.width, 0);
    const widthLabel =
      fronts.length === 1
        ? fronts[0]!.width
        : fronts.reduce((max, rect) => Math.max(max, rect.width), 0);
    entities += text(
      0,
      maxHeight + 4,
      `SIZE ${formatProposalDimension(widthLabel)} W x ${formatProposalDimension(maxHeight)} H${fronts.length > 1 ? ` | ${fronts.length} ELEMENTS` : ""}${fronts.length > 1 ? ` | TOTAL W ${formatProposalDimension(width)}` : ""}`,
    );
  }
  if (depth !== null) {
    entities += text(
      sectionX,
      sectionY - 6,
      `DEPTH ${formatProposalDimension(depth)}`,
    );
  }
  noteLines(props).forEach((note, index) => {
    entities += text(0, sectionY - 10 - index * 4, note);
  });
  entities += text(
    0,
    sectionY - 14 - noteLines(props).length * 4,
    `ACCURACY ${props.accuracy || "VISUAL_ONLY"} | UNITS INCHES | NOT FOR FABRICATION`,
  );

  const layerTable =
    pair(0, "TABLE") +
    pair(2, "LAYER") +
    pair(70, 7) +
    layer("FRONT", 7) +
    layer("ARTWORK", 2) +
    layer("SECTION", 1) +
    layer("LETTERS", 3) +
    layer("DIMS", 4) +
    layer("NOTES", 8) +
    pair(0, "ENDTAB");

  return (
    pair(0, "SECTION") +
    pair(2, "HEADER") +
    pair(9, "$ACADVER") +
    pair(1, "AC1009") +
    pair(9, "$MEASUREMENT") +
    pair(70, 1) +
    pair(0, "ENDSEC") +
    pair(0, "SECTION") +
    pair(2, "TABLES") +
    layerTable +
    pair(0, "ENDSEC") +
    pair(0, "SECTION") +
    pair(2, "ENTITIES") +
    entities +
    pair(0, "ENDSEC") +
    pair(0, "EOF")
  );
}

export async function downloadProposalDxf(
  props: ProposalDetailsProps,
): Promise<void> {
  if (!canExportProposalDxf(props)) return;
  const fronts = frontRects(props);
  const artworkSegments: ArtworkSegment[] = [];
  for (const front of fronts) {
    const element = front.element;
    const source = element
      ? {
          ...props,
          artworkUrl:
            element.artworkUrl === undefined
              ? props.artworkUrl
              : element.artworkUrl,
          artworkFallbackUrl:
            element.artworkFallbackUrl === undefined
              ? props.artworkFallbackUrl
              : element.artworkFallbackUrl,
        }
      : props;
    const segments = await readArtworkSegments(
      source,
      front,
      undefined,
      element?.artworkCrop,
    );
    // An outline alone would be a misleading export for an unreadable card.
    if (!segments.length) throw new Error("CAD_ARTWORK_UNAVAILABLE");
    for (const segment of segments) artworkSegments.push(segment);
  }
  const blob = new Blob([buildProposalDxf(props, artworkSegments)], {
    type: "application/dxf;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = proposalDxfFilename(props);
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
