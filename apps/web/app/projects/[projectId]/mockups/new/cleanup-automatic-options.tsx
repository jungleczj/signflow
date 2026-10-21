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
}) {
  return (
    <div
      id="mockup-cleanup-menu"
      className={styles.options}
      role="dialog"
      aria-label="Automatic Cleanup"
    >
      <p className={styles.hint}>
        The image model automatically locates the sign and repair area. No
        manual selection is needed.
      </p>
      {props.candidates.length > 1 ||
      (props.candidates.length === 1 && !props.selectedId) ? (
        <fieldset className={styles.candidates}>
          <legend>Confirm the detected target</legend>
          {props.candidates.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              disabled={props.busy}
              aria-pressed={props.selectedId === candidate.id}
              onClick={() => props.onCandidateSelect(candidate.id)}
            >
              {candidate.label}
            </button>
          ))}
        </fieldset>
      ) : null}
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
      <p className={styles.hint}>
        Notes are saved for review. The selected repair goal directs processing,
        not free-text instructions.
      </p>
      {props.feedback ? (
        <p role="status" className={styles.feedback}>
          {props.feedback}
        </p>
      ) : null}
      <div className={styles.actions}>
        <button
          type="button"
          disabled={!props.canDetect || props.busy}
          onClick={props.onDetect}
        >
          {props.canRepair ? "Auto-detect repair" : "Detect again"}
        </button>
        {props.canGenerate ? (
          <button
            type="button"
            className={styles.primary}
            disabled={props.busy}
            onClick={props.onGenerate}
          >
            {props.canRepair ? "Repair automatically" : "Clean"}
          </button>
        ) : null}
        {props.canDiscard ? (
          <button type="button" onClick={props.onDiscard}>
            {props.busy ? "Cancel" : "Discard"}
          </button>
        ) : null}
        {props.hasCandidate ? (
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
