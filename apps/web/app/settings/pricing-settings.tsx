"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import styles from "./pricing-settings.module.css";

export const PRICING_DEFAULT_VALUES = {
  baseRate: "26",
  electrical: "500",
  raceway: "60",
  aluminumBase: "50",
  aluminumPerInch: "6",
  acrylicBase: "35",
  acrylicPerInch: "4",
  ledPerModule: "4",
  modulesPerLetter: "10",
  productionHours: "0.5",
  installationBaseHours: "4",
  installationPerLetterHours: "0.25",
  materialMarkup: "1.75",
  travelPerMile: "2",
  minimumCharge: "500",
  rushMultiplier: "1.5",
  productionHourlyRate: "65",
  installationHourlyRate: "95",
  designHourlyRate: "75",
} as const;
export type PricingFieldId = keyof typeof PRICING_DEFAULT_VALUES;
export type PricingSettingsValues = Readonly<Record<PricingFieldId, string>>;
export type PricingSettingsSnapshot = Readonly<{
  values: PricingSettingsValues;
  version: number;
}>;
export type PricingSettingsProps = Readonly<{
  settingsTabs: readonly Readonly<{ label: string; href: string }>[];
  initialValues?: PricingSettingsValues;
  initialVersion?: number;
  loading?: boolean;
  loadError?: string;
  onReload?: () => void;
  onSave?: (
    values: PricingSettingsValues,
    expectedVersion: number,
  ) => Promise<PricingSettingsSnapshot>;
}>;
type Section = "general" | "labor" | "channel-letters";
type Field = Readonly<{
  id: PricingFieldId;
  label: string;
  prefix?: string;
  suffix?: string;
  hint?: string;
}>;
const BASE_FIELDS: readonly Field[] = [
  { id: "baseRate", label: "Base rate per inch", prefix: "$" },
  { id: "electrical", label: "Electrical hookup", prefix: "$" },
  { id: "raceway", label: "Raceway per foot", prefix: "$" },
];
const MATERIALS: readonly Readonly<{
  label: string;
  fields: readonly Field[];
}>[] = [
  {
    label: "Aluminum returns",
    fields: [
      { id: "aluminumBase", label: "Base per letter", prefix: "$" },
      { id: "aluminumPerInch", label: "Per inch", prefix: "$" },
    ],
  },
  {
    label: "Acrylic faces",
    fields: [
      { id: "acrylicBase", label: "Base per letter", prefix: "$" },
      { id: "acrylicPerInch", label: "Per inch", prefix: "$" },
    ],
  },
  {
    label: "LED lighting",
    fields: [
      { id: "ledPerModule", label: "Per module", prefix: "$" },
      {
        id: "modulesPerLetter",
        label: "Modules per letter",
        suffix: "modules",
        hint: "Average module count.",
      },
    ],
  },
];
const HOURS: readonly Field[] = [
  { id: "productionHours", label: "Production per letter", suffix: "hrs" },
  { id: "installationBaseHours", label: "Installation base", suffix: "hrs" },
  {
    id: "installationPerLetterHours",
    label: "Installation per letter",
    suffix: "hrs",
  },
];
const GENERAL: readonly Field[] = [
  { id: "materialMarkup", label: "Material markup", suffix: "×" },
  {
    id: "travelPerMile",
    label: "Travel per mile",
    prefix: "$",
    hint: "Round-trip distance.",
  },
  { id: "minimumCharge", label: "Minimum job charge", prefix: "$" },
  { id: "rushMultiplier", label: "Rush multiplier", suffix: "×" },
];
const LABOR: readonly Field[] = [
  {
    id: "productionHourlyRate",
    label: "Production",
    prefix: "$",
    suffix: "/hr",
  },
  {
    id: "installationHourlyRate",
    label: "Installation",
    prefix: "$",
    suffix: "/hr",
  },
  { id: "designHourlyRate", label: "Design", prefix: "$", suffix: "/hr" },
];
const SECTIONS: Record<Section, string> = {
  general: "General",
  labor: "Labor Rates",
  "channel-letters": "Channel Letters",
};
const DEFERRED = [
  "Channel Shape",
  "Cabinet Signs",
  "Monument Signs",
  "Vinyl Graphics",
  "Dimensional Letters",
  "Pylon Signs",
  "Wayfinding & ADA",
  "Digital / LED Signs",
  "Other Signs",
];
const FIELD_IDS = Object.keys(PRICING_DEFAULT_VALUES) as PricingFieldId[];

