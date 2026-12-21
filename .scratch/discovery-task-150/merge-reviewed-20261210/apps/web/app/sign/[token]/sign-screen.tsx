"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import {
  signatureDownloadName,
  signatureMessage,
  signatureStatusPresentation,
  signatureSubmitIssue,
} from "../../../src/lib/signatures/signature-model";
import type {
  SignatureCeremony,
  SignatureParty,
  SignatureStatusTone,
} from "../../../src/lib/signatures/signature-model";
import { SignatureCapture } from "../../../src/lib/signatures/signature-capture";
import { subscribeSignatureDocumentUpdate } from "../../../src/lib/signatures/signature-document-events";
import { stampClientSignatureIntoProposalPdf } from "../../../src/lib/signatures/proposal-signature-stamp";
import { fetchSignatureFontBytes } from "../../../src/lib/signatures/signature-font-browser";
import styles from "./sign-screen.module.css";

const TONE_CLASS: Record<SignatureStatusTone, string> = {
  neutral: styles.toneNeutral,
  success: styles.toneSuccess,
  warning: styles.toneWarning,
  danger: styles.toneDanger,
};

type LoadState = "loading" | "ready" | "error";

export function SignScreen({ token }: { token: string }) {
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [ceremony, setCeremony] = useState<SignatureCeremony | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [signerName, setSignerName] = useState("");
  const [consent, setConsent] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [showSigned, setShowSigned] = useState(false);
  const [documentState, setDocumentState] = useState<LoadState>("loading");
  const [documentError, setDocumentError] = useState<string | null>(null);
  const [documentRetry, setDocumentRetry] = useState(0);
  const [documentVersion, setDocumentVersion] = useState(0);
  const [originalDocumentBytes, setOriginalDocumentBytes] =
    useState<ArrayBuffer | null>(null);
  const [documentPreviewUrl, setDocumentPreviewUrl] = useState<string | null>(
    null,
  );
  const [signaturePreviewUrl, setSignaturePreviewUrl] = useState<string | null>(
    null,
  );
  const [signaturePreviewPage, setSignaturePreviewPage] = useState<
    number | null
  >(null);
  const [previewStamping, setPreviewStamping] = useState(false);
  const idempotencyKey = useRef(createIdempotencyKey());

  useEffect(() => {
    const controller = new AbortController();
    setLoadState("loading");
    fetch(`/api/signatures/${encodeURIComponent(token)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload = (await response.json().catch(() => null)) as
          | (Partial<SignatureCeremony> & { code?: string })
          | null;
        if (!response.ok) {
          throw new Error(payload?.code ?? "SIGNATURE_LOAD_FAILED");
        }
        if (!payload?.snapshot || !payload.status) {
          throw new Error("SIGNATURE_LOAD_FAILED");
        }
        return payload as SignatureCeremony;
      })
      .then((payload) => {
        setCeremony(payload);
        if (payload.status === "COMPLETED") {
          setCompleted(true);
          setShowSigned(true);
        }
        setLoadState("ready");
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError")
          return;
        setLoadError(
          signatureMessage(
            error instanceof Error ? error.message : "SIGNATURE_LOAD_FAILED",
          ),
        );
        setLoadState("error");
      });
    return () => controller.abort();
  }, [token]);

  const presentation = ceremony
    ? signatureStatusPresentation(ceremony.status)
    : null;
  const projectName = ceremony?.snapshot.projectName ?? "Proposal";
  const documentBaseUrl = `/api/signatures/${encodeURIComponent(token)}/document`;
  const documentFetchUrl = showSigned
    ? documentBaseUrl
    : `${documentBaseUrl}?original=1`;
  const versionedDocumentUrl = withQuery(
    documentFetchUrl,
    "v",
    String(documentVersion),
  );
  const downloadUrl =
    signaturePreviewUrl && !completed && !showSigned
      ? signaturePreviewUrl
      : withQuery(versionedDocumentUrl, "download", "1");
  const viewerHash = `#${
    signaturePreviewPage ? `page=${signaturePreviewPage}&` : ""
  }toolbar=0&navpanes=0&scrollbar=0`;
  const previewFrameUrl = signaturePreviewUrl
    ? `${signaturePreviewUrl}${viewerHash}`
    : documentPreviewUrl
      ? `${documentPreviewUrl}${viewerHash}`
      : `${versionedDocumentUrl}${viewerHash}`;
  const downloadName = signatureDownloadName(projectName, showSigned);

  useEffect(() => {
    if (!ceremony) return;
    const controller = new AbortController();
    let stopped = false;
    let objectUrl: string | null = null;
    setDocumentState("loading");
    setDocumentError(null);

    fetch(documentFetchUrl, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const contentType = response.headers.get("content-type") ?? "";
        if (!response.ok || !contentType.includes("application/pdf")) {
          const payload = (await response.json().catch(() => null)) as {
            code?: string;
          } | null;
          throw new Error(payload?.code ?? "SIGNATURE_DOCUMENT_UNAVAILABLE");
        }
        return response.arrayBuffer();
      })
      .then((bytes) => {
        if (stopped) return;
        // Reuse these bytes for the iframe instead of letting it hit the
        // document endpoint a second time (each hit re-stamps and re-uploads
        // the PDF on the server). One fetch serves both preview and stamping.
        objectUrl = URL.createObjectURL(
          new Blob([bytes], { type: "application/pdf" }),
        );
        setDocumentPreviewUrl(objectUrl);
        if (!showSigned) setOriginalDocumentBytes(bytes);
      })
      .then(() => {
        if (!stopped) setDocumentState("ready");
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError")
          return;
        setDocumentError(
          documentErrorMessage(
            error instanceof Error
              ? error.message
              : "SIGNATURE_DOCUMENT_UNAVAILABLE",
          ),
        );
        setDocumentState("error");
      });

    return () => {
      stopped = true;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [ceremony, documentRetry, documentFetchUrl, showSigned]);

  useEffect(() => {
    if (
      completed ||
      showSigned ||
      documentState !== "ready" ||
      !originalDocumentBytes ||
      !signature
    ) {
      setSignaturePreviewUrl(null);
      setSignaturePreviewPage(null);
      setPreviewStamping(false);
      return;
    }

    let stopped = false;
    let objectUrl: string | null = null;
    setPreviewStamping(true);
    fetchSignatureFontBytes()
      .then((fontBytes) =>
        stampClientSignatureIntoProposalPdf(
          originalDocumentBytes,
          signature,
          undefined,
          fontBytes ?? undefined,
        ),
      )
      .then(({ bytes, pageNumber }) => {
        if (stopped) return;
        objectUrl = URL.createObjectURL(
          new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
        );
        setSignaturePreviewUrl(objectUrl);
        setSignaturePreviewPage(pageNumber);
      })
      .catch(() => {
        if (!stopped) {
          setSignaturePreviewUrl(null);
          setSignaturePreviewPage(null);
        }
      })
      .finally(() => {
        if (!stopped) setPreviewStamping(false);
      });

    return () => {
      stopped = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [
    completed,
    documentState,
    originalDocumentBytes,
    showSigned,
    signature,
  ]);

  useEffect(() => {
    if (!ceremony?.ceremonyId) return;
    return subscribeSignatureDocumentUpdate(ceremony.ceremonyId, () => {
      setDocumentVersion((value) => value + 1);
      setDocumentRetry((value) => value + 1);
    });
  }, [ceremony?.ceremonyId]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!ceremony || submitting) return;
    const issue = signatureSubmitIssue(signerName, consent, signature);
    if (issue) {
      setSubmitError(signatureMessage(issue));
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const file = signatureFile ?? (await dataUrlToFile(signature as string));
      const body = new FormData();
      body.set("signerName", signerName.trim());
      body.set("consent", "true");
      body.set("signature", file, file.name || "signature.png");
      const response = await fetch(
        `/api/signatures/${encodeURIComponent(token)}/client`,
        {
          body,
          headers: { "idempotency-key": idempotencyKey.current },
          method: "POST",
        },
      );
      const payload = (await response.json().catch(() => null)) as {
        code?: string;
        status?: string;
        hasSignedPdf?: boolean;
      } | null;
      if (!response.ok) {
        throw new Error(payload?.code ?? "SIGNATURE_SUBMIT_FAILED");
      }
      const name = signerName.trim();
      setCeremony({
        ...ceremony,
        hasSignedPdf: true,
        parties: withClientSignature(ceremony.parties, name),
        status: "COMPLETED",
      });
      setCompleted(true);
      setShowSigned(true);
      setDocumentVersion((value) => value + 1);
    } catch (error) {
      setSubmitError(
        signatureMessage(
          error instanceof Error ? error.message : "SIGNATURE_SUBMIT_FAILED",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.page} data-sign-surface="public">
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <div className={styles.brand}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt=""
              aria-hidden="true"
              className={styles.brandMark}
              height={32}
              src="/brand/signflow-mark.svg"
              width={32}
            />
            <span>signflow</span>
          </div>
          <span className={styles.secureBadge}>Secure signing</span>
        </div>
      </header>

      <main className={styles.main}>
        {loadState === "loading" ? (
          <div className={styles.centerState} role="status">
            Loading signing request…
          </div>
        ) : loadState === "error" ? (
          <section
            aria-labelledby="sign-error-title"
            className={styles.stateCard}
          >
            <span className={styles.eyebrow}>Proposal signature</span>
            <h1 id="sign-error-title">Signing unavailable</h1>
            <p>{loadError}</p>
          </section>
        ) : ceremony && presentation ? (
          <>
            <div className={styles.intro}>
              <span className={styles.eyebrow}>Proposal signature</span>
              <h1>{projectName}</h1>
              {ceremony.snapshot.address ? (
                <p className={styles.address}>{ceremony.snapshot.address}</p>
              ) : null}
              <span
                className={`${styles.statusBadge} ${TONE_CLASS[presentation.tone]}`}
              >
                {presentation.label}
              </span>
            </div>

            <div className={styles.grid}>
              <section
                aria-labelledby="document-title"
                className={styles.documentCard}
              >
                <div className={styles.cardHeader}>
                  <div>
                    <h2 id="document-title">Proposal document</h2>
                    <p className={styles.cardSubtitle}>Read-only preview</p>
                  </div>
                  <div className={styles.documentActions}>
                    {completed ? (
                      <button
                        aria-pressed={showSigned}
                        className={styles.secondaryButton}
                        onClick={() => setShowSigned((value) => !value)}
                        type="button"
                      >
                        {showSigned ? "View original" : "View signed"}
                      </button>
                    ) : null}
                    {documentState === "ready" ? (
                      <a
                        className={styles.downloadLink}
                        download={downloadName}
                        href={downloadUrl}
                      >
                        {showSigned ? "Download signed PDF" : "Download PDF"}
                      </a>
                    ) : null}
                  </div>
                </div>
                {documentState === "ready" ? (
                  <iframe
                    className={styles.frame}
                    src={previewFrameUrl}
                    title={`${projectName} proposal preview`}
                  />
                ) : (
                  <div
                    aria-live="polite"
                    className={styles.documentPlaceholder}
                  >
                    <p>
                      {documentState === "loading"
                        ? "Loading proposal PDF…"
                        : (documentError ??
                          "The proposal document is temporarily unavailable.")}
                    </p>
                    {documentState === "error" ? (
                      <button
                        className={styles.secondaryButton}
                        onClick={() => setDocumentRetry((value) => value + 1)}
                        type="button"
                      >
                        Retry
                      </button>
                    ) : null}
                  </div>
                )}
                <p className={styles.frameNote} aria-live="polite">
                  {showSigned
                    ? "Preview shows the executed proposal."
                    : signaturePreviewUrl
                      ? "Preview includes your signature. Submit to execute the proposal."
                      : previewStamping
                        ? "Adding your signature to the preview…"
                        : "Preview shows the frozen original proposal."}
                </p>
              </section>

              <section className={styles.signCard} aria-labelledby="sign-title">
                {presentation.blocking ? (
                  <div>
                    <h2 id="sign-title">{presentation.label}</h2>
                    <p className={styles.blockedText}>
                      {presentation.description}
                    </p>
                  </div>
                ) : completed ? (
                  <div className={styles.success}>
                    <h2 id="sign-title">Signature complete</h2>
                    <p>
                      Both parties have signed. The executed proposal is ready
                      to download.
                    </p>
                    {documentState === "ready" ? (
                      <a
                        className={styles.primaryLink}
                        download={signatureDownloadName(projectName, true)}
                        href={`${documentBaseUrl}?download=1`}
                      >
                        Download signed PDF
                      </a>
                    ) : null}
                  </div>
                ) : (
                  <form className={styles.form} onSubmit={handleSubmit}>
                    <h2 id="sign-title">Add your signature</h2>
                    <p className={styles.formIntro}>
                      Review the document, then sign to complete the proposal.
                    </p>
                    <label className={styles.field}>
                      <span>Signer name</span>
                      <input
                        autoComplete="name"
                        maxLength={80}
                        onChange={(event) => {
                          setSignerName(event.target.value);
                          setSubmitError(null);
                        }}
                        placeholder="Your full name"
                        required
                        value={signerName}
                      />
                    </label>
                    <SignatureCapture
                      mode="both"
                      onChange={(dataUrl, file) => {
                        setSignature(dataUrl);
                        setSignatureFile(file);
                        setSubmitError(null);
                      }}
                      value={signature}
                    />
                    <label className={styles.consent}>
                      <input
                        checked={consent}
                        onChange={(event) => {
                          setConsent(event.target.checked);
                          setSubmitError(null);
                        }}
                        type="checkbox"
                      />
                      <span>
                        I have reviewed the proposal and agree to its terms.
                      </span>
                    </label>
                    {submitError ? (
                      <p className={styles.error} role="alert">
                        {submitError}
                      </p>
                    ) : null}
                    <button
                      className={styles.submit}
                      disabled={submitting}
                      type="submit"
                    >
                      {submitting ? "Submitting…" : "Submit signature"}
                    </button>
                  </form>
                )}
              </section>
            </div>
          </>
        ) : null}
      </main>
    </div>
  );
}

function createIdempotencyKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function withQuery(url: string, key: string, value: string): string {
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
}

function documentErrorMessage(code: string): string {
  if (code === "SIGNATURE_DOCUMENT_UNAVAILABLE") {
    return "The proposal PDF has not been synced to this link yet. Please ask the sender to reopen the proposal and sync the PDF, then retry.";
  }
  if (code === "SIGNED_DOCUMENT_UNAVAILABLE") {
    return "The signed proposal PDF could not be generated. Please retry or contact the sender.";
  }
  return "The proposal document is temporarily unavailable. Please retry.";
}

async function dataUrlToFile(dataUrl: string): Promise<File> {
  const blob = await (await fetch(dataUrl)).blob();
  return new File([blob], "signature.png", {
    type: blob.type || "image/png",
  });
}

function withClientSignature(
  parties: readonly SignatureParty[],
  signerName: string,
): readonly SignatureParty[] {
  const signedAt = new Date().toISOString();
  const hasClient = parties.some((party) => party.role === "CLIENT");
  if (!hasClient) {
    return [...parties, { role: "CLIENT", signerName, signedAt }];
  }
  return parties.map((party) =>
    party.role === "CLIENT" ? { ...party, signerName, signedAt } : party,
  );
}
