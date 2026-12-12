"use client";

import { setSiteAppearance } from "../../theme-control";
import { setSiteLanguage, useSiteLanguage } from "../../site-language";
import styles from "../workspace-settings.module.css";
import type { SettingsHook } from "../settings-panel-v2";
import type { Appearance, Language } from "../workspace-settings-model";

export function PreferencesPanel({
  settings,
  member,
}: Readonly<{ settings: SettingsHook; member: boolean }>) {
  const { values, patch, save, saveState } = settings;
  const { t } = useSiteLanguage();
  const pref = values.preferences;
  const disabled = !member;

  function selectLanguage(language: Language) {
    if (disabled) return;
    setSiteLanguage(language);
    const next = {
      ...values,
      preferences: { ...pref, language },
    };
    patch(() => next);
    void save(next);
  }

  return (
    <>
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2>{t("appearance")}</h2>
          <p>{t("appearanceDesc")}</p>
        </div>
        <div className={styles.choiceGrid}>
          <AppearanceCard
            value="light" selected={pref.appearance === "light"} disabled={disabled}
            icon="☀" title={t("light")} subtitle={t("lightDesc")}
            onSelect={() => { setSiteAppearance("light"); patch((c) => ({ ...c, preferences: { ...c.preferences, appearance: "light" as Appearance } })); }} />
          <AppearanceCard
            value="dark" selected={pref.appearance === "dark"} disabled={disabled}
            icon="☾" title={t("dark")} subtitle={t("darkDesc")}
            onSelect={() => { setSiteAppearance("dark"); patch((c) => ({ ...c, preferences: { ...c.preferences, appearance: "dark" as Appearance } })); }} />
          <AppearanceCard
            value="system" selected={pref.appearance === "system"} disabled={disabled}
            icon="▣" title={t("system")} subtitle={t("systemDesc")}
            onSelect={() => { setSiteAppearance("system"); patch((c) => ({ ...c, preferences: { ...c.preferences, appearance: "system" as Appearance } })); }} />
        </div>
      </section>

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2>{t("language")}</h2>
          <p>{t("languageDesc")}</p>
        </div>
        <div className={`${styles.choiceGrid} ${styles.choiceGridTwo}`}>
          <button type="button" className={`${styles.choiceCard} ${styles.choiceLeft} ${pref.language === "en" ? styles.selected : ""}`}
            disabled={disabled}
            onClick={() => selectLanguage("en")}>
            {pref.language === "en" ? <span className={styles.choiceCheck}>✓</span> : null}
            <span className={styles.choiceTitle}>{t("englishNative")}</span>
            <span className={styles.choiceSubtitle}>{t("englishSub")}</span>
            <span className={styles.choiceSubtitle}>{t("englishDesc")}</span>
          </button>
          <button type="button" className={`${styles.choiceCard} ${styles.choiceLeft} ${pref.language === "es" ? styles.selected : ""}`}
            disabled={disabled}
            onClick={() => selectLanguage("es")}>
            {pref.language === "es" ? <span className={styles.choiceCheck}>✓</span> : null}
            <span className={styles.choiceTitle}>{t("spanishNative")}</span>
            <span className={styles.choiceSubtitle}>{t("spanishSub")}</span>
            <span className={styles.choiceSubtitle}>{t("spanishDesc")}</span>
          </button>
        </div>
      </section>

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2>{t("email")}</h2>
          <p>{t("emailDesc")}</p>
        </div>
        <div className={styles.toggleRow}>
          <div>
            <div className={styles.toggleTitle}>{t("newsletterTitle")}</div>
            <div className={styles.toggleHint}>{t("newsletterDesc")}</div>
          </div>
          <button type="button" className={`${styles.switch} ${pref.weeklyNewsletter ? styles.on : ""}`}
            role="switch" aria-checked={pref.weeklyNewsletter} aria-label="Weekly newsletter" disabled={disabled}
            onClick={() => patch((c) => ({ ...c, preferences: { ...c.preferences, weeklyNewsletter: !c.preferences.weeklyNewsletter } }))} />
        </div>
      </section>

      <div className={styles.saveBar}>
        {saveState === "saved" ? <span className={`${styles.saveStatus} ${styles.saveOk}`}>{t("saved")}</span> : null}
        {saveState === "error" ? <span className={`${styles.saveStatus} ${styles.saveErr}`}>{t("saveFailed")}</span> : null}
        <button type="button" className={styles.primaryButton} disabled={disabled || saveState === "saving"}
          onClick={() => void save()}>
          {saveState === "saving" ? t("saving") : t("saveChanges")}
        </button>
      </div>
    </>
  );
}

function AppearanceCard({
  value, selected, disabled, icon, title, subtitle, onSelect,
}: Readonly<{
  value: Appearance;
  selected: boolean;
  disabled: boolean;
  icon: string;
  title: string;
  subtitle: string;
  onSelect(): void;
}>) {
  return (
    <button type="button" data-value={value}
      className={`${styles.choiceCard} ${selected ? styles.selected : ""}`}
      disabled={disabled} onClick={onSelect}>
      {selected ? <span className={styles.choiceCheck}>✓</span> : null}
      <span className={styles.choiceIcon}>{icon}</span>
      <span className={styles.choiceTitle}>{title}</span>
      <span className={styles.choiceSubtitle}>{subtitle}</span>
    </button>
  );
}
