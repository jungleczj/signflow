/* eslint-disable @next/next/no-img-element -- dynamic API/SVG assets are not optimizable by next/image */
"use client";

import { useEffect, useState } from "react";

import {
  assetUrl,
  fileExtension,
  formatDate,
  isSvg,
  removeBackgroundFromFile,
  type ArtworkItem,
  type SizePreset,
} from "./artwork-library-model";
import styles from "./artwork-library.module.css";

interface ProjectOption {
  id: string;
  name: string;
}

function useProjects(): ProjectOption[] {
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/projects?limit=100", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const body = (await response.json()) as unknown;
        const list = Array.isArray(body)
          ? body
          : ((body as { projects?: unknown[] })?.projects ?? []);
        if (controller.signal.aborted) return;
        setProjects(
          list
            .filter((p): p is Record<string, unknown> => typeof p === "object" && p !== null)
            .map((p) => ({
              id: String(p.id ?? ""),
              name: typeof p.name === "string" ? p.name : `Project ${p.id}`,
            })),
        );
      } catch {
        // keep empty project list
      }
    })();
    return () => controller.abort();
  }, []);
  return projects;
}

function Checkerboard({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className={styles.checkerboard}>{children}</div>;
}

/* ---------------------------- Details dialog ---------------------------- */

export function ArtworkDetailsDialog({
  item,
  member,
  onClose,
  onSaved,
}: Readonly<{
  item: ArtworkItem;
  member: boolean;
  onClose(): void;
  onSaved(): void;
}>) {
  const projects = useProjects();
  const [name, setName] = useState(item.name);
  const [tags, setTags] = useState(item.tags.join(", "));
  const [projectId, setProjectId] = useState(item.projectId ?? "");
  const [presets, setPresets] = useState<SizePreset[]>(item.sizePresets);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function addPreset() {
    setPresets((current) => [
      ...current,
      { id: `preset-${Date.now()}`, label: "", width: "", height: "" },
    ]);
  }

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/artwork-library/${item.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
          sizePresets: presets,
          projectId: projectId || null,
        }),
      });
      if (!response.ok) throw new Error("SAVE_FAILED");
      setMessage("Saved");
      onSaved();
    } catch {
      setMessage("Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setSaving(true);
    try {
      await fetch(`/api/artwork-library/${item.id}`, { method: "DELETE" });
      onSaved();
      onClose();
    } catch {
      setMessage("Delete failed");
      setSaving(false);
    }
  }

  return (
    <div className={styles.overlay} role="presentation" onMouseDown={onClose}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-label="Artwork Details"
        onMouseDown={(e) => e.stopPropagation()}>
        <div className={styles.dialogHead}>
          <h2>Artwork Details</h2>
          <button type="button" className={styles.closeButton} aria-label="Close" onClick={onClose}>×</button>
        </div>
        <p className={styles.dialogSub}>Manage metadata, project association, and reusable size presets.</p>

        <div className={styles.detailLayout}>
          <div className={styles.detailLeft}>
            <Checkerboard>
              <img src={assetUrl(item.contentHash)} alt={item.name} />
              <span className={styles.typeBadge}>{fileExtension(item)}</span>
            </Checkerboard>
            <div className={styles.buttonRow}>
              <a className={styles.smallButton} href={`${assetUrl(item.contentHash)}?download=1`}>
                Download Original
              </a>
              {isSvg(item) ? (
                <a className={styles.smallButton} href={`${assetUrl(item.contentHash)}?download=1`}>
                  Download SVG
                </a>
              ) : null}
            </div>
            <div className={styles.metaRow}>
              <span>{item.width && item.height ? `${item.width}×${item.height}` : fileExtension(item)}</span>
              <span>Added {formatDate(item.createdAt)}</span>
            </div>
            <div className={styles.statusBox}>
              <span className={styles.statusOk}>● {isSvg(item) ? "SVG ready" : "Artwork ready"}</span>
              {isSvg(item) ? <button type="button" className={styles.linkButton}>Re-vectorize</button> : null}
            </div>
          </div>

          <div className={styles.detailRight}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Name</span>
              <input className={styles.input} value={name} disabled={!member}
                onChange={(e) => setName(e.target.value)} />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Tags</span>
              <input className={styles.input} value={tags} placeholder="Add tags, comma-separated" disabled={!member}
                onChange={(e) => setTags(e.target.value)} />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Project Association</span>
              <select className={styles.select} value={projectId} disabled={!member}
                onChange={(e) => setProjectId(e.target.value)}>
                <option value="">No project</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <div className={styles.detailActions}>
              {message ? <span className={styles.saveNote}>{message}</span> : null}
              <button type="button" className={styles.primaryButton} disabled={!member || saving}
                onClick={() => void save()}>{saving ? "Saving…" : "Save Details"}</button>
            </div>
          </div>
        </div>

        <div className={styles.sectionDivider} />
        <div className={styles.presetsHead}>
          <h3>Size Presets</h3>
          <button type="button" className={styles.smallButton} disabled={!member} onClick={addPreset}>+ Add Preset</button>
        </div>
        {presets.length === 0 ? (
          <div className={styles.presetsEmpty}>No presets yet. Add your first size preset.</div>
        ) : (
          <div className={styles.presetList}>
            {presets.map((preset, index) => (
              <div key={preset.id} className={styles.presetRow}>
                <input className={styles.input} placeholder="Label (e.g. 12in × 8in)" value={preset.label} disabled={!member}
                  onChange={(e) => setPresets((c) => c.map((p, i) => i === index ? { ...p, label: e.target.value } : p))} />
                <input className={styles.input} placeholder="Width" value={preset.width} disabled={!member}
                  onChange={(e) => setPresets((c) => c.map((p, i) => i === index ? { ...p, width: e.target.value } : p))} />
                <input className={styles.input} placeholder="Height" value={preset.height} disabled={!member}
                  onChange={(e) => setPresets((c) => c.map((p, i) => i === index ? { ...p, height: e.target.value } : p))} />
                <button type="button" className={styles.iconButton} aria-label="Remove preset" disabled={!member}
                  onClick={() => setPresets((c) => c.filter((_, i) => i !== index))}>×</button>
              </div>
            ))}
          </div>
        )}
        <div className={styles.dialogFooter}>
          {member ? <button type="button" className={styles.dangerLink} disabled={saving} onClick={() => void remove()}>Delete artwork</button> : null}
          <button type="button" className={styles.smallButton} onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------- Upload dialog ---------------------------- */

function friendlyUploadError(code: string): string {
  if (code === "AUTHENTICATION_REQUIRED") {
    return "Your session has expired. Please sign in again.";
  }
  if (code === "ACTIVE_MEMBERSHIP_REQUIRED") {
    return "An active workspace membership is required to upload artwork.";
  }
  if (code === "BACKGROUND_REMOVAL_FAILED") {
    return "The background could not be removed from this image.";
  }
  return code;
}

export function UploadArtworkDialog({
  member,
  onClose,
  onUploaded,
}: Readonly<{
  member: boolean;
  onClose(): void;
  onUploaded(): void;
}>) {
  const projects = useProjects();
  const [file, setFile] = useState<File | null>(null);
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [tags, setTags] = useState("");
  const [projectId, setProjectId] = useState("");
  const [backgroundRemoved, setBackgroundRemoved] = useState(false);
  const [processingBackground, setProcessingBackground] = useState(false);
  const [presets, setPresets] = useState<SizePreset[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function selectFile(next: File | null) {
    setOriginalFile(next);
    setFile(next);
    setBackgroundRemoved(false);
    setError(null);
    setPreview(next ? URL.createObjectURL(next) : null);
    if (next && !name) setName(next.name.replace(/\.[^.]+$/, ""));
  }

  async function toggleBackground(enabled: boolean) {
    if (!originalFile || processingBackground) return;
    setError(null);
    if (!enabled) {
      setBackgroundRemoved(false);
      setFile(originalFile);
      setPreview(URL.createObjectURL(originalFile));
      return;
    }
    setProcessingBackground(true);
    try {
      const processed = await removeBackgroundFromFile(originalFile);
      setFile(processed.file);
      setBackgroundRemoved(true);
      setPreview(URL.createObjectURL(processed.file));
    } catch {
      setError("BACKGROUND_REMOVAL_FAILED");
      setBackgroundRemoved(false);
      setFile(originalFile);
      setPreview(URL.createObjectURL(originalFile));
    } finally {
      setProcessingBackground(false);
    }
  }

  async function upload() {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const uploadFile = file;
      const form = new FormData();
      form.set("file", uploadFile);
      form.set("name", name || uploadFile.name);
      form.set("tags", tags);
      form.set("projectId", projectId);
      form.set("sizePresets", JSON.stringify(presets));
      form.set("backgroundRemoved", String(backgroundRemoved));
      const response = await fetch("/api/artwork-library", {
        method: "POST",
        credentials: "same-origin",
        body: form,
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { code?: string };
        throw new Error(friendlyUploadError(body.code ?? "UPLOAD_FAILED"));
      }
      onUploaded();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "UPLOAD_FAILED");
      setUploading(false);
    }
  }

  return (
    <div className={styles.overlay} role="presentation" onMouseDown={onClose}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-label="Upload Artwork"
        onMouseDown={(e) => e.stopPropagation()}>
        <div className={styles.dialogHead}>
          <h2>Upload Artwork</h2>
          <button type="button" className={styles.closeButton} aria-label="Close" onClick={onClose}>×</button>
        </div>
        <p className={styles.dialogSub}>Add image or vector files to your artwork library.</p>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Artwork File</span>
          {file ? (
            <div className={styles.filePreviewBox}>
              <div className={`${styles.fileThumb} ${backgroundRemoved ? styles.transparentPreview : ""}`}>
                {preview ? <img src={preview} alt="Preview" /> : <span>▧</span>}
              </div>
              <div className={styles.fileMeta}>
                <span>{file.name}</span>
                <label className={styles.linkButton}>
                  Change
                  <input type="file" hidden accept=".png,.jpg,.jpeg,.webp,.svg,.pdf,.ai,.eps"
                    onChange={(e) => selectFile(e.target.files?.[0] ?? null)} />
                </label>
              </div>
            </div>
          ) : (
            <div className={styles.dropzone}>
              <span className={styles.dropIcon}>↑</span>
              <span className={styles.dropTitle}>Drag &amp; drop artwork files here</span>
              <span className={styles.dropHint}>Images, SVG, AI, EPS, and PDF supported</span>
              <span className={styles.dropBrowse}>or click to browse</span>
              <input type="file" hidden accept=".png,.jpg,.jpeg,.webp,.svg,.pdf,.ai,.eps"
                onChange={(e) => selectFile(e.target.files?.[0] ?? null)} />
            </div>
          )}
        </label>

        {file ? (
          <div className={styles.toggleRow}>
            <div>
              <div className={styles.toggleTitle}>Remove background</div>
              <div className={styles.toggleHint}>
                {processingBackground
                  ? "Removing the background from your image…"
                  : "Use our background removal tool before saving this artwork to your library."}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={backgroundRemoved}
              aria-label="Remove background"
              className={`${styles.switch} ${backgroundRemoved ? styles.on : ""}`}
              disabled={processingBackground}
              onClick={() => void toggleBackground(!backgroundRemoved)}
            />
          </div>
        ) : null}

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Name</span>
          <input className={styles.input} value={name} placeholder="Main storefront logo"
            onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Tags</span>
          <input className={styles.input} value={tags} placeholder="logo, monument, illuminated"
            onChange={(e) => setTags(e.target.value)} />
        </label>

        <div className={styles.field}>
          <span className={styles.fieldLabel}>Size Presets</span>
          <button type="button" className={styles.wideButton} onClick={() =>
            setPresets((c) => [...c, { id: `preset-${Date.now()}`, label: "", width: "", height: "" }])}>
            + Add Size Preset
          </button>
          {presets.map((preset, index) => (
            <div key={preset.id} className={styles.presetRow}>
              <input className={styles.input} placeholder="Label" value={preset.label}
                onChange={(e) => setPresets((c) => c.map((p, i) => i === index ? { ...p, label: e.target.value } : p))} />
              <input className={styles.input} placeholder="Width" value={preset.width}
                onChange={(e) => setPresets((c) => c.map((p, i) => i === index ? { ...p, width: e.target.value } : p))} />
              <input className={styles.input} placeholder="Height" value={preset.height}
                onChange={(e) => setPresets((c) => c.map((p, i) => i === index ? { ...p, height: e.target.value } : p))} />
            </div>
          ))}
        </div>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Associate with Project</span>
          <select className={styles.select} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">No project</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>

        {error ? <div className={styles.errorNote}>{error}</div> : null}
        <div className={styles.dialogFooter}>
          <button type="button" className={styles.smallButton} onClick={onClose}>Cancel</button>
          <button type="button" className={styles.primaryButton} disabled={!file || !member || uploading || processingBackground}
            onClick={() => void upload()}>{uploading ? "Uploading…" : processingBackground ? "Removing background…" : "Upload Artwork"}</button>
        </div>
      </div>
    </div>
  );
}
