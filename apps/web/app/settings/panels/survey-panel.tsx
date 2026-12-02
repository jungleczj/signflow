"use client";

import { useState } from "react";

import styles from "../workspace-settings.module.css";
import type { SettingsHook } from "../settings-panel-v2";
import type { ChecklistCompletion, UnitSystem } from "../workspace-settings-model";

const COMPLETION_OPTIONS: Readonly<{ value: ChecklistCompletion; label: string }>[] = [
  { value: "check-only", label: "Check only" },
  { value: "requires-note", label: "Requires note" },
  { value: "requires-input", label: "Requires input" },
];

function completionHint(value: ChecklistCompletion): string {
  if (value === "check-only") return "";
  return "Surveyor must add the required response before checking this step off.";
}

export function SurveyPanel({
  settings,
  member,
}: Readonly<{ settings: SettingsHook; member: boolean }>) {
  const { values, patch, save, saveState } = settings;
  const survey = values.survey;
  const disabled = !member;
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropId, setDropId] = useState<string | null>(null);

  function reorder(sourceId: string, targetId: string) {
    if (sourceId === targetId) return;
    patch((c) => {
      const list = [...c.survey.checklist];
      const from = list.findIndex((item) => item.id === sourceId);
      const to = list.findIndex((item) => item.id === targetId);
      if (from < 0 || to < 0) return c;
      const [moved] = list.splice(from, 1);
      list.splice(to, 0, moved!);
      return { ...c, survey: { ...c.survey, checklist: list } };
    });
  }

  function updateItem(id: string, changes: Record<string, unknown>) {
    patch((c) => ({
      ...c,
      survey: {
        ...c.survey,
        checklist: c.survey.checklist.map((item) =>
          item.id === id ? { ...item, ...changes } : item,
        ),
      },
    }));
  }

  function addItem() {
    patch((c) => ({
      ...c,
      survey: {
        ...c.survey,
        checklist: [
          ...c.survey.checklist,
          {
            id: `checklist-${crypto.randomUUID()}`,
            label: "New checklist item",
            completion: "check-only" as ChecklistCompletion,
            instructions: "",
          },
        ],
      },
    }));
  }

  function removeItem(id: string) {
    patch((c) => ({
      ...c,
      survey: {
        ...c.survey,
        checklist: c.survey.checklist.filter((item) => item.id !== id),
      },
    }));
  }

  return (
    <>
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2>Site Surveys</h2>
          <p>Configure the defaults your team starts with when capturing field measurements and checklist responses.</p>
        </div>
        <h3 className={styles.sectionTitle}>Survey defaults</h3>
        <p className={styles.sectionHint}>New measurement dialogs start with this system. Each measurement can still be switched before saving.</p>
        <div className={`${styles.choiceGrid} ${styles.choiceGridTwo}`}>
          <button type="button" className={`${styles.choiceCard} ${styles.choiceLeft} ${survey.units === "imperial" ? styles.selected : ""}`}
            disabled={disabled}
            onClick={() => patch((c) => ({ ...c, survey: { ...c.survey, units: "imperial" as UnitSystem } }))}>
            {survey.units === "imperial" ? <span className={styles.choiceCheck}>✓</span> : null}
            <span className={styles.choiceTitle}>Imperial</span>
            <span className={styles.choiceSubtitle}>Feet and inches for new survey measurements.</span>
          </button>
          <button type="button" className={`${styles.choiceCard} ${styles.choiceLeft} ${survey.units === "metric" ? styles.selected : ""}`}
            disabled={disabled}
            onClick={() => patch((c) => ({ ...c, survey: { ...c.survey, units: "metric" as UnitSystem } }))}>
            {survey.units === "metric" ? <span className={styles.choiceCheck}>✓</span> : null}
            <span className={styles.choiceTitle}>Metric</span>
            <span className={styles.choiceSubtitle}>Meters and centimeters for new survey measurements.</span>
          </button>
        </div>
      </section>

      <section className={styles.card}>
        <div className={styles.cardHeader} style={{ alignItems: "center" }}>
          <div>
            <h3 className={styles.sectionTitle}>Default checklist</h3>
            <p className={styles.sectionHint} style={{ marginBottom: 0 }}>These items appear as checkboxes on every project survey unless a project uses its own checklist.</p>
          </div>
          <button type="button" className={styles.addItemButton} disabled={disabled} onClick={addItem}>+ Add Item</button>
        </div>
        <div className={styles.checklist}>
          {survey.checklist.map((item) => (
            <div key={item.id}
              className={`${styles.checklistItem} ${dragId === item.id ? styles.dragging : ""} ${dropId === item.id ? styles.dropTarget : ""}`}
              draggable={!disabled}
              onDragStart={(e) => { setDragId(item.id); e.dataTransfer.effectAllowed = "move"; }}
              onDragOver={(e) => { e.preventDefault(); setDropId(item.id); e.dataTransfer.dropEffect = "move"; }}
              onDragLeave={() => setDropId((current) => (current === item.id ? null : current))}
              onDrop={(e) => { e.preventDefault(); if (dragId) reorder(dragId, item.id); setDragId(null); setDropId(null); }}
              onDragEnd={() => { setDragId(null); setDropId(null); }}>
              <div className={styles.checklistItemHead}>
                <span className={styles.dragHandle} aria-hidden="true" title="Drag to reorder">⠿</span>
                <input className={styles.checklistLabelInput} value={item.label} disabled={disabled}
                  onChange={(e) => updateItem(item.id, { label: e.target.value })} />
                <button type="button" className={styles.iconButton} aria-label="Remove item" disabled={disabled}
                  onClick={() => removeItem(item.id)}>🗑</button>
              </div>
              <div className={styles.checklistFields}>
                <div>
                  <span className={styles.checklistFieldLabel}>Completion</span>
                  <select className={styles.select} value={item.completion} disabled={disabled}
                    onChange={(e) => updateItem(item.id, { completion: e.target.value as ChecklistCompletion })}>
                    {COMPLETION_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className={styles.checklistFieldLabel}>Instructions</span>
                  <input className={styles.input} value={item.instructions} disabled={disabled}
                    onChange={(e) => updateItem(item.id, { instructions: e.target.value })} />
                </div>
              </div>
              {completionHint(item.completion) ? (
                <div className={styles.requiredNote}>▤ {completionHint(item.completion)}</div>
              ) : null}
            </div>
          ))}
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
