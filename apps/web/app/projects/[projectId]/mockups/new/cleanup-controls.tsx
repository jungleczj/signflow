"use client";
import Image from "next/image";
import { createPortal } from "react-dom";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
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
  projectAssetVariantUrl,
} from "../../../../../src/lib/projects/project-asset-url";
import styles from "./cleanup-controls.module.css";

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
  id: string;
  assetUrl: string;
  widthPixels: number | null;
  heightPixels: number | null;
}>;

export type CleanupArtworkPlacement = Readonly<{
  x: number;
  y: number;
  width: number;
}>;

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
              placement.width <= 0.9,
          );
        },
      ),
    );
  } catch {
    return {};
  }
}

function EditableAfterArtwork({
  artwork,
  index,
  placement,
  onChange,
  showArtwork = true,
  generatedSignPlacement = false,
}: Readonly<{
  artwork: CleanupAfterArtwork;
  index: number;
  placement: CleanupArtworkPlacement;
  onChange: (placement: CleanupArtworkPlacement) => void;
  showArtwork?: boolean;
  generatedSignPlacement?: boolean;
}>) {
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointerId: number;
    mode: "move" | "resize";
    x: number;
    y: number;
    placement: CleanupArtworkPlacement;
  } | null>(null);
  const ratio =
    Math.max(1, artwork.heightPixels ?? 400) /
    Math.max(1, artwork.widthPixels ?? 1000);

  useEffect(() => {
    if (generatedSignPlacement) root.current?.focus();
  }, [generatedSignPlacement]);

  function limit(
    next: CleanupArtworkPlacement,
    frame: DOMRect,
  ): CleanupArtworkPlacement {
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

  function startDrag(
    event: PointerEvent<HTMLElement>,
    mode: "move" | "resize",
  ) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    root.current?.focus();
    drag.current = {
      pointerId: event.pointerId,
      mode,
      x: event.clientX,
      y: event.clientY,
      placement,
    };
  }

  function updateDrag(event: PointerEvent<HTMLElement>) {
    const current = drag.current;
    const frame = root.current?.parentElement?.getBoundingClientRect();
    if (
      !current ||
      current.pointerId !== event.pointerId ||
      !frame?.width ||
      !frame.height
    )
      return;
    const dx = (event.clientX - current.x) / frame.width;
    const dy = (event.clientY - current.y) / frame.height;
    onChange(
      limit(
        current.mode === "move"
          ? {
              ...current.placement,
              x: current.placement.x + dx,
              y: current.placement.y + dy,
            }
          : { ...current.placement, width: current.placement.width + dx * 2 },
        frame,
      ),
    );
  }

  function stopDrag(event: PointerEvent<HTMLElement>) {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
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
          : `Move artwork ${index + 1}; arrow keys move, plus and minus resize`
      }
      data-placement-kind={
        generatedSignPlacement ? "generated-sign" : "artwork"
      }
      style={{
        left: `${placement.x * 100}%`,
        top: `${placement.y * 100}%`,
        width: `${placement.width * 100}%`,
        aspectRatio: `${artwork.widthPixels ?? 1000} / ${artwork.heightPixels ?? 400}`,
      }}
      onPointerDown={(event) => startDrag(event, "move")}
      onPointerMove={updateDrag}
      onPointerUp={stopDrag}
      onPointerCancel={stopDrag}
      onKeyDown={(event) => {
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
        event.preventDefault();
        onChange(
          limit(
            {
              x: placement.x + delta.x,
              y: placement.y + delta.y,
              width: placement.width + delta.width,
            },
            frame,
          ),
        );
      }}
    >
      {showArtwork ? (
        <Image
          src={artwork.assetUrl}
          alt={
            index === 0
              ? "2D artwork preview"
              : `2D artwork preview ${index + 1}`
          }
          width={artwork.widthPixels ?? 1000}
          height={artwork.heightPixels ?? 400}
          unoptimized
          draggable={false}
        />
      ) : null}
      <button
        type="button"
        className={styles.artworkResizeHandle}
        aria-label={
          generatedSignPlacement
            ? "Resize generated 3D sign"
            : `Resize artwork ${index + 1}`
        }
        title="Drag horizontally to resize"
        onPointerDown={(event) => startDrag(event, "resize")}
        onPointerMove={updateDrag}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
      />
    </div>
  );
}

