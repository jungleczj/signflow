"use client";
import type { CleanupGoal } from "../../../../../src/lib/projects/cleanup-session-contract";
import styles from "./cleanup-controls.module.css";

export function AutomaticCleanupOptions(props: {
  prompt: string;
  onPromptChange: (value: string) => void;
  goal: CleanupGoal;
  onGoalChange: (value: CleanupGoal) => void;
  busy: boolean;
  hasCandidate: boolean;
  canRepair: boolean;
  canDetect: boolean;
  canGenerate: boolean;
  canApply: boolean;
  canDiscard: boolean;
  onDetect: () => void;
  onGenerate: () => void;
  onApply: () => void;
  onDiscard: () => void;
  candidates: readonly { id: string; label: string }[];
  selectedId: string | null;
  onCandidateSelect: (id: string) => void;
  feedback: string | null;
  previewOnly?: boolean;
  reuseDetectedArea?: boolean;
  visualReviewRequired?: boolean;
  visualReviewConfirmed?: boolean;
  onVisualReview?: (confirmed: boolean) => void;
}) {
  return (
    <div
      id="mockup-cleanup-menu"
      className={styles.options}
      role="dialog"
      aria-label="Automatic Cleanup"
    >
      {props.canRepair ? (
        <label>
          Automatic repair goal
          <select
            aria-label="Automatic repair goal"
            disabled={props.busy}
            value={props.goal}
            onChange={(event) =>
              props.onGoalChange(event.target.value as CleanupGoal)
            }
          >
            <option value="REMOVE_RESIDUAL">Remove remaining sign parts</option>
            <option value="REPAIR_TEXTURE">Repair the wall texture</option>
            <option value="REPAIR_SEAM">Repair the edge seam</option>
          </select>
        </label>
      ) : null}
      {!props.previewOnly ? (
        <>
          <label htmlFor="automatic-cleanup-note">Correction note</label>
          <textarea
            id="automatic-cleanup-note"
            rows={3}
            maxLength={500}
            value={props.prompt}
            onChange={(event) =>
              props.onPromptChange(event.target.value.slice(0, 500))
            }
          />
        </>
      ) : null}
      {props.feedback ? (
        <p role="status" className={styles.feedback}>
          {props.feedback}
        </p>
      ) : null}
      {props.previewOnly && props.visualReviewRequired ? (
        <div className={styles.visualReview}>
          <p className={styles.hint}>
            Automatic fill checks did not pass. Inspect the before/after image,
            then confirm visual review to use this temporary preview.
          </p>
          <button
            type="button"
            aria-pressed={props.visualReviewConfirmed === true}
            disabled={props.busy}
            onClick={() =>
              props.onVisualReview?.(props.visualReviewConfirmed !== true)
            }
          >
            {props.visualReviewConfirmed
              ? "Visual review confirmed"
              : "Confirm visual review"}
          </button>
        </div>
      ) : null}
      <div className={styles.actions}>
        {props.previewOnly && !props.hasCandidate ? (
          <button
            type="button"
            disabled={!props.canDetect || props.busy}
            onClick={props.onDetect}
          >
            {props.previewOnly
              ? props.reuseDetectedArea
                ? "Detect again"
                : "Run detection"
              : props.canRepair
                ? "Auto-detect repair"
                : "Detect again"}
          </button>
        ) : null}
        {props.canGenerate || !props.previewOnly ? (
          <button
            type="button"
            className={styles.primary}
            disabled={!props.canGenerate || props.busy}
            title={
              !props.canGenerate && !props.previewOnly
                ? "Cleanup is unavailable. Refresh status and try again."
                : undefined
            }
            onClick={props.onGenerate}
          >
            {props.previewOnly && props.reuseDetectedArea && !props.hasCandidate
              ? "Clean with previous detection"
              : props.canRepair
                ? "Repair automatically"
                : "Clean"}
          </button>
        ) : null}
        {props.canDiscard ? (
          <button type="button" onClick={props.onDiscard}>
            {props.previewOnly
              ? "Discard preview"
              : props.busy
                ? "Cancel"
                : "Discard"}
          </button>
        ) : null}
        {props.previewOnly && props.hasCandidate ? (
          <button
            type="button"
            className={styles.primary}
            disabled={!props.canApply || props.busy}
            onClick={props.onApply}
          >
            Apply
          </button>
        ) : null}
      </div>
    </div>
  );
}
