"use client";
import Image from "next/image";
import { createPortal } from "react-dom";
import { CabinetDrawing, type CabinetLayer } from "./cabinet-drawing";
import { cabinetError } from "./cabinet-draft";
import type { MockupFilm, MockupSupport } from "@signflow/vertical-signage/mockup-text-composition";
import { SignToolbarAnchor } from "./sign-toolbar";
import { ResizeLoupe } from "./resize-loupe";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  selectionRectangle,
  type CleanupPoint,
  type CleanupPolygon,
} from "./cleanup-ui-model";
import {
  originalProjectAssetUrl,
  projectAssetDownloadUrl,
  projectAssetVariantUrl,
} from "../../../../../src/lib/projects/project-asset-url";
import {
  findArtworkAlphaBounds,
  FULL_ARTWORK_ALPHA_BOUNDS,
  type NormalizedArtworkAlphaBounds,
} from "../../../../../src/lib/projects/artwork-alpha-bounds";
import {
  estimateArtworkBounds,
  estimatePhysicalArtworkDimensions,
  formatDimensionInputs,
  formatMockupDimensionLabel,
  keepArtworkAspectRatio,
  parseDimensionInputs,
  type ArtworkEstimates,
  type MockupDisplayUnit,
  type PhysicalArtworkDimensions,
} from "./mockup-dimensions";
import styles from "./cleanup-controls.module.css";

export function isSignedStorageAssetUrl(assetUrl: string): boolean {
  try {
    const url = new URL(assetUrl);
    return (
      url.protocol === "https:" &&
      (/\/storage\/v1\/render\/image\/sign\//.test(url.pathname) ||
        /\/storage\/v1\/object\/sign\//.test(url.pathname))
    );
  } catch {
    return false;
  }
}

export type CleanupOptionsProps = {
  prompt: string;
  onPromptChange: (value: string) => void;
  correctionGoal?: "REMOVE_RESIDUAL" | "REPAIR_TEXTURE" | "REPAIR_SEAM";
  canRefine?: boolean;
  onCorrectionGoalChange?: (
    goal: "REMOVE_RESIDUAL" | "REPAIR_TEXTURE" | "REPAIR_SEAM",
  ) => void;
  maskTarget: "remove" | "keep" | null;
  onMaskTargetChange: (target: "remove" | "keep" | null) => void;
  removeCount: number;
  keepCount: number;
  onClearMasks: () => void;
  onAddRectangle: (target: "remove" | "keep", polygon: CleanupPolygon) => void;
  busy: boolean;
  canGenerate: boolean;
  needsInitialization?: boolean;
  canInitialize?: boolean;
  onInitialize?: () => void;
  hasCandidate: boolean;
  unavailableReason: string | null;
  feedback: string | null;
  onGenerate: () => void;
  onDiscard: () => void;
  candidates: readonly { id: string; label: string }[];
  onCandidateSelect: (id: string) => void;
};

export function CleanupProgressOverlay({
  busy,
  message,
}: Readonly<{ busy: boolean; message: string }>) {
  if (!busy) return null;
  return (
    <div
      className={styles.progressOverlay}
      role="status"
      aria-label="Cleanup progress"
      aria-busy="true"
    >
      <span className={styles.progressMessage}>
        <span className={styles.progressSpinner} aria-hidden="true" />
        {message}
      </span>
    </div>
  );
}

export function CleanupStatusPanel({
  message,
  tone,
  onDismiss,
  children,
}: Readonly<{
  message: string;
  tone: "error" | "info";
  onDismiss: () => void;
  children?: ReactNode;
}>) {
  const isError = tone === "error";
  return (
    <div
      className={`${styles.sessionStatus} ${isError ? styles.sessionStatusError : ""}`}
      role={isError ? "alert" : "status"}
      aria-atomic="true"
    >
      <span className={styles.sessionStatusMessage}>{message}</span>
      {children}
      <button
        type="button"
        className={styles.sessionStatusDismiss}
        aria-label="Dismiss Cleanup message"
        onClick={onDismiss}
      >
        Dismiss
      </button>
    </div>
  );
}

export function CleanupOptions(props: CleanupOptionsProps) {
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    input.current?.focus();
  }, []);
  return (
    <div
      id="mockup-cleanup-menu"
      className={styles.options}
      role="dialog"
      aria-label="Cleanup photo"
    >
      <p className={styles.hint}>
        Cleanup automatically detects the sign. No selection is required before
        detection. Review the detected area, then choose Clean.
      </p>
      {props.candidates.length ? (
        <fieldset className={styles.candidates}>
          <legend>Confirm the current Sign</legend>
          {props.candidates.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              onClick={() => props.onCandidateSelect(candidate.id)}
              disabled={props.busy}
            >
              {candidate.label}
            </button>
          ))}
        </fieldset>
      ) : null}
      <label htmlFor="mockup-cleanup-prompt">Correction note</label>
      <select
        aria-label="Correction goal"
        disabled={props.canRefine === false}
        value={props.correctionGoal ?? "REMOVE_RESIDUAL"}
        onChange={(event) =>
          props.onCorrectionGoalChange?.(
            event.target.value as
              | "REMOVE_RESIDUAL"
              | "REPAIR_TEXTURE"
              | "REPAIR_SEAM",
          )
        }
      >
        <option value="REMOVE_RESIDUAL">Remove remaining sign parts</option>
        <option value="REPAIR_TEXTURE">Repair the wall texture</option>
        <option value="REPAIR_SEAM">Repair the edge seam</option>
      </select>
      <textarea
        ref={input}
        id="mockup-cleanup-prompt"
        rows={3}
        maxLength={500}
        placeholder="Record a note for this cleanup request"
        value={props.prompt}
        onChange={(event) =>
          props.onPromptChange(event.target.value.slice(0, 500))
        }
      />
      <span className={styles.counter}>
        {500 - props.prompt.length} chars left
      </span>
      <details>
        <summary>Adjust detection or repair an area (optional)</summary>
        <div
          className={styles.maskTools}
          role="group"
          aria-label="Cleanup selection tool"
        >
          {(["remove", "keep"] as const).map((target) => (
            <button
              key={target}
              type="button"
              aria-pressed={props.maskTarget === target}
              disabled={props.busy}
              onClick={() =>
                props.onMaskTargetChange(
                  props.maskTarget === target ? null : target,
                )
              }
            >
              {target === "remove" ? "Remove area" : "Keep area"}
            </button>
          ))}
          <button
            type="button"
            onClick={props.onClearMasks}
            disabled={props.busy || (!props.removeCount && !props.keepCount)}
          >
            Clear
          </button>
        </div>
        <p className={styles.hint}>
          {props.maskTarget
            ? `Drag a rectangle to ${props.maskTarget}.`
            : "Only if detection needs adjustment, choose Remove or Keep and draw a rectangle."}{" "}
          Keep areas stay unchanged. Notes are recorded with the request; they
          do not direct image processing. Choose a correction goal and a new
          local area to repair a candidate or an applied photo.
        </p>
        <details className={styles.coordinates}>
          <summary>Keyboard selection</summary>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const fields = new FormData(event.currentTarget);
              const x = Number(fields.get("left")) / 100;
              const y = Number(fields.get("top")) / 100;
              const polygon = selectionRectangle(
                { x, y },
                {
                  x: x + Number(fields.get("width")) / 100,
                  y: y + Number(fields.get("height")) / 100,
                },
              );
              if (polygon)
                props.onAddRectangle(props.maskTarget ?? "remove", polygon);
            }}
          >
            <div>
              {(["left", "top", "width", "height"] as const).map((field) => (
                <label key={field}>
                  {field}
                  <input
                    aria-label={`Selection ${field} (%)`}
                    name={field}
                    type="number"
                    min={field === "width" || field === "height" ? 0.1 : 0}
                    max={100}
                    step={0.1}
                    defaultValue={
                      field === "width" || field === "height" ? 10 : 0
                    }
                    required
                  />
                </label>
              ))}
            </div>
            <button type="submit" disabled={props.busy}>
              Add {props.maskTarget ?? "remove"} rectangle
            </button>
          </form>
        </details>
      </details>
      {props.unavailableReason ? (
        <p className={styles.feedback} role="status">
          {props.unavailableReason}
        </p>
      ) : null}
      {props.feedback ? (
        <p className={styles.feedback} role="status">
          {props.feedback}
        </p>
      ) : null}
      <div className={styles.actions}>
        {props.needsInitialization ? (
          <button
            type="button"
            onClick={props.onInitialize}
            disabled={!props.canInitialize || props.busy}
          >
            Start manual cleanup
          </button>
        ) : null}
        {props.hasCandidate ? (
          <>
            <button
              type="button"
              onClick={props.onGenerate}
              disabled={!props.canGenerate || props.busy}
            >
              Refine
            </button>
            <button
              type="button"
              onClick={props.onDiscard}
              disabled={props.busy}
            >
              Discard
            </button>
          </>
        ) : (
          <>
            {props.busy ? (
              <button type="button" onClick={props.onDiscard}>
                Cancel
              </button>
            ) : null}
            <button
              type="button"
              className={styles.primary}
              onClick={props.onGenerate}
              disabled={!props.canGenerate || props.busy}
            >
              {props.busy ? "Working…" : "Clean"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function CleanupSelection({
  target,
  removeMask,
  keepMask,
  onAddPolygon,
}: Readonly<{
  target: "remove" | "keep" | null;
  removeMask: readonly CleanupPolygon[];
  keepMask: readonly CleanupPolygon[];
  onAddPolygon: (target: "remove" | "keep", polygon: CleanupPolygon) => void;
}>) {
  const start = useRef<CleanupPoint | null>(null);
  const [preview, setPreview] = useState<CleanupPolygon | null>(null);
  function point(event: PointerEvent<SVGSVGElement>): CleanupPoint {
    const frame = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - frame.left) / frame.width)),
      y: Math.max(0, Math.min(1, (event.clientY - frame.top) / frame.height)),
    };
  }
  return (
    <svg
      className={`${styles.selection} ${target ? styles.drawing : ""}`}
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
      aria-label={
        target ? `Draw ${target} rectangle on the photo` : "Cleanup selections"
      }
      onPointerDown={(event) => {
        if (!target) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = point(event);
        setPreview(null);
      }}
      onPointerMove={(event) => {
        if (
          target &&
          start.current &&
          event.currentTarget.hasPointerCapture(event.pointerId)
        )
          setPreview(selectionRectangle(start.current, point(event)));
      }}
      onPointerUp={(event) => {
        const polygon =
          start.current && target
            ? selectionRectangle(start.current, point(event))
            : null;
        start.current = null;
        setPreview(null);
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          event.currentTarget.releasePointerCapture(event.pointerId);
        if (polygon && target) onAddPolygon(target, polygon);
      }}
      onPointerCancel={() => {
        start.current = null;
        setPreview(null);
      }}
    >
      {removeMask.map((polygon, index) => (
        <polygon
          key={`remove-${index}`}
          className={styles.removeMask}
          points={polygon.map((p) => `${p.x},${p.y}`).join(" ")}
        >
          <title>{`Remove area ${index + 1}`}</title>
        </polygon>
      ))}
      {keepMask.map((polygon, index) => (
        <polygon
          key={`keep-${index}`}
          className={styles.keepMask}
          points={polygon.map((p) => `${p.x},${p.y}`).join(" ")}
        >
          <title>{`Keep area ${index + 1}`}</title>
        </polygon>
      ))}
      {preview ? (
        <polygon
          className={target === "keep" ? styles.keepMask : styles.removeMask}
          points={preview.map((p) => `${p.x},${p.y}`).join(" ")}
        />
      ) : null}
    </svg>
  );
}

