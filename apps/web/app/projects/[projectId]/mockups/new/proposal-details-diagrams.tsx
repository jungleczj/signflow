"use client";

import { useEffect, useId, useState } from "react";

import {
  findArtworkAlphaBounds,
  type NormalizedArtworkAlphaBounds,
} from "../../../../../src/lib/projects/artwork-alpha-bounds";
import { formatProposalDimension } from "./proposal-details-model";
import type { ProposalDetailsProps } from "./proposal-details";
import styles from "./proposal-details.module.css";

type ArtworkBounds = Readonly<{
  source: string;
  cropKey: string;
  url: string;
  ratio: number;
  pixelWidth: number;
  pixelHeight: number;
  ink: NormalizedArtworkAlphaBounds;
  whiteOnTransparent: boolean;
}>;

type ReadableProposalArtwork = Omit<ArtworkBounds, "source" | "cropKey"> &
  Readonly<{ dispose: () => void }>;
type ArtworkCrop = Readonly<{
  left: number;
  top: number;
  width: number;
  height: number;
}>;

/** The grid is a display aid only for white ink on a genuinely transparent source. */
export function isWhiteArtworkOnTransparent(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): boolean {
  if (width < 1 || height < 1 || pixels.length !== width * height * 4)
    return false;
  let transparent = 0;
  let visible = 0;
  let white = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3]!;
    if (alpha === 0) {
      transparent += 1;
      continue;
    }
    if (alpha < 80) continue;
    visible += alpha;
    if (pixels[i]! >= 235 && pixels[i + 1]! >= 235 && pixels[i + 2]! >= 235)
      white += alpha;
  }
  return (
    transparent >= width * height * 0.05 &&
    visible >= width * height * 255 * 0.01 &&
    white >= visible * 0.985
  );
}

