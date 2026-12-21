"use client";

import Image from "next/image";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";

import {
  removeEdgeConnectedBackground,
  removeSampledBackground,
  type NormalizedArtworkCrop,
} from "../../../../../src/lib/projects/artwork-image-processing";
import type { MockupAsset } from "../../../../../src/lib/projects/mockup-read-model";
import type { MockupGenerationJob } from "../../../../../src/lib/projects/mockup-generation-client";
import { artworkCropBounds, artworkCropSourceUrl } from "./artwork-save";

import styles from "./artwork-crop-dialog.module.css";

const FULL_CROP: NormalizedArtworkCrop = {
  x: 0,
  y: 0,
  width: 1,
  height: 1,
};
const CROP_HANDLES = [
  "top-left",
  "top",
  "top-right",
  "right",
  "bottom-right",
  "bottom",
  "bottom-left",
  "left",
] as const;
type CropHandle = (typeof CROP_HANDLES)[number];
type DragMode = "move" | CropHandle;
type ImageBounds = Readonly<{
  left: number;
  top: number;
  width: number;
  height: number;
}>;
type DragState = Readonly<{
  pointerX: number;
  pointerY: number;
  crop: NormalizedArtworkCrop;
  mode: DragMode;
}>;
type CropBusyAction = "CROP" | "BACKGROUND" | null;
type PendingArtworkSave = Readonly<{
  file: File;
  removeBackground: boolean;
  expectedCurrentGenerationId: string | null;
}>;

export function savedPhotoMockupGenerationIdForReplacement(
  job: Pick<MockupGenerationJob, "id" | "dayUrl" | "nightUrl"> | null,
): string | null {
  // The current pointer and persisted render assets determine whether a
  // replacement would remove a saved mockup. A later FAILED status can coexist
  // with already persisted DAY/NIGHT assets, so status alone is insufficient.
  return job && (job.dayUrl || job.nightUrl) ? job.id : null;
}

export function shouldRejectBackgroundRemoval(
  removedPixelCount: number,
  rgba: Uint8ClampedArray,
): boolean {
  if (removedPixelCount <= 0) return true;
  for (let alphaOffset = 3; alphaOffset < rgba.length; alphaOffset += 4) {
    if (rgba[alphaOffset] > 0) return false;
  }
  return true;
}

export function isRetryableArtworkSaveFailure(cause: unknown): boolean {
  return (
    cause instanceof TypeError ||
    cause instanceof SyntaxError ||
    (cause instanceof Error &&
      (cause.name === "AbortError" ||
        cause.message === "PROJECT_ASSET_UPLOAD_RESPONSE_INVALID"))
  );
}

export function artworkSaveFailureMessage(cause: unknown): string {
  const message = cause instanceof Error ? cause.message : "";
  if (message === "ARTWORK_CONFLICT_REFRESH_FAILED") {
    return "The photo changed while you were editing, and its latest state could not be loaded. Refresh the page before editing again.";
  }
  if (
    cause instanceof SyntaxError ||
    message === "PROJECT_ASSET_UPLOAD_RESPONSE_INVALID"
  ) {
    return "The upload result could not be confirmed. Retry safely to check the saved artwork.";
  }
  if (
    /MOCKUP_GENERATION_CURRENT_CONFLICT|MOCKUP_ARTWORK_ASSIGNMENT_STALE/.test(
      message,
    )
  ) {
    return "The saved mockup or artwork changed while you were editing. Apply again to check the latest version.";
  }
  if (message.includes("MOCKUP_JOB_ALREADY_RUNNING")) {
    return "A mockup is being generated for this photo. Wait for it to finish, then apply again.";
  }
  return message || "The artwork could not be saved. Try again.";
}

const HANDLE_STYLES: Record<CropHandle, string> = {
  "top-left": styles.handleTopLeft,
  top: styles.handleTop,
  "top-right": styles.handleTopRight,
  right: styles.handleRight,
  "bottom-right": styles.handleBottomRight,
  bottom: styles.handleBottom,
  "bottom-left": styles.handleBottomLeft,
  left: styles.handleLeft,
};

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function cropDialogActivityState(
  busy: boolean,
  busyAction: CropBusyAction,
  hasPendingConfirmation: boolean,
  requiresRefresh = false,
) {
  const processing = busy || busyAction !== null;
  return {
    processing,
    actionsDisabled: processing || hasPendingConfirmation || requiresRefresh,
  } as const;
}

