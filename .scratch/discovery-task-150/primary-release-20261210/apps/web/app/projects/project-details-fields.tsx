"use client";

import { useState, type ReactNode } from "react";

import type { SurveyorRosterEntry } from "../../src/lib/surveyors/surveyor-roster-http";
import type {
  ProjectDetailsDraft,
  ProjectDetailsValidationErrors,
} from "./[projectId]/project-details-model";
import { ProjectAddressAutocomplete } from "./project-address-autocomplete";
import { ProjectFieldIcon } from "./project-field-icon";

export function ProjectDetailsFields({
  idPrefix,
  draft,
  errors = {},
  roster,
  rosterState = "READY",
  disabled = false,
  legacySurveyorCount = 0,
  afterAddress = null,
  onChange,
}: Readonly<{
  idPrefix: string;
  draft: ProjectDetailsDraft;
  errors?: ProjectDetailsValidationErrors;
  roster: readonly SurveyorRosterEntry[];
  rosterState?: "LOADING" | "READY" | "ERROR";
  disabled?: boolean;
  legacySurveyorCount?: number;
  afterAddress?: ReactNode;
  onChange: (draft: ProjectDetailsDraft) => void;
}>) {
  const [surveyorMenuOpen, setSurveyorMenuOpen] = useState(false);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);
  const selectedRoster = draft.surveyorRosterIds.flatMap((id) => {
    const entry = roster.find((candidate) => candidate.id === id);
    return entry ? [entry] : [];
  });
  const availableRoster = roster.filter(
    (entry) =>
      entry.status === "active" && !draft.surveyorRosterIds.includes(entry.id),
  );

  function patch(next: Partial<ProjectDetailsDraft>) {
    onChange({ ...draft, ...next });
  }

  function updateContact(
    key: string,
    field: "name" | "email" | "phone",
    value: string,
  ) {
    patch({
      contacts: draft.contacts.map((contact) =>
        contact.key === key ? { ...contact, [field]: value } : contact,
      ),
    });
  }

  function removeContact(key: string) {
    patch({
      contacts: draft.contacts.filter((contact) => contact.key !== key),
    });
  }

  function addContact() {
    patch({
      contacts: [
        ...draft.contacts,
        {
          key: `contact-new-${crypto.randomUUID()}`,
          id: null,
          name: "",
          email: "",
          phone: "",
        },
      ],
    });
  }

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      setLocationMessage("Current location is unavailable in this browser.");
      return;
    }
    setLocationMessage("Locating…");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        patch({
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
        });
        setLocationMessage("Current coordinates added.");
      },
      () => setLocationMessage("Location permission was not granted."),
      { enableHighAccuracy: true, maximumAge: 60_000, timeout: 10_000 },
    );
  }

  return (
    <div className="project-details-field-surface">
      <label
        className="project-details-field project-details-client"
        htmlFor={`${idPrefix}-client-name`}
      >
        <span>
          Client Name <b aria-hidden="true">*</b>
        </span>
        <input
          id={`${idPrefix}-client-name`}
          name="clientName"
          value={draft.clientName}
          autoComplete="organization"
          disabled={disabled}
          required
          aria-invalid={Boolean(errors.clientName)}
          onChange={(event) => patch({ clientName: event.target.value })}
        />
        <small>The name of the business or client for this project.</small>
        {errors.clientName ? <em role="alert">{errors.clientName}</em> : null}
      </label>

      <div className="project-details-field project-details-address">
        <label
          className="project-details-field-label"
          htmlFor={`${idPrefix}-address`}
        >
          Project Address <b aria-hidden="true">*</b>
        </label>
        <span className="project-address-input">
          <ProjectAddressAutocomplete
            id={`${idPrefix}-address`}
            value={draft.address}
            disabled={disabled}
            invalid={Boolean(errors.address || errors.coordinates)}
            onValueChange={(value) =>
              patch({
                address: value,
                latitude: null,
                longitude: null,
              })
            }
            onAddressSelected={(address) =>
              patch({
                address: address.formattedAddress,
                latitude: address.latitude,
                longitude: address.longitude,
              })
            }
          />
          <button
            type="button"
            aria-label="Use current location"
            title="Use current location"
            disabled={disabled}
            onClick={useCurrentLocation}
          >
            <ProjectFieldIcon name="pin" />
          </button>
        </span>
        <small>
          The location where the sign will be installed. Type to search or tap
          the location button to use your location.
        </small>
        {locationMessage ? (
          <small role="status">{locationMessage}</small>
        ) : null}
        {errors.address ? <em role="alert">{errors.address}</em> : null}
        {errors.coordinates ? <em role="alert">{errors.coordinates}</em> : null}
      </div>

      {afterAddress}

      <section
        className="project-details-section"
        aria-labelledby={`${idPrefix}-contacts-title`}
      >
        <h3 id={`${idPrefix}-contacts-title`}>
          Contact Information <span>(optional)</span>
        </h3>
        <div className="project-contact-list">
          {draft.contacts.map((contact, index) => (
            <article className="project-contact-card" key={contact.key}>
              <header>
                <strong>
                  <ProjectFieldIcon name="user" />
                  {index === 0 ? "Primary Contact" : "Additional Contact"}
                </strong>
                <button
                  type="button"
                  aria-label={`Remove ${index === 0 ? "Primary" : "Additional"} Contact`}
                  disabled={disabled}
                  onClick={() => removeContact(contact.key)}
                >
                  <ProjectFieldIcon name="trash" />
                </button>
              </header>
              <div className="project-contact-fields">
                <label className="project-contact-name">
                  <span>Contact Name</span>
                  <input
                    value={contact.name}
                    autoComplete="name"
                    placeholder="John Smith"
                    disabled={disabled}
                    onChange={(event) =>
                      updateContact(contact.key, "name", event.target.value)
                    }
                  />
                </label>
                <label>
                  <span>Email</span>
                  <input
                    type="email"
                    value={contact.email}
                    autoComplete="email"
                    placeholder="john@example.com"
                    disabled={disabled}
                    aria-invalid={Boolean(errors.contacts)}
                    onChange={(event) =>
                      updateContact(contact.key, "email", event.target.value)
                    }
                  />
                </label>
                <label>
                  <span>Phone</span>
                  <input
                    type="tel"
                    value={contact.phone}
                    autoComplete="tel"
                    placeholder="(555) 123-4567"
                    disabled={disabled}
                    onChange={(event) =>
                      updateContact(contact.key, "phone", event.target.value)
                    }
                  />
                </label>
              </div>
            </article>
          ))}
        </div>
        {errors.contacts ? (
          <p className="project-field-error" role="alert">
            {errors.contacts}
          </p>
        ) : null}
        <button
          className="project-field-add"
          type="button"
          disabled={disabled}
          onClick={addContact}
        >
          <ProjectFieldIcon name="plus" /> Add Contact
        </button>
      </section>

      <section
        className="project-details-section project-surveyor-field"
        aria-labelledby={`${idPrefix}-surveyors-title`}
      >
        <h3 id={`${idPrefix}-surveyors-title`}>
          Surveyors <span>(optional)</span>
        </h3>
        {selectedRoster.length || legacySurveyorCount ? (
          <ul className="project-selected-surveyors">
            {selectedRoster.map((entry) => (
              <li key={entry.id}>
                <span>{entry.email}</span>
                <button
                  type="button"
                  aria-label={`Remove ${entry.email}`}
                  disabled={disabled}
                  onClick={() =>
                    patch({
                      surveyorRosterIds: draft.surveyorRosterIds.filter(
                        (id) => id !== entry.id,
                      ),
                    })
                  }
                >
                  ×
                </button>
              </li>
            ))}
            {legacySurveyorCount ? (
              <li>
                <span>
                  {legacySurveyorCount} existing member Surveyor
                  {legacySurveyorCount === 1 ? "" : "s"}
                </span>
                <small>Read only</small>
              </li>
            ) : null}
          </ul>
        ) : null}
        <div className="project-surveyor-picker">
          <button
            className="project-field-add"
            type="button"
            aria-haspopup="listbox"
            aria-expanded={surveyorMenuOpen}
            disabled={disabled || rosterState === "LOADING"}
            onClick={() => setSurveyorMenuOpen((open) => !open)}
          >
            <ProjectFieldIcon name="plus" />{" "}
            {rosterState === "LOADING" ? "Loading Surveyors…" : "Add Surveyor"}
          </button>
          {surveyorMenuOpen ? (
            <div
              className="project-surveyor-menu"
              role="listbox"
              aria-label="Organization Surveyors"
            >
              {rosterState === "ERROR" ? (
                <p>Surveyors could not be loaded.</p>
              ) : null}
              {rosterState === "READY" && availableRoster.length === 0 ? (
                <p>No available Surveyors. Add one in Organization Settings.</p>
              ) : null}
              {availableRoster.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  role="option"
                  aria-selected="false"
                  onClick={() => {
                    patch({
                      surveyorRosterIds: [...draft.surveyorRosterIds, entry.id],
                    });
                    setSurveyorMenuOpen(false);
                  }}
                >
                  {entry.email}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        {errors.surveyors ? (
          <p className="project-field-error" role="alert">
            {errors.surveyors}
          </p>
        ) : null}
      </section>

      <label
        className="project-details-field project-details-notes"
        htmlFor={`${idPrefix}-notes`}
      >
        <span>
          Project Notes <small>(optional)</small>
        </span>
        <textarea
          id={`${idPrefix}-notes`}
          name="notes"
          rows={5}
          value={draft.notes}
          placeholder="Add client preferences, site constraints, follow-ups, or other project context…"
          disabled={disabled}
          onChange={(event) => patch({ notes: event.target.value })}
        />
        <small>
          Internal project context that stays with the project details.
        </small>
      </label>
    </div>
  );
}
