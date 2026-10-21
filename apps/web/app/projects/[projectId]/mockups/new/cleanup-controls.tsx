"use client";
import Image from "next/image";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  comparisonKeyboardPosition,
  comparisonPosition,
  selectionRectangle,
  type CleanupPoint,
  type CleanupPolygon,
} from "./cleanup-ui-model";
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
  canApply: boolean;
  hasCandidate: boolean;
  unavailableReason: string | null;
  feedback: string | null;
  onGenerate: () => void;
  onApply: () => void;
  onDiscard: () => void;
  candidates: readonly { id: string; label: string }[];
  onCandidateSelect: (id: string) => void;
};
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
            <button
              type="button"
              className={styles.primary}
              onClick={props.onApply}
              disabled={!props.canApply || props.busy}
            >
              Apply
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

export function CleanupComparison({
  beforeUrl,
  afterUrl,
  position,
  onPositionChange,
}: Readonly<{
  beforeUrl: string;
  afterUrl: string;
  position: number;
  onPositionChange: (value: number) => void;
}>) {
  const frame = useRef<HTMLDivElement>(null);
  function move(event: PointerEvent<HTMLDivElement>) {
    if (
      !event.currentTarget.hasPointerCapture(event.pointerId) ||
      !frame.current
    )
      return;
    onPositionChange(
      comparisonPosition(event.clientX, frame.current.getBoundingClientRect()),
    );
  }
  return (
    <div className={styles.comparison} ref={frame}>
      <Image
        className={styles.comparisonPhoto}
        src={beforeUrl}
        alt="Before cleanup"
        fill
        unoptimized
        sizes="100vw"
      />
      <div
        className={styles.after}
        style={{ clipPath: `inset(0 0 0 ${position}%)` }}
      >
        <Image
          className={styles.comparisonPhoto}
          src={afterUrl}
          alt="Cleanup candidate"
          fill
          unoptimized
          sizes="100vw"
        />
      </div>
      <span className={styles.beforeLabel}>Before</span>
      <span className={styles.afterLabel}>Candidate</span>
      <div
        className={styles.divider}
        style={{ left: `${position}%` }}
        role="slider"
        tabIndex={0}
        aria-label="Before and after comparison"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={position}
        aria-valuetext={`${Math.round(position)}% before cleanup`}
        aria-orientation="horizontal"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          move(event);
        }}
        onPointerMove={move}
        onPointerUp={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId))
            event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onKeyDown={(event) => {
          const next = comparisonKeyboardPosition(position, event.key);
          if (next !== null) {
            event.preventDefault();
            onPositionChange(next);
          }
        }}
      >
        <span aria-hidden="true">‹ ›</span>
      </div>
    </div>
  );
}

export function CleanupToolbar({
  available,
  unavailableReason,
  writesApproved,
  busy,
  canRestore,
  candidateReady,
  menuOpen,
  onDetect,
  onRestore,
  onMenuChange,
}: Readonly<{
  available: boolean;
  unavailableReason: string;
  writesApproved: boolean;
  busy: boolean;
  canRestore: boolean;
  candidateReady: boolean;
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
          disabled={!available || !writesApproved || busy || candidateReady}
          title={
            !available
              ? unavailableReason
              : !writesApproved
                ? "Cleanup is awaiting interface acceptance."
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
      {!available ? (
        <span className={styles.srOnly} role="status">
          {unavailableReason}
        </span>
      ) : null}
    </div>
  );
}
