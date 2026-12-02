"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";

import { collectFeedbackContext } from "../src/lib/feedback/feedback-client-context";
import {
  FEEDBACK_LIMITS,
  FEEDBACK_PRIORITIES,
  FEEDBACK_TYPES,
  feedbackAttachmentIssue,
  normalizeFeedbackDescription,
  normalizeFeedbackSubject,
  type FeedbackPriority,
  type FeedbackType,
} from "../src/lib/feedback/feedback-ticket-model";

type FeedbackStatus =
  | Readonly<{ kind: "success"; message: string }>
  | Readonly<{ kind: "error"; message: string }>
  | null;

const ERROR_MESSAGES: Readonly<Record<string, string>> = {
  FEEDBACK_EMAIL_REQUIRED:
    "Sign in so we can notify you when this ships.",
  FEEDBACK_EMAIL_INVALID: "Enter a valid email address for updates.",
  FEEDBACK_ATTACHMENT_COUNT_INVALID: `Attach up to ${FEEDBACK_LIMITS.attachments} files.`,
  FEEDBACK_ATTACHMENT_TYPE_UNSUPPORTED:
    "Attachments must be images or PDFs.",
  FEEDBACK_ATTACHMENT_TOO_LARGE: "Each attachment must be 4MB or smaller.",
  FEEDBACK_TOTAL_ATTACHMENTS_TOO_LARGE:
    "Attachments must be 4MB in total or smaller.",
  FEEDBACK_SUBMISSION_FAILED: "Feedback could not be sent. Please try again.",
  FEEDBACK_SERVICE_UNAVAILABLE:
    "Feedback is temporarily unavailable. Please try again.",
  FEEDBACK_CONFLICT: "This feedback was already submitted.",
};

function friendlyError(code: string): string {
  return ERROR_MESSAGES[code] ?? "Feedback could not be sent. Please try again.";
}

function FlagIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="17"
      height="17"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 21V4" />
      <path d="M5 5h12l-2.4 3.2L17 11.5H5" />
    </svg>
  );
}

