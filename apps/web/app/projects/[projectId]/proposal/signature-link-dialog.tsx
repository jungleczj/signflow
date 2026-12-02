"use client";

import styles from "./signature-link-dialog.module.css";

export function SignatureLinkDialog({
  open,
  link,
  copied,
  onCopy,
  onClose,
}: Readonly<{
  open: boolean;
  link: string | null;
  copied: boolean;
  onCopy: () => void;
  onClose: () => void;
}>) {
  if (!open || !link) return null;

  return (
    <div className={styles.overlay} role="presentation" onClick={onClose}>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="signature-link-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className={styles.header}>
          <div>
            <h2 id="signature-link-title">Send Signature Link</h2>
            <p>Share this link with your client to collect their signature.</p>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label="Close signature link dialog"
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <div className={styles.body}>
          <label className={styles.field}>
            <span>Signature link</span>
            <input
              readOnly
              value={link}
              onFocus={(event) => event.currentTarget.select()}
            />
          </label>
          <p className={styles.hint}>
            The link expires in 72 hours. You can copy it or open it here to
            preview the client signing page.
          </p>
          <div className={styles.actions}>
            <button
              className="button secondary"
              type="button"
              onClick={onClose}
            >
              Close
            </button>
            <button
              className="button secondary"
              type="button"
              onClick={() => window.open(link, "_blank", "noopener,noreferrer")}
            >
              Open link
            </button>
            <button className="button primary" type="button" onClick={onCopy}>
              {copied ? "Copied" : "Copy link"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