/** Decode authorized, readable bytes without tainting the diagram's alpha canvas. */
export async function readProposalArtwork(
  url: string,
  fallbackUrl: string | null | undefined,
  signal: AbortSignal,
  crop?: ArtworkCrop,
): Promise<ReadableProposalArtwork> {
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
    throw new Error("ARTWORK_CROP_INVALID");
  for (const source of new Set(
    [url, fallbackUrl].filter((candidate): candidate is string =>
      Boolean(candidate),
    ),
  )) {
    let objectUrl: string | null = null;
    let canvas: HTMLCanvasElement | null = null;
    try {
      const parsed = new URL(source, window.location.origin);
      if (!["http:", "https:", "blob:"].includes(parsed.protocol)) continue;
      const response = await fetch(source, {
        credentials: "same-origin",
        mode: "cors",
        signal,
      });
      if (!response.ok || response.type === "opaque") continue;
      const blob = await response.blob();
      if (signal.aborted) throw new Error("ARTWORK_READ_ABORTED");
      objectUrl = URL.createObjectURL(blob);
      const image = new window.Image();
      image.src = objectUrl;
      await image.decode();
      if (signal.aborted) throw new Error("ARTWORK_READ_ABORTED");
      if (!image.naturalWidth || !image.naturalHeight)
        throw new Error("ARTWORK_IMAGE_EMPTY");
      const sourceCrop = crop ?? { left: 0, top: 0, width: 1, height: 1 };
      const cropWidth = image.naturalWidth * sourceCrop.width,
        cropHeight = image.naturalHeight * sourceCrop.height;
      const scale = Math.min(
        1,
        crop
          ? 1024 / Math.max(cropWidth, cropHeight)
          : Math.sqrt(1_048_576 / (cropWidth * cropHeight)),
      );
      canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(cropWidth * scale));
      canvas.height = Math.max(1, Math.round(cropHeight * scale));
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("ARTWORK_CANVAS_UNAVAILABLE");
      context.drawImage(
        image,
        image.naturalWidth * sourceCrop.left,
        image.naturalHeight * sourceCrop.top,
        cropWidth,
        cropHeight,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      const pixels = context.getImageData(
        0,
        0,
        canvas.width,
        canvas.height,
      ).data;
      const ink = findArtworkAlphaBounds({
        width: canvas.width,
        height: canvas.height,
        data: pixels,
      });
      if (!ink) throw new Error("ARTWORK_ALPHA_EMPTY");
      const readableUrl = objectUrl;
      objectUrl = null;
      return {
        url: readableUrl,
        ratio: image.naturalWidth / image.naturalHeight,
        pixelWidth: image.naturalWidth,
        pixelHeight: image.naturalHeight,
        whiteOnTransparent: isWhiteArtworkOnTransparent(
          pixels,
          canvas.width,
          canvas.height,
        ),
        ink: {
          left: sourceCrop.left + ink.left * sourceCrop.width,
          top: sourceCrop.top + ink.top * sourceCrop.height,
          width: ink.width * sourceCrop.width,
          height: ink.height * sourceCrop.height,
        },
        dispose: () => URL.revokeObjectURL(readableUrl),
      };
    } catch {
      if (signal.aborted) throw new Error("ARTWORK_READ_ABORTED");
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
  }
  throw new Error("ARTWORK_DIMENSIONS_UNAVAILABLE");
}

export async function readLegacyArtworkInk(url: string, signal: AbortSignal) {
  try {
    const artwork = await readProposalArtwork(url, null, signal);
    artwork.dispose();
    return artwork.ink;
  } catch {
    return null;
  }
}

type TextBounds = Readonly<{
  label: string;
  left: number;
  ascent: number;
  width: number;
  height: number;
}>;

export function ProposalFrontView(
  props: ProposalDetailsProps &
    Readonly<{
      artworkCrop?: ArtworkCrop;
      onArtworkAspectRatio?: (ratio: number) => void;
    }>,
) {
  const [artwork, setArtwork] = useState<ArtworkBounds | null>(null);
  const [textBounds, setTextBounds] = useState<TextBounds | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const checkerboardId = useId().replace(/:/g, "");
  const cropKey = props.artworkCrop ? JSON.stringify(props.artworkCrop) : "";
  const onArtworkAspectRatio = props.onArtworkAspectRatio;
  useEffect(() => {
    let active = true;
    const url = props.artworkUrl;
    if (!url) return;
    const controller = new AbortController();
    let dispose: (() => void) | null = null;
    void readProposalArtwork(
      url,
      props.artworkFallbackUrl,
      controller.signal,
      cropKey ? (JSON.parse(cropKey) as ArtworkCrop) : undefined,
    )
      .then((result) => {
        if (!active) {
          result.dispose();
          return;
        }
        dispose = result.dispose;
        setUnavailable(null);
        setArtwork({
          source: url,
          cropKey,
          url: result.url,
          ratio: result.ratio,
          pixelWidth: result.pixelWidth,
          pixelHeight: result.pixelHeight,
          ink: result.ink,
          whiteOnTransparent: result.whiteOnTransparent,
        });
        const inkRatio = (result.ratio * result.ink.width) / result.ink.height;
        if (Number.isFinite(inkRatio) && inkRatio > 0)
          onArtworkAspectRatio?.(inkRatio);
      })
      .catch(() => {
        if (active) setUnavailable(url);
      });
    return () => {
      active = false;
      controller.abort();
      dispose?.();
    };
  }, [
    props.artworkUrl,
    props.artworkFallbackUrl,
    cropKey,
    onArtworkAspectRatio,
  ]);
  useEffect(() => {
    let active = true;
    const label = props.textLabel;
    if (!label || props.artworkUrl) return;
    void document.fonts.ready.then(() => {
      const context = document.createElement("canvas").getContext("2d");
      if (!context) return;
      context.font = "600 58px Inter";
      const metrics = context.measureText(label);
      if (active && metrics.width > 0)
        setTextBounds({
          label,
          left: metrics.actualBoundingBoxLeft,
          ascent: metrics.actualBoundingBoxAscent,
          width: metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight,
          height:
            metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent,
        });
    });
    return () => {
      active = false;
    };
  }, [props.textLabel, props.artworkUrl]);

  const current =
    artwork?.source === props.artworkUrl && artwork?.cropKey === cropKey
      ? artwork
      : null;
  const text = textBounds?.label === props.textLabel ? textBounds : null;
  const ratio = current
    ? (current.ratio * current.ink.width) / current.ink.height
    : text
      ? text.width / text.height
      : props.artworkAspectRatio;
  const width = ratio && ratio > 0 ? Math.min(350, 144 * ratio) : 0;
  const height = width && ratio ? width / ratio : 0;
  const x = 230 - width / 2,
    y = 159 - height / 2;
  const actualBounds = Boolean(current || (!props.artworkUrl && text));
  const missing = !props.artworkUrl && !props.textLabel;
  const failed = props.artworkUrl && unavailable === props.artworkUrl;
  return (
    <div className={styles.diagram}>
      {missing || failed ? (
        <p className={styles.emptyDiagram}>
          {missing ? "No artwork available" : "Artwork dimensions unavailable"}
        </p>
      ) : (
        <svg
          viewBox="35 20 410 255"
          role="img"
          aria-label={`Front view of ${props.signName}`}
        >
          {current ? (
            <>
              {current.whiteOnTransparent ? (
                <>
                  <defs>
                    <pattern
                      id={checkerboardId}
                      width="12"
                      height="12"
                      patternUnits="userSpaceOnUse"
                    >
                      <rect width="12" height="12" fill="#f2f2f2" />
                      <rect width="6" height="6" fill="#dedede" />
                      <rect x="6" y="6" width="6" height="6" fill="#dedede" />
                    </pattern>
                  </defs>
                  <rect
                    x={x}
                    y={y}
                    width={width}
                    height={height}
                    fill={`url(#${checkerboardId})`}
                    data-transparent-artwork-grid="true"
                  />
                </>
              ) : null}
              {/* Chrome can paint an empty viewBox-only SVG in a 1×1 image.
                  Map the normalized crop back to the decoded image's pixels. */}
              <svg
                x={x}
                y={y}
                width={width}
                height={height}
                viewBox={[
                  current.ink.left * current.pixelWidth,
                  current.ink.top * current.pixelHeight,
                  current.ink.width * current.pixelWidth,
                  current.ink.height * current.pixelHeight,
                ].join(" ")}
                preserveAspectRatio="none"
              >
                <image
                  href={current.url}
                  data-artwork-source={current.source}
                  width={current.pixelWidth}
                  height={current.pixelHeight}
                  preserveAspectRatio="none"
                />
              </svg>
            </>
          ) : !props.artworkUrl && text ? (
            <g transform={`translate(${x} ${y}) scale(${width / text.width})`}>
              <text
                x={text.left}
                y={text.ascent}
                fontSize={58}
                fontFamily="Inter, sans-serif"
                fontWeight={600}
              >
                {props.textLabel}
              </text>
            </g>
          ) : (
            <text
              x="240"
              y="159"
              textAnchor="middle"
              className={styles.dimensionLabel}
            >
              Loading artwork…
            </text>
          )}
          {actualBounds ? (
            <>
              <rect
                data-sign-outline="true"
                x={x}
                y={y}
                width={width}
                height={height}
                fill="none"
                stroke="var(--danger)"
                strokeDasharray="4 3"
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
              />
              <g className={styles.dimensionLines} data-dimension-lines="front">
                <path
                  d={`M${x} ${y - 24}h${width}M${x} ${y - 29}v10M${x + width} ${y - 29}v10`}
                />
                <path
                  d={`M${x + width + 22} ${y}v${height}M${x + width + 17} ${y}h10M${x + width + 17} ${y + height}h10`}
                />
              </g>
              <rect
                x={230 - 45}
                y={y - 36}
                width="90"
                height="23"
                fill="var(--surface)"
              />
              <text
                x="230"
                y={y - 20}
                textAnchor="middle"
                className={styles.dimensionLabel}
              >
                {formatProposalDimension(props.widthInches)}
              </text>
              <text
                x={x + width + 38}
                y="159"
                textAnchor="middle"
                transform={`rotate(90 ${x + width + 38} 159)`}
                className={styles.dimensionLabel}
              >
                {formatProposalDimension(props.heightInches)}
              </text>
            </>
          ) : null}
          <text
            x="240"
            y="270"
            textAnchor="middle"
            className={styles.diagramNote}
          >
            {props.accuracy === "FIELD_CALIBRATED"
              ? "DIMENSIONS FROM THE SELECTED SIGN"
              : props.accuracy === "CALIBRATION_REVIEW_REQUIRED"
                ? "CALIBRATION REVIEW REQUIRED"
                : "VISUAL_ONLY · REFERENCE MEASUREMENT REQUIRED"}
          </text>
        </svg>
      )}
    </div>
  );
}

export function ProposalSectionView(props: ProposalDetailsProps) {
  const depth =
    props.depthInches &&
    Number.isFinite(props.depthInches) &&
    props.depthInches > 0
      ? formatProposalDimension(props.depthInches)
      : "Not specified";
  return (
    <div className={styles.diagram}>
      <svg
        viewBox="45 18 425 262"
        role="img"
        aria-label={`Construction section for ${props.signName}, not to scale`}
      >
        <text
          x="240"
          y="29"
          textAnchor="middle"
          className={styles.sectionTitle}
        >
          {props.signType.toUpperCase()} · SECTION DETAIL
        </text>
        <rect x="105" y="65" width="25" height="171" className={styles.wall} />
        <path d="M131 93h104v115H131" className={styles.returnShape} />
        <rect
          x="230"
          y="96"
          width="7"
          height="109"
          className={styles.faceShape}
        />
        {props.illumination &&
        !/non[- ]illuminated/i.test(props.illumination) ? (
          <rect
            x="145"
            y="139"
            width="23"
            height="19"
            rx="2"
            className={styles.ledShape}
          />
        ) : null}
        <g className={styles.sectionDimensions} data-dimension-lines="section">
          <path d="M131 65h106M131 65l6-3m-6 3 6 3M237 65l-6-3m6 3-6 3M80 93v115M80 93l-3 6m3-6 3 6M80 208l-3-6m3 6 3-6M131 235h106M131 235l6-3m-6 3 6 3M237 235l-6-3m6 3-6 3" />
        </g>
        <g className={styles.sectionDimensionLabels}>
          <text x="184" y="55" textAnchor="middle">
            {`DEPTH: ${depth}`}
          </text>
          <text
            x="69"
            y="154"
            textAnchor="middle"
            transform="rotate(-90 69 154)"
          >
            {`HEIGHT: ${props.heightInches && Number.isFinite(props.heightInches) && props.heightInches > 0 ? formatProposalDimension(props.heightInches) : "Not specified"}`}
          </text>
          <text x="184" y="253" textAnchor="middle">
            {`SECTION DEPTH: ${depth}`}
          </text>
        </g>
        <g className={styles.calloutLines}>
          <path d="m234 116 48-21h22M211 94l73-17h22M157 149h149M132 203l152-11h22" />
        </g>
        <g className={styles.calloutText}>
          <SectionCallout y={96} label="Face" value={props.faceMaterial} />
          <SectionCallout
            y={66}
            label="Return"
            value={props.returnMaterial || props.returnDescription}
          />
          <SectionCallout
            y={143}
            label="Illumination"
            value={props.illumination}
          />
          <SectionCallout y={190} label="Mounting" value={props.mounting} />
        </g>
        <text x="440" y="273" textAnchor="end" className={styles.diagramNote}>
          Scale: NTS
        </text>
      </svg>
    </div>
  );
}

function SectionCallout({
  y,
  label,
  value,
}: Readonly<{ y: number; label: string; value: string | null | undefined }>) {
  const display = value || "Not specified";
  return (
    <text x="313" y={y} aria-label={`${label}: ${display}`}>
      {label}:{" "}
      <tspan x="313" dy="12">
        {display}
      </tspan>
    </text>
  );
}