export function validatePricingValues(
  values: PricingSettingsValues,
): Partial<Record<PricingFieldId, string>> {
  const errors: Partial<Record<PricingFieldId, string>> = {};
  for (const id of FIELD_IDS) {
    if (
      !/^\d+(?:\.\d{1,2})?$/.test(values[id]) ||
      Number(values[id]) > 9999999.99
    ) {
      errors[id] = "Enter a non-negative amount with up to 2 decimal places.";
    }
  }
  if (!/^\d+$/.test(values.modulesPerLetter))
    errors.modulesPerLetter = "Enter a whole number of modules.";
  for (const id of ["materialMarkup", "rushMultiplier"] as const) {
    if (!errors[id] && Number(values[id]) < 1)
      errors[id] = "Enter a multiplier of at least 1.";
  }
  return errors;
}

export function PricingSettings(props: PricingSettingsProps) {
  const [section, setSection] = useState<Section>("channel-letters");
  const [values, setValues] = useState<PricingSettingsValues>(
    props.initialValues ?? PRICING_DEFAULT_VALUES,
  );
  const [savedValues, setSavedValues] = useState<PricingSettingsValues>(
    props.initialValues ?? PRICING_DEFAULT_VALUES,
  );
  const [version, setVersion] = useState(props.initialVersion ?? 0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(false);
  const dirty = FIELD_IDS.some((id) => values[id] !== savedValues[id]);
  const errors = validatePricingValues(values);
  const invalid = Object.keys(errors).length > 0;
  const connected = Boolean(props.onSave);
  const inputDisabled = Boolean(props.loading || props.loadError || saving);

  async function save() {
    if (!props.onSave || saving || invalid || !dirty) return;
    setSaving(true);
    setSaved(false);
    setSaveError("");
    try {
      const result = await props.onSave(values, version);
      setValues(result.values);
      setSavedValues(result.values);
      setVersion(result.version);
      setSaved(true);
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : "Could not save pricing settings. Please retry.",
      );
    } finally {
      setSaving(false);
    }
  }
  function renderField(field: Field, group?: string) {
    const id = `pricing-${field.id}`;
    const error = errors[field.id];
    return (
      <label className={styles.field} htmlFor={id} key={id}>
        <span>{field.label}</span>
        <span className={styles.inputWrap}>
          {field.prefix ? <span aria-hidden="true">{field.prefix}</span> : null}
          <input
            id={id}
            type="text"
            inputMode={field.id === "modulesPerLetter" ? "numeric" : "decimal"}
            disabled={inputDisabled}
            value={values[field.id]}
            onChange={(event) => {
              setValues((current) => ({
                ...current,
                [field.id]: event.target.value,
              }));
              setSaved(false);
              setSaveError("");
            }}
            aria-label={group ? `${group}: ${field.label}` : field.label}
            aria-invalid={Boolean(error)}
            aria-describedby={
              error ? `${id}-error` : field.hint ? `${id}-hint` : undefined
            }
          />
          {field.suffix ? <span aria-hidden="true">{field.suffix}</span> : null}
        </span>
        {error ? (
          <small className={styles.fieldError} id={`${id}-error`}>
            {error}
          </small>
        ) : field.hint ? (
          <small id={`${id}-hint`}>{field.hint}</small>
        ) : null}
      </label>
    );
  }
  const navigation = (
    <nav className={styles.categoryNav} aria-label="Pricing categories">
      <div className={styles.navGroup}>
        <h2>Core</h2>
        {(["general", "labor"] as const).map((key) => (
          <button
            key={key}
            type="button"
            className={section === key ? styles.selected : undefined}
            aria-current={section === key ? "page" : undefined}
            onClick={() => setSection(key)}
          >
            {SECTIONS[key]}
          </button>
        ))}
      </div>
      <div className={styles.navGroup}>
        <h2>Sign types</h2>
        <button
          type="button"
          className={
            section === "channel-letters" ? styles.selected : undefined
          }
          aria-current={section === "channel-letters" ? "page" : undefined}
          onClick={() => setSection("channel-letters")}
        >
          Channel Letters
        </button>
        {DEFERRED.map((name) => (
          <button key={name} type="button" disabled>
            {name}
          </button>
        ))}
      </div>
      <div className={styles.navGroup}>
        <h2>Library</h2>
        <button type="button" disabled>
          Custom Materials
        </button>
        <p>
          Additional sign types and custom materials are planned for a later
          release.
        </p>
      </div>
    </nav>
  );
  return (
    <div className={styles.page} aria-busy={props.loading || saving}>
      <nav className={styles.settingsTabs} aria-label="Settings sections">
        {props.settingsTabs.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={
              tab.href === "/settings?tab=pricing" ? "page" : undefined
            }
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <header className={styles.heading}>
        <div>
          <h1>Pricing settings</h1>
          <p>Set default rates for labor, materials, and sign fabrication.</p>
        </div>
        <button
          className={styles.saveButton}
          type="button"
          onClick={() => void save()}
          disabled={!connected || inputDisabled || !dirty || invalid}
          aria-describedby="pricing-status"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <path d="M5 3h12l4 4v14H3V3h2Z" />
            <path d="M7 3v6h9V3M7 21v-8h10v8" />
          </svg>
          {saving ? "Saving…" : "Save changes"}
        </button>
      </header>
      <div className={styles.previewNote} id="pricing-status">
        <span className={styles.previewBadge}>
          {connected ? `Version ${version}` : "Configuration preview"}
        </span>
        <p>
          {connected
            ? "Updated defaults apply to future quotes. Existing quotes stay unchanged."
            : "Saving will be available when your organization price book is connected."}
        </p>
        <span className={styles.unsaved} role="status">
          {props.loading
            ? "Loading pricing settings…"
            : saving
              ? "Saving pricing settings…"
              : dirty
                ? "Unsaved changes"
                : saved
                  ? "Pricing settings saved"
                  : connected
                    ? "No unsaved changes"
                    : "Preview values · not saved"}
        </span>
      </div>
      {props.loadError || saveError ? (
        <div className={styles.errorBanner} role="alert">
          <p>{props.loadError || saveError}</p>
          {props.onReload ? (
            <button type="button" onClick={props.onReload}>
              Reload pricing settings
            </button>
          ) : null}
        </div>
      ) : null}
      <div className={styles.layout}>
        <aside className={styles.categories}>
          <div className={styles.desktopCategories}>{navigation}</div>
          <details className={styles.mobileCategories}>
            <summary>
              Pricing category <strong>{SECTIONS[section]}</strong>
              <Chevron />
            </summary>
            {navigation}
          </details>
        </aside>
        <section
          className={styles.card}
          aria-label={`${SECTIONS[section]} configuration`}
        >
          {section === "channel-letters" ? (
            <details className={styles.signDetails} open>
              <summary>
                <span>
                  <h2>Channel Letters</h2>
                  <p>Rates by vertical inch ($/inch)</p>
                </span>
                <Chevron />
              </summary>
              <div className={styles.threeColumns}>
                {BASE_FIELDS.map((field) => renderField(field))}
              </div>
              <Advanced title="Advanced material costs">
                <div className={styles.materialPanel}>
                  {MATERIALS.map((group) => (
                    <fieldset key={group.label}>
                      <legend>{group.label}</legend>
                      <div className={styles.twoColumns}>
                        {group.fields.map((field) =>
                          renderField(field, group.label),
                        )}
                      </div>
                    </fieldset>
                  ))}
                </div>
              </Advanced>
              <Advanced title="Advanced labor hours">
                <div className={`${styles.threeColumns} ${styles.laborPanel}`}>
                  {HOURS.map((field) => renderField(field))}
                </div>
              </Advanced>
            </details>
          ) : section === "general" ? (
            <>
              <header className={styles.sectionHeading}>
                <h2>General</h2>
                <p>Shared defaults for the pricing configuration.</p>
              </header>
              <label className={styles.field}>
                Currency
                <select aria-label="Currency" defaultValue="USD" disabled>
                  <option value="USD">USD — US Dollar ($)</option>
                </select>
              </label>
              <div className={styles.twoColumns}>
                {GENERAL.map((field) => renderField(field))}
              </div>
            </>
          ) : (
            <>
              <header className={styles.sectionHeading}>
                <h2>Labor Rates</h2>
                <p>Hourly defaults for production, installation, and design.</p>
              </header>
              <div className={styles.threeColumns}>
                {LABOR.map((field) => renderField(field))}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
function Advanced({
  title,
  children,
}: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <details className={styles.advanced} open>
      <summary>
        {title}
        <Chevron />
      </summary>
      {children}
    </details>
  );
}
function Chevron() {
  return (
    <svg
      className={styles.chevron}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    >
      <path d="m6 12 4-4 4 4" />
    </svg>
  );
}