export type CleanupAfterArtwork = Readonly<{
  flat?: boolean;
  cabinet?: CabinetLayer;
  film?: MockupFilm;
  stacked?: boolean;
  support?: MockupSupport;
  id: string;
  assetUrl: string;
  widthPixels: number | null;
  heightPixels: number | null;
}>;

export type CleanupArtworkPlacement = Readonly<{
  /** Fraction of photo height. Absent until an independent size is chosen. */
  heightRatio?: number;
  x: number;
  y: number;
  width: number;
}>;

type ArtworkResizeHandle =
  | "top-left"
  | "top"
  | "top-right"
  | "right"
  | "bottom-right"
  | "bottom"
  | "bottom-left"
  | "left";

const artworkResizeHandles: readonly ArtworkResizeHandle[] = [
  "top-left",
  "top",
  "top-right",
  "right",
  "bottom-right",
  "bottom",
  "bottom-left",
  "left",
];

export async function readArtworkAlphaBounds(
  assetUrl: string,
  sourceWidth: number,
  sourceHeight: number,
): Promise<NormalizedArtworkAlphaBounds | null> {
  if (
    !Number.isFinite(sourceWidth) ||
    !Number.isFinite(sourceHeight) ||
    sourceWidth < 1 ||
    sourceHeight < 1
  )
    return null;

  const sampleScale = Math.min(
    1,
    Math.sqrt(1_048_576 / (sourceWidth * sourceHeight)),
  );
  const width = Math.max(1, Math.round(sourceWidth * sampleScale));
  const height = Math.max(1, Math.round(sourceHeight * sampleScale));
  let canvas: HTMLCanvasElement | null = null;
  let objectUrl: string | null = null;
  try {
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const response = await fetch(projectAssetDownloadUrl(assetUrl), {
      credentials: "same-origin",
    });
    if (!response.ok) return null;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return null;
    objectUrl = URL.createObjectURL(await response.blob());
    const image = new window.Image();
    image.src = objectUrl;
    await image.decode();
    context.drawImage(image, 0, 0, width, height);
    return findArtworkAlphaBounds({
      width,
      height,
      data: context.getImageData(0, 0, width, height).data,
    });
  } catch {
    // A full-image frame would falsely claim to be the visible logo bounds.
    return null;
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

export type ArtworkRemoveCorner =
  | "outside-right"
  | "outside-left"
  | "top-right"
  | "bottom-right"
  | "top-left"
  | "bottom-left";

type ArtworkRemoveRect = Readonly<{
  left: number;
  top: number;
  width: number;
  height: number;
}>;

export function chooseArtworkRemoveCorner(
  rect: ArtworkRemoveRect,
  isPointAvailable: (x: number, y: number) => boolean,
  stacked = false,
): ArtworkRemoveCorner {
  const size = 28;
  const inset = 4;
  const candidates: Readonly<{
    corner: ArtworkRemoveCorner;
    left: number;
    top: number;
  }>[] = [
    {
      corner: "top-right",
      left: rect.left + rect.width - size - inset,
      top: rect.top + inset,
    },
    {
      corner: "bottom-right",
      left: rect.left + rect.width - size - inset,
      top: rect.top + rect.height - size - inset,
    },
    {
      corner: "top-left",
      left: rect.left + inset,
      top: rect.top + inset,
    },
    {
      corner: "bottom-left",
      left: rect.left + inset,
      top: rect.top + rect.height - size - inset,
    },
  ];
  if (stacked && rect.width < 3 * size) {
    candidates.unshift(
      { corner: "outside-right", left: rect.left + rect.width + 10, top: rect.top + inset },
      { corner: "outside-left", left: rect.left - size - 10, top: rect.top + inset },
    );
  }
  const sampleOffsets = [
    [3, 3],
    [size - 3, 3],
    [3, size - 3],
    [size - 3, size - 3],
    [size / 2, size / 2],
  ] as const;
  for (const candidate of candidates) {
    if (
      sampleOffsets.every(([dx, dy]) =>
        isPointAvailable(candidate.left + dx, candidate.top + dy),
      )
    ) {
      return candidate.corner;
    }
  }
  return "bottom-right";
}

function readDimensionOverride(
  storageKey: string | undefined,
): PhysicalArtworkDimensions | null {
  if (!storageKey || typeof window === "undefined") return null;
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(storageKey) ?? "null",
    );
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return null;
    const value = parsed as Record<string, unknown>;
    const widthInches = value.widthInches;
    const heightInches = value.heightInches;
    if (
      typeof widthInches !== "number" ||
      !Number.isFinite(widthInches) ||
      widthInches <= 0 ||
      typeof heightInches !== "number" ||
      !Number.isFinite(heightInches) ||
      heightInches <= 0
    )
      return null;
    return {
      widthInches,
      heightInches,
      areaSquareInches: widthInches * heightInches,
    };
  } catch {
    return null;
  }
}

function EditableDimensionMarker({
  freeAspect,
  locked,
  dimensions,
  unit,
  pixelsPerInch,
  heightPixelsPerInch = pixelsPerInch,
  artworkAspectRatio,
  placement,
  horizontalOffsetX,
  maxWidth,
  onOverallCollision,
  onSave,
  editOnMount = false,
  onAutoEditConsumed,
}: Readonly<{
  dimensions: PhysicalArtworkDimensions;
  unit: MockupDisplayUnit;
  pixelsPerInch: number;
  heightPixelsPerInch?: number;
  freeAspect?: boolean;
  artworkAspectRatio: number;
  placement: "above" | "below";
  horizontalOffsetX: number;
  maxWidth: number;
  onOverallCollision: (overallPosition: "top" | "bottom") => void;
  locked?:boolean;
  onSave: (dimensions: PhysicalArtworkDimensions) => boolean;
  editOnMount?: boolean;
  onAutoEditConsumed?: () => void;
}>) {
  const [editing, setEditing] = useState(editOnMount);
  const [editUnit, setEditUnit] = useState<MockupDisplayUnit>(unit);
  const [widthInput, setWidthInput] = useState("");
  const [heightInput, setHeightInput] = useState("");
  const [editBaseline, setEditBaseline] = useState<{
    dimensions: PhysicalArtworkDimensions;
    width: string;
    height: string;
  } | null>(null);
  const [lastEditedAxis, setLastEditedAxis] = useState<"width" | "height">(
    "width",
  );
  const [error, setError] = useState<string | null>(null);

  const beginEdit = useCallback(() => {
    const input = formatDimensionInputs(
      dimensions,
      unit,
      pixelsPerInch,
      heightPixelsPerInch,
    );
    setEditUnit(unit);
    setWidthInput(input.width);
    setHeightInput(input.height);
    setEditBaseline({ dimensions, ...input });
    setError(null);
    setEditing(true);
  }, [dimensions, pixelsPerInch, heightPixelsPerInch, unit]);

  useEffect(() => {
    if (!editOnMount) return;
    beginEdit();
    onAutoEditConsumed?.();
  }, [beginEdit, editOnMount, onAutoEditConsumed]);

  function saveEdit() {
    if (
      editBaseline &&
      widthInput === editBaseline.width &&
      heightInput === editBaseline.height
    ) {
      setEditing(false);
      setError(null);
      return;
    }
    const parsed = parseDimensionInputs(
      widthInput,
      heightInput,
      editUnit,
      pixelsPerInch,
      heightPixelsPerInch,
    );
    if (!parsed) {
      setError("Enter positive width and height values.");
      return;
    }
    const dimensionsToSave = freeAspect ? parsed : editBaseline
      ? keepArtworkAspectRatio(
          parsed,
          editBaseline.dimensions,
          {
            width: widthInput !== editBaseline.width,
            height: heightInput !== editBaseline.height,
          },
          artworkAspectRatio,
          lastEditedAxis,
        )
      : keepArtworkAspectRatio(
          parsed,
          dimensions,
          { width: true, height: true },
          artworkAspectRatio,
          lastEditedAxis,
        );
    if (!onSave(dimensionsToSave)) {
      setError("These dimensions do not fit inside the photo.");
      return;
    }
    setError(null);
    setEditing(false);
  }

  const editingDimensions = parseDimensionInputs(
    widthInput,
    heightInput,
    editUnit,
    pixelsPerInch,
    heightPixelsPerInch,
  );
  const editingArea = formatMockupDimensionLabel(
    editingDimensions,
    editUnit,
    pixelsPerInch,
    heightPixelsPerInch,
  )?.area;
  const displayDimension = formatMockupDimensionLabel(
    dimensions,
    unit,
    pixelsPerInch,
    heightPixelsPerInch,
  );

  return (
    <div
      className={`${styles.dimensionMarker} ${
        placement === "below" ? styles.dimensionMarkerBelow : ""
      }`}
      style={{
        maxWidth: `${maxWidth}px`,
        transform: `translateX(calc(-50% + ${horizontalOffsetX}px))`,
      }}
      data-testid="sign-dimension-marker"
      data-sign-dimension-marker
      data-position={placement}
      data-artwork-dimension-marker
      onPointerDown={(event) => event.stopPropagation()}
      title={locked ? "Size locked" : "Estimated from this photo's Survey Core measurement. Double-click to edit."}
    >
      {editing ? (
        <form
          className={styles.dimensionBadge}
          aria-label="Edit sign dimensions inline"
          onPointerDown={(event) => event.stopPropagation()}
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            saveEdit();
          }}
          onBlurCapture={(event) => {
            if (
              !event.currentTarget.contains(event.relatedTarget as Node | null)
            )
              saveEdit();
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setEditing(false);
              setError(null);
            }
          }}
        >
          <input
            autoFocus
            className={styles.dimensionInlineInput}
            type="number"
            min="0.01"
            step="any"
            required
            value={widthInput}
            aria-label={`Sign width (${editUnit})`}
            onChange={(event) => {
              setLastEditedAxis("width");
              setWidthInput(event.currentTarget.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                saveEdit();
              }
            }}
          />
          <span aria-hidden="true">×</span>
          <input
            className={styles.dimensionInlineInput}
            type="number"
            min="0.01"
            step="any"
            required
            value={heightInput}
            aria-label={`Sign height (${editUnit})`}
            onChange={(event) => {
              setLastEditedAxis("height");
              setHeightInput(event.currentTarget.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                saveEdit();
              }
            }}
          />
          <span className={styles.dimensionInlineUnit}>{editUnit}</span>
          {editingArea ? (
            <span className={styles.dimensionInlineArea}>· {editingArea}</span>
          ) : null}
          {error ? (
            <span className={styles.dimensionInlineError} role="alert">
              {error}
            </span>
          ) : null}
        </form>
      ) : (
        <button
          type="button"
          className={styles.dimensionBadge}
          disabled={locked}
          aria-label={locked ? "Estimated sign dimensions. Size locked." : "Estimated sign dimensions. Double-click to edit inline."}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              beginEdit();
            }
          }}
          onDoubleClick={(event) => {
            event.stopPropagation();
            beginEdit();
          }}
        >
          <span>{displayDimension?.dimensions}</span>
          {displayDimension?.area ? (
            <span className={styles.dimensionInlineArea}>
              · {displayDimension.area}
            </span>
          ) : null}
        </button>
      )}
    </div>
  );
}