export function CleanupComparison({
  beforeUrl,
  afterUrl,
  afterArtworks = [],
  artworkPlacementKey,
  generatedSignPlacement = false,
  initialGeneratedPlacement = null,
  position,
  animateReveal = false,
  labelsTarget = null,
  onBeforeLoad,
  onAfterLoad,
  onAfterError,
  onPhotoClick,
  onPositionChange,
}: Readonly<{
  beforeUrl: string;
  afterUrl: string;
  afterArtworks?: readonly CleanupAfterArtwork[];
  artworkPlacementKey?: string;
  generatedSignPlacement?: boolean;
  initialGeneratedPlacement?: CleanupArtworkPlacement | null;
  position: number;
  animateReveal?: boolean;
  labelsTarget?: HTMLElement | null;
  onBeforeLoad?: (width: number, height: number) => void;
  onAfterLoad?: () => void;
  onAfterError?: () => void;
  onPhotoClick?: () => void;
  onPositionChange: (value: number) => void;
}>) {
  const afterImageRef = useRef<HTMLImageElement>(null);
  const loadedAfterUrl = useRef<string | null>(null);
  const onAfterLoadRef = useRef(onAfterLoad);
  const onAfterErrorRef = useRef(onAfterError);
  const [afterVariantFailed, setAfterVariantFailed] = useState(false);
  const [beforeVariantFailed, setBeforeVariantFailed] = useState(false);
  const [artworkPlacements, setArtworkPlacements] = useState<
    Record<string, CleanupArtworkPlacement>
  >({});
  const artworkPlacementsRef = useRef(artworkPlacements);
  const [loadedPlacementKey, setLoadedPlacementKey] = useState<string | null>(
    null,
  );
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
    artworkPlacementsRef.current = placements;
    setArtworkPlacements(placements);
    setLoadedPlacementKey(artworkPlacementKey ?? null);
  }, [
    artworkPlacementKey,
    afterArtworks,
    generatedSignPlacement,
    initialGeneratedPlacement,
  ]);
  useEffect(() => {
    if (!artworkPlacementKey || loadedPlacementKey !== artworkPlacementKey)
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
  const renderedAfterUrl = afterVariantFailed
    ? originalProjectAssetUrl(afterUrl)
    : projectAssetVariantUrl(afterUrl, "display");
  const renderedBeforeUrl = beforeVariantFailed
    ? originalProjectAssetUrl(beforeUrl)
    : projectAssetVariantUrl(beforeUrl, "display");

  useLayoutEffect(() => {
    onAfterLoadRef.current = onAfterLoad;
    onAfterErrorRef.current = onAfterError;
  }, [onAfterError, onAfterLoad]);

  useLayoutEffect(() => {
    loadedAfterUrl.current = null;
    setAfterVariantFailed(false);
  }, [afterUrl]);

  useLayoutEffect(() => {
    setBeforeVariantFailed(false);
  }, [beforeUrl]);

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

  return (
    <div className={styles.comparison}>
      <Image
        ref={afterImageRef}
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
          if (renderedAfterUrl !== afterUrl) {
            setAfterVariantFailed(true);
            return;
          }
          onAfterErrorRef.current?.();
        }}
      />
      {afterArtworks.length ? (
        <div
          className={styles.afterArtworks}
          role="group"
          aria-label={
            generatedSignPlacement
              ? "Generated 3D sign placement"
              : "2D artwork on cleaned photo"
          }
        >
          {afterArtworks.map((artwork, index) => (
            <EditableAfterArtwork
              key={artwork.id}
              artwork={artwork}
              index={index}
              placement={
                artworkPlacements[artwork.id] ?? {
                  x: (index + 0.5) / afterArtworks.length,
                  y: 0.35,
                  width: 0.62 / afterArtworks.length,
                }
              }
              showArtwork={!generatedSignPlacement}
              generatedSignPlacement={generatedSignPlacement}
              onChange={(next) => {
                const placements = {
                  ...artworkPlacementsRef.current,
                  [artwork.id]: next,
                };
                artworkPlacementsRef.current = placements;
                setArtworkPlacements(placements);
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
            if (renderedBeforeUrl !== beforeUrl) setBeforeVariantFailed(true);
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
  onMenuChange,
}: Readonly<{
  available: boolean;
  writesApproved: boolean;
  busy: boolean;
  canRestore: boolean;
  menuOpen: boolean;
  onDetect: () => void;
  onRestore: () => void;
  onMenuChange: (open: boolean) => void;
}>) {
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
        <button
          className={styles.original}
          type="button"
          disabled={!writesApproved || busy}
          title="Restore the photo before the first Cleanup"
          onClick={onRestore}
        >
          Original
        </button>
      ) : null}
    </div>
  );
}
