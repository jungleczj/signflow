"use client";

import { useEffect, useId, useRef } from "react";
import { checkProgress, type ChecklistSnapshot } from "@signflow/workflow-core";
import { surveyStatusProgress } from "./survey-status-model";
import styles from "./survey-status-dialog.module.css";

export type SurveyStatusDialogProps = Readonly<{
  open: boolean;
  snapshot: ChecklistSnapshot | null;
  loading: boolean;
  error: string | null;
  pendingKeys: readonly string[];
  savingKeys: readonly string[];
  evidence: Readonly<{
    ready: number;
    total: number;
    firstMissingLabel: string | null;
  }>;
  onChange: (key: string, checked: boolean) => void;
  onRetry: () => void;
  onClose: () => void;
  onReview: () => void;
}>;

export function SurveyStatusDialog({
  open,
  snapshot,
  loading,
  error,
  pendingKeys,
  savingKeys,
  evidence,
  onChange,
  onRetry,
  onClose,
  onReview,
}: SurveyStatusDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  const items = snapshot?.items ?? [];
  const { completed } = checkProgress(items);
  const next = items.find((item) => !item.checked);
  const overall = surveyStatusProgress(items, evidence);
  const subtitle = loading
    ? "Loading PM checklist…"
    : !snapshot
      ? "PM checklist is unavailable."
      : next
        ? `PM checklist needs ${next.label}.`
        : "PM checklist complete.";

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const controls = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            "button:not(:disabled), input:not(:disabled), [tabindex='0']",
          ),
        );
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className={styles.header}>
        <div>
          <h2 id={titleId}>Site survey status</h2>
          <p id={descriptionId}>{subtitle}</p>
        </div>
        <button
          type="button"
          className={styles.close}
          aria-label="Close site survey status"
          onClick={onClose}
        >
          ×
        </button>
      </header>
      <div className={styles.overall}>
        {snapshot && (
          <progress
            aria-label="Checklist and sign evidence progress"
            max={Math.max(1, overall.total)}
            value={overall.completed}
          />
        )}
      </div>
      <div className={styles.body} aria-busy={loading}>
        {error && (
          <div role="alert" className={styles.error}>
            <p>{error}</p>
            <button
              type="button"
              className="button secondary"
              onClick={onRetry}
              disabled={loading}
            >
              Retry
            </button>
          </div>
        )}
        {loading && <p role="status">Loading PM checklist…</p>}
        {!loading && !snapshot && !error && (
          <p role="status">
            Checklist unavailable.{" "}
            <button
              type="button"
              className="button secondary"
              onClick={onRetry}
            >
              Retry
            </button>
          </p>
        )}
        {snapshot && (
          <section className={styles.group} aria-label="PM checklist">
            <div className={styles.groupHeading}>
              <div>
                <h3>PM checklist</h3>
                <span className={styles.badge}>
                  {completed}/{items.length} complete
                </span>
              </div>
              <span className={styles.remaining}>
                {items.length - completed} left
              </span>
            </div>
            <p className={styles.next}>
              {next ? `Next: ${next.label} · Check` : "All checks complete"}
            </p>
            <progress
              aria-label="PM checklist progress"
              max={Math.max(1, items.length)}
              value={completed}
            />
            {!snapshot.canEdit && <p className={styles.next}>View only</p>}
            <ul className={styles.items}>
              {items.map((item) => {
                const pending = pendingKeys.includes(item.key);
                const saving = savingKeys.includes(item.key);
                return (
                  <li
                    key={item.key}
                    className={item.checked ? styles.checked : undefined}
                  >
                    <label className={styles.item}>
                      <input
                        type="checkbox"
                        aria-label={item.label}
                        checked={item.checked}
                        disabled={pending || loading || !snapshot.canEdit}
                        onChange={(event) =>
                          onChange(item.key, event.target.checked)
                        }
                      />
                      <span className={styles.itemContent}>
                        <span className={styles.itemTitle}>
                          <span className={styles.label}>{item.label}</span>
                          <span className={styles.checkBadge}>Check</span>
                        </span>
                        {saving ? (
                          <span role="status">Saving…</span>
                        ) : pending ? (
                          <span role="status">Not saved · Retry required</span>
                        ) : item.checked ? (
                          <span className={styles.saved}>Checked</span>
                        ) : null}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <section className={styles.group} aria-label="Sign evidence">
          <div className={styles.groupHeading}>
            <div>
              <h3>Sign evidence</h3>
              <span className={styles.badge}>
                {evidence.ready}/{evidence.total} ready
              </span>
            </div>
            <button
              type="button"
              className="button secondary"
              onClick={onReview}
            >
              Review
            </button>
          </div>
          <p className={styles.next}>
            {evidence.firstMissingLabel
              ? `${evidence.firstMissingLabel} needs a Core Measurement.`
              : evidence.total === 0
                ? "No project signs."
                : "All signs have measurement evidence."}
          </p>
          <dl className={styles.stats}>
            <div>
              <dt>Ready</dt>
              <dd>{evidence.ready}</dd>
            </div>
            <div>
              <dt>Missing</dt>
              <dd>{Math.max(0, evidence.total - evidence.ready)}</dd>
            </div>
            <div>
              <dt>Exceptions</dt>
              <dd>—</dd>
              <span>Not available</span>
            </div>
          </dl>
        </section>
      </div>
    </dialog>
  );
}
