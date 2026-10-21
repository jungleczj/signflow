"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";

import type { MockupAsset } from "../../../src/lib/projects/mockup-read-model";
import { SignPinIcon, type SignAppearance } from "../sign-map-editor";
import styles from "./survey-photo-dialog.module.css";

export type FacadeDirection = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";
export type PhotoPoint = Readonly<{ x: number; y: number }>;
export type SquareUpTransform = Readonly<{
  straightenDegrees: number;
  vertical: number;
  horizontal: number;
  crop: Readonly<{ left: number; top: number; right: number; bottom: number }>;
}>;
export type SurveyPhotoMeasurement = Readonly<{
  id: string;
  photoVersionId: string;
  start: PhotoPoint;
  end: PhotoPoint;
  dimension: "WIDTH" | "HEIGHT";
  length: number;
  unit: "IN" | "CM";
  notes: string;
  core: boolean;
}>;
export type SurveyPhotoMeasurementInput = Omit<SurveyPhotoMeasurement, "id"> &
  Readonly<{ replacesMeasurementId?: string }>;
export type SurveyPhotoDetail = Readonly<{
  assignedSignId: string;
  direction: FacadeDirection | null;
  notes: string;
  originalAssetUrl: string;
  measurements: readonly SurveyPhotoMeasurement[];
}>;
export type ProcessPhotoInput = Readonly<{
  operation: "SQUARE_UP" | "ENHANCE";
  transform?: SquareUpTransform;
}>;

type Props = Readonly<{
  photo: MockupAsset;
  photoNumber: number;
  sign: SignAppearance;
  signs: readonly SignAppearance[];
  calibrated: boolean;
  detail: SurveyPhotoDetail;
  onClose: () => void;
  onAssignSign: (signId: string) => Promise<void>;
  onSaveDirection: (direction: FacadeDirection | null) => Promise<void>;
  onSaveNotes: (notes: string) => Promise<void>;
  onOpenEditor: (mode: "square" | "measure" | "enhance") => void;
  onRemovePhoto: () => Promise<void>;
}>;

const DIRECTIONS: readonly FacadeDirection[] = [
  "N",
  "NE",
  "E",
  "SE",
  "S",
  "SW",
  "W",
  "NW",
];

function ActionIcon({
  name,
}: Readonly<{ name: "measure" | "square" | "enhance" | "remove" }>) {
  const shape = {
    measure: <path d="m4 20 4-1 11-11a2 2 0 0 0-3-3L5 16l-1 4ZM14 6l4 4" />,
    square: (
      <path d="M4 4v11a5 5 0 0 0 5 5h11M20 20V9a5 5 0 0 0-5-5H4M2 8h6M16 22v-6" />
    ),
    enhance: (
      <>
        <path d="m12 2 1.7 5.3L19 9l-5.3 1.7L12 16l-1.7-5.3L5 9l5.3-1.7L12 2ZM19 16l.8 2.2L22 19l-2.2.8L19 16Z" />
      </>
    ),
    remove: (
      <>
        <path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6" />
      </>
    ),
  }[name];
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {shape}
    </svg>
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "The change could not be saved. Please try again.";
}

type PhotoRect = Readonly<{
  left: number;
  top: number;
  width: number;
  height: number;
}>;

function fittedPhotoRect(
  frameWidth: number,
  frameHeight: number,
  photoWidth: number,
  photoHeight: number,
  fit: "contain" | "cover",
): PhotoRect {
  if (
    frameWidth <= 0 ||
    frameHeight <= 0 ||
    photoWidth <= 0 ||
    photoHeight <= 0
  ) {
    return { left: 0, top: 0, width: 0, height: 0 };
  }
  const scale =
    fit === "contain"
      ? Math.min(frameWidth / photoWidth, frameHeight / photoHeight)
      : Math.max(frameWidth / photoWidth, frameHeight / photoHeight);
  const width = photoWidth * scale;
  const height = photoHeight * scale;
  return {
    left: (frameWidth - width) / 2,
    top: (frameHeight - height) / 2,
    width,
    height,
  };
}

function measurementLabel(
  measurement: SurveyPhotoMeasurement,
  includeDimension = false,
): string {
  const size = `${measurement.length} ${measurement.unit === "CM" ? "cm" : "in"}`;
  return includeDimension
    ? `${measurement.dimension === "WIDTH" ? "Width" : "Height"} · ${size}`
    : size;
}

export function hasCoreMeasurement(
  measurements: readonly SurveyPhotoMeasurement[],
): boolean {
  return measurements.some(
    (measurement) =>
      (measurement.dimension === "WIDTH" ||
        measurement.dimension === "HEIGHT") &&
      measurement.core &&
      Number.isFinite(measurement.length) &&
      measurement.length > 0,
  );
}

