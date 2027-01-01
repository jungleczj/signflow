import * as React from "react";
import {
  cabinetError,
  cabinetQuantities,
  type CabinetDraft,
} from "./cabinet-draft";

export type CabinetTarget = "group" | "face" | "box";
export type CabinetLayer = {
  value: CabinetDraft;
  night: boolean;
  target: CabinetTarget;
  select: (target: CabinetTarget) => void;
  edit?: (change: Partial<CabinetDraft>) => void;
  replaceFace: (enabled: boolean) => void;
  artworkAspect: number;
};

export function cabinetExtent(value: CabinetDraft) {
  const support = supportFor(value);
  return {
    width: Math.max(
      value.width,
      support ? support.width + 2 * Math.abs(value.mountX) : 0,
    ),
    height: Math.max(
      value.height,
      support ? support.height + 2 * Math.abs(value.mountY) : 0,
    ),
  };
}

type CabinetDrawingProps = Readonly<{
  value: CabinetDraft;
  night: boolean;
  section?: boolean;
  onPhoto?: boolean;
  guide?: boolean;
  handles?: boolean;
  artworkUrl?: string | null;
  artworkText?: string | null;
}>;

function supportFor(value: CabinetDraft) {
  if (value.mount === "raceway")
    return {
      width: value.railWidth,
      height: value.railHeight,
      depth: value.railDepth,
    };
  if (value.mount === "backer")
    return {
      width: value.boardWidth,
      height: value.boardHeight,
      depth: value.boardDepth,
    };
  return null;
}

/** The shell, aperture and support are in inches. Image offsets are relative
 * to the aperture, so scaling the graphic never changes the enclosure. */