function adjustCrop(
  start: NormalizedArtworkCrop,
  mode: DragMode,
  dx: number,
  dy: number,
): NormalizedArtworkCrop {
  if (mode === "move") {
    return {
      ...start,
      x: clamp(start.x + dx, 0, 1 - start.width),
      y: clamp(start.y + dy, 0, 1 - start.height),
    };
  }

  const hasLeft = mode.includes("left");
  const hasRight = mode.includes("right");
  const hasTop = mode.includes("top");
  const hasBottom = mode.includes("bottom");
  const minimum = 0.025;
  let left = start.x;
  let right = start.x + start.width;
  let top = start.y;
  let bottom = start.y + start.height;
  if (hasLeft) left = clamp(start.x + dx, 0, right - minimum);
  if (hasRight) right = clamp(start.x + start.width + dx, left + minimum, 1);
  if (hasTop) top = clamp(start.y + dy, 0, bottom - minimum);
  if (hasBottom) bottom = clamp(start.y + start.height + dy, top + minimum, 1);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

async function artworkFile(
  source: HTMLImageElement,
  crop: NormalizedArtworkCrop,
  removeBackground: boolean,
  name: string,
  samplePoint?: Readonly<{ x: number; y: number }>,
): Promise<
  Readonly<{
    file: File;
    removedPixelCount: number;
    rgba: Uint8ClampedArray;
  }>
> {
  const bounds = artworkCropBounds(
    source.naturalWidth,
    source.naturalHeight,
    crop,
  );
  const outputCanvas = document.createElement("canvas");
  outputCanvas.width = bounds.width;
  outputCanvas.height = bounds.height;
  const outputContext = outputCanvas.getContext("2d", {
    willReadFrequently: true,
  });
  if (!outputContext) throw new Error("ARTWORK_CANVAS_UNAVAILABLE");
  outputContext.drawImage(
    source,
    bounds.left,
    bounds.top,
    bounds.width,
    bounds.height,
    0,
    0,
    bounds.width,
    bounds.height,
  );
  const cropData = outputContext.getImageData(
    0,
    0,
    bounds.width,
    bounds.height,
  );
  const cropped = {
    width: bounds.width,
    height: bounds.height,
    data: cropData.data,
  };
  const processed = removeBackground
    ? samplePoint
      ? removeSampledBackground(cropped, {
          x: Math.min(
            bounds.width - 1,
            Math.floor(samplePoint.x * bounds.width),
          ),
          y: Math.min(
            bounds.height - 1,
            Math.floor(samplePoint.y * bounds.height),
          ),
        })
      : removeEdgeConnectedBackground(cropped)
    : { image: cropped, removedPixelCount: 0 };
  if (
    outputCanvas.width !== processed.image.width ||
    outputCanvas.height !== processed.image.height
  ) {
    outputCanvas.width = processed.image.width;
    outputCanvas.height = processed.image.height;
  }
  const outputData = outputContext.createImageData(
    processed.image.width,
    processed.image.height,
  );
  outputData.data.set(processed.image.data);
  outputContext.putImageData(outputData, 0, 0);
  const blob = await new Promise<Blob>((resolve, reject) => {
    outputCanvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error("ARTWORK_IMAGE_EXPORT_FAILED"));
    }, "image/png");
  });
  return {
    file: new File([blob], `${name}-edited.png`, { type: "image/png" }),
    removedPixelCount: processed.removedPixelCount,
    rgba: processed.image.data,
  };
}

