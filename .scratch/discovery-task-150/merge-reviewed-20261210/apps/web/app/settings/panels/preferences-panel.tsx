"use client";

import { setSiteAppearance } from "../../theme-control";
import styles from "../workspace-settings.module.css";
import type { SettingsHook } from "../settings-panel-v2";
import type { Appearance, Language } from "../workspace-settings-model";

export function PreferencesPanel({
  settings,
  member,
}: Readonly<{ settings: SettingsHook; member: boolean }>) {
  const { values, patch, save, saveState } = settings;
  const pref = values.preferences;
  const disabled = !member;

  return (
    <>
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2>Appearance</h2>
          <p>Choose how your workspace looks. This only affects your device.</p>
        </div>
        <div className={styles.choiceGrid}>
          <AppearanceCard
            value="light" selected={pref.appearance === "light"} disabled={disabled}
            icon="☀" title="Light" subtitle="A clean, bright interface"
            onSelect={() => { setSiteAppearance("light"); patch((c) => ({ ...c, preferences: { ...c.preferences, appearance: "light" as Appearance } })); }} />
          <AppearanceCard
            value="dark" selected={pref.appearance === "dark"} disabled={disabled}
            icon="☾" title="Dark" subtitle="Easy on the eyes in low light"
            onSelect={() => { setSiteAppearance("dark"); patch((c) => ({ ...c, preferences: { ...c.preferences, appearance: "dark" as Appearance } })); }} />
          <AppearanceCard
            value="system" selected={pref.appearance === "system"} disabled={disabled}
            icon="▣" title="System" subtitle="Follows your device settings"
            onSelect={() => { setSiteAppearance("system"); patch((c) => ({ ...c, preferences: { ...c.preferences, appearance: "system" as Appearance } })); }} />
        </div>
      </section>

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2>Language</h2>
          <p>Choose the language your workspace uses for your experience.</p>
        </div>
        <div className={`${styles.choiceGrid} ${styles.choiceGridTwo}`}>
          <button type="button" className={`${styles.choiceCard} ${styles.choiceLeft} ${pref.language === "en" ? styles.selected : ""}`}
            disabled={disabled}
            onClick={() => patch((c) => ({ ...c, preferences: { ...c.preferences, language: "en" as Language } }))}>
            {pref.language === "en" ? <span className={styles.choiceCheck}>✓</span> : null}
            <span className={styles.choiceTitle}>English</span>
            <span className={styles.choiceSubtitle}>English</span>
            <span className={styles.choiceSubtitle}>Use English for app navigation and interface text.</span>
          </button>
          <button type="button" className={`${styles.choiceCard} ${styles.choiceLeft} ${pref.language === "es" ? styles.selected : ""}`}
            disabled={disabled}
            onClick={() => patch((c) => ({ ...c, preferences: { ...c.preferences, language: "es" as Language } }))}>
            {pref.language === "es" ? <span className={styles.choiceCheck}>✓</span> : null}
            <span className={styles.choiceTitle}>Español</span>
            <span className={styles.choiceSubtitle}>Spanish</span>
            <span className={styles.choiceSubtitle}>Usar español para la navegación y los textos de la interfaz.</span>
          </button>
        </div>
      </section>

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2>Email</h2>
          <p>Product updates we send to your inbox.</p>
        </div>
        <div className={styles.toggleRow}>
          <div>
            <div className={styles.toggleTitle}>Vuely Weekly newsletter</div>
            <div className={styles.toggleHint}>A short email when we ship new features. Unsubscribe anytime.</div>
          </div>
          <button type="button" className={`${styles.switch} ${pref.weeklyNewsletter ? styles.on : ""}`}
            role="switch" aria-checked={pref.weeklyNewsletter} aria-label="Weekly newsletter" disabled={disabled}
            onClick={() => patch((c) => ({ ...c, preferences: { ...c.preferences, weeklyNewsletter: !c.preferences.weeklyNewsletter } }))} />
        </div>
      </section>

      <div className={styles.saveBar}>
        {saveState === "saved" ? <span className={`${styles.saveStatus} ${styles.saveOk}`}>Saved</span> : null}
        {saveState === "error" ? <span className={`${styles.saveStatus} ${styles.saveErr}`}>Save failed</span> : null}
        <button type="button" className={styles.primaryButton} disabled={disabled || saveState === "saving"}
          onClick={() => void save()}>
          {saveState === "saving" ? "Saving…" : "Save changes"}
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