export function CabinetDrawing({
  value,
  artworkUrl,
  artworkText,
  night,
  section = false,
  onPhoto = false,
  guide = false,
  handles = false,
}: CabinetDrawingProps) {
  const id = React.useId();
  if (cabinetError(value)) return null;
  const { width, height, depth, trim, bodyColor, trimColor, mountColor } =
    value;
  const support = supportFor(value);
  const illuminated = value.light === "internal";
  const lit = night && illuminated;
  const { openingWidth, openingHeight } = cabinetQuantities(value);
  const replacing = value.mode === "face-replacement";
  // Day is an orthographic material swatch. For the optional night preview
  // transmit light through the substrate only, before placing the printed ink.
  const pigment = value.faceColor ?? "#ffffff";
  const channels = [1, 3, 5].map((index) =>
    parseInt(pigment.slice(index, index + 2), 16),
  );
  // Raise dark diffuser exposure toward the LED white point while keeping
  // the relative pigment channels. Only the aperture receives this light.
  const peak = Math.max(1, ...channels);
  const illuminatedFace = (target: number, white: number) =>
    "#" + channels.map((channel) =>
      Math.round(white + (target - white) * channel / peak)
        .toString(16)
        .padStart(2, "0"),
    ).join("");
  const dayFace = value.faceColor ?? "#edf0f2";
  const panel = lit ? illuminatedFace(255, 58) : dayFace;
  const edge = night ? "#485565" : "#9ca9b6";
  const supportName = support ? value.mount : "direct wall mount";
  const label = `${value.material} cabinet, ${supportName}, ${night ? (lit ? "internal light on" : "unlit at night") : "daylight"}`;

  if (section) {
    // A schematic, not a construction drawing. Keep thin parts legible even
    // when a very tall panel would otherwise compress them below one pixel.
    const h = cabinetExtent(value).height;
    const wall = Math.max(h * 0.12, 2);
    const offset = support?.depth ?? 0;
    const thickness = Math.min(depth / 6, Math.max(0.15, h / 70));
    const stop = depth - thickness;
    const count = Math.max(2, Math.min(8, Math.ceil(height / 12)));
    const pitch = openingHeight / count;
    const interior = night ? "#343f4f" : "#dce3ea";
    const left = -offset - wall;
    const buffer = h * 0.12;
    const viewWidth = depth - left + 2 * buffer;
    return (
      <svg
        role="img"
        aria-label={`Section view of ${label}, not to scale`}
        width="100%"
        height="100%"
        viewBox={`${left - buffer} ${-h * 0.6} ${viewWidth} ${h * 1.2}`}
        data-cabinet-view="section"
        data-lit={lit}
      >
        <defs>
          <pattern
            id={id + "-wall"}
            width={wall / 3}
            height={wall / 3}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(36)"
          >
            <rect width={wall / 3} height={wall / 3} fill={interior} />
            <path
              d={`M0 0v${wall / 3}`}
              stroke={edge}
              strokeWidth={wall / 24}
            />
          </pattern>
        </defs>
        <rect
          data-part="wall"
          x={left}
          y={-h * 0.57}
          width={wall}
          height={h * 1.14}
          fill={`url(#${id}-wall)`}
          stroke={edge}
          strokeWidth={wall / 36}
        />
        {support && (
          <g
            data-support={value.mount}
            transform={`translate(0 ${value.mountY})`}
            fill={mountColor}
            stroke={edge}
            strokeWidth={wall / 36}
          >
            <rect
              x={-offset}
              y={-support.height / 2}
              width={offset}
              height={support.height}
            />
            {value.mount === "raceway" && (
              <rect
                x={-offset * 0.86}
                y={-support.height * 0.38}
                width={offset * 0.72}
                height={support.height * 0.76}
                fill={interior}
              />
            )}
          </g>
        )}
        <rect
          data-part="body"
          y={-height / 2}
          width={depth}
          height={height}
          fill={bodyColor}
          stroke={edge}
          strokeWidth={wall / 36}
        />
        <rect
          x={thickness}
          y={-openingHeight / 2}
          width={stop - thickness}
          height={openingHeight}
          fill={interior}
        />
        {illuminated &&
          Array.from({ length: count }, (_, index) => {
            const y = (index + 0.5) * pitch - openingHeight / 2;
            const beam = pitch * 0.75;
            return (
              <g key={index} transform={`translate(0 ${y})`}>
                {lit && (
                  <path
                    data-part="light-path"
                    d={`M${thickness * 2} ${-pitch * 0.08}L${stop} ${Math.max(-beam, -openingHeight / 2 - y)}V${Math.min(beam, openingHeight / 2 - y)}L${thickness * 2} ${pitch * 0.08}Z`}
                    fill="#fff9de"
                    opacity=".68"
                  />
                )}
                <rect
                  data-part="led"
                  x={thickness}
                  y={-pitch * 0.1}
                  width={thickness}
                  height={pitch * 0.2}
                  fill={lit ? "#fffde8" : edge}
                />
              </g>
            );
          })}
        <rect
          data-part="diffuser"
          x={stop}
          y={-openingHeight / 2}
          width={thickness}
          height={openingHeight}
          fill={panel}
          stroke={edge}
          strokeWidth={wall / 48}
        />
        {[-height / 2, height / 2 - trim].map((y) => (
          <rect
            key={y}
            x={stop - thickness}
            y={y}
            width={2 * thickness}
            height={trim}
            fill={trimColor}
          />
        ))}
      </svg>
    );
  }

  const x = -width / 2;
  const y = -height / 2;
  const artWidth = (openingWidth * value.artScale) / 100;
  const artHeight = (openingHeight * value.artScale) / 100;
  const centerX = (value.artX * openingWidth) / 100;
  const centerY = (value.artY * openingHeight) / 100;
  const bounds = cabinetExtent(value);
  const extent = Math.max(handles ? 92 : 0, bounds.width);
  const rise = Math.max(handles ? 38 : 0, bounds.height);
  const radius = Math.max(extent / 92, rise / 44);
  const margin = onPhoto ? 0 : Math.min(extent, rise) * 0.13;
  const view = `${-extent / 2 - margin} ${-rise / 2 - margin} ${extent + 2 * margin} ${rise + 2 * margin}`;
  const text = artworkText?.trim();
  return (
    <svg
      role="img"
      aria-label={`Front view of ${label}`}
      style={
        onPhoto
          ? { display: "block", overflow: "visible", pointerEvents: "none" }
          : undefined
      }
      width="100%"
      height="100%"
      viewBox={onPhoto ? `${x} ${y} ${width} ${height}` : view}
      data-cabinet-view="front"
      data-lit={lit}
    >
      <defs>
        <clipPath id={id + "-aperture"}>
          <rect
            x={-openingWidth / 2}
            y={-openingHeight / 2}
            width={openingWidth}
            height={openingHeight}
          />
        </clipPath>
        {lit && (
          <radialGradient id={id + "-face"} r="74%">
            <stop offset="0" stopColor={panel} />
            <stop offset=".72" stopColor={illuminatedFace(243, 32)} />
            <stop offset="1" stopColor={illuminatedFace(204, 18)} />
          </radialGradient>
        )}
      </defs>
      <g data-loupe-content="" id={id + "-art"}>
        {support && (
          <g
            data-support={value.mount}
            transform={`translate(${value.mountX} ${value.mountY})`}
          >
            <rect
              x={-support.width / 2}
              y={-support.height / 2}
              width={support.width}
              height={support.height}
              fill={mountColor}
              stroke={edge}
              strokeWidth=".13"
            />
          </g>
        )}
        {!replacing && trim > 0 && (
          <rect
            data-part="trim"
            x={x}
            y={y}
            width={width}
            height={height}
            fill={trimColor}
            stroke="#000"
            strokeOpacity=".16"
            strokeWidth=".13"
          />
        )}
        <g clipPath={`url(#${id}-aperture)`}>
          <rect
            data-part="diffuser"
            x={x}
            y={y}
            width={width}
            height={height}
            fill={lit ? `url(#${id}-face)` : dayFace}
          />
          {artworkUrl ? (
            <image
              href={artworkUrl}
              style={lit ? { filter: "brightness(1.05)" } : undefined}
              x={centerX - artWidth / 2}
              y={centerY - artHeight / 2}
              width={artWidth}
              height={artHeight}
              preserveAspectRatio="xMidYMid meet"
            />
          ) : text ? (
            <text
              x={centerX}
              y={centerY}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={Math.min(
                artHeight,
                artWidth / Array.from(text).length / 0.72,
              )}
              fontWeight="600"
              fill="#18232b"
            >
              {text}
            </text>
          ) : null}
          {night && !lit && (
            <rect
              x={x}
              y={y}
              width={width}
              height={height}
              fill="#101d30"
              opacity=".5"
            />
          )}
        </g>
        {guide && (
          <rect
            data-part="opening-guide"
            x={-openingWidth / 2}
            y={-openingHeight / 2}
            width={openingWidth}
            height={openingHeight}
            fill="none"
            stroke="#009ad6"
            strokeDasharray="4 3"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {night && !replacing && trim > 0 && (
          <path
            d={`M${x} ${y}h${width}v${height}h${-width}ZM${x + trim} ${y + trim}v${openingHeight}h${openingWidth}v${-openingHeight}Z`}
            fill="#122337"
            opacity=".38"
          />
        )}
      </g>
      {handles &&
        (
          [
            ["left", x, 0],
            ["right", -x, 0],
            ["top", 0, y],
            ["bottom", 0, -y],
          ] as const
        ).map(([side, cx, cy]) => (
          <g
            key={side}
            transform={`translate(${cx} ${cy})`}
            data-cabinet-handle={side}
            style={{ cursor: cx ? "ew-resize" : "ns-resize" }}
          >
            <circle r={radius * 2.8} fill="transparent" />
            <circle
              r={radius}
              fill="#fff"
              stroke="#0284c7"
              strokeWidth="1.6"
              vectorEffect="non-scaling-stroke"
            />
          </g>
        ))}
    </svg>
  );
}
