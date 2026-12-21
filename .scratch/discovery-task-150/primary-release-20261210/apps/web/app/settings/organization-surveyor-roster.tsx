"use client";

import { useEffect, useRef, useState } from "react";

import {
  addSurveyor,
  loadSurveyorRoster,
  setSurveyorStatus,
  SurveyorRosterClientError,
} from "../../src/lib/surveyors/surveyor-roster-client";
import type {
  SurveyorRosterEntry,
  SurveyorRosterStatus,
} from "../../src/lib/surveyors/surveyor-roster-http";

export function OrganizationSurveyorRoster({ member }: Readonly<{ member: boolean }>) {
  const [entries, setEntries] = useState<readonly SurveyorRosterEntry[]>([]);
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"IDLE" | "LOADING" | "MUTATING" | "ERROR">(
    member ? "LOADING" : "IDLE",
  );
  const [message, setMessage] = useState<string | null>(null);
  const addKey = useRef(intentKey("add"));

  async function reload() {
    if (!member) return;
    setState("LOADING");
    setMessage(null);
    try {
      setEntries(await loadSurveyorRoster());
      setState("IDLE");
    } catch (error) {
      setState("ERROR");
      setMessage(errorMessage(error, "Surveyors could not be loaded."));
    }
  }

  useEffect(() => {
    void reload();
    // Membership changes require a fresh tenant-scoped projection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [member]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = email.trim().toLowerCase();
    if (!normalized) return;
    setState("MUTATING");
    setMessage(null);
    try {
      await addSurveyor(normalized, addKey.current);
      addKey.current = intentKey("add");
      setEmail("");
      setEntries(await loadSurveyorRoster());
      setState("IDLE");
      setMessage(`${normalized} was added to the organization Surveyor list.`);
    } catch (error) {
      setState("ERROR");
      setMessage(errorMessage(error, "Surveyor could not be added."));
    }
  }

  async function changeStatus(entry: SurveyorRosterEntry, status: SurveyorRosterStatus) {
    setState("MUTATING");
    setMessage(null);
    try {
      await setSurveyorStatus(
        entry.id,
        status,
        entry.version,
        intentKey(`status:${entry.id}:${status}`),
      );
      setEntries(await loadSurveyorRoster());
      setState("IDLE");
      setMessage(`${entry.email} is now ${status}.`);
    } catch (error) {
      setState("ERROR");
      setMessage(errorMessage(error, "Surveyor status could not be changed."));
    }
  }

  return (
    <section className="organization-surveyor-roster" aria-labelledby="surveyor-roster-title">
      <header>
        <div>
          <h3 id="surveyor-roster-title">Surveyors</h3>
          <p>Add an email to make a Surveyor available for Project assignment.</p>
        </div>
        <span className="settings-status">Owner / Admin</span>
      </header>

      <form className="surveyor-add-form" onSubmit={(event) => void submit(event)}>
        <label htmlFor="organization-surveyor-email">Surveyor email</label>
        <div>
          <input
            id="organization-surveyor-email"
            type="email"
            autoComplete="email"
            placeholder="surveyor@example.com"
            value={email}
            disabled={!member || state === "MUTATING"}
            required
            onChange={(event) => {
              setEmail(event.target.value);
              addKey.current = intentKey("add");
            }}
          />
          <button
            className="button secondary"
            type="submit"
            disabled={!member || state === "MUTATING" || !email.trim()}
          >
            Add Surveyor
          </button>
        </div>
        <small>This adds a roster email only. It does not send an invitation or create a login.</small>
      </form>

      <div className="surveyor-roster-list" aria-busy={state === "LOADING"}>
        {!member ? (
          <p className="section-empty-copy">Sign in with an active workspace to view Surveyors.</p>
        ) : state === "LOADING" ? (
          <p className="section-empty-copy" role="status">Loading Surveyors…</p>
        ) : entries.length === 0 ? (
          <p className="section-empty-copy">No Surveyors have been added.</p>
        ) : (
          <ul>
            {entries.map((entry) => (
              <li key={entry.id}>
                <div>
                  <strong>{entry.email}</strong>
                  <span>{entry.status === "active" ? "Available for Projects" : "Disabled"}</span>
                </div>
                <button
                  className="button secondary compact"
                  type="button"
                  disabled={state === "MUTATING"}
                  onClick={() => void changeStatus(
                    entry,
                    entry.status === "active" ? "disabled" : "active",
                  )}
                >
                  {entry.status === "active" ? "Disable" : "Restore"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {message ? (
        <p className={state === "ERROR" ? "form-message error" : "form-message"} role={state === "ERROR" ? "alert" : "status"}>
          {message}
        </p>
      ) : null}
    </section>
  );
}

function intentKey(scope: string): string {
  return `organization-surveyor:${scope}:v1:${crypto.randomUUID()}`;
}

function errorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof SurveyorRosterClientError)) return fallback;
  if (error.status === 403) return "Only an organization owner or admin can change Surveyors.";
  if (error.code === "SURVEYOR_EMAIL_EXISTS") return "That Surveyor email is already in the organization.";
  if (error.code === "VERSION_CONFLICT") return "This Surveyor changed elsewhere. Reload and try again.";
  return `${fallback} Trace ${error.traceId ?? "unavailable"}.`;
}