export function FeedbackDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const idempotencyRef = useRef<string | null>(null);
  const [type, setType] = useState<FeedbackType>("Improvement");
  const [priority, setPriority] = useState<FeedbackPriority>("Urgent");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [notifyOnShip, setNotifyOnShip] = useState(false);
  const [attachments, setAttachments] = useState<readonly File[]>([]);
  const [status, setStatus] = useState<FeedbackStatus>(null);
  const [submitting, setSubmitting] = useState(false);
  const [ticketId, setTicketId] = useState<string | null>(null);

  function nextIdempotencyKey() {
    const key = crypto.randomUUID();
    idempotencyRef.current = key;
    return key;
  }

  function resetForm() {
    setType("Improvement");
    setPriority("Urgent");
    setSubject("");
    setDescription("");
    setNotifyOnShip(false);
    setAttachments([]);
    setStatus(null);
    setTicketId(null);
    nextIdempotencyKey();
  }

  function openDialog() {
    resetForm();
    dialogRef.current?.showModal();
  }

  function closeDialog() {
    dialogRef.current?.close();
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  }

  function onAttachmentChange(event: ChangeEvent<HTMLInputElement>) {
    const incoming = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!incoming.length) return;

    let total = attachments.reduce((sum, file) => sum + file.size, 0);
    const accepted: File[] = [];
    for (const file of incoming) {
      if (accepted.length + attachments.length >= FEEDBACK_LIMITS.attachments) {
        setStatus({
          kind: "error",
          message: `Attach up to ${FEEDBACK_LIMITS.attachments} files.`,
        });
        break;
      }
      const issue = feedbackAttachmentIssue(file, total);
      if (issue) {
        setStatus({ kind: "error", message: friendlyError(issue) });
        break;
      }
      total += file.size;
      accepted.push(file);
    }
    if (accepted.length) {
      setAttachments((current) => [...current, ...accepted]);
      setStatus(null);
    }
  }

  function removeAttachment(index: number) {
    setAttachments((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const cleanSubject = normalizeFeedbackSubject(subject);
    const cleanDescription = normalizeFeedbackDescription(description);
    if (!cleanSubject || !cleanDescription) {
      setStatus({
        kind: "error",
        message: "Add a subject and description before submitting.",
      });
      return;
    }

    const form = new FormData();
    form.set("type", type);
    form.set("priority", priority);
    form.set("subject", cleanSubject);
    form.set("description", cleanDescription);
    form.set("notifyOnShip", String(notifyOnShip));
    form.set("context", JSON.stringify(collectFeedbackContext()));
    for (const file of attachments) form.append("attachments", file);

    setSubmitting(true);
    setStatus(null);
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: {
          "idempotency-key": idempotencyRef.current ?? nextIdempotencyKey(),
        },
        body: form,
      });
      const body = (await response.json().catch(() => null)) as {
        code?: string;
        ticketId?: string;
      } | null;
      if (!response.ok) {
        setStatus({
          kind: "error",
          message: friendlyError(body?.code ?? "FEEDBACK_SUBMISSION_FAILED"),
        });
        return;
      }
      setTicketId(body?.ticketId ?? null);
      setStatus({ kind: "success", message: "Thanks — feedback sent." });
      nextIdempotencyKey();
    } catch {
      setStatus({
        kind: "error",
        message: "Feedback could not be sent. Check your connection and try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const subjectLeft = FEEDBACK_LIMITS.subject - subject.length;
  const descriptionLeft = FEEDBACK_LIMITS.description - description.length;
  const fileNames = attachments.length
    ? attachments.map((file) => file.name).join(", ")
    : "No file chosen";

  return (
    <>
      <button
        ref={triggerRef}
        className="feedback-trigger"
        type="button"
        aria-label="Send feedback"
        onClick={openDialog}
      >
        <FlagIcon />
      </button>
      <dialog
        ref={dialogRef}
        className="feedback-dialog"
        aria-labelledby="feedback-title"
        onClose={() => triggerRef.current?.focus()}
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
      >
        <div className="feedback-form">
          <header>
            <div>
              <h2 id="feedback-title">Send feedback</h2>
              <p>
                Report a bug, request a feature, or share an improvement. We can
                email you when linked work ships.
              </p>
            </div>
            <button
              className="icon-button"
              type="button"
              aria-label="Close feedback"
              onClick={closeDialog}
            >
              ×
            </button>
          </header>

          {ticketId ? (
            <div className="feedback-success" role="status">
              <strong>{status?.message ?? "Thanks — feedback sent."}</strong>
              <p>Reference: {ticketId.slice(0, 8)}</p>
              <button className="feedback-submit" type="button" onClick={closeDialog}>
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={onSubmit} aria-busy={submitting}>
              <div className="feedback-fields">
                <div className="feedback-field">
                  <label htmlFor="feedback-type">Type</label>
                  <select
                    id="feedback-type"
                    name="type"
                    value={type}
                    onChange={(event) => setType(event.target.value as FeedbackType)}
                  >
                    {FEEDBACK_TYPES.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                </div>

                <div className="feedback-field">
                  <label htmlFor="feedback-priority">Priority</label>
                  <select
                    id="feedback-priority"
                    name="priority"
                    value={priority}
                    onChange={(event) =>
                      setPriority(event.target.value as FeedbackPriority)
                    }
                  >
                    {FEEDBACK_PRIORITIES.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                </div>

                <div className="feedback-field">
                  <div className="feedback-label-row">
                    <label htmlFor="feedback-subject">Subject</label>
                    <span>{subjectLeft} characters left</span>
                  </div>
                  <input
                    id="feedback-subject"
                    name="subject"
                    required
                    maxLength={FEEDBACK_LIMITS.subject}
                    value={subject}
                    onChange={(event) => setSubject(event.target.value)}
                    placeholder="Short summary of your feedback"
                  />
                </div>

                <div className="feedback-field">
                  <div className="feedback-label-row">
                    <label htmlFor="feedback-description">Description</label>
                    <span>{descriptionLeft} characters left</span>
                  </div>
                  <textarea
                    id="feedback-description"
                    name="description"
                    required
                    rows={5}
                    maxLength={FEEDBACK_LIMITS.description}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder="Describe what happened, expected behavior, and steps to reproduce."
                  />
                </div>

                <div className="feedback-field">
                  <label htmlFor="feedback-attachments">
                    Attachments <span className="feedback-optional">(optional)</span>
                  </label>
                  <div className="feedback-file-picker">
                    <button
                      className="feedback-choose-files"
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Choose Files
                    </button>
                    <span className={attachments.length ? "has-files" : undefined}>
                      {fileNames}
                    </span>
                    <input
                      ref={fileInputRef}
                      id="feedback-attachments"
                      className="feedback-file-input"
                      name="attachments"
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      onChange={onAttachmentChange}
                    />
                  </div>
                  <p className="feedback-hint">
                    Up to 3 images or PDFs. Each file max 4MB. Total uploads must stay
                    under 4MB.
                  </p>
                  {attachments.length ? (
                    <ul className="feedback-file-list">
                      {attachments.map((file, index) => (
                        <li key={`${file.name}-${file.size}-${index}`}>
                          <span>{file.name}</span>
                          <small>{Math.max(1, Math.round(file.size / 1024))} KB</small>
                          <button
                            type="button"
                            aria-label={`Remove ${file.name}`}
                            onClick={() => removeAttachment(index)}
                          >
                            ×
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>

                <div className="feedback-notify">
                  <div className="feedback-notify-copy">
                    <strong>Email me when this ships</strong>
                    <p>
                      We&apos;ll only use this address to send updates for feedback you
                      submitted.
                    </p>
                  </div>
                  <button
                    className={`feedback-switch${notifyOnShip ? " is-on" : ""}`}
                    type="button"
                    role="switch"
                    aria-checked={notifyOnShip}
                    aria-label="Email me when this ships"
                    onClick={() => setNotifyOnShip((current) => !current)}
                  >
                    <span />
                  </button>
                </div>
              </div>

              {status ? (
                <p
                  className={`form-message feedback-${status.kind}`}
                  role={status.kind === "error" ? "alert" : "status"}
                >
                  {status.message}
                </p>
              ) : null}

              <footer>
                <button className="feedback-cancel" type="button" onClick={closeDialog}>
                  Cancel
                </button>
                <button className="feedback-submit" type="submit" disabled={submitting}>
                  {submitting ? "Submitting…" : "Submit feedback"}
                </button>
              </footer>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
