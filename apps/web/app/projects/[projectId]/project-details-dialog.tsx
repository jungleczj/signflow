"use client";

import { useEffect, useRef, useState } from "react";

import {
  loadSurveyorRoster,
  SurveyorRosterClientError,
} from "../../../src/lib/surveyors/surveyor-roster-client";
import type { SurveyorRosterEntry } from "../../../src/lib/surveyors/surveyor-roster-http";
import {
  projectDetailsIntentKey,
  ProjectDetailsUpdateError,
  submitProjectDetailsUpdate,
} from "../../../src/lib/projects/project-details-client";
import { ProjectDetailsFields } from "../project-details-fields";
import {
  projectDetailsDraftFromWorkspace,
  projectDetailsUpdateInput,
  validateProjectDetailsDraft,
  type ProjectDetailsDraft,
  type ProjectDetailsValidationErrors,
} from "./project-details-model";
import type { WorkspaceScreenData } from "./project-workspace";

export function ProjectDetailsDialog({
  open,
  workspace,
  onOpenChange,
  onSaved,
}: Readonly<{
  open: boolean;
  workspace: WorkspaceScreenData;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}>) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const idempotencyKey = useRef(
    projectDetailsIntentKey(workspace.project.id, workspace.project.version),
  );
  const [draft, setDraft] = useState<ProjectDetailsDraft>(() => editableDraft(workspace));
  const [errors, setErrors] = useState<ProjectDetailsValidationErrors>({});
  const [roster, setRoster] = useState<readonly SurveyorRosterEntry[]>([]);
  const [rosterState, setRosterState] = useState<"LOADING" | "READY" | "ERROR">("LOADING");
  const [state, setState] = useState<"IDLE" | "SAVING" | "ERROR">("IDLE");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const nextDraft = editableDraft(workspace);
    setDraft(nextDraft);
    setErrors({});
    setState("IDLE");
    setMessage(null);
    idempotencyKey.current = projectDetailsIntentKey(
      workspace.project.id,
      workspace.project.version,
    );
    setRosterState("LOADING");
    void loadSurveyorRoster()
      .then((entries) => {
        setRoster(entries);
        setRosterState("READY");
      })
      .catch(() => setRosterState("ERROR"));
  }, [open, workspace]);

  function updateDraft(next: ProjectDetailsDraft) {
    setDraft(next);
    setErrors({});
    setMessage(null);
    idempotencyKey.current = projectDetailsIntentKey(
      workspace.project.id,
      workspace.project.version,
    );
  }

  function close() {
    if (state === "SAVING") return;
    dialogRef.current?.close();
    onOpenChange(false);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateProjectDetailsDraft(draft);
    if (Object.keys(validation).length) {
      setErrors(validation);
      setState("ERROR");
      setMessage("Review the highlighted Project details and try again.");
      requestAnimationFrame(() => {
        dialogRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
      });
      return;
    }

    setState("SAVING");
    setMessage(null);
    try {
      await submitProjectDetailsUpdate(
        workspace.project.id,
        projectDetailsUpdateInput(draft, workspace.project.version),
        idempotencyKey.current,
      );
      dialogRef.current?.close();
      onOpenChange(false);
      onSaved();
    } catch (error) {
      setState("ERROR");
      setMessage(updateErrorMessage(error));
      requestAnimationFrame(() => {
        dialogRef.current?.querySelector<HTMLElement>(".project-details-error-summary")?.focus();
      });
    }
  }

  const legacySurveyorCount = workspace.surveyors.filter(
    (surveyor) => surveyor.kind !== "ROSTER",
  ).length;

  return (
    <dialog
      ref={dialogRef}
      className="project-details-dialog"
      aria-labelledby="project-details-dialog-title"
      onClose={() => onOpenChange(false)}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <form onSubmit={(event) => void submit(event)} noValidate>
        <header>
          <div>
            <h2 id="project-details-dialog-title">Edit Project</h2>
            <p>Update the project details, notes, and contact information.</p>
          </div>
          <button className="project-dialog-close" type="button" aria-label="Close Edit Project" onClick={close}>×</button>
        </header>
        {message ? (
          <p className="project-details-error-summary" role="alert" tabIndex={-1}>{message}</p>
        ) : null}
        <ProjectDetailsFields
          idPrefix="edit-project"
          draft={draft}
          errors={errors}
          roster={roster}
          rosterState={rosterState}
          disabled={state === "SAVING"}
          legacySurveyorCount={legacySurveyorCount}
          onChange={updateDraft}
        />
        <footer>
          <button className="button secondary" type="button" disabled={state === "SAVING"} onClick={close}>Cancel</button>
          <button className="button primary" type="submit" disabled={state === "SAVING"}>
            {state === "SAVING" ? "Saving…" : "Save Changes"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}

function editableDraft(workspace: WorkspaceScreenData): ProjectDetailsDraft {
  const draft = projectDetailsDraftFromWorkspace(workspace);
  return draft.contacts.length ? draft : {
    ...draft,
    contacts: [{
      key: "contact-new-primary",
      id: null,
      name: "",
      email: "",
      phone: "",
    }],
  };
}

function updateErrorMessage(error: unknown): string {
  if (error instanceof ProjectDetailsUpdateError) {
    if (error.code === "PROJECT_VERSION_CONFLICT") {
      return "This Project changed elsewhere. Close the editor, review the latest details, and try again.";
    }
    if (error.status === 401) return "Sign in again before saving this Project.";
    if (error.status === 403) return "You no longer have permission to update this Project.";
    return `Project details were not saved. Your entries are still here. Trace ${error.traceId ?? "unavailable"}.`;
  }
  if (error instanceof SurveyorRosterClientError) {
    return `Surveyors could not be verified. Trace ${error.traceId ?? "unavailable"}.`;
  }
  return "Project details were not saved. Your entries are still here.";
}
