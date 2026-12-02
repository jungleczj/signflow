export type Appearance = "light" | "dark" | "system";
export type Language = "en" | "es";
export type UnitSystem = "imperial" | "metric";
export type ChecklistCompletion = "check-only" | "requires-note" | "requires-input";

export interface ChecklistItem {
  id: string;
  label: string;
  completion: ChecklistCompletion;
  instructions: string;
}

export interface SizePreset {
  id: string;
  label: string;
  width: string;
  height: string;
}

export interface DiagramEntry {
  id: string;
  name: string;
  contentHash: string | null;
  fileName: string | null;
}

/** Complete persisted workspace settings document. */
export interface WorkspaceSettingsValues {
  organization: {
    companyName: string;
    email: string;
    phone: string;
    address: string;
    website: string;
    logoHash: string | null;
    logoName: string | null;
    brandColor: string;
  };
  preferences: {
    appearance: Appearance;
    language: Language;
    weeklyNewsletter: boolean;
  };
  survey: {
    units: UnitSystem;
    checklist: ChecklistItem[];
  };
  diagrams: DiagramEntry[];
}

export const DIAGRAM_TYPES = [
  "Channel Letters",
  "Channel Shape",
  "Push-Through Letters",
  "Cabinet Sign",
  "Monument Sign",
  "Electrical",
] as const;

export function defaultChecklist(): ChecklistItem[] {
  return [
    {
      id: "photograph-main-elevation",
      label: "Photograph main elevation",
      completion: "check-only",
      instructions: "Optional details for the surveyor",
    },
    {
      id: "confirm-wall-surface-material",
      label: "Confirm wall surface material",
      completion: "requires-note",
      instructions: "Note down the wall material",
    },
  ];
}

export function defaultDiagramEntries(): DiagramEntry[] {
  return DIAGRAM_TYPES.map((name, index) => ({
    id: `diagram-${index + 1}`,
    name,
    contentHash: null,
    fileName: null,
  }));
}

export function defaultWorkspaceSettings(): WorkspaceSettingsValues {
  return {
    organization: {
      companyName: "",
      email: "",
      phone: "",
      address: "",
      website: "",
      logoHash: null,
      logoName: null,
      brandColor: "#3b82f6",
    },
    preferences: {
      appearance: "light",
      language: "en",
      weeklyNewsletter: false,
    },
    survey: {
      units: "imperial",
      checklist: defaultChecklist(),
    },
    diagrams: defaultDiagramEntries(),
  };
}

/** Merge persisted values over defaults so older/partial documents stay valid. */
export function mergeWorkspaceSettings(
  raw: unknown,
  organizationName?: string,
): WorkspaceSettingsValues {
  const base = defaultWorkspaceSettings();
  if (organizationName) base.organization.companyName = organizationName;
  if (typeof raw !== "object" || raw === null) return base;
  const value = raw as Record<string, unknown>;

  const org = value.organization as Record<string, unknown> | undefined;
  if (org && typeof org === "object") {
    base.organization = {
      companyName: text(org.companyName) || base.organization.companyName,
      email: text(org.email) ?? base.organization.email,
      phone: text(org.phone) ?? base.organization.phone,
      address: text(org.address) ?? base.organization.address,
      website: text(org.website) ?? base.organization.website,
      logoHash: text(org.logoHash) ?? base.organization.logoHash,
      logoName: text(org.logoName) ?? base.organization.logoName,
      brandColor: text(org.brandColor) || base.organization.brandColor,
    };
  }

  const pref = value.preferences as Record<string, unknown> | undefined;
  if (pref && typeof pref === "object") {
    base.preferences = {
      appearance: isOneOf(pref.appearance, ["light", "dark", "system"])
        ? pref.appearance
        : base.preferences.appearance,
      language: isOneOf(pref.language, ["en", "es"])
        ? pref.language
        : base.preferences.language,
      weeklyNewsletter:
        typeof pref.weeklyNewsletter === "boolean"
          ? pref.weeklyNewsletter
          : base.preferences.weeklyNewsletter,
    };
  }

  const survey = value.survey as Record<string, unknown> | undefined;
  if (survey && typeof survey === "object") {
    base.survey = {
      units: isOneOf(survey.units, ["imperial", "metric"])
        ? survey.units
        : base.survey.units,
      checklist: Array.isArray(survey.checklist)
        ? (survey.checklist as Record<string, unknown>[])
            .filter((item) => item && typeof item === "object")
            .map((item, index) => ({
              id: text(item.id) ?? `checklist-${index + 1}`,
              label: text(item.label) ?? "",
              completion: isOneOf(item.completion, ["check-only", "requires-note", "requires-input"])
                ? item.completion
                : "check-only",
              instructions: text(item.instructions) ?? "",
            }))
        : base.survey.checklist,
    };
  }

  if (Array.isArray(value.diagrams)) {
    const persisted = (value.diagrams as Record<string, unknown>[]).filter(
      (item) => item && typeof item === "object",
    );
    base.diagrams = defaultDiagramEntries().map((entry) => {
      const found = persisted.find((item) => text(item.id) === entry.id);
      if (!found) return entry;
      return {
        ...entry,
        contentHash: text(found.contentHash) ?? null,
        fileName: text(found.fileName) ?? null,
      };
    });
  }

  return base;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}
