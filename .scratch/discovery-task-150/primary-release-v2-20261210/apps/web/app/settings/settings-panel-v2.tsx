"use client";

import { useState } from "react";

import { ConnectedPricingSettings } from "./connected-pricing-settings";
import { OrganizationSurveyorRoster } from "./organization-surveyor-roster";
import { SettingsTabs } from "./settings-tabs";
import styles from "./workspace-settings.module.css";
import { useWorkspaceSettings } from "./use-workspace-settings";
import type { WorkspaceSettingsValues } from "./workspace-settings-model";
import { OrganizationPanel } from "./panels/organization-panel";
import { PreferencesPanel } from "./panels/preferences-panel";
import { SurveyPanel } from "./panels/survey-panel";
import { DiagramsPanel } from "./panels/diagrams-panel";
import { AccountPanel } from "./panels/account-panel";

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

const TAB_LABELS: Record<string, string> = {
  organization: "Organization",
  preferences: "Preferences",
  survey: "Site Surveys",
  "sign-codes": "Sign Codes",
  diagrams: "Diagrams",
  pricing: "Pricing",
  billing: "Billing",
  account: "Account",
};

export function SettingsPanelV2({
  activeTab,
  member,
  account,
}: Readonly<{
  activeTab: string;
  member: boolean;
  account: { name: string | null; email: string } | null;
}>) {
  const selected = TABS.includes(activeTab as (typeof TABS)[number])
    ? activeTab
    : "organization";
  const tabs = TABS.map((tab) => ({
    label: TAB_LABELS[tab] ?? tab,
    href: `/settings?tab=${tab}`,
  }));
  const settings = useWorkspaceSettings(member);

  return (
    <div className={styles.layout}>
      <SettingsTabs tabs={tabs} activeHref={`/settings?tab=${selected}`} />

      {selected === "pricing" ? (
        <ConnectedPricingSettings member={member} settingsTabs={tabs} />
      ) : selected === "billing" ? (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2>Billing</h2>
            <p>Subscription, receipts, usage, and billing contacts.</p>
          </div>
          <div className={styles.emptyNote}>
            Billing is managed by your workspace administrator. Contact support
            for plan changes and invoices.
          </div>
        </div>
      ) : selected === "sign-codes" ? (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2>Sign Codes</h2>
            <p>Local code sources and review defaults.</p>
          </div>
          <div className={styles.emptyNote}>
            Sign-code sources are configured per project during survey. Workspace-level
            code defaults are managed by your administrator.
          </div>
        </div>
      ) : (
        <>
          {selected === "organization" ? (
            <OrganizationPanel settings={settings} member={member}>
              <OrganizationSurveyorRoster member={member} />
            </OrganizationPanel>
          ) : selected === "preferences" ? (
            <PreferencesPanel settings={settings} member={member} />
          ) : selected === "survey" ? (
            <SurveyPanel settings={settings} member={member} />
          ) : selected === "diagrams" ? (
            <DiagramsPanel settings={settings} member={member} />
          ) : selected === "account" ? (
            <AccountPanel member={member} account={account} />
          ) : null}
        </>
      )}
    </div>
  );
}

export type SettingsHook = ReturnType<typeof useWorkspaceSettings>;
export type { WorkspaceSettingsValues };
