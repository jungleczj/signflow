/* eslint-disable @next/next/no-img-element -- dynamic API/SVG assets are not optimizable by next/image */
"use client";

import styles from "../workspace-settings.module.css";
import type { SettingsHook } from "../settings-panel-v2";

export function DiagramsPanel({
  settings,
  member,
}: Readonly<{ settings: SettingsHook; member: boolean }>) {
  const { values, patch, save, saveState } = settings;
  const diagrams = values.diagrams;
  const disabled = !member;

  async function uploadFor(id: string, file: File) {
    const form = new FormData();
    form.set("file", file);
    const entry = diagrams.find((item) => item.id === id);
    form.set("name", `Section diagram — ${entry?.name ?? file.name}`);
    form.set("tags", "diagram,section");
    try {
      const response = await fetch("/api/artwork-library", {
        method: "POST",
        body: form,
      });
      if (!response.ok) return;
      const body = (await response.json()) as { contentHash: string };
      patch((c) => ({
        ...c,
        diagrams: c.diagrams.map((item) =>
          item.id === id
            ? { ...item, contentHash: body.contentHash, fileName: file.name }
            : item,
        ),
      }));
    } catch {
      // leave the entry unchanged on upload failure
    }
  }

  return (
    <>
      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <h2>Section Detail Diagrams</h2>
          <p>Upload custom cross-section diagrams for each sign type. When set, these replace the system-generated diagrams on mockups and in proposals. PNG, JPEG, WebP, or SVG — max 10MB.</p>
        </div>
        <div className={styles.diagramList}>
          {diagrams.map((entry) => (
            <div key={entry.id} className={styles.diagramItem}>
              <div className={styles.diagramItemHead}>
                <span className={styles.diagramName}>{entry.name}</span>
                <label className={styles.smallButton}>
                  Upload
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden disabled={disabled}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void uploadFor(entry.id, file);
                    }} />
                </label>
              </div>
              {entry.contentHash ? (
                <div className={styles.diagramPreview}>
                  <img src={`/api/artwork-library/asset/${entry.contentHash}`} alt={`${entry.name} diagram`} />
                  <span className={styles.diagramFileName}>{entry.fileName}</span>
                  <button type="button" className={styles.smallButtonDanger} disabled={disabled}
                    onClick={() => patch((c) => ({
                      ...c,
                      diagrams: c.diagrams.map((item) =>
                        item.id === entry.id ? { ...item, contentHash: null, fileName: null } : item,
                      ),
                    }))}>Remove</button>
                </div>
              ) : (
                <label className={styles.diagramDropzone}>
                  <span className={styles.diagramDropzoneIcon}>▧</span>
                  <span className={styles.diagramDropzoneText}>No custom diagrams yet — system default will be used.</span>
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden disabled={disabled}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void uploadFor(entry.id, file);
                    }} />
                </label>
              )}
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