export function SurveyPhotoWithMeasurements({
  photo,
  alt,
  measurements,
  variant,
}: Readonly<{
  photo: MockupAsset;
  alt: string;
  measurements?: readonly SurveyPhotoMeasurement[];
  variant: "detail" | "thumbnail";
}>) {
  const frame = useRef<HTMLSpanElement>(null);
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 });
  const [photoSize, setPhotoSize] = useState({
    width: photo.widthPixels ?? 0,
    height: photo.heightPixels ?? 0,
  });

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const update = () =>
      setFrameSize({
        width: element.clientWidth,
        height: element.clientHeight,
      });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    update();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setPhotoSize({
      width: photo.widthPixels ?? 0,
      height: photo.heightPixels ?? 0,
    });
  }, [photo.id, photo.widthPixels, photo.heightPixels]);

  const fit = variant === "detail" ? "contain" : "cover";
  const rect = fittedPhotoRect(
    frameSize.width,
    frameSize.height,
    photoSize.width,
    photoSize.height,
    fit,
  );
  const activeMeasurements = (measurements ?? []).filter(
    (measurement) => measurement.photoVersionId === photo.id,
  );
  const thumbnailReady = hasCoreMeasurement(activeMeasurements);
  // Every saved line remains visible. A thumbnail prompts only when its
  // current photo lacks a valid core Width or Height measurement.
  const displayedMeasurements = activeMeasurements;
  const countLabel = `${displayedMeasurements.length} saved measurement${displayedMeasurements.length === 1 ? "" : "s"}`;

  return (
    <span
      ref={frame}
      className={`${styles.measurementPhoto} ${variant === "detail" ? styles.detailPhoto : styles.thumbnailPhoto}`}
    >
      <Image
        unoptimized
        fill
        sizes={
          variant === "detail" ? "(max-width: 900px) 100vw, 65vw" : "160px"
        }
        src={photo.assetUrl}
        alt={alt}
        className={styles.measurementPhotoImage}
        onLoad={(event) =>
          setPhotoSize({
            width: event.currentTarget.naturalWidth,
            height: event.currentTarget.naturalHeight,
          })
        }
      />
      {displayedMeasurements.length > 0 && rect.width > 0 && rect.height > 0 ? (
        <>
          <svg
            className={styles.savedMeasurementOverlay}
            data-testid="survey-saved-measurement-overlay"
            role="img"
            aria-label={countLabel}
            style={{
              left: rect.left,
              top: rect.top,
              width: rect.width,
              height: rect.height,
            }}
          >
            {displayedMeasurements.map((measurement) => (
              <g key={measurement.id}>
                <line
                  data-testid="survey-saved-measurement-line"
                  x1={`${measurement.start.x * 100}%`}
                  y1={`${measurement.start.y * 100}%`}
                  x2={`${measurement.end.x * 100}%`}
                  y2={`${measurement.end.y * 100}%`}
                  vectorEffect="non-scaling-stroke"
                />
                <circle
                  cx={`${measurement.start.x * 100}%`}
                  cy={`${measurement.start.y * 100}%`}
                  r="4"
                  vectorEffect="non-scaling-stroke"
                />
                <circle
                  cx={`${measurement.end.x * 100}%`}
                  cy={`${measurement.end.y * 100}%`}
                  r="4"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            ))}
          </svg>
          {displayedMeasurements.map((measurement, index) => {
            const middleX = (measurement.start.x + measurement.end.x) / 2;
            const middleY = (measurement.start.y + measurement.end.y) / 2;
            return (
              <span
                key={`${measurement.id}-label`}
                className={styles.savedMeasurementLabel}
                style={{
                  left: Math.max(
                    8,
                    Math.min(
                      frameSize.width - 8,
                      rect.left + middleX * rect.width,
                    ),
                  ),
                  top: Math.max(
                    24,
                    Math.min(
                      frameSize.height - 8,
                      rect.top + middleY * rect.height,
                    ),
                  ),
                  translate: `-50% ${index % 2 === 0 ? "-140%" : "40%"}`,
                }}
              >
                {measurementLabel(measurement, variant === "thumbnail")}
              </span>
            );
          })}
        </>
      ) : null}
      {variant === "thumbnail" &&
      measurements !== undefined &&
      !thumbnailReady ? (
        <span
          className={styles.addMeasurementPrompt}
          data-testid="survey-add-measurement-prompt"
        >
          Add measurement
        </span>
      ) : null}
    </span>
  );
}