export function ArtworkReplacementConfirmation({
  onKeep,
  onReplace,
}: Readonly<{
  onKeep: () => void;
  onReplace: () => void;
}>) {
  return (
    <div
      className={styles.confirmation}
      role="alertdialog"
      aria-label="Replace saved mockup"
    >
      <p>
        This photo has a saved 3D mockup. Replacing this artwork will remove
        that preview from this photo.
      </p>
      <div className={styles.confirmationActions}>
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={onKeep}
        >
          <KeepIcon />
          Keep Current Mockup
        </button>
        <button
          type="button"
          className={styles.primaryButton}
          onClick={onReplace}
        >
          <CropIcon />
          Replace Artwork
        </button>
      </div>
    </div>
  );
}

export function ArtworkCropDialog({
  artwork,
  busy,
  error,
  trigger,
  inspectCurrentGeneration,
  onApply,
  onClose,
}: Readonly<{
  artwork: MockupAsset;
  busy: boolean;
  error: string | null;
  trigger: HTMLButtonElement | null;
  inspectCurrentGeneration: () => Promise<
    Readonly<{ generationId: string | null; inProgress: boolean }>
  >;
  onApply: (
    file: File,
    removeBackground: boolean,
    expectedCurrentGenerationId: string | null,
  ) => Promise<boolean>;
  onClose: () => void;
}>) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [imageBounds, setImageBounds] = useState<ImageBounds | null>(null);
  const [crop, setCrop] = useState(FULL_CROP);
  const [busyAction, setBusyAction] = useState<CropBusyAction>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [samplingBackground, setSamplingBackground] = useState(false);
  const [samplePoint, setSamplePoint] = useState({ x: 0.1, y: 0.1 });
  const [samplePreview, setSamplePreview] = useState<Readonly<{
    file: File;
    url: string;
  }> | null>(null);
  const [requiresRefresh, setRequiresRefresh] = useState(false);
  const [pendingSave, setPendingSave] = useState<Readonly<{
    file: File;
    removeBackground: boolean;
    generationId: string;
  }> | null>(null);
  const [retrySave, setRetrySave] = useState<PendingArtworkSave | null>(null);
  const titleId = "artwork-crop-title";
  const descriptionId = "artwork-crop-description";
  const sourceUrl = artworkCropSourceUrl(artwork.assetUrl);
  const isFullCrop =
    crop.x <= 0.0001 &&
    crop.y <= 0.0001 &&
    crop.width >= 0.9999 &&
    crop.height >= 0.9999;
  const { processing, actionsDisabled } = cropDialogActivityState(
    busy,
    busyAction,
    pendingSave !== null,
    requiresRefresh,
  );

  useEffect(() => {
    return () => {
      if (samplePreview) URL.revokeObjectURL(samplePreview.url);
    };
  }, [samplePreview]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    closeRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      window.requestAnimationFrame(() => {
        if (trigger?.isConnected) trigger.focus({ preventScroll: true });
      });
    };
  }, [trigger]);

  useEffect(() => {
    const stage = stageRef.current;
    const image = imageRef.current;
    if (!stage || !image || !dimensions.width || !dimensions.height) return;
    const updateBounds = () => {
      const stageRect = stage.getBoundingClientRect();
      const scale = Math.min(
        stageRect.width / dimensions.width,
        stageRect.height / dimensions.height,
      );
      const width = dimensions.width * scale;
      const height = dimensions.height * scale;
      setImageBounds({
        left: (stageRect.width - width) / 2,
        top: (stageRect.height - height) / 2,
        width,
        height,
      });
    };
    updateBounds();
    const observer = new ResizeObserver(updateBounds);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [dimensions]);

  function startDrag(event: ReactPointerEvent<HTMLElement>, mode: DragMode) {
    if (
      actionsDisabled ||
      samplingBackground ||
      !imageBounds ||
      !stageRef.current
    )
      return;
    setRetrySave(null);
    event.preventDefault();
    event.stopPropagation();
    const stage = stageRef.current;
    const stageRect = stage.getBoundingClientRect();
    const imageX = stageRect.left + imageBounds.left;
    const imageY = stageRect.top + imageBounds.top;
    dragRef.current = {
      mode,
      crop,
      pointerX: (event.clientX - imageX) / imageBounds.width,
      pointerY: (event.clientY - imageY) / imageBounds.height,
    };
    stage.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (!drag || !stage || !imageBounds) return;
    const rect = stage.getBoundingClientRect();
    const pointX =
      (event.clientX - rect.left - imageBounds.left) / imageBounds.width;
    const pointY =
      (event.clientY - rect.top - imageBounds.top) / imageBounds.height;
    const nextCrop = adjustCrop(
      drag.crop,
      drag.mode,
      pointX - drag.pointerX,
      pointY - drag.pointerY,
    );
    setCrop(nextCrop);
    setLocalError(null);
  }

  function keyboardAdjust(
    mode: DragMode,
    event: ReactKeyboardEvent<HTMLElement>,
  ) {
    if (actionsDisabled) return;
    if (samplingBackground && mode === "move") {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        void apply(true, samplePoint);
        return;
      }
      const step = event.shiftKey ? 0.05 : 0.01;
      if (
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
      ) {
        event.preventDefault();
        setSamplePoint((current) => ({
          x: clamp(
            current.x +
              (event.key === "ArrowLeft"
                ? -step
                : event.key === "ArrowRight"
                  ? step
                  : 0),
            0,
            0.999,
          ),
          y: clamp(
            current.y +
              (event.key === "ArrowUp"
                ? -step
                : event.key === "ArrowDown"
                  ? step
                  : 0),
            0,
            0.999,
          ),
        }));
      }
      return;
    }
    const amount = event.shiftKey ? 0.05 : 0.01;
    if (
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
    )
      return;
    event.preventDefault();
    const dx =
      event.key === "ArrowLeft"
        ? -amount
        : event.key === "ArrowRight"
          ? amount
          : 0;
    const dy =
      event.key === "ArrowUp"
        ? -amount
        : event.key === "ArrowDown"
          ? amount
          : 0;
    setRetrySave(null);
    setLocalError(null);
    setCrop((current) => adjustCrop(current, mode, dx, dy));
  }

  async function saveFile(operation: PendingArtworkSave) {
    setPendingSave(null);
    setRetrySave(null);
    setLocalError(null);
    setBusyAction(operation.removeBackground ? "BACKGROUND" : "CROP");
    try {
      const saved = await onApply(
        operation.file,
        operation.removeBackground,
        operation.expectedCurrentGenerationId,
      );
      if (saved) onClose();
      else {
        setRetrySave(null);
        setLocalError(
          "The selected photo changed before the artwork could be saved. Reopen the artwork editor and apply again.",
        );
      }
    } catch (cause) {
      if (
        cause instanceof Error &&
        cause.message === "ARTWORK_CONFLICT_REFRESH_FAILED"
      ) {
        setRequiresRefresh(true);
      }
      setRetrySave(isRetryableArtworkSaveFailure(cause) ? operation : null);
      setLocalError(artworkSaveFailureMessage(cause));
    } finally {
      setBusyAction(null);
    }
  }

  async function submitProcessedFile(file: File, removeBackground: boolean) {
    const current = await inspectCurrentGeneration();
    if (current.inProgress) {
      setLocalError(
        "A mockup is being generated for this photo. Try again when it finishes.",
      );
      return;
    }
    if (current.generationId) {
      setPendingSave({
        file,
        removeBackground,
        generationId: current.generationId,
      });
      return;
    }
    await saveFile({
      file,
      removeBackground,
      expectedCurrentGenerationId: null,
    });
  }

  async function apply(
    removeBackground: boolean,
    point?: Readonly<{ x: number; y: number }>,
  ) {
    const image = imageRef.current;
    if (!image || actionsDisabled || samplePreview) return;
    setRetrySave(null);
    setLocalError(null);
    setBusyAction(removeBackground ? "BACKGROUND" : "CROP");
    try {
      const { file, removedPixelCount, rgba } = await artworkFile(
        image,
        crop,
        removeBackground,
        `artwork-${artwork.id}`,
        point,
      );
      if (
        removeBackground &&
        shouldRejectBackgroundRemoval(removedPixelCount, rgba)
      ) {
        if (removedPixelCount === 0) {
          setSamplingBackground(true);
          setLocalError(
            point
              ? "That spot is already transparent or has no removable color. Choose an opaque background remnant."
              : null,
          );
        } else {
          setLocalError(
            "Removing that area would erase the entire artwork. Choose another background spot.",
          );
        }
        return;
      }
      if (point) {
        setSamplePreview({ file, url: URL.createObjectURL(file) });
        return;
      }
      await submitProcessedFile(file, removeBackground);
    } catch (cause) {
      setLocalError(
        cause instanceof Error
          ? cause.message
          : "ARTWORK_IMAGE_PROCESSING_FAILED",
      );
    } finally {
      setBusyAction(null);
    }
  }

  function confirmReplacement() {
    if (!pendingSave) return;
    void saveFile({
      file: pendingSave.file,
      removeBackground: pendingSave.removeBackground,
      expectedCurrentGenerationId: pendingSave.generationId,
    });
  }

  function resetCrop() {
    setRetrySave(null);
    setSamplingBackground(false);
    setSamplePreview(null);
    setCrop(FULL_CROP);
    setLocalError(null);
  }

  const cropStyle = imageBounds
    ? {
        left: imageBounds.left + crop.x * imageBounds.width,
        top: imageBounds.top + crop.y * imageBounds.height,
        width: crop.width * imageBounds.width,
        height: crop.height * imageBounds.height,
      }
    : undefined;

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      aria-busy={processing}
      data-testid="artwork-crop-dialog"
      onCancel={(event) => {
        event.preventDefault();
        if (!processing) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !processing) onClose();
      }}
    >
      <header className={styles.header}>
        <h2 id={titleId}>Edit Artwork</h2>
        <button
          ref={closeRef}
          type="button"
          className={styles.closeButton}
          aria-label="Close artwork editor"
          onClick={onClose}
          disabled={processing}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </header>
      <div className={styles.body}>
        <div
          ref={stageRef}
          className={styles.cropStage}
          data-testid="artwork-crop-stage"
          onClick={(event) => {
            if (
              !samplingBackground ||
              samplePreview ||
              actionsDisabled ||
              !imageBounds ||
              !stageRef.current
            )
              return;
            if (event.target instanceof HTMLButtonElement) return;
            const rect = stageRef.current.getBoundingClientRect();
            const imageX =
              (event.clientX - rect.left - imageBounds.left) /
              imageBounds.width;
            const imageY =
              (event.clientY - rect.top - imageBounds.top) / imageBounds.height;
            const x = (imageX - crop.x) / crop.width;
            const y = (imageY - crop.y) / crop.height;
            if (x < 0 || x >= 1 || y < 0 || y >= 1) return;
            const point = { x, y };
            setSamplePoint(point);
            void apply(true, point);
          }}
          onPointerMove={moveDrag}
          onPointerUp={() => {
            dragRef.current = null;
          }}
          onPointerCancel={() => {
            dragRef.current = null;
          }}
          onKeyDown={(event) => keyboardAdjust("move", event)}
          tabIndex={0}
          role="group"
          aria-label={
            samplingBackground
              ? "Choose background remnant; arrow keys move sample, Enter removes it"
              : "Artwork crop area; use arrow keys to move the selection"
          }
        >
          <Image
            ref={imageRef}
            className={styles.sourceImage}
            src={sourceUrl}
            alt="Artwork to crop"
            crossOrigin="anonymous"
            fill
            unoptimized
            style={samplePreview ? { display: "none" } : undefined}
            sizes="(max-width: 640px) calc(100vw - 52px), 912px"
            onLoad={(event) => {
              setDimensions({
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              });
              setCrop(FULL_CROP);
            }}
            onError={() => setLocalError("Artwork image could not be loaded.")}
          />
          {samplePreview ? (
            // The preview replaces the source visually so transparent pixels
            // reveal the checkerboard instead of the original beneath it.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className={styles.sourceImage}
              src={samplePreview.url}
              alt="Preview of background removal"
            />
          ) : null}
          {cropStyle && !samplePreview ? (
            <div
              className={styles.cropSelection}
              style={cropStyle}
              data-testid="artwork-crop-selection"
              data-sampling={samplingBackground ? "true" : "false"}
              onPointerDown={(event) => startDrag(event, "move")}
            >
              {CROP_HANDLES.map((handle) => (
                <button
                  key={handle}
                  type="button"
                  className={`${styles.cropHandle} ${HANDLE_STYLES[handle]}`}
                  aria-label={`Resize crop ${handle}`}
                  onPointerDown={(event) => startDrag(event, handle)}
                  onKeyDown={(event) => {
                    event.stopPropagation();
                    keyboardAdjust(handle, event);
                  }}
                  disabled={actionsDisabled}
                />
              ))}
            </div>
          ) : null}
          {samplingBackground && cropStyle && !samplePreview ? (
            <span
              className={styles.sampleMarker}
              aria-hidden="true"
              style={{
                left: cropStyle.left + samplePoint.x * cropStyle.width,
                top: cropStyle.top + samplePoint.y * cropStyle.height,
              }}
            />
          ) : null}
        </div>
        <p id={descriptionId} className={styles.description}>
          {samplingBackground
            ? "Click an unwanted background remnant inside the crop, or focus the image and use arrow keys then Enter. Review the result before saving."
            : "Adjust the crop area, then apply. Use “Remove Background” to make the connected edge background transparent."}
        </p>
        {localError || error ? (
          <p className={styles.error} role="alert">
            {localError ?? error}
          </p>
        ) : null}
        {retrySave ? (
          <button
            type="button"
            className={styles.retrySaveButton}
            disabled={processing}
            onClick={() => void saveFile(retrySave)}
          >
            Retry save
          </button>
        ) : null}
        {pendingSave ? (
          <ArtworkReplacementConfirmation
            onKeep={() => setPendingSave(null)}
            onReplace={confirmReplacement}
          />
        ) : null}
        {samplePreview ? (
          <div
            className={styles.confirmation}
            role="group"
            aria-label="Review background removal"
          >
            <p>
              Check that the artwork is intact and the selected background is
              transparent.
            </p>
            <div className={styles.confirmationActions}>
              <button
                type="button"
                className={styles.primaryButton}
                disabled={processing || pendingSave !== null}
                onClick={() => {
                  setBusyAction("BACKGROUND");
                  void submitProcessedFile(samplePreview.file, true)
                    .catch((cause) =>
                      setLocalError(artworkSaveFailureMessage(cause)),
                    )
                    .finally(() => setBusyAction(null));
                }}
              >
                Save removal
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={processing || pendingSave !== null}
                onClick={() => {
                  setSamplePreview(null);
                  setLocalError(null);
                }}
              >
                Choose another spot
              </button>
            </div>
          </div>
        ) : null}
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={() => void apply(false)}
            disabled={
              actionsDisabled ||
              samplePreview !== null ||
              !dimensions.width ||
              isFullCrop
            }
            aria-busy={busyAction === "CROP"}
          >
            <CropIcon />
            {busyAction === "CROP" ? "Applying…" : "Apply Crop"}
          </button>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => void apply(true)}
            disabled={
              actionsDisabled || samplePreview !== null || !dimensions.width
            }
            aria-busy={busyAction === "BACKGROUND"}
          >
            <EraseIcon />
            {busyAction === "BACKGROUND" ? "Removing…" : "Remove Background"}
          </button>
          <button
            type="button"
            className={styles.textButton}
            onClick={resetCrop}
            disabled={actionsDisabled || samplePreview !== null}
          >
            <ResetIcon /> Reset Crop
          </button>
          <button
            type="button"
            className={styles.cancelButton}
            onClick={onClose}
            disabled={processing}
          >
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  );
}

function CropIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 2v14a2 2 0 0 0 2 2h14M18 22V8a2 2 0 0 0-2-2H2" />
    </svg>
  );
}

function EraseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m3 15 9-10 9 9-7 7H8z" />
      <path d="m9 15 6 6" />
    </svg>
  );
}

function ResetIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 2.64-6.36L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

function KeepIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m5 12 4 4L19 6" />
    </svg>
  );
}