function savedArtworkPlacements(
  key: string,
): Record<string, CleanupArtworkPlacement> {
  try {
    const value: unknown = JSON.parse(
      window.localStorage.getItem(key) ?? "null",
    );
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter(
        (entry): entry is [string, CleanupArtworkPlacement] => {
          const placement = entry[1] as Partial<CleanupArtworkPlacement> | null;
          return Boolean(
            placement &&
              typeof placement.x === "number" &&
              Number.isFinite(placement.x) &&
              typeof placement.y === "number" &&
              Number.isFinite(placement.y) &&
              typeof placement.width === "number" &&
              Number.isFinite(placement.width) &&
              placement.x >= 0 &&
              placement.x <= 1 &&
              placement.y >= 0 &&
              placement.y <= 1 &&
              placement.width >= 0.01 &&
              placement.width <= 0.9 &&
              (placement.heightRatio === undefined ||
                (Number.isFinite(placement.heightRatio) &&
                  placement.heightRatio >= 0.01 && placement.heightRatio <= 0.9)),
          );
        },
      ),
    );
  } catch {
    return {};
  }
}

// Anchor the opposite visible edge, accounting for transparent file margins.
function resizeFlatAxis(
  center: number, size: number, delta: number, direction: number,
  offset: number, ink: number, maximum: number,
) {
  if (!direction || ink <= 0) return { center, size };
  const anchor = direction > 0 ? offset : offset + ink;
  const fixed = center + (anchor - 0.5) * size;
  const next = Math.max(0.01, Math.min(
    maximum, size + direction * delta / ink,
    anchor > 0 ? fixed / anchor : Infinity,
    anchor < 1 ? (1 - fixed) / (1 - anchor) : Infinity,
  ));
  return { center: fixed + (0.5 - anchor) * next, size: next };
}

