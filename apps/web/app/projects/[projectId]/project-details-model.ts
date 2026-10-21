export type ProjectDetailsContactDraft = {
  key: string;
  id: string | null;
  name: string;
  email: string;
  phone: string;
};

export type ProjectDetailsDraft = {
  clientName: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  contacts: ProjectDetailsContactDraft[];
  surveyorRosterIds: string[];
  notes: string;
};

export type UsProjectAddress = {
  addressLine1: string;
  city: string;
  region: string;
  postalCode: string;
  countryCode: "US";
};

export type ProjectDetailsValidationErrors = Partial<Record<
  "clientName" | "address" | "coordinates" | "contacts" | "surveyors",
  string
>>;

export type ProjectDetailsUpdateInput = {
  expectedVersion: number;
  clientName: string;
  site: UsProjectAddress & {
    latitude: number | null;
    longitude: number | null;
  };
  contacts: Array<{
    id: string | null;
    name: string;
    email: string | null;
    phone: string | null;
    role: "PRIMARY" | "ADDITIONAL";
  }>;
  surveyorRosterIds: string[];
  notes: string;
};

type WorkspaceProjectDetails = {
  clientName: string;
  address: string;
  notes: string;
  location: {
    addressLine1?: string;
    city?: string;
    region?: string;
    postalCode?: string;
    countryCode?: string;
    latitude: number | null;
    longitude: number | null;
  };
  contacts: readonly {
    id?: string | null;
    name: string;
    email: string | null;
    phone?: string | null;
    role?: "PRIMARY" | "ADDITIONAL";
  }[];
  surveyors: readonly {
    id?: string;
    kind?: "ROSTER" | "MEMBER";
    rosterId?: string | null;
    userId?: string | null;
    email?: string | null;
    assignedAt?: string | null;
  }[];
};

const STATE_AND_POSTAL_CODE = /^([A-Za-z]{2})\s+(\d{5}(?:-\d{4})?)$/;
const STATE_CODE = /^[A-Za-z]{2}$/;
const POSTAL_CODE = /^\d{5}(?:-\d{4})?$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function nonEmptyParts(value: string): string[] {
  return value.split(",").map((part) => part.trim()).filter(Boolean);
}

export function parseUsProjectAddress(value: string): UsProjectAddress | null {
  const parts = nonEmptyParts(value);
  if (parts.length < 3) return null;

  let region: string;
  let postalCode: string;
  let cityIndex: number;

  const combined = parts.at(-1)?.match(STATE_AND_POSTAL_CODE);
  if (combined) {
    region = combined[1].toUpperCase();
    postalCode = combined[2];
    cityIndex = parts.length - 2;
  } else {
    const postal = parts.at(-1) ?? "";
    const state = parts.at(-2) ?? "";
    if (!POSTAL_CODE.test(postal) || !STATE_CODE.test(state) || parts.length < 4) {
      return null;
    }
    region = state.toUpperCase();
    postalCode = postal;
    cityIndex = parts.length - 3;
  }

  const city = parts[cityIndex];
  const addressLine1 = parts.slice(0, cityIndex).join(", ");
  if (!addressLine1 || !city) return null;

  return { addressLine1, city, region, postalCode, countryCode: "US" };
}

export function projectDetailsDraftFromWorkspace(
  workspace: WorkspaceProjectDetails,
): ProjectDetailsDraft {
  return {
    clientName: workspace.clientName,
    address: workspace.address,
    latitude: workspace.location.latitude,
    longitude: workspace.location.longitude,
    contacts: workspace.contacts.map((contact, index) => ({
      key: contact.id ? `contact-${contact.id}` : `contact-new-${index}`,
      id: contact.id ?? null,
      name: contact.name,
      email: contact.email ?? "",
      phone: contact.phone ?? "",
    })),
    surveyorRosterIds: workspace.surveyors.flatMap((surveyor) => (
      surveyor.kind === "ROSTER" && surveyor.rosterId ? [surveyor.rosterId] : []
    )),
    notes: workspace.notes,
  };
}

function isValidCoordinatePair(latitude: number | null, longitude: number | null): boolean {
  if (latitude === null && longitude === null) return true;
  if (latitude === null || longitude === null) return false;
  return latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
}

export function validateProjectDetailsDraft(
  draft: ProjectDetailsDraft,
): ProjectDetailsValidationErrors {
  const errors: ProjectDetailsValidationErrors = {};

  if (!draft.clientName.trim()) errors.clientName = "Client Name is required.";
  if (!parseUsProjectAddress(draft.address)) errors.address = "Enter a complete US address.";
  if (!isValidCoordinatePair(draft.latitude, draft.longitude)) {
    errors.coordinates = "Location coordinates must be saved together.";
  }
  const contacts = draft.contacts.filter(hasContactValue);
  if (contacts.some((contact) => contact.email.trim() && !EMAIL.test(contact.email.trim()))) {
    errors.contacts = "Enter a valid contact email.";
  } else if (contacts.some((contact) => !contact.name.trim())) {
    errors.contacts = "Enter a contact name or remove the empty contact.";
  }
  if (new Set(draft.surveyorRosterIds).size !== draft.surveyorRosterIds.length) {
    errors.surveyors = "Each Surveyor can be assigned once.";
  }

  return errors;
}

export function projectDetailsUpdateInput(
  draft: ProjectDetailsDraft,
  expectedVersion: number,
): ProjectDetailsUpdateInput {
  const errors = validateProjectDetailsDraft(draft);
  if (Object.keys(errors).length > 0) {
    throw new Error("PROJECT_DETAILS_INVALID");
  }

  const address = parseUsProjectAddress(draft.address);
  if (!address) throw new Error("PROJECT_DETAILS_INVALID");

  return {
    expectedVersion,
    clientName: draft.clientName.trim(),
    site: {
      ...address,
      latitude: draft.latitude,
      longitude: draft.longitude,
    },
    contacts: draft.contacts.filter(hasContactValue).map((contact, index) => ({
      id: contact.id,
      name: contact.name.trim(),
      email: contact.email.trim() || null,
      phone: contact.phone.trim() || null,
      role: index === 0 ? "PRIMARY" : "ADDITIONAL",
    })),
    surveyorRosterIds: [...draft.surveyorRosterIds],
    notes: draft.notes.trim(),
  };
}

function hasContactValue(contact: ProjectDetailsContactDraft): boolean {
  return Boolean(
    contact.id || contact.name.trim() || contact.email.trim() || contact.phone.trim(),
  );
}
