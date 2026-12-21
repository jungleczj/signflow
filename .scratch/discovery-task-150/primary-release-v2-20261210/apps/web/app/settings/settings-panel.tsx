"use client";

import { useState } from "react";

import { OrganizationSurveyorRoster } from "./organization-surveyor-roster";
import { ConnectedPricingSettings } from "./connected-pricing-settings";
import { SettingsTabs } from "./settings-tabs";
import styles from "./settings-tabs.module.css";

const TABS = [
  "organization",
  "preferences",
  "survey",
  "sign-codes",
  "diagrams",
  "pricing",
  "billing",
  "account",
] as const;

export function SettingsPanel({
  activeTab,
  member,
}: Readonly<{ activeTab: string; member: boolean }>) {
  const selected = TABS.includes(activeTab as (typeof TABS)[number])
    ? activeTab
    : "organization";
  const [saved, setSaved] = useState(false);
  const tabs = TABS.map((tab) => ({
    label: label(tab),
    href: `/settings?tab=${tab}`,
  }));

  if (selected === "pricing") {
    return <ConnectedPricingSettings member={member} settingsTabs={tabs} />;
  }

  return (
    <div className={styles.layout}>
      <SettingsTabs tabs={tabs} activeHref={`/settings?tab=${selected}`} />
      <header className="product-heading">
        <div>
          <span className="product-kicker">Workspace configuration</span>
          <h1>Settings</h1>
          <p>
            Manage organization defaults, survey behavior, pricing, billing, and
            your account.
          </p>
        </div>
      </header>
      <section className="settings-surface">
        <header>
          <div>
            <h2>{label(selected)}</h2>
            <p>{description(selected)}</p>
          </div>
          <span className="settings-status">
            {member ? "Workspace settings" : "Read-only preview"}
          </span>
        </header>
        {selected === "organization" ? (
          <>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setSaved(true);
              }}
            >
              <div className="settings-form-grid">
                <label>
                  Organization name
                  <input
                    disabled={!member}
                    placeholder={
                      member ? "Organization name" : "Sign in to load"
                    }
                  />
                </label>
                <label>
                  Default currency
                  <select disabled={!member} defaultValue="USD">
                    <option>USD</option>
                  </select>
                </label>
                <label>
                  Primary location
                  <input disabled={!member} placeholder="Shop location" />
                </label>
                <label>
                  Measurement system
                  <select disabled={!member} defaultValue="imperial">
                    <option value="imperial">Imperial</option>
                    <option value="metric">Metric</option>
                  </select>
                </label>
              </div>
              <div className="settings-actions">
                {saved ? (
                  <span role="status">Review state updated locally.</span>
                ) : null}
                <button
                  className="button primary"
                  type="submit"
                  disabled={!member}
                >
                  Save changes
                </button>
              </div>
            </form>
            <OrganizationSurveyorRoster member={member} />
          </>
        ) : (
          <SettingsPlaceholder tab={selected} member={member} />
        )}
      </section>
      <section className="danger-zone">
        <div>
          <h2>Danger Zone</h2>
          <p>
            Destructive workspace actions stay isolated from routine settings.
          </p>
        </div>
        <button className="button danger-ghost" type="button" disabled>
          Contact support
        </button>
      </section>
    </div>
  );
}

function SettingsPlaceholder({
  tab,
  member,
}: Readonly<{ tab: string; member: boolean }>) {
  return (
    <div className="settings-placeholder">
      <span aria-hidden="true">⌘</span>
      <h3>{label(tab)} controls</h3>
      <p>
        {member
          ? "This prototype preserves the information architecture; real mutations remain behind the existing product stage gate."
          : "Sign in with an active workspace to view and change these settings."}
      </p>
    </div>
  );
}

function label(value: string) {
  return value
    .split("-")
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ");
}

function description(tab: string) {
  const copy: Record<string, string> = {
    organization: "Identity, locations, currency, and measurement defaults.",
    preferences: "Theme, density, motion, and notification preferences.",
    survey: "Site survey checklists, units, and photo requirements.",
    "sign-codes": "Local code sources and review defaults.",
    diagrams: "Diagram labels, dimensions, and section-detail defaults.",
    pricing: "Organization price book, labor, materials, and margin rules.",
    billing: "Subscription, receipts, usage, and billing contacts.",
    account: "Your identity, security, and session preferences.",
  };
  return copy[tab] ?? copy.organization;
}