function EditableAfterArtwork({
  photoRatio,
  artwork,
  index,
  placement,
  onChange,
  onRemove,
  selected = false,
  onSelect,
  dimension,
  showArtwork = true,
  generatedSignPlacement = false,
  visibleAlphaBounds = null,
  artworkImageSize,
  onAlphaBoundsChange,
  onImageSizeChange,
}: Readonly<{
  photoRatio: number;
  artwork: CleanupAfterArtwork;
  index: number;
  placement: CleanupArtworkPlacement;
  onChange: (placement: CleanupArtworkPlacement) => void;
  onRemove?: () => void;
  selected?: boolean;
  onSelect: (artworkId: string | null) => void;
  dimension?: Readonly<{
    dimensions: PhysicalArtworkDimensions;
    unit: MockupDisplayUnit;
    pixelsPerInch: number;
    heightPixelsPerInch?: number;
    onOverallCollision: (overallPosition: "top" | "bottom") => void;
    onSave: (dimensions: PhysicalArtworkDimensions) => boolean;
  }>;
  showArtwork?: boolean;
  generatedSignPlacement?: boolean;
  visibleAlphaBounds?: NormalizedArtworkAlphaBounds | null;
  artworkImageSize?: Readonly<{ width: number; height: number }>;
  onAlphaBoundsChange?: (
    artworkId: string,
    bounds: NormalizedArtworkAlphaBounds | null,
  ) => void;
  onImageSizeChange?: (
    artworkId: string,
    size: Readonly<{ width: number; height: number }>,
  ) => void;
}>) {
  const root = useRef<HTMLDivElement>(null);
  const visibleFrame = useRef<HTMLDivElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  const artworkImageRef = useRef<HTMLImageElement>(null);
  const imageMeasurementCallbacks = useRef({
    onAlphaBoundsChange,
    onImageSizeChange,
  });
  imageMeasurementCallbacks.current = {
    onAlphaBoundsChange,
    onImageSizeChange,
  };
  const pendingAlphaRead = useRef<string | null>(null);
  const successfulAlphaRead = useRef<string | null>(null);
  const [editDimensionsOnSelection, setEditDimensionsOnSelection] =
    useState(false);
  const consumeDimensionAutoEdit = useCallback(
    () => setEditDimensionsOnSelection(false),
    [],
  );
  const [removeCorner, setRemoveCorner] =
    useState<ArtworkRemoveCorner>("top-right");
  const [dimensionMarkerPosition, setDimensionMarkerPosition] = useState<
    "above" | "below"
  >("above");
  const [dimensionMarkerOffsetX, setDimensionMarkerOffsetX] = useState(0);
  const [dimensionMarkerMaxWidth, setDimensionMarkerMaxWidth] = useState(360);
  const drag = useRef<{
    pointerId: number;
    mode: "move" | "resize";
    resizeHandle?: ArtworkResizeHandle;
    box?: CabinetLayer;
    x: number;
    y: number;
    placement: CleanupArtworkPlacement;
  } | null>(null);
  const artworkWidthPixels = Math.max(
    1,
    artworkImageSize?.width ?? artwork.widthPixels ?? 1000,
  );
  const artworkHeightPixels = Math.max(
    1,
    artworkImageSize?.height ?? artwork.heightPixels ?? 400,
  );
  const [sizeLocked, setSizeLocked] = useState(false);
  const film = generatedSignPlacement ? undefined : artwork.film;
  const [loupe, setLoupe] = useState<Element | null>(null);
  const cabinet = generatedSignPlacement ? undefined : artwork.cabinet;
  // A saved 3D cabinet's position handle follows the complete front, even
  // when its underlying logo is a different aspect ratio.
  const cabinetFrame = artwork.cabinet?.value;
  const flat = !!artwork.flat && !cabinetFrame;
  const flatHeight = flat ? placement.heightRatio : undefined;
  const ratio = cabinetFrame
    ? cabinetFrame.height / cabinetFrame.width
    : artwork.stacked && artwork.widthPixels && artwork.heightPixels
      ? artwork.heightPixels/artwork.widthPixels
      : artworkHeightPixels / artworkWidthPixels;
  const canRemoveArtwork = Boolean(onRemove);
  const selectionBounds = generatedSignPlacement || cabinet
    ? FULL_ARTWORK_ALPHA_BOUNDS
    : visibleAlphaBounds;

  const measureLoadedArtworkImage = useCallback(
    (image: HTMLImageElement) => {
      if (!image.complete || image.naturalWidth < 1 || image.naturalHeight < 1)
        return;

      const size = {
        width: image.naturalWidth,
        height: image.naturalHeight,
      };
      imageMeasurementCallbacks.current.onImageSizeChange?.(artwork.id, size);

      const readKey = `${artwork.id}:${artwork.assetUrl}:${size.width}x${size.height}`;
      if (
        pendingAlphaRead.current === readKey ||
        successfulAlphaRead.current === readKey
      )
        return;

      pendingAlphaRead.current = readKey;
      void readArtworkAlphaBounds(artwork.assetUrl, size.width, size.height)
        .then((bounds) => {
          if (bounds) successfulAlphaRead.current = readKey;
          imageMeasurementCallbacks.current.onAlphaBoundsChange?.(
            artwork.id,
            bounds,
          );
        })
        .finally(() => {
          if (pendingAlphaRead.current === readKey)
            pendingAlphaRead.current = null;
        });
    },
    [artwork.assetUrl, artwork.id],
  );

  useEffect(() => {
    const image = artworkImageRef.current;
    if (!image) return;
    const onLoad = () => measureLoadedArtworkImage(image);
    image.addEventListener("load", onLoad);
    onLoad();
    return () => image.removeEventListener("load", onLoad);
  }, [measureLoadedArtworkImage]);

  useEffect(() => {
    if (!selected && editDimensionsOnSelection)
      setEditDimensionsOnSelection(false);
  }, [editDimensionsOnSelection, selected]);

  const updateRemoveCorner = useCallback(() => {
    if (generatedSignPlacement || !canRemoveArtwork || !selectionBounds) return;
    const artworkElement = root.current;
    const photoFrame =
      artworkElement?.closest<HTMLElement>("[data-photo-frame]");
    if (!artworkElement || !photoFrame) return;
    const rect = (
      visibleFrame.current ?? artworkElement
    ).getBoundingClientRect();
    setRemoveCorner(
      chooseArtworkRemoveCorner(rect, (x, y) => {
        const hit = document.elementFromPoint(x, y);
        if (!hit || !photoFrame.contains(hit)) return false;
        const interactive = hit.closest(
          "button, input, select, textarea, [role='button'], [role='slider']",
        );
        return (
          !interactive ||
          interactive === removeButton.current ||
          removeButton.current?.contains(interactive) === true
        );
      }, artwork.stacked),
    );
  }, [artwork.stacked, canRemoveArtwork, generatedSignPlacement, selectionBounds]);

  useLayoutEffect(() => {
    updateRemoveCorner();
  }, [placement, selected, updateRemoveCorner]);

  const updateDimensionMarkerPosition = useCallback(() => {
    if (!selected || !dimension || generatedSignPlacement || !selectionBounds)
      return;
    const artworkElement = root.current;
    const photoFrame =
      artworkElement?.closest<HTMLElement>("[data-photo-frame]");
    const marker = artworkElement?.querySelector<HTMLElement>(
      "[data-sign-dimension-marker]",
    );
    if (!artworkElement || !photoFrame || !marker) return;

    const artworkRect = (
      visibleFrame.current ?? artworkElement
    ).getBoundingClientRect();
    const frameRect = photoFrame.getBoundingClientRect();
    const markerRect = marker.getBoundingClientRect();
    const markerHeight = markerRect.height;
    const availableMarkerWidth = Math.max(
      0,
      Math.min(frameRect.width - 8, window.innerWidth - 16, 360),
    );
    const markerWidth = Math.min(markerRect.width, availableMarkerWidth);
    const artworkCenterX = artworkRect.left + artworkRect.width / 2;
    const minimumCenterX = frameRect.left + 4 + markerWidth / 2;
    const maximumCenterX = frameRect.right - 4 - markerWidth / 2;
    const targetCenterX =
      minimumCenterX <= maximumCenterX
        ? Math.min(maximumCenterX, Math.max(minimumCenterX, artworkCenterX))
        : (frameRect.left + frameRect.right) / 2;
    const nextOffsetX = targetCenterX - artworkCenterX;
    setDimensionMarkerMaxWidth((current) =>
      Math.abs(current - availableMarkerWidth) < 0.5
        ? current
        : availableMarkerWidth,
    );
    setDimensionMarkerOffsetX((current) =>
      Math.abs(current - nextOffsetX) < 0.5 ? current : nextOffsetX,
    );
    const gap = 7;
    const roomAbove = artworkRect.top - frameRect.top;
    const roomBelow = frameRect.bottom - artworkRect.bottom;
    const fitsAbove = roomAbove >= markerHeight + gap;
    const fitsBelow = roomBelow >= markerHeight + gap;
    const nextPosition = fitsAbove
      ? "above"
      : fitsBelow
        ? "below"
        : roomAbove >= roomBelow
          ? "above"
          : "below";
    setDimensionMarkerPosition((current) =>
      current === nextPosition ? current : nextPosition,
    );
    const overall = photoFrame.querySelector<HTMLElement>(
      "[data-overall-dimension-label]",
    );
    if (overall) {
      const overallRect = overall.getBoundingClientRect();
      const markerLeft = targetCenterX - markerWidth / 2;
      const markerRight = targetCenterX + markerWidth / 2;
      const overlaps =
        markerLeft < overallRect.right &&
        markerRight > overallRect.left &&
        markerRect.top < overallRect.bottom &&
        markerRect.bottom > overallRect.top;
      if (overlaps) {
        dimension.onOverallCollision(
          markerRect.top + markerRect.height / 2 >
            frameRect.top + frameRect.height / 2
            ? "top"
            : "bottom",
        );
      }
    }
  }, [dimension, generatedSignPlacement, selected, selectionBounds]);

  useLayoutEffect(() => {
    updateDimensionMarkerPosition();
  }, [
    dimensionMarkerMaxWidth,
    dimensionMarkerOffsetX,
    dimensionMarkerPosition,
    placement,
    selected,
    updateDimensionMarkerPosition,
  ]);

  useEffect(() => {
    if (!selected || !dimension || generatedSignPlacement || !selectionBounds)
      return;
    const artworkElement = root.current;
    const photoFrame =
      artworkElement?.closest<HTMLElement>("[data-photo-frame]");
    const marker = artworkElement?.querySelector<HTMLElement>(
      "[data-sign-dimension-marker]",
    );
    if (!artworkElement || !photoFrame || !marker) return;

    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(updateDimensionMarkerPosition);
    observer?.observe(visibleFrame.current ?? artworkElement);
    observer?.observe(photoFrame);
    observer?.observe(marker);
    window.addEventListener("resize", updateDimensionMarkerPosition);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateDimensionMarkerPosition);
    };
  }, [
    dimension,
    generatedSignPlacement,
    selectionBounds,
    selected,
    updateDimensionMarkerPosition,
  ]);

  useEffect(() => {
    if (generatedSignPlacement || !canRemoveArtwork || !selectionBounds) return;
    const artworkElement = root.current;
    const photoFrame =
      artworkElement?.closest<HTMLElement>("[data-photo-frame]");
    if (!artworkElement || !photoFrame) return;

    let firstFrame = 0;
    let secondFrame = 0;
    const scheduleStableUpdate = () => {
      if (firstFrame) window.cancelAnimationFrame(firstFrame);
      if (secondFrame) window.cancelAnimationFrame(secondFrame);
      firstFrame = window.requestAnimationFrame(() => {
        firstFrame = 0;
        secondFrame = window.requestAnimationFrame(() => {
          secondFrame = 0;
          updateRemoveCorner();
        });
      });
    };
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(scheduleStableUpdate);
    observer?.observe(visibleFrame.current ?? artworkElement);
    observer?.observe(photoFrame);
    window.addEventListener("scroll", scheduleStableUpdate, true);
    window.addEventListener("resize", scheduleStableUpdate);
    scheduleStableUpdate();

    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", scheduleStableUpdate, true);
      window.removeEventListener("resize", scheduleStableUpdate);
      if (firstFrame) window.cancelAnimationFrame(firstFrame);
      if (secondFrame) window.cancelAnimationFrame(secondFrame);
    };
  }, [
    canRemoveArtwork,
    generatedSignPlacement,
    selectionBounds,
    updateRemoveCorner,
  ]);

  useEffect(() => {
    if (generatedSignPlacement) root.current?.focus({ preventScroll: true });
  }, [generatedSignPlacement]);

  function limit(
    next: CleanupArtworkPlacement,
    frame: DOMRect,
  ): CleanupArtworkPlacement {
    if (flat && next.heightRatio !== undefined) {
      const width = Math.max(0.01, Math.min(0.9, next.width));
      const heightRatio = Math.max(0.01, Math.min(0.8, next.heightRatio));
      return {
        width, heightRatio,
        x: Math.max(width / 2, Math.min(1 - width / 2, next.x)),
        y: Math.max(heightRatio / 2, Math.min(1 - heightRatio / 2, next.y)),
      };
    }
    const maxWidth = Math.min(
      0.9,
      (0.8 * frame.height) / (frame.width * ratio),
    );
    const width = Math.max(
      Math.min(0.08, maxWidth),
      Math.min(maxWidth, next.width),
    );
    const halfHeight = (width * frame.width * ratio) / frame.height / 2;
    return {
      width,
      x: Math.max(width / 2, Math.min(1 - width / 2, next.x)),
      y: Math.max(halfHeight, Math.min(1 - halfHeight, next.y)),
    };
  }

  // Only the foreground changes inside a cabinet. A standalone vertical
  // wordmark must fit on the photo before the first pointer movement.
  const beforeStacking = useRef<number | null>(null);
  useLayoutEffect(() => {
    if(cabinet || generatedSignPlacement || flatHeight !== undefined) {
      beforeStacking.current=null;
      return;
    }
    const frame=root.current?.parentElement?.getBoundingClientRect();
    if(!frame?.width || !frame.height || drag.current) return;
    if(artwork.stacked) {
      beforeStacking.current ??= placement.width;
      const maxHeight = Math.min(0.8,placement.y*1.85,(1-placement.y)*1.85);
      const width = Math.max(0.01,Math.min(placement.width, maxHeight*frame.height / (frame.width*ratio)));
      if(width<placement.width-0.00001) onChange({...placement,width});
    } else if(beforeStacking.current!==null && artwork.widthPixels && artwork.heightPixels) {
      const width=beforeStacking.current;
      beforeStacking.current=null;
      onChange({...placement,width:Math.min(width,placement.x*2,2-2*placement.x)});
    }
  });

  // Numeric changes and the front drawing use the same scale as the photo.
  const previousBox = useRef<{ inches: number; fraction: number } | null>(null);
  useLayoutEffect(() => {
    const prev = previousBox.current;
    previousBox.current = cabinet ? {inches:cabinet.value.width, fraction:placement.width} : null;
    const frame = root.current?.parentElement?.getBoundingClientRect();
    if (!prev || !cabinet || drag.current || !frame?.width || !frame.height ||
        prev.fraction !== placement.width || prev.inches === cabinet.value.width) return;
    onChange(limit({...placement,width:placement.width * cabinet.value.width/prev.inches},frame));
  });
  function startDrag(
    event: PointerEvent<HTMLElement>,
    mode: "move" | "resize",
    resizeHandle?: ArtworkResizeHandle,
  ) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    root.current?.setPointerCapture(event.pointerId);
    root.current?.focus({ preventScroll: true });
    if (mode === "move") onSelect(artwork.id);
    else setLoupe(event.currentTarget);
    drag.current = {
      pointerId: event.pointerId,
      mode,
      resizeHandle,
      box: cabinet,
      x: event.clientX,
      y: event.clientY,
      placement,
    };
  }

  function updateDrag(event: PointerEvent<HTMLElement>) {
    event.stopPropagation();
    const current = drag.current;
    const frame = root.current?.parentElement?.getBoundingClientRect();
    if (
      !current ||
      current.pointerId !== event.pointerId ||
      !frame?.width ||
      !frame.height
    )
      return;
    if (current.mode === "resize" && !selectionBounds) return;
    const dx = (event.clientX - current.x) / frame.width;
    const dy = (event.clientY - current.y) / frame.height;
    if (current.box) {
      const {value, target, artworkAspect, edit} = current.box;
      if (!edit) return;
      const origin = current.placement;
      const scale = origin.width * frame.width / value.width;
      const w = value.width - 2*value.trim;
      const h = value.height - 2*value.trim;
      const clamp = (v:number, min:number, max:number)=>Math.min(max,Math.max(min,v));
      const round = (n:number)=>Math.round(n*1000)/1000;
      const hx = current.resizeHandle?.includes("left") ? -1 : current.resizeHandle?.includes("right") ? 1 : 0;
      const hy = current.resizeHandle?.includes("top") ? -1 : current.resizeHandle?.includes("bottom") ? 1 : 0;
      const mx = dx*frame.width/scale;
      const my = dy*frame.height/scale;
      if (target === "face") {
        if (current.mode === "move") {
          edit({artX:round(clamp(value.artX+100*mx/w,-50,50)),artY:round(clamp(value.artY+100*my/h,-50,50))});
        } else {
          const change = Math.abs(mx*hx/w)>Math.abs(my*hy/h) ? mx*hx/w : my*hy/h;
          edit({artScale:round(clamp(value.artScale+200*change,10,200))});
        }
        return;
      }
      if (current.mode === "move") {
        const next=limit({...origin,x:origin.x+dx,y:origin.y+dy},frame);
        if (target === "box") {
          const artX = value.artX - 100*(next.x-origin.x)*frame.width/(scale*w);
          const artY = value.artY - 100*(next.y-origin.y)*frame.height/(scale*h);
          if(Math.abs(artX)>50 || Math.abs(artY)>50) return;
          edit({artX:round(artX),artY:round(artY)});
        }
        onChange(next);
        return;
      }
      const oldH = value.height * scale / frame.height;
      const maxW = Math.min(0.9, (hx>0?1-origin.x:origin.x)+origin.width/2)*frame.width/scale;
      const maxH = Math.min(0.8, (hy>0?1-origin.y:origin.y)+oldH/2)*frame.height/scale;
      const min = (Math.floor(value.trim*20)+1)/10;
      const width = hx?clamp(Math.round((value.width+mx*hx)*10)/10, Math.max(min,0.01*frame.width/scale),Math.floor(maxW*10)/10):value.width;
      const height = hy?clamp(Math.round((value.height+my*hy)*10)/10,min,Math.floor(maxH*10)/10):value.height;
      const shiftX=hx*(width-value.width)/2;
      const shiftY=hy*(height-value.height)/2;
      const newW=width-2*value.trim, newH=height-2*value.trim;
      const change = target === "box" ? {
        width,height,
        artX:round((value.artX*w-100*shiftX)/newW),
        artY:round((value.artY*h-100*shiftY)/newH),
        artScale:round(value.artScale*Math.min(w, h*artworkAspect)/Math.min(newW,newH*artworkAspect)),
      } : {width,height};
      if (cabinetError({...value,...change})) return;
      edit(change);
      onChange({
        x:origin.x+shiftX*scale/frame.width,
        y:origin.y+shiftY*scale/frame.height,
        width:width*scale/frame.width,
      });
      return;
    }
    if (current.mode === "move") {
      onChange(
        limit(
          {
            ...current.placement,
            x: current.placement.x + dx,
            y: current.placement.y + dy,
          },
          frame,
        ),
      );
      return;
    }
    const bounds = selectionBounds;
    if (!bounds) return;

    const handle = current.resizeHandle ?? "bottom-right";
    const horizontalDirection = handle.includes("left")
      ? -1
      : handle.includes("right")
        ? 1
        : 0;
    const verticalDirection = handle.includes("top")
      ? -1
      : handle.includes("bottom")
        ? 1
        : 0;
    const fullHeightPerWidth = (frame.width * ratio) / frame.height;
    if (flat) {
      const start = current.placement;
      const horizontal = resizeFlatAxis(start.x, start.width, dx, horizontalDirection,
        bounds.left, bounds.width, 0.9);
      const vertical = resizeFlatAxis(start.y, start.heightRatio ?? start.width * fullHeightPerWidth,
        dy, verticalDirection, bounds.top, bounds.height, 0.8);
      onChange(limit({
        x: horizontal.center, width: horizontal.size,
        y: vertical.center, heightRatio: vertical.size,
      }, frame));
      return;
    }
    const visibleHeightPerWidth =
      fullHeightPerWidth * (bounds.height / bounds.width);
    const visibleWidthDeltaFromX = dx * 2 * horizontalDirection;
    const visibleWidthDeltaFromY =
      visibleHeightPerWidth > 0
        ? (dy * 2 * verticalDirection) / visibleHeightPerWidth
        : 0;
    const visibleWidthDelta =
      Math.abs(visibleWidthDeltaFromX) >= Math.abs(visibleWidthDeltaFromY)
        ? visibleWidthDeltaFromX
        : visibleWidthDeltaFromY;
    const fullWidthDelta = visibleWidthDelta / bounds.width;
    const alphaCenterX = bounds.left + bounds.width / 2 - 0.5;
    const alphaCenterY = bounds.top + bounds.height / 2 - 0.5;
    onChange(
      limit(
        {
          width: current.placement.width + fullWidthDelta,
          x:
            current.placement.x +
            (horizontalDirection * visibleWidthDelta) / 2 -
            alphaCenterX * fullWidthDelta,
          y:
            current.placement.y +
            (verticalDirection * visibleWidthDelta * visibleHeightPerWidth) /
              2 -
            alphaCenterY * fullWidthDelta * fullHeightPerWidth,
        },
        frame,
      ),
    );
  }

  function stopDrag(event: PointerEvent<HTMLElement>) {
    if (drag.current?.pointerId === event.pointerId) {
      drag.current = null;
      setLoupe(null);
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  return (
    <div
      ref={root}
      className={`${styles.editableAfterArtwork} ${generatedSignPlacement ? styles.generatedSignPlacement : ""}`}
      role="group"
      tabIndex={0}
      aria-label={
        generatedSignPlacement
          ? "Move generated 3D sign; drag to reposition, use arrow keys to move, plus and minus resize"
          : selectionBounds && !sizeLocked
            ? `Move artwork ${index + 1}; arrow keys move, plus and minus resize`
            : `Move artwork ${index + 1}; arrow keys move`
      }
      data-placement-kind={
        generatedSignPlacement ? "generated-sign" : "artwork"
      }
      data-artwork-id={artwork.id}
      data-selected={selected ? "true" : "false"}
      style={{
        left: `${placement.x * 100}%`,
        top: `${placement.y * 100}%`,
        width: `${placement.width * 100}%`,
        // The separate selection outline must not inset the confirmed panel.
        borderWidth: cabinetFrame || flat ? 0 : undefined,
        height: flatHeight === undefined ? undefined : `${flatHeight * 100}%`,
        aspectRatio: flatHeight !== undefined ? "auto" : cabinetFrame
          ? `${cabinetFrame.width} / ${cabinetFrame.height}`
          : `${artworkWidthPixels} / ${artworkHeightPixels}`,
        pointerEvents: selectionBounds ? undefined : "auto",
      }}
      onPointerDown={(event) => startDrag(event, "move")}
      onPointerMove={updateDrag}
      onPointerUp={stopDrag}
      onPointerCancel={stopDrag}
      onLostPointerCapture={stopDrag}
      onDoubleClick={(event) => {
        event.stopPropagation();
        if(!sizeLocked) setEditDimensionsOnSelection(true);
        onSelect(artwork.id);
      }}
      onBlurCapture={(event) => {
        if (!root.current?.contains(event.relatedTarget as Node | null))
          onSelect(null);
      }}
      onKeyDown={(event) => {
        if (
          !generatedSignPlacement &&
          (event.key === "Enter" || event.key === " ")
        ) {
          event.preventDefault();
          onSelect(artwork.id);
          return;
        }
        const frame = root.current?.parentElement?.getBoundingClientRect();
        if (!frame?.width || !frame.height) return;
        const step = event.shiftKey ? 0.05 : 0.01;
        const delta = {
          ArrowLeft: { x: -step, y: 0, width: 0 },
          ArrowRight: { x: step, y: 0, width: 0 },
          ArrowUp: { x: 0, y: -step, width: 0 },
          ArrowDown: { x: 0, y: step, width: 0 },
          "+": { x: 0, y: 0, width: step },
          "=": { x: 0, y: 0, width: step },
          "-": { x: 0, y: 0, width: -step },
        }[event.key];
        if (!delta) return;
        if ((!selectionBounds || sizeLocked) && delta.width !== 0) return;
        if(cabinet?.target==="face") {
          event.preventDefault();
          const {artX,artY,artScale}=cabinet.value;
          cabinet.edit?.({
            artX:Math.min(50,Math.max(-50,artX+delta.x*100)),
            artY:Math.min(50,Math.max(-50,artY+delta.y*100)),
            artScale:Math.min(200,Math.max(10,artScale+delta.width*100)),
          });
          return;
        }
        event.preventDefault();
        const alphaCenterX = selectionBounds
          ? selectionBounds.left + selectionBounds.width / 2 - 0.5
          : 0;
        const alphaCenterY = selectionBounds
          ? selectionBounds.top + selectionBounds.height / 2 - 0.5
          : 0;
        const resizedWidth = placement.width + delta.width;
        const resizeDelta = resizedWidth - placement.width;
        onChange(
          limit(
            {
              x: placement.x + delta.x - alphaCenterX * resizeDelta,
              y: placement.y + delta.y - alphaCenterY * resizeDelta,
              width: resizedWidth,
              ...(flatHeight !== undefined
                ? { heightRatio: flatHeight * resizedWidth / placement.width }
                : {}),
            },
            frame,
          ),
        );
      }}
    >
      {selected && !generatedSignPlacement && (
        <SignToolbarAnchor
          id={artwork.id}
          index={index}
          thumbnail={projectAssetVariantUrl(artwork.assetUrl, "thumbnail")}
          visible={!loupe}
          select={onSelect}
          locked={sizeLocked}
          lock={setSizeLocked}
        />
      )}
      {loupe && <ResizeLoupe handle={loupe}/>}
      {showArtwork && !generatedSignPlacement && selectionBounds && (artwork.support || film) && (
        <div aria-hidden="true" className={styles.coverageBounds} style={{
          left: selectionBounds.left * 100 + "%",
          top: selectionBounds.top * 100 + "%",
          width: selectionBounds.width * 100 + "%",
          height: selectionBounds.height * 100 + "%",
        }}>
          {artwork.support && (
            <div data-channel-support={artwork.support.mount} style={{
              width: artwork.support.width + "%",
              height: artwork.support.height + "%",
              background: artwork.support.color,
              boxShadow: "0 2px 4px #0003, inset 0 -2px 0 #0002",
            }} />
          )}
          {film && (
            <div data-film={film.material} style={{
              width: film.width + "%",
              height: film.height + "%",
              backgroundColor: film.color,
            }} />
          )}
        </div>
      )}
      {showArtwork && cabinet ? (
        <CabinetDrawing {...cabinet} artworkUrl={artwork.assetUrl} onPhoto />
      ) : showArtwork ? (
        <Image
          ref={artworkImageRef}
          style={flatHeight !== undefined ? {
            // Scale the rendered source so SVGs with a baked-in aspect
            // ratio fill the same footprint as bitmaps and text.
            transformOrigin: "top",
            transform: `scaleY(${flatHeight * photoRatio / (placement.width * ratio)})`,
          } : undefined}
          src={projectAssetVariantUrl(artwork.assetUrl, "display")}
          alt={
            index === 0
              ? "2D artwork preview"
              : `2D artwork preview ${index + 1}`
          }
          width={artwork.widthPixels ?? 1000}
          height={artwork.heightPixels ?? 400}
          unoptimized
          loading="eager"
          draggable={false}
          onLoad={(event) => measureLoadedArtworkImage(event.currentTarget)}
        />
      ) : null}
      {selectionBounds ? (
        <div
          ref={visibleFrame}
          className={styles.artworkVisibleBounds}
          data-visible-artwork-bounds
          style={{
            left: `${selectionBounds.left * 100}%`,
            top: `${selectionBounds.top * 100}%`,
            width: `${selectionBounds.width * 100}%`,
            height: `${selectionBounds.height * 100}%`,
          }}
        >
          {selected && dimension && !generatedSignPlacement ? (
            <EditableDimensionMarker
              freeAspect={flat}
              dimensions={dimension.dimensions}
              unit={dimension.unit}
              pixelsPerInch={dimension.pixelsPerInch}
              heightPixelsPerInch={dimension.heightPixelsPerInch}
              artworkAspectRatio={
                ratio *
                (selectionBounds.height / selectionBounds.width) *
                (dimension.pixelsPerInch /
                  (dimension.heightPixelsPerInch ?? dimension.pixelsPerInch))
              }
              placement={dimensionMarkerPosition}
              horizontalOffsetX={dimensionMarkerOffsetX}
              maxWidth={dimensionMarkerMaxWidth}
              onOverallCollision={dimension.onOverallCollision}
              locked={sizeLocked}
              onSave={dimension.onSave}
              editOnMount={editDimensionsOnSelection}
              onAutoEditConsumed={consumeDimensionAutoEdit}
            />
          ) : null}
          {!generatedSignPlacement && onRemove ? (
            <button
              ref={removeButton}
              type="button"
              className={styles.artworkRemoveButton}
              aria-label={`Remove 2D artwork ${index + 1}`}
              data-artwork-remove={artwork.id}
              data-remove-corner={removeCorner}
              title="Remove artwork from the current photo"
              style={{
                opacity: selected ? 1 : 0,
                visibility: selected ? "visible" : "hidden",
                pointerEvents: selected ? "auto" : "none",
              }}
              onPointerDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
              }}
              onClick={(event) => {
                event.stopPropagation();
                onRemove();
              }}
            >
              ×
            </button>
          ) : null}
          {generatedSignPlacement && !flat ? (
            <button
              type="button"
              className={styles.artworkResizeHandle}
              aria-label="Resize generated 3D sign"
              title="Drag to resize"
              onPointerDown={(event) =>
                startDrag(event, "resize", "bottom-right")
              }
            />
          ) : (selected || generatedSignPlacement) && !sizeLocked ? (
            artworkResizeHandles.map((handle) => (
              <button
                key={handle}
                type="button"
                className={styles.artworkResizeHandle}
                data-resize-handle={handle}
                aria-label={
                  handle === "bottom-right"
                    ? `Resize artwork ${index + 1}`
                    : `Resize artwork ${index + 1} from ${handle}`
                }
                title={`Drag ${handle} to resize`}
                onPointerDown={(event) => startDrag(event, "resize", handle)}
              />
            ))
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function CleanupComparison({
  beforeUrl,
  afterUrl,
  beforeFallbackUrl,
  afterFallbackUrl,
  afterArtworks = [],
  visibleArtworkIds,
  artworkPlacementKey,
  generatedSignPlacement = false,
  initialGeneratedPlacement = null,
  dimensionArtwork = null,
  dimensionPlacement = null,
  photoWidthPixels = null,
  photoHeightPixels = null,
  corePixelsPerInch = null,
  coreHeightPixelsPerInch,
  onArtworkEstimates,
  displayUnit = "IN",
  dimensionsStorageKey,
  position,
  animateReveal = false,
  labelsTarget = null,
  onBeforeLoad,
  onAfterLoad,
  onAfterError,
  onPhotoClick,
  onPositionChange,
  onRemoveArtwork,
}: Readonly<{
  beforeUrl: string;
  afterUrl: string;
  beforeFallbackUrl?: string | null;
  afterFallbackUrl?: string | null;
  afterArtworks?: readonly CleanupAfterArtwork[];
  visibleArtworkIds?: readonly string[];
  artworkPlacementKey?: string;
  generatedSignPlacement?: boolean;
  initialGeneratedPlacement?: CleanupArtworkPlacement | null;
  dimensionArtwork?: CleanupAfterArtwork | null;
  dimensionPlacement?: CleanupArtworkPlacement | null;
  photoWidthPixels?: number | null;
  photoHeightPixels?: number | null;
  corePixelsPerInch?: number | null;
  coreHeightPixelsPerInch?: number;
  onArtworkEstimates?: (estimates: ArtworkEstimates | null) => void;
  displayUnit?: MockupDisplayUnit;
  dimensionsStorageKey?: string;
  position: number;
  animateReveal?: boolean;
  labelsTarget?: HTMLElement | null;
  onBeforeLoad?: (width: number, height: number) => void;
  onAfterLoad?: () => void;
  onAfterError?: () => void;
  onPhotoClick?: () => void;
  onPositionChange: (value: number) => void;
  onRemoveArtwork?: (artworkId: string) => void;
}>) {
  const afterImageRef = useRef<HTMLImageElement>(null);
  const loadedAfterUrl = useRef<string | null>(null);
  const onAfterLoadRef = useRef(onAfterLoad);
  const onAfterErrorRef = useRef(onAfterError);
  const [afterVariantFailed, setAfterVariantFailed] = useState(false);
  const [beforeVariantFailed, setBeforeVariantFailed] = useState(false);
  const [afterProxyFallbackUsed, setAfterProxyFallbackUsed] = useState(false);
  const [beforeProxyFallbackUsed, setBeforeProxyFallbackUsed] = useState(false);
  const [artworkPlacements, setArtworkPlacements] = useState<
    Record<string, CleanupArtworkPlacement>
  >({});
  const artworkPlacementsRef = useRef(artworkPlacements);
  const [loadedPlacementKey, setLoadedPlacementKey] = useState<string | null>(
    null,
  );
  const [dimensionOverride, setDimensionOverride] = useState<{
    storageKey: string;
    dimensions: PhysicalArtworkDimensions | null;
  } | null>(null);
  const [artworkAlphaBounds, setArtworkAlphaBounds] = useState<
    Record<string, NormalizedArtworkAlphaBounds | null>
  >({});
  const [artworkImageSizes, setArtworkImageSizes] = useState<
    Record<string, Readonly<{ width: number; height: number }>>
  >({});
  const [selectedArtworkId, setSelectedArtworkId] = useState<string | null>(
    null,
  );
  const [overallDimensionPosition, setOverallDimensionPosition] = useState<
    "top" | "bottom"
  >("bottom");

  function selectArtwork(artworkId: string | null) {
    setSelectedArtworkId(artworkId);
    if (artworkId === null || artworkId !== selectedArtworkId) {
      setOverallDimensionPosition("bottom");
    }
  }
  useLayoutEffect(() => {
    const placements = artworkPlacementKey
      ? savedArtworkPlacements(artworkPlacementKey)
      : {};
    const generatedArtworkId =
      generatedSignPlacement && afterArtworks.length === 1
        ? afterArtworks[0]?.id
        : null;
    if (generatedArtworkId && initialGeneratedPlacement) {
      placements[generatedArtworkId] = initialGeneratedPlacement;
    }
    // Freeze each initial 2D placement so adding a sibling won't resize it.
    if (!generatedSignPlacement && onArtworkEstimates) {
      afterArtworks.forEach((artwork, index) => {
        if (
          placements[artwork.id] ||
          artwork.id.startsWith("text-line:") ||
          (visibleArtworkIds && !visibleArtworkIds.includes(artwork.id))
        )
          return;
        const count = afterArtworks.length;
        const width = 0.62 / count;
        const slots = afterArtworks.map(
          (_, offset) => (((index + offset) % count) + 0.5) / count,
        );
        const x =
          slots.find((center) =>
            afterArtworks.every((item) => {
              if (visibleArtworkIds && !visibleArtworkIds.includes(item.id))
                return true;
              const other = placements[item.id];
              return (
                !other ||
                Math.abs(center - other.x) >= (width + other.width) / 2
              );
            }),
          ) ?? slots[0]!;
        placements[artwork.id] = { x, y: 0.35, width };
      });
    }
    // Restoring text and artwork can deliver the same placements in several
    // passes. Replacing them on every pass also republishes all dimensions.
    const previous = artworkPlacementsRef.current;
    const entries = Object.entries(placements);
    if (
      entries.length !== Object.keys(previous).length ||
      entries.some(([id, { x, y, width, heightRatio }]) => {
        const prior = previous[id];
        return !prior || prior.x !== x || prior.y !== y || prior.width !== width || prior.heightRatio !== heightRatio;
      })
    ) {
      artworkPlacementsRef.current = placements;
      setArtworkPlacements(placements);
    }
  }, [
    artworkPlacementKey,
    afterArtworks,
    generatedSignPlacement,
    initialGeneratedPlacement,
    visibleArtworkIds,
    onArtworkEstimates,
  ]);
  // A layer change on the same photo must not restart storage hydration.
  useLayoutEffect(() => {
    setLoadedPlacementKey(artworkPlacementKey ?? null);
  }, [artworkPlacementKey]);
  useEffect(() => {
    // A saved layer may hydrate during layout before this passive write runs.
    // Never replace that newer snapshot with the previous render's placements.
    if (!artworkPlacementKey || loadedPlacementKey !== artworkPlacementKey ||
        artworkPlacementsRef.current !== artworkPlacements)
      return;
    try {
      window.localStorage.setItem(
        artworkPlacementKey,
        JSON.stringify(artworkPlacements),
      );
    } catch {
      // Editing stays available if browser storage is unavailable.
    }
  }, [artworkPlacementKey, artworkPlacements, loadedPlacementKey]);
  useLayoutEffect(() => {
    if (!dimensionsStorageKey) {
      setDimensionOverride(null);
      return;
    }
    setDimensionOverride({
      storageKey: dimensionsStorageKey,
      dimensions: readDimensionOverride(dimensionsStorageKey),
    });
  }, [dimensionsStorageKey]);
  useEffect(() => {
    setSelectedArtworkId(null);
    setOverallDimensionPosition("bottom");
  }, [artworkPlacementKey]);
  const renderedAfterUrl =
    afterProxyFallbackUsed && afterFallbackUrl
      ? afterFallbackUrl
      : afterVariantFailed
        ? originalProjectAssetUrl(afterUrl)
        : projectAssetVariantUrl(afterUrl, "display");
  const renderedBeforeUrl =
    beforeProxyFallbackUsed && beforeFallbackUrl
      ? beforeFallbackUrl
      : beforeVariantFailed
        ? originalProjectAssetUrl(beforeUrl)
        : projectAssetVariantUrl(beforeUrl, "display");

  useLayoutEffect(() => {
    onAfterLoadRef.current = onAfterLoad;
    onAfterErrorRef.current = onAfterError;
  }, [onAfterError, onAfterLoad]);

  useLayoutEffect(() => {
    loadedAfterUrl.current = null;
    setAfterVariantFailed(false);
    setAfterProxyFallbackUsed(false);
  }, [afterFallbackUrl, afterUrl]);

  useLayoutEffect(() => {
    setBeforeVariantFailed(false);
    setBeforeProxyFallbackUsed(false);
  }, [beforeFallbackUrl, beforeUrl]);

  const markAfterImageReady = useCallback(
    (image: HTMLImageElement) => {
      if (!image.complete || image.naturalWidth <= 0) return;
      // A reused <img> can still report the previous bitmap as complete while
      // the new src is being requested. Only publish readiness for the URL
      // that the element has actually loaded.
      const expectedSrc = new URL(renderedAfterUrl, image.ownerDocument.baseURI)
        .href;
      if (image.currentSrc !== expectedSrc) return;
      if (loadedAfterUrl.current === renderedAfterUrl) return;
      // The browser's load event means this bitmap is available to paint. Do
      // not gate visibility on decode(): Safari/Chromium can leave decode()
      // pending after a source swap even when complete and naturalWidth prove
      // that the requested image has loaded.
      loadedAfterUrl.current = renderedAfterUrl;
      onAfterLoadRef.current?.();
    },
    [renderedAfterUrl],
  );

  useEffect(() => {
    const image = afterImageRef.current;
    if (!image) return;
    const onLoad = () => markAfterImageReady(image);
    image.addEventListener("load", onLoad);
    if (image.complete) onLoad();
    return () => image.removeEventListener("load", onLoad);
  }, [renderedAfterUrl, markAfterImageReady]);

  const visibleArtworks = afterArtworks
    .map((artwork, index) => ({ artwork, index }))
    .filter(
      ({ artwork }) =>
        !visibleArtworkIds || visibleArtworkIds.includes(artwork.id),
    );
  const selectedArtwork = generatedSignPlacement
    ? null
    : (visibleArtworks.find(({ artwork }) => artwork.id === selectedArtworkId)
        ?.artwork ?? null);
  const measuredArtwork =
    selectedArtwork ??
    visibleArtworks.find(({ artwork }) => artwork.id === dimensionArtwork?.id)
      ?.artwork ??
    visibleArtworks[0]?.artwork ??
    null;
  const measuredArtworkIndex = measuredArtwork
    ? afterArtworks.findIndex((artwork) => artwork.id === measuredArtwork.id)
    : -1;
  const measuredArtworkCount = Math.max(1, afterArtworks.length);
  const measuredPlacement = measuredArtwork
    ? ((generatedSignPlacement ? dimensionPlacement : null) ??
      artworkPlacements[measuredArtwork.id] ?? {
        x:
          measuredArtworkIndex >= 0
            ? (measuredArtworkIndex + 0.5) / measuredArtworkCount
            : 0.5,
        y: 0.35,
        width: 0.62 / measuredArtworkCount,
      })
    : null;
  const measuredAlphaBounds = measuredArtwork
    ? (artworkAlphaBounds[measuredArtwork.id] ?? null)
    : null;
  const measuredImageSize = measuredArtwork
    ? (artworkImageSizes[measuredArtwork.id] ?? {
        width: measuredArtwork.widthPixels ?? 1000,
        height: measuredArtwork.heightPixels ?? 400,
      })
    : null;
  // Measure every visible layer, including additions above a saved bitmap.
  // Geometry is in original photo pixels, independent of viewport and zoom.
  const estimates = useMemo(() => {
    const result = new Map<string, PhysicalArtworkDimensions>();
    if (!photoWidthPixels || !corePixelsPerInch || generatedSignPlacement)
      return result;
    for (const artwork of afterArtworks) {
      if (artwork.cabinet) continue;
      if (visibleArtworkIds && !visibleArtworkIds.includes(artwork.id))
        continue;
      const ink = artworkAlphaBounds[artwork.id];
      const size = artworkImageSizes[artwork.id];
      if (!ink || !size) continue;
      const width =
        artworkPlacements[artwork.id]?.width ?? 0.62 / afterArtworks.length;
      const height = artwork.flat && artworkPlacements[artwork.id]?.heightRatio;
      const dimensions = estimatePhysicalArtworkDimensions(
        height && photoHeightPixels ? {
          widthPixels: photoWidthPixels * width * ink.width,
          heightPixels: photoHeightPixels * height * ink.height,
        } : estimateArtworkBounds({
          photoWidthPixels,
          placementWidthRatio: width * ink.width,
          artworkWidthPixels: size.width * ink.width,
          artworkHeightPixels: size.height * ink.height,
        }),
        {
          pixelsPerInch: corePixelsPerInch,
          heightPixelsPerInch: coreHeightPixelsPerInch,
        },
      );
      if (dimensions) result.set(artwork.id, dimensions);
    }
    return result;
  }, [
    afterArtworks,
    visibleArtworkIds,
    artworkAlphaBounds,
    artworkImageSizes,
    artworkPlacements,
    corePixelsPerInch,
    coreHeightPixelsPerInch,
    photoWidthPixels,
    photoHeightPixels,
    generatedSignPlacement,
  ]);
  // A saved photo can have no editable layers while its drafts hydrate.
  // Avoid publishing a fresh empty map on each of those layout passes.
  const visibleEstimates = estimates.size ? estimates : null;
  useLayoutEffect(() => {
    onArtworkEstimates?.(visibleEstimates);
  }, [visibleEstimates, onArtworkEstimates]);
  useLayoutEffect(() => {
    return () => onArtworkEstimates?.(null);
  }, [onArtworkEstimates]);
  const dimensionOverrideForPhoto =
    dimensionsStorageKey &&
    dimensionOverride?.storageKey === dimensionsStorageKey
      ? dimensionOverride.dimensions
      : null;
  const displayedDimensions = measuredArtwork
    ? (estimates.get(measuredArtwork.id) ??
      (generatedSignPlacement ? dimensionOverrideForPhoto : null))
    : null;
  const dimensionLabel =
    corePixelsPerInch && displayedDimensions
      ? formatMockupDimensionLabel(
          displayedDimensions,
          displayUnit,
          corePixelsPerInch,
          coreHeightPixelsPerInch,
        )
      : null;

  function saveDimensionOverride(
    dimensions: PhysicalArtworkDimensions,
  ): boolean {
    if (
      !dimensionsStorageKey ||
      !measuredArtwork ||
      !measuredPlacement ||
      !measuredAlphaBounds ||
      !photoWidthPixels ||
      !photoHeightPixels ||
      !corePixelsPerInch
    )
      return false;
    const visibleWidth =
      (dimensions.widthInches * corePixelsPerInch) / photoWidthPixels;
    const width = visibleWidth / measuredAlphaBounds.width;
    const heightPerWidth =
      (photoWidthPixels / photoHeightPixels) *
      ((measuredImageSize?.height ?? measuredArtwork.heightPixels ?? 400) /
        (measuredImageSize?.width ?? measuredArtwork.widthPixels ?? 1000));
    const height = measuredArtwork.flat
      ? dimensions.heightInches * (coreHeightPixelsPerInch ?? corePixelsPerInch) / photoHeightPixels / measuredAlphaBounds.height
      : width * heightPerWidth;
    const oldHeight = measuredPlacement.heightRatio ?? measuredPlacement.width * heightPerWidth;
    const alphaCenterX =
      measuredAlphaBounds.left + measuredAlphaBounds.width / 2 - 0.5;
    const alphaCenterY =
      measuredAlphaBounds.top + measuredAlphaBounds.height / 2 - 0.5;
    const resizedPlacement = {
      ...measuredPlacement,
      x: measuredPlacement.x - alphaCenterX * (width - measuredPlacement.width),
      y: measuredPlacement.y - alphaCenterY * (measuredArtwork.flat
        ? height - oldHeight : width - measuredPlacement.width),
      ...(measuredArtwork.flat ? { heightRatio: height } : {}),
      width,
    };
    if (
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      width < 0.01 ||
      width > 0.9 ||
      (measuredArtwork.flat && height < 0.01) ||
      height > 0.8 ||
      resizedPlacement.x < width / 2 ||
      resizedPlacement.x > 1 - width / 2 ||
      resizedPlacement.y < height / 2 ||
      resizedPlacement.y > 1 - height / 2
    )
      return false;
    const placements = {
      ...artworkPlacementsRef.current,
      [measuredArtwork.id]: resizedPlacement,
    };
    artworkPlacementsRef.current = placements;
    setArtworkPlacements(placements);
    if (artworkPlacementKey && loadedPlacementKey === artworkPlacementKey) {
      try {
        window.localStorage.setItem(
          artworkPlacementKey,
          JSON.stringify(placements),
        );
      } catch {
        // Keep the in-memory edit usable if browser storage is unavailable.
      }
    }
    setDimensionOverride({ storageKey: dimensionsStorageKey, dimensions });
    try {
      window.localStorage.setItem(
        dimensionsStorageKey,
        JSON.stringify({
          widthInches: dimensions.widthInches,
          heightInches: dimensions.heightInches,
        }),
      );
    } catch {
      // Keep the edited values in the current session if storage is unavailable.
    }
    return true;
  }

  return (
    <div
      className={styles.comparison}
      data-resize-scene=""
      onPointerDownCapture={(event) => {
        const target = event.target as HTMLElement;
        if (
          !target.closest("[data-artwork-id]") &&
          !target.closest("[data-artwork-dimension-marker]")
        )
          selectArtwork(null);
      }}
    >
      <Image
        ref={afterImageRef}
        data-loupe-photo=""
        className={styles.comparisonPhoto}
        src={renderedAfterUrl}
        alt="After cleanup"
        fill
        unoptimized
        sizes="100vw"
        priority
        fetchPriority="high"
        decoding="async"
        onLoad={(event) => markAfterImageReady(event.currentTarget)}
        onClick={onPhotoClick}
        onError={() => {
          if (afterProxyFallbackUsed) {
            onAfterErrorRef.current?.();
            return;
          }
          if (renderedAfterUrl !== afterUrl) {
            setAfterVariantFailed(true);
            return;
          }
          if (
            isSignedStorageAssetUrl(afterUrl) &&
            afterFallbackUrl &&
            afterFallbackUrl !== afterUrl
          ) {
            setAfterProxyFallbackUsed(true);
            return;
          }
          onAfterErrorRef.current?.();
        }}
      />
      {visibleArtworks.length ? (
        <div
          className={styles.afterArtworks}
          role="group"
          aria-label={
            generatedSignPlacement
              ? "Generated 3D sign placement"
              : "2D artwork on cleaned photo"
          }
        >
          {visibleArtworks.map(({ artwork, index }) => (
            <EditableAfterArtwork
              key={artwork.id}
              photoRatio={photoWidthPixels && photoHeightPixels ? photoHeightPixels / photoWidthPixels : 1}
              artwork={artwork}
              index={index}
              placement={
                artworkPlacements[artwork.id] ?? {
                  x: (index + 0.5) / afterArtworks.length,
                  y: 0.35,
                  width: 0.62 / afterArtworks.length,
                }
              }
              selected={selectedArtworkId === artwork.id}
              onSelect={selectArtwork}
              dimension={
                dimensionLabel &&
                corePixelsPerInch &&
                measuredArtwork?.id === artwork.id &&
                measuredAlphaBounds &&
                displayedDimensions
                  ? {
                      dimensions: displayedDimensions,
                      unit: displayUnit,
                      pixelsPerInch: corePixelsPerInch,
                      heightPixelsPerInch: coreHeightPixelsPerInch,
                      onOverallCollision: setOverallDimensionPosition,
                      onSave: saveDimensionOverride,
                    }
                  : undefined
              }
              showArtwork={!generatedSignPlacement}
              generatedSignPlacement={generatedSignPlacement}
              visibleAlphaBounds={artworkAlphaBounds[artwork.id] ?? null}
              artworkImageSize={artworkImageSizes[artwork.id]}
              onAlphaBoundsChange={(artworkId, bounds) => {
                setArtworkAlphaBounds((current) => {
                  const existing = current[artworkId];
                  if (existing === bounds) return current;
                  if (
                    existing &&
                    bounds &&
                    existing.left === bounds.left &&
                    existing.top === bounds.top &&
                    existing.width === bounds.width &&
                    existing.height === bounds.height
                  )
                    return current;
                  return { ...current, [artworkId]: bounds };
                });
              }}
              onImageSizeChange={(artworkId, size) => {
                if (!size.width || !size.height) return;
                setArtworkImageSizes((current) => {
                  const existing = current[artworkId];
                  if (
                    existing?.width === size.width &&
                    existing.height === size.height
                  )
                    return current;
                  return { ...current, [artworkId]: size };
                });
              }}
              onRemove={
                !generatedSignPlacement && onRemoveArtwork
                  ? () => {
                      setSelectedArtworkId(null);
                      setOverallDimensionPosition("bottom");
                      onRemoveArtwork(artwork.id);
                    }
                  : undefined
              }
              onChange={(next) => {
                const previous = artworkPlacementsRef.current[artwork.id];
                const placements = {
                  ...artworkPlacementsRef.current,
                  [artwork.id]: next,
                };
                artworkPlacementsRef.current = placements;
                setArtworkPlacements(placements);
                if (
                  artwork.id === measuredArtwork?.id &&
                  (previous?.width !== next.width || previous?.heightRatio !== next.heightRatio) &&
                  dimensionsStorageKey
                ) {
                  setDimensionOverride({
                    storageKey: dimensionsStorageKey,
                    dimensions: null,
                  });
                  try {
                    window.localStorage.removeItem(dimensionsStorageKey);
                  } catch {
                    // The displayed dimensions are recalculated in memory.
                  }
                }
                if (
                  artworkPlacementKey &&
                  loadedPlacementKey === artworkPlacementKey
                ) {
                  try {
                    window.localStorage.setItem(
                      artworkPlacementKey,
                      JSON.stringify(placements),
                    );
                  } catch {
                    // Keep the in-memory edit usable if browser storage fails.
                  }
                }
              }}
            />
          ))}
        </div>
      ) : null}
      {dimensionLabel ? (
        <div className={styles.dimensionReadoutLayer}>
          <span
            className={`${styles.overallDimensionLabel} ${overallDimensionPosition === "top" ? styles.overallDimensionLabelTop : ""}`}
            aria-label={dimensionLabel.overall}
            data-overall-dimension-label
            data-position={overallDimensionPosition}
          >
            {dimensionLabel.overall}
          </span>
        </div>
      ) : null}
      <div
        className={`${styles.before} ${animateReveal ? styles.revealAnimated : ""}`}
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      >
        <Image
          className={styles.comparisonPhoto}
          src={renderedBeforeUrl}
          alt="Before cleanup"
          fill
          unoptimized
          sizes="100vw"
          loading="eager"
          fetchPriority={position > 0 ? "high" : "low"}
          onLoad={(event) =>
            onBeforeLoad?.(
              event.currentTarget.naturalWidth,
              event.currentTarget.naturalHeight,
            )
          }
          onError={() => {
            if (beforeProxyFallbackUsed) return;
            if (renderedBeforeUrl !== beforeUrl) setBeforeVariantFailed(true);
            else if (
              isSignedStorageAssetUrl(beforeUrl) &&
              beforeFallbackUrl &&
              beforeFallbackUrl !== beforeUrl
            )
              setBeforeProxyFallbackUsed(true);
          }}
        />
      </div>
      {labelsTarget ? (
        createPortal(
          <>
            <span
              className={`${styles.beforeLabel} ${styles.externalComparisonLabel}`}
            >
              Before
            </span>
            <span
              className={`${styles.afterLabel} ${styles.externalComparisonLabel}`}
            >
              After
            </span>
          </>,
          labelsTarget,
        )
      ) : (
        <>
          <span className={styles.beforeLabel}>Before</span>
          <span className={styles.afterLabel}>After</span>
        </>
      )}
      <input
        className={styles.divider}
        type="range"
        min={0}
        max={100}
        step={5}
        value={position}
        role="slider"
        aria-label="Before and after comparison"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={position}
        aria-valuetext={`${Math.round(position)}% before cleanup`}
        aria-orientation="horizontal"
        onChange={(event) =>
          onPositionChange(Number(event.currentTarget.value))
        }
      />
      <div
        className={`${styles.dividerLine} ${animateReveal ? styles.revealAnimated : ""}`}
        style={{ left: `${position}%` }}
        data-testid="comparison-line"
        data-edge={position <= 0 ? "start" : position >= 100 ? "end" : "middle"}
        aria-hidden="true"
      />
      <div
        className={`${styles.dividerVisual} ${animateReveal ? styles.revealAnimated : ""}`}
        style={{ left: `${position}%` }}
        data-testid="comparison-handle"
        data-edge={position <= 0 ? "start" : position >= 100 ? "end" : "middle"}
        aria-hidden="true"
      >
        <span>{position <= 0 ? "›" : position >= 100 ? "‹" : "‹ ›"}</span>
      </div>
    </div>
  );
}

export function CleanupToolbar({
  available,
  writesApproved,
  busy,
  canRestore,
  menuOpen,
  onDetect,
  onRestore,
  onSelectCleaned,
  showingCleaned,
  hasMockup,
  switchDisabled,
  onMenuChange,
}: Readonly<{
  available: boolean;
  writesApproved: boolean;
  busy: boolean;
  canRestore: boolean;
  menuOpen: boolean;
  onDetect: () => void;
  onRestore: () => void;
  onSelectCleaned?: (show: boolean) => void;
  showingCleaned?: boolean;
  hasMockup?: boolean;
  switchDisabled?: boolean;
  onMenuChange: (open: boolean) => void;
}>) {
  const [photosOpen, setPhotosOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const open = photosOpen && !menuOpen && !busy && !switchDisabled && canRestore && !!onSelectCleaned;
  useEffect(() => {
    if (!open) {
      setPhotosOpen(false);
      return;
    }
    const dismiss = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setPhotosOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    root.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);
  function closePhotos() {
    setPhotosOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  return (
    <div className={styles.toolbar}>
      <div className={styles.splitButton}>
        <button
          type="button"
          disabled={!available || !writesApproved || busy}
          title={
            !available || !writesApproved
              ? "Cleanup unavailable"
              : "Automatically detect and remove the current Sign"
          }
          onClick={onDetect}
        >
          Cleanup
        </button>
        <button
          type="button"
          aria-label="Cleanup options"
          aria-expanded={menuOpen}
          aria-controls="mockup-cleanup-menu"
          disabled={busy}
          onClick={() => onMenuChange(!menuOpen)}
        >
          ⌄
        </button>
      </div>
      {canRestore ? (
        <div ref={root} className={styles.photoPicker}>
          <button
            ref={trigger}
            className={styles.original}
            type="button"
            disabled={busy || switchDisabled || (!onSelectCleaned && !writesApproved)}
            aria-haspopup={onSelectCleaned ? "menu" : undefined}
            aria-expanded={onSelectCleaned ? open : undefined}
            title={onSelectCleaned ? "Choose photo" : "Restore the photo before the first Cleanup"}
            onClick={() => {
              if (!onSelectCleaned) return onRestore();
              onMenuChange(false);
              setPhotosOpen(!open);
            }}
          >
            Original{onSelectCleaned && <span aria-hidden="true"> ⌄</span>}
          </button>
          {open && (
            <div
              role="menu"
              aria-label="Choose photo"
              className={styles.photoChoices}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  closePhotos();
                }
                if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                event.preventDefault();
                const items = Array.from(event.currentTarget.querySelectorAll("button:enabled")) as HTMLButtonElement[];
                const step = event.key === "ArrowDown" ? 1 : -1;
                items[(items.indexOf(document.activeElement as HTMLButtonElement) + step + items.length) % items.length]?.focus();
              }}
            >
              <button type="button" role="menuitem" aria-current={showingCleaned || !hasMockup}
                onClick={() => { closePhotos(); onSelectCleaned(true); }}>
                Cleaned photo
              </button>
              {hasMockup && (
                <button type="button" role="menuitem" aria-current={!showingCleaned}
                  onClick={() => { closePhotos(); onSelectCleaned(false); }}>
                  Current mockup
                </button>
              )}
              <button type="button" role="menuitem" disabled={!writesApproved}
                onClick={() => { closePhotos(); onRestore(); }}>
                Original photo
                <small>Resets active cleanup</small>
              </button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
