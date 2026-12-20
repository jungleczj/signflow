"use client";

import { useState } from "react";
import { SignatureCapture } from "../../../../src/lib/signatures/signature-capture";
import { signatureMessage } from "../../../../src/lib/signatures/signature-model";
import styles from "./signature-dialog.module.css";

export function SignatureDialog({
  open,
  projectName,
  busy,
  error,
  onClose,
  onSubmit,
}: Readonly<{
  open: boolean;
  projectName: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: { signerName: string; signatureDataUrl: string }) => void;
}>) {
  const [signerName, setSignerName] = useState("Signflow authorization");
  const [signature, setSignature] = useState<string | null>(null);

  if (!open) return null;

  return (
    <div className={styles.overlay} role="presentation" data-signature-overlay>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="seller-signature-title"
      >
        <header className={styles.header}>
          <div>
            <h2 id="seller-signature-title">Signflow signature</h2>
            <p>Sign the frozen proposal for {projectName}.</p>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label="Close signature dialog"
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <form
          className={styles.body}
          onSubmit={(event) => {
            event.preventDefault();
            if (!signature || !signerName.trim()) return;
            onSubmit({
              signerName: signerName.trim(),
              signatureDataUrl: signature,
            });
          }}
        >
          <label className={styles.field}>
            <span>Signer name</span>
            <input
              value={signerName}
              onChange={(event) => setSignerName(event.target.value)}
              required
            />
          </label>
          <SignatureCapture
            value={signature}
            onChange={(dataUrl) => setSignature(dataUrl)}
            mode="both"
          />
          {error ? (
            <p className={styles.error} role="alert">
              {signatureMessage(error)}
            </p>
          ) : null}
          <div className={styles.actions}>
            <button
              className="button secondary"
              type="button"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              className="button primary"
              type="submit"
              disabled={busy || !signature || !signerName.trim()}
            >
              {busy ? "Signing…" : "Submit signature"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
