"use client";

import { useState } from "react";

import {
  capabilitiesForRole,
  displayRole,
  type Capabilities,
} from "../../src/lib/auth/role-capabilities";
import { useSiteLanguage, type TranslationKey } from "../site-language";

import { PlanUsageCard } from "../billing/plan-usage-card";
import { ConnectedPricingSettings } from "./connected-pricing-settings";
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

const TAB_LABEL_KEYS: Record<(typeof TABS)[number], TranslationKey> = {
  organization: "tabOrganization",
  preferences: "tabPreferences",
  survey: "tabSiteSurveys",
  "sign-codes": "tabSignCodes",
  diagrams: "tabDiagrams",
  pricing: "tabPricing",
  billing: "tabBilling",
  account: "tabAccount",
};

export function SettingsPanelV2({
  activeTab,
  member,
  account,
  role,
  capabilities,
}: Readonly<{
  activeTab: string;
  member: boolean;
  account: { name: string | null; email: string } | null;
  role?: string | null;
  capabilities?: Capabilities;
}>) {
  const selected = TABS.includes(activeTab as (typeof TABS)[number])
    ? activeTab
    : "organization";
  const { t } = useSiteLanguage();
  const roleCapabilities: Capabilities = capabilities ?? capabilitiesForRole(role);
  const tabs = TABS.map((tab) => ({
    label: t(TAB_LABEL_KEYS[tab]),
    href: `/settings?tab=${tab}`,
  }));
  const settings = useWorkspaceSettings(member);

  return (
    <div className={styles.layout}>
      <SettingsTabs tabs={tabs} activeHref={`/settings?tab=${selected}`} ariaLabel={t("settingsSections")} />

      {selected === "pricing" ? (
        <ConnectedPricingSettings member={member} />
      ) : selected === "billing" ? (
        <>
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <h2>{t("billingTitle")}</h2>
              <p>{t("billingDesc")}</p>
            </div>
            {member ? null : (
              <div className={styles.emptyNote}>{t("billingNote")}</div>
            )}
          </div>
          <PlanUsageCard member={member} canCancel={roleCapabilities.manageBilling} />
        </>
      ) : selected === "sign-codes" ? (
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h2>{t("signCodesTitle")}</h2>
            <p>{t("signCodesDesc")}</p>
          </div>
          <div className={styles.emptyNote}>
            {t("signCodesNote")}
          </div>
        </div>
      ) : (
        <>
          {selected === "organization" ? (
            <OrganizationPanel
              settings={settings}
              member={member}
              role={role}
              canManageMembers={roleCapabilities.manageMembers}
              roleLabel={displayRole(role)}
            />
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
