"use client";

import { useRef, useState } from "react";

export function FeedbackDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [message, setMessage] = useState("");

  function closeDialog() {
    dialogRef.current?.close();
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  }

  return (
    <>
      <button ref={triggerRef} className="feedback-trigger" type="button" onClick={() => dialogRef.current?.showModal()}>
        <span aria-hidden="true">✦</span> Feedback
      </button>
      <dialog ref={dialogRef} className="feedback-dialog" aria-labelledby="feedback-title" onClose={() => triggerRef.current?.focus()} onCancel={(event) => { event.preventDefault(); closeDialog(); }}>
        <form className="feedback-form" onSubmit={(event) => { event.preventDefault(); setMessage("Draft captured for this review session. Nothing was sent."); }}>
          <header>
            <div><span className="eyebrow-row">Product feedback</span><h2 id="feedback-title">Send feedback</h2><p>Report a bug, request a feature, or share an improvement.</p></div>
            <button className="icon-button" type="button" aria-label="Close feedback" onClick={closeDialog}>×</button>
          </header>
          <div className="feedback-fields">
            <label>Type<select name="type" defaultValue="Improvement"><option>Bug</option><option>Feature</option><option>Improvement</option></select></label>
            <label>Priority<select name="priority" defaultValue="Normal"><option>Low</option><option>Normal</option><option>Urgent</option></select></label>
            <label className="feedback-wide">Subject<input name="subject" required maxLength={100} placeholder="Short summary of your feedback" /></label>
            <label className="feedback-wide">Description<textarea name="description" required rows={5} placeholder="Describe what happened, what you expected, and how to reproduce it." /></label>
            <label className="feedback-wide file-field">Attachment <input name="attachment" type="file" accept="image/*,.pdf" /></label>
            <label className="feedback-wide check-field"><input name="notify" type="checkbox" defaultChecked /> Email me when this ships</label>
          </div>
          {message ? <p className="form-message" role="status">{message}</p> : null}
          <footer><button className="button secondary" type="button" onClick={closeDialog}>Cancel</button><button className="button primary" type="submit">Save review draft</button></footer>
        </form>
      </dialog>
    </>
  );
}