export function SurveyPhotoDialog({
  photo,
  photoNumber,
  sign,
  signs,
  calibrated,
  detail,
  onClose,
  onAssignSign,
  onSaveDirection,
  onSaveNotes,
  onOpenEditor,
  onRemovePhoto,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [notesDraft, setNotesDraft] = useState(detail.notes);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    closeButton.current?.focus();
    return () => {
      if (element.open) element.close();
    };
  }, []);

  useEffect(() => {
    setNotesDraft(detail.notes);
  }, [detail.notes, photo.id]);
  useEffect(() => {
    setError(null);
  }, [photo.id]);

  async function run(action: () => Promise<void>, after?: () => void) {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await action();
      after?.();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  function close() {
    if (busy) return;
    if (confirmRemove) {
      setConfirmRemove(false);
      return;
    }
    onClose();
  }

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <>
        <header className={styles.header}>
          <div>
            <h2 id={titleId}>Survey photo {photoNumber}</h2>
            <p id={descriptionId}>
              Review assignments, measurements, enhancement, direction, and
              notes.
            </p>
          </div>
          <button
            ref={closeButton}
            type="button"
            className={styles.close}
            onClick={close}
            aria-label="Close survey photo"
          >
            ×
          </button>
        </header>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <div className={styles.body}>
          <div className={styles.preview}>
            <SurveyPhotoWithMeasurements
              photo={photo}
              alt={`${sign.name} survey photo ${photoNumber}`}
              measurements={detail.measurements}
              variant="detail"
            />
          </div>
          <aside className={styles.inspector} aria-label="Photo details">
            <h3>Photo {photoNumber}</h3>
            <span className={styles.referenceBadge}>
              {calibrated ? "Field calibrated" : "Reference only"}
            </span>
            <section className={styles.assignment} aria-label="Assigned signs">
              <h4>Assigned signs</h4>
              <div
                className={styles.signChoices}
                role="radiogroup"
                aria-label="Assigned sign"
              >
                {signs.map((candidate) => (
                  <label key={candidate.id} className={styles.signChoice}>
                    <input
                      type="radio"
                      name={`${titleId}-assigned-sign`}
                      checked={candidate.id === detail.assignedSignId}
                      disabled={busy}
                      onChange={() => run(() => onAssignSign(candidate.id))}
                    />
                    <SignPinIcon
                      color={candidate.color}
                      shape={candidate.shape}
                      border={candidate.border}
                      label={candidate.pinLabel}
                    />
                    <span>{candidate.name}</span>
                  </label>
                ))}
              </div>
            </section>
            <div className={styles.actions}>
              <button
                type="button"
                disabled={busy}
                onClick={() => onOpenEditor("measure")}
              >
                <ActionIcon name="measure" />
                Add Measurement
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onOpenEditor("square")}
              >
                <ActionIcon name="square" />
                Square Up
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onOpenEditor("enhance")}
              >
                <ActionIcon name="enhance" />
                Enhance Photo
              </button>
            </div>
            {detail.measurements.some(
              (measurement) => measurement.photoVersionId === photo.id,
            ) ? (
              <section
                className={styles.savedMeasurements}
                aria-label="Saved measurements"
              >
                <h4>Measurements</h4>
                {detail.measurements
                  .filter(
                    (measurement) => measurement.photoVersionId === photo.id,
                  )
                  .map((measurement) => (
                    <button
                      key={measurement.id}
                      type="button"
                      disabled={busy}
                      onClick={() => onOpenEditor("measure")}
                    >
                      {measurement.dimension === "WIDTH" ? "Width" : "Height"} ·{" "}
                      {measurement.length}{" "}
                      {measurement.unit === "CM" ? "cm" : "in"}
                    </button>
                  ))}
              </section>
            ) : null}
            <section
              className={styles.directions}
              aria-label="Facade direction"
            >
              <h4>Facade direction</h4>
              <div className={styles.directionChoices}>
                {DIRECTIONS.map((direction) => (
                  <button
                    key={direction}
                    type="button"
                    disabled={busy}
                    aria-pressed={detail.direction === direction}
                    onClick={() =>
                      run(() =>
                        onSaveDirection(
                          detail.direction === direction ? null : direction,
                        ),
                      )
                    }
                  >
                    {direction}
                  </button>
                ))}
              </div>
            </section>
            <section className={styles.notes} aria-label="Photo notes">
              <label htmlFor={`${titleId}-notes`}>Notes</label>
              <textarea
                id={`${titleId}-notes`}
                value={notesDraft}
                rows={3}
                maxLength={2000}
                disabled={busy}
                onChange={(event) => setNotesDraft(event.target.value)}
                onBlur={() => {
                  if (notesDraft !== detail.notes)
                    run(() => onSaveNotes(notesDraft));
                }}
              />
              {notesDraft !== detail.notes ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(() => onSaveNotes(notesDraft))}
                >
                  Save notes
                </button>
              ) : null}
            </section>
            {confirmRemove ? (
              <div
                className={styles.removeConfirm}
                role="group"
                aria-label="Confirm photo removal"
              >
                <p>
                  Remove this photo from the active survey? Its history remains
                  available.
                </p>
                <div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmRemove(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(onRemovePhoto, onClose)}
                  >
                    Remove photo
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                className={styles.remove}
                onClick={() => setConfirmRemove(true)}
              >
                <ActionIcon name="remove" />
                Remove photo
              </button>
            )}
          </aside>
        </div>
      </>
    </dialog>
  );
}
