"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import {
  createManualProjectIntentKey,
  manualProjectInput,
  ProjectCreationError,
  submitProjectCreation,
  type ProjectCapabilityInput,
} from "../../../src/lib/projects/project-client";
import { ApplicationShell } from "../../application-shell";
import {
  SignMapEditor,
  type DraftMap,
  type DraftSign,
} from "./sign-map-editor";

type ContactDraft = Readonly<{
  id: string;
  name: string;
  email: string;
  phone: string;
}>;

const initialMaps: readonly DraftMap[] = [
  { id: "satellite", label: "Satellite map", type: "SATELLITE", imageUrl: null },
];
const initialSigns: readonly DraftSign[] = [
  {
    id: "sign-a",
    name: "Monument sign",
    color: "#E8752B",
    shape: "MONUMENT",
    border: true,
    pinLabel: "A",
    placements: { satellite: { x: 0.42, y: 0.58 } },
  },
];

export function NewProjectForm({ preview }: Readonly<{ preview: boolean }>) {
  const router = useRouter();
  const idempotencyKey = useRef(createManualProjectIntentKey());
  const [maps, setMaps] = useState(initialMaps);
  const [signs, setSigns] = useState(initialSigns);
  const [addressFound, setAddressFound] = useState(true);
  const [additionalContacts, setAdditionalContacts] = useState<readonly ContactDraft[]>([]);
  const [state, setState] = useState<
    "IDLE" | "SUBMITTING" | "ERROR" | "PREVIEW" | "VALIDATION"
  >("IDLE");
  const [traceId, setTraceId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = event.currentTarget.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
      ":invalid",
    );
    if (invalid) {
      setState("VALIDATION");
      invalid.focus();
      return;
    }
    if (preview) {
      setState("PREVIEW");
      return;
    }
    setState("SUBMITTING");
    setErrorMessage(null);
    const form = new FormData(event.currentTarget);
    const primaryName = String(form.get("primaryName") ?? "").trim();
    const contacts = [
      ...(primaryName
        ? [{
            name: primaryName,
            email: optional(String(form.get("primaryEmail") ?? "")),
            phone: optional(String(form.get("primaryPhone") ?? "")),
            role: "PRIMARY" as const,
          }]
        : []),
      ...additionalContacts
        .filter((contact) => contact.name.trim())
        .map((contact) => ({
          name: contact.name.trim(),
          email: optional(contact.email),
          phone: optional(contact.phone),
          role: "ADDITIONAL" as const,
        })),
    ];
    const surveyor = optional(String(form.get("surveyorUserId") ?? ""));
    const capability: ProjectCapabilityInput = {
      client: { name: String(form.get("clientName") ?? "") },
      project: {
        name: String(form.get("projectName") ?? ""),
        notes: String(form.get("notes") ?? ""),
      },
      site: {
        addressLine1: String(form.get("addressLine1") ?? ""),
        city: String(form.get("city") ?? ""),
        region: String(form.get("region") ?? ""),
        postalCode: String(form.get("postalCode") ?? ""),
        countryCode: "US",
        latitude: addressFound ? 30.242 : null,
        longitude: addressFound ? -97.727 : null,
      },
      contacts,
      maps: maps.map((map) => ({
        clientMapId: map.id,
        type: map.type,
        label: map.label,
        assetHash: null,
      })),
      verticalPayload: {
        surveyorUserIds: surveyor ? [surveyor] : [],
        signs: signs.map((sign) => ({
          clientSignId: sign.id,
          name: sign.name,
          color: sign.color,
          pinShape: sign.shape,
          border: sign.border,
          pinLabel: sign.pinLabel,
          placements: Object.entries(sign.placements).map(([clientMapId, point]) => ({
            clientMapId,
            x: point.x,
            y: point.y,
          })),
        })),
      },
    };
    try {
      const result = await submitProjectCreation(
        manualProjectInput(capability),
        idempotencyKey.current,
      );
      setTraceId(result.traceId);
      router.push(`/projects/${result.projectId}`);
    } catch (error) {
      if (error instanceof ProjectCreationError) {
        setTraceId(error.traceId);
        if (error.code === "MAP_ASSET_UPLOAD_REQUIRED") {
          setErrorMessage(
            "Imported maps remain local until private asset upload is available. Remove the imported map to create this Project now.",
          );
        }
      }
      setState("ERROR");
    }
  }

  return (
    <ApplicationShell
      active="projects"
      organizationName={preview ? "Northstar Signs" : "SignFlow"}
      organizationRole={preview ? "read only" : "member"}
      breadcrumb={["Projects", "New project"]}
      preview={preview}
    >
      <main className="project-page new-project-page">
        <Link className="back-link" href="/projects">← Back to projects</Link>
        <header className="project-form-title">
          <h1>New project</h1>
          <p>Set up the Project, then mark each Sign directly in its site context.</p>
        </header>
        <form className="new-project-form" noValidate onSubmit={(event) => void submit(event)}>
          <section className="project-card" aria-labelledby="project-details-title">
            <div className="project-card-heading"><div><h2 id="project-details-title">Project details</h2><p>Required fields marked *</p></div></div>
            <div className="project-form-grid">
              <label>Client name *<input name="clientName" required defaultValue="Northstar Dental Group" /></label>
              <label>Project name *<input name="projectName" required defaultValue="Riverside monument & channel letters" /></label>
              <label className="full-field">Project address *<span className="address-control"><input name="addressLine1" required defaultValue="1840 Riverside Drive" /><button className="button secondary" type="button" onClick={() => setAddressFound(true)}>Find address</button></span><small>Search by street or business name, or enter the address manually.</small></label>
              <label>City *<input name="city" required defaultValue="Austin" /></label>
              <label>State *<select name="region" defaultValue="TX"><option value="TX">TX</option></select></label>
              <label>ZIP *<input name="postalCode" required inputMode="numeric" defaultValue="78741" /></label>
            </div>
          </section>

          {addressFound ? (
            <SignMapEditor maps={maps} signs={signs} onMapsChange={setMaps} onSignsChange={setSigns} />
          ) : null}

          <section className="project-card" aria-labelledby="contacts-title">
            <div className="project-card-heading"><div><h2 id="contacts-title">Primary contact</h2><p>Who should receive Project updates?</p></div></div>
            <div className="project-form-grid three-fields">
              <label>Name<input name="primaryName" defaultValue="Avery Morgan" /></label>
              <label>Email<input name="primaryEmail" type="email" defaultValue="avery@example.com" /></label>
              <label>Phone<input name="primaryPhone" type="tel" defaultValue="512-555-0184" /></label>
            </div>
          </section>

          <section className="project-card" aria-labelledby="additional-contacts-title">
            <div className="project-card-heading"><div><h2 id="additional-contacts-title">Additional contacts</h2><p>Optional collaborators and approvers.</p></div><button className="button secondary" type="button" onClick={() => setAdditionalContacts([...additionalContacts, { id: crypto.randomUUID(), name: "", email: "", phone: "" }])}>Add contact</button></div>
            {additionalContacts.length ? (
              <div className="repeat-list">
                {additionalContacts.map((contact) => (
                  <div className="project-form-grid contact-row" key={contact.id}>
                    <label>Name<input value={contact.name} onChange={(event) => setAdditionalContacts(updateContact(additionalContacts, contact.id, "name", event.target.value))} /></label>
                    <label>Email<input type="email" value={contact.email} onChange={(event) => setAdditionalContacts(updateContact(additionalContacts, contact.id, "email", event.target.value))} /></label>
                    <label>Phone<input type="tel" value={contact.phone} onChange={(event) => setAdditionalContacts(updateContact(additionalContacts, contact.id, "phone", event.target.value))} /></label>
                    <button className="text-button danger-text" type="button" onClick={() => setAdditionalContacts(additionalContacts.filter((item) => item.id !== contact.id))}>Remove</button>
                  </div>
                ))}
              </div>
            ) : <p className="section-empty-copy">No additional contacts.</p>}
          </section>

          <section className="project-card" aria-labelledby="surveyor-title">
            <div className="project-card-heading"><div><h2 id="surveyor-title">Surveyors</h2><p>Assign an active organization member now or later.</p></div></div>
            <div className="project-form-grid"><label>Surveyor user ID<input name="surveyorUserId" placeholder="Optional UUID" /></label></div>
          </section>

          <section className="project-card" aria-labelledby="notes-title">
            <div className="project-card-heading"><div><h2 id="notes-title">Project notes</h2><p>Optional internal context.</p></div></div>
            <label className="textarea-field"><span className="sr-only">Project notes</span><textarea name="notes" rows={5} defaultValue="Replace the monument face and coordinate channel letters with the tenant opening." /></label>
          </section>

          {state === "PREVIEW" ? <p className="form-message" role="status">Preview only — not saved.</p> : null}
          {state === "VALIDATION" ? <p className="form-message error" role="alert">Complete the required Project fields. Focus moved to the first field that needs attention.</p> : null}
          {state === "ERROR" ? <p className="form-message error" role="alert">{errorMessage ?? `Project was not created. Your entries are still here. Trace ${traceId ?? "unavailable"}.`}</p> : null}
          <div className="project-form-actions">
            <Link className="button secondary" href="/projects">Cancel</Link>
            <button className="button primary" type="submit" disabled={state === "SUBMITTING"}>{state === "SUBMITTING" ? "Creating…" : "Create Project"}</button>
          </div>
        </form>
      </main>
    </ApplicationShell>
  );
}

function optional(value: string): string | null {
  return value.trim() || null;
}

function updateContact(
  contacts: readonly ContactDraft[],
  id: string,
  field: "name" | "email" | "phone",
  value: string,
): readonly ContactDraft[] {
  return contacts.map((contact) => contact.id === id ? { ...contact, [field]: value } : contact);
}
