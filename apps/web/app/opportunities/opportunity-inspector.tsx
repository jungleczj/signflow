"use client";

import * as React from "react";

import styles from "./opportunity-inspector.module.css";

export type OpportunityInspectorProps = Readonly<{
  open: boolean;
  title: string;
  kicker?: string;
  subtitle?: string;
  onClose: () => void;
  children?: React.ReactNode;
}>;

export function OpportunityInspector({
  open,
  title,
  kicker = "Opportunity details",
  subtitle,
  onClose,
  children,
}: OpportunityInspectorProps) {
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const openerRef = React.useRef<HTMLElement | null>(null);
  const titleId = React.useId();

  const restoreFocus = React.useCallback(() => {
    const opener = openerRef.current;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    openerRef.current = null;
  }, []);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!open) {
      if (dialog.open) dialog.close();
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!dialog.open) {
      openerRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      dialog.showModal();
    }
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      // Strict Mode replays effects while the node remains connected. Restore
      // only after an actual unmount, when the browser removes the modal layer.
      queueMicrotask(() => {
        if (!dialog?.isConnected) restoreFocus();
      });
    };
  }, [restoreFocus]);

  return (
    <dialog
      ref={dialogRef}
      className={styles.drawer}
      aria-labelledby={titleId}
      aria-modal="true"
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      onClose={(event) => {
        if (event.target !== event.currentTarget) return;
        if (open) onClose();
        restoreFocus();
      }}
    >
      <header className={styles.header}>
        <div>
          <span className={styles.kicker}>{kicker}</span>
          <h2 id={titleId}>{title}</h2>
          {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
        </div>
        <button
          ref={closeRef}
          type="button"
          className={styles.close}
          aria-label="Close opportunity details"
          onClick={onClose}
        >
          <span aria-hidden="true">×</span>
        </button>
      </header>
      <div className={styles.body}>{children}</div>
    </dialog>
  );
}
