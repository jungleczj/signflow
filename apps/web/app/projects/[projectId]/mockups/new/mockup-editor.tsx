"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { MockupPromptPlacement } from "@signflow/vertical-signage";

import { ApplicationShell } from "../../../../application-shell";
import type { AccountIdentity } from "../../../../../src/lib/auth/account-presentation";
import type { WorkspaceAccess } from "../../../../../src/lib/auth/workspace-access";
import {
  loadMockupWorkspace,
  uploadProjectAsset,
} from "../../../../../src/lib/projects/mockup-client";
import { currentCleanupBackground } from "../../../../../src/lib/projects/cleanup-background";
import {
  loadCleanupWorkspace,
  submitCleanupCommand,
} from "../../../../../src/lib/projects/cleanup-session-client";
import {
  originalProjectAssetUrl,
  projectAssetVariantUrl,
} from "../../../../../src/lib/projects/project-asset-url";
import {
  loadCurrentMockupGeneration,
  loadMockupGenerationJob,
  MockupGenerationClientError,
  submitMockupGeneration,
  type MockupGenerationJob,
} from "../../../../../src/lib/projects/mockup-generation-client";
import type {
  MockupAsset,
  MockupWorkspace,
} from "../../../../../src/lib/projects/mockup-read-model";
import {
  LIGHTING_OPTIONS,
  MATERIAL_OPTIONS,
  MockupSwitch,
  MockupColorPicker,
  MockupOptionPicker,
  MockupSourcePicker,
  MOUNT_OPTIONS,
  SIGN_TYPE_OPTIONS,
} from "../../project-mockup-composition";
import { useMockupCompositionPreferences } from "../../mockup-composition-preferences";
import { SignPinIcon, type SignAppearance } from "../../../sign-map-editor";
import { currentCoreMeasurementForPhoto } from "../../survey-status-model";
import { publishProjectArtifactChange } from "../../../../../src/lib/projects/project-artifacts-events";

import compositionStyles from "../../project-mockup-composition.module.css";
import styles from "./mockup-editor.module.css";
import {
  CleanupPhotoCanvas,
  type CleanupSessionAdapter,
} from "./cleanup-controls-session";
import { cleanupPhotoCanvasKey } from "./cleanup-ui-model";
import {
  artworkPlacementFromSavedGeneration,
  generationIdempotencyKey,
  generationPlacementForArtwork,
  generationSpecFromPreferences,
} from "./mockup-generation-input";

type Unit = "IN" | "FT" | "CM" | "M" | "PX";
type EditorStatus = "LOADING" | "READY" | "ERROR";
type PhotoZoomPlacement = Readonly<{ x: number; y: number; width: number }>;

function savedPhotoZoomPlacement(
  storageKey: string,
  artworkId: string,
): PhotoZoomPlacement | null {
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(storageKey) ?? "null",
    );
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return null;
    const value = (parsed as Record<string, unknown>)[artworkId];
    if (!value || typeof value !== "object" || Array.isArray(value))
      return null;
    const placement = value as Record<string, unknown>;
    const { x, y, width } = placement;
    if (
      typeof x !== "number" ||
      !Number.isFinite(x) ||
      x < 0 ||
      x > 1 ||
      typeof y !== "number" ||
      !Number.isFinite(y) ||
      y < 0 ||
      y > 1 ||
      typeof width !== "number" ||
      !Number.isFinite(width) ||
      width < 0.01 ||
      width > 0.9
    ) {
      return null;
    }
    return { x, y, width };
  } catch {
    return null;
  }
}

const UNITS: readonly Unit[] = ["IN", "FT", "CM", "M", "PX"];
const CLEANUP_ADAPTER: CleanupSessionAdapter = {
  load: loadCleanupWorkspace,
  submit: submitCleanupCommand,
};

const cleanupImageWarmPromises = new Map<string, Promise<void>>();

function warmCleanupImage(assetUrl: string): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  const existing = cleanupImageWarmPromises.get(assetUrl);
  if (existing) return existing;

  const image = new window.Image();
  image.decoding = "async";
  image.fetchPriority = "low";
  const pending = new Promise<void>((resolve, reject) => {
    image.onload = () => {
      void image.decode().then(resolve, reject);
    };
    image.onerror = () => reject(new Error("CLEANUP_IMAGE_PRELOAD_FAILED"));
    image.src = assetUrl;
  }).catch((error: unknown) => {
    cleanupImageWarmPromises.delete(assetUrl);
    throw error;
  });
  cleanupImageWarmPromises.set(assetUrl, pending);
  return pending;
}

function Icon({ name }: Readonly<{ name: "cleanup" | "group" | "chevron" }>) {
  if (name === "chevron")
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m6 9 6 6 6-6" />
      </svg>
    );
  if (name === "group")
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m10 13 4-4m-6.2 7.2-1.6 1.6a3 3 0 0 1-4.2-4.2l4-4a3 3 0 0 1 4.2 0m3.6-1.6 1.6-1.6a3 3 0 1 1 4.2 4.2l-4 4a3 3 0 0 1-4.2 0" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m4 20 10-10m-4-6 8 8M16 3v3m5 3h-3M4 10l2 2M3 17h3" />
    </svg>
  );
}

export function MockupDayNightToggle({
  mode,
  nightAvailable,
  onChange,
}: Readonly<{
  mode: "DAY" | "NIGHT";
  nightAvailable: boolean;
  onChange: (mode: "DAY" | "NIGHT") => void;
}>) {
  return (
    <div
      className={styles.displayModeSelector}
      role="group"
      aria-label="Mockup preview mode"
    >
      <button
        type="button"
        aria-pressed={mode === "DAY"}
        className={mode === "DAY" ? styles.activeDisplayMode : undefined}
        onClick={() => onChange("DAY")}
      >
        Day
      </button>
      <button
        type="button"
        aria-pressed={mode === "NIGHT"}
        className={mode === "NIGHT" ? styles.activeDisplayMode : undefined}
        disabled={!nightAvailable}
        onClick={() => onChange("NIGHT")}
      >
        Night
      </button>
    </div>
  );
}

export function MockupPlacementToggle({
  editing,
  disabled,
  onChange,
}: Readonly<{
  editing: boolean;
  disabled: boolean;
  onChange: (editing: boolean) => void;
}>) {
  return (
    <button
      type="button"
      className={`${styles.overlayButton} ${editing ? styles.adjustPlacementActive : ""}`}
      aria-label={
        editing
          ? "Finish adjusting 3D sign"
          : "Adjust 3D sign position and size"
      }
      aria-pressed={editing}
      disabled={disabled}
      title={
        editing
          ? "Finish adjusting the 3D sign"
          : "Adjust the 3D sign position and size"
      }
      onClick={() => onChange(!editing)}
    >
      {editing ? "Done" : "Adjust"}
    </button>
  );
}

export function gridLabel(hasCoreReference: boolean): string {
  return hasCoreReference ? "1ft grid" : "VISUAL_ONLY · No scale";
}

export function MockupCompositionPanel({
  projectId,
  signId,
  photoVersionId,
  signName,
  artworks,
  busy,
  uploading = false,
  uploadError,
  onUpload,
  onActiveArtworksChange,
}: Readonly<{
  projectId: string;
  signId: string;
  photoVersionId: string;
  signName: string;
  artworks: readonly MockupAsset[];
  busy: boolean;
  uploading?: boolean;
  uploadError: string | null;
  onUpload: (
    file: File,
    mode: "replace" | "append",
    photoVersionId: string,
  ) => Promise<string | null>;
  onActiveArtworksChange?: (artworks: readonly MockupAsset[]) => void;
}>) {
  const [activeArtworkIds, setActiveArtworkIds] = useState<string[]>(() =>
    artworks[0] ? [artworks[0].id] : [],
  );
  const [selectionLoaded, setSelectionLoaded] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const contentId = useId();
  const appendInput = useRef<HTMLInputElement>(null);
  const selectionKey = `signflow:mockup-artworks:${projectId}:${signId}:${photoVersionId}`;
  const { preferences, update, updateColor } =
    useMockupCompositionPreferences(projectId);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(selectionKey);
      const parsed: unknown = saved ? JSON.parse(saved) : null;
      const available = new Set(artworks.map((artwork) => artwork.id));
      const savedIds = Array.isArray(parsed)
        ? parsed.filter(
            (id): id is string => typeof id === "string" && available.has(id),
          )
        : [];
      setActiveArtworkIds(
        savedIds.length ? savedIds : artworks[0] ? [artworks[0].id] : [],
      );
    } catch {
      setActiveArtworkIds(artworks[0] ? [artworks[0].id] : []);
    }
    setSelectionLoaded(true);
  }, [artworks, selectionKey]);

  useEffect(() => {
    if (!selectionLoaded) return;
    try {
      window.localStorage.setItem(
        selectionKey,
        JSON.stringify(activeArtworkIds),
      );
    } catch {
      // Continue with the current in-memory selection if storage is unavailable.
    }
  }, [activeArtworkIds, selectionKey, selectionLoaded]);

  useEffect(() => {
    const available = new Set(artworks.map((artwork) => artwork.id));
    setActiveArtworkIds((current) => {
      const retained = current.filter((id) => available.has(id));
      return retained.length ? retained : artworks[0] ? [artworks[0].id] : [];
    });
  }, [artworks]);

  async function uploadArtwork(file: File, mode: "replace" | "append") {
    const assetId = await onUpload(file, mode, photoVersionId);
    if (!assetId) return;
    setActiveArtworkIds((current) =>
      mode === "replace" ? [assetId] : [...current, assetId],
    );
  }

  const activeArtworks = useMemo(
    () => artworks.filter((artwork) => activeArtworkIds.includes(artwork.id)),
    [activeArtworkIds, artworks],
  );
  useEffect(() => {
    onActiveArtworksChange?.(activeArtworks);
  }, [activeArtworks, onActiveArtworksChange]);
  const hasArtwork = activeArtworks.length > 0;
  return (
    <section
      className={compositionStyles.composition}
      aria-label="Composition"
      data-expanded={expanded}
    >
      <div className={compositionStyles.compositionHeader}>
        <h2>Composition</h2>
        <button
          type="button"
          className={compositionStyles.compositionToggle}
          aria-controls={contentId}
          aria-expanded={expanded}
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? "Collapse" : "Expand"}
          <span aria-hidden="true">{expanded ? "⌃" : "⌄"}</span>
        </button>
      </div>
      <div id={contentId} hidden={!expanded}>
        <div className={compositionStyles.sectionLabel}>Artwork</div>
        {hasArtwork ? (
          <div>
            {activeArtworks.map((artwork) => (
              <article
                className={compositionStyles.artworkCard}
                key={artwork.id}
              >
                <div className={compositionStyles.artworkTopRow}>
                  <div className={compositionStyles.identity}>
                    <span className={compositionStyles.thumbnail}>
                      <Image
                        src={projectAssetVariantUrl(
                          artwork.assetUrl,
                          "thumbnail",
                        )}
                        alt=""
                        fill
                        unoptimized
                        sizes="48px"
                      />
                    </span>
                    <MockupOptionPicker
                      label="Sign type"
                      options={SIGN_TYPE_OPTIONS}
                      defaultValue={preferences.signType}
                      onChange={(value) => update("signType", value)}
                    />
                  </div>
                  <div className={compositionStyles.artworkActions}>
                    <button type="button" aria-label="Crop artwork">
                      Crop
                    </button>
                    <button type="button" aria-label="Remove artwork">
                      ×
                    </button>
                  </div>
                </div>
                <p className={compositionStyles.dimensions}>
                  {artwork.widthPixels && artwork.heightPixels
                    ? `${artwork.widthPixels} × ${artwork.heightPixels} px`
                    : `Artwork for ${signName}`}
                </p>
                <div className={compositionStyles.fabrication}>
                  <div className={compositionStyles.sectionLabel}>
                    Fabrication
                  </div>
                  <div className={compositionStyles.selectors}>
                    <MockupOptionPicker
                      label="Lighting"
                      options={LIGHTING_OPTIONS}
                      defaultValue={preferences.lighting}
                      onChange={(value) => update("lighting", value)}
                    />
                    <MockupOptionPicker
                      label="Mount"
                      options={MOUNT_OPTIONS}
                      defaultValue={preferences.mount}
                      onChange={(value) => update("mount", value)}
                    />
                    <MockupOptionPicker
                      label="Material"
                      options={MATERIAL_OPTIONS}
                      defaultValue={preferences.material}
                      onChange={(value) => update("material", value)}
                    />
                  </div>
                  <div className={compositionStyles.fabricationGrid}>
                    {(
                      [
                        {
                          label: "Face",
                          color: "#000003",
                          enabledKey: "faceEnabled",
                          sourceKey: "faceSource",
                          colorKey: "faceColor",
                        },
                        {
                          label: "Return",
                          color: "#000000",
                          enabledKey: "returnEnabled",
                          sourceKey: "returnSource",
                          colorKey: "returnColor",
                        },
                        {
                          label: "LED",
                          color: "#FFFFFF",
                          enabledKey: "ledEnabled",
                          sourceKey: "ledSource",
                          colorKey: "ledColor",
                        },
                      ] as const
                    ).map(
                      ({ label, color, enabledKey, sourceKey, colorKey }) => (
                        <div
                          className={compositionStyles.fabricationCard}
                          key={label}
                        >
                          <MockupSwitch
                            label={`${label} fabrication`}
                            defaultChecked={preferences[enabledKey]}
                            onChange={(value) => update(enabledKey, value)}
                          />
                          <span className={compositionStyles.fabricationCopy}>
                            <strong>{label}</strong>
                            <MockupSourcePicker
                              label={`${label} color source`}
                              name={`${label.toLowerCase()}-source-${artwork.id}`}
                              defaultValue={preferences[sourceKey]}
                              onChange={(value) => update(sourceKey, value)}
                            />
                          </span>
                          <MockupColorPicker
                            label={`${label} color`}
                            defaultValue={preferences[colorKey] || color}
                            onChange={(value) =>
                              updateColor(sourceKey, colorKey, value)
                            }
                          />
                        </div>
                      ),
                    )}
                  </div>
                </div>
              </article>
            ))}
            <div className={compositionStyles.secondaryActions}>
              <label className={compositionStyles.uploadButton}>
                {uploading ? "Uploading…" : "Upload Artwork"}
                <input
                  className={compositionStyles.srOnly}
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml"
                  disabled={busy}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    if (file) void uploadArtwork(file, "replace");
                    event.currentTarget.value = "";
                  }}
                />
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => appendInput.current?.click()}
              >
                + Add another artwork
              </button>
              <input
                ref={appendInput}
                className={compositionStyles.srOnly}
                type="file"
                accept="image/png,image/jpeg,image/svg+xml"
                disabled={busy}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) void uploadArtwork(file, "append");
                  event.currentTarget.value = "";
                }}
              />
              <button type="button">Import from Library</button>
            </div>
          </div>
        ) : (
          <div className={compositionStyles.emptyArtwork}>
            <p>Add artwork or text to start building your sign</p>
            <div className={compositionStyles.emptyActions}>
              <label className={compositionStyles.uploadButton}>
                {uploading ? "Uploading…" : "Upload Artwork"}
                <input
                  className={compositionStyles.srOnly}
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml"
                  disabled={busy}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    if (file) void uploadArtwork(file, "replace");
                    event.currentTarget.value = "";
                  }}
                />
              </label>
              <button type="button">From Library</button>
              <button type="button">+ Add Text</button>
            </div>
            <span className={compositionStyles.requirement}>
              Enter text or upload logo
            </span>
          </div>
        )}
        {uploadError ? (
          <p className="form-message error" role="alert">
            {uploadError}
          </p>
        ) : null}
        <div className={compositionStyles.textLines}>
          <strong>Text Lines</strong>
          <button type="button">+ Add Line</button>
        </div>
      </div>
    </section>
  );
}

export function MockupNightViewCard({
  projectId = "preview",
  nightView,
  onNightViewChange,
}: Readonly<{
  projectId?: string;
  nightView?: boolean;
  onNightViewChange?: (enabled: boolean) => void;
}>) {
  const { preferences, update } = useMockupCompositionPreferences(projectId);
  const enabled = nightView ?? preferences.nightView;
  return (
    <section className={compositionStyles.nightView} aria-label="Night View">
      <span className={compositionStyles.moon} aria-hidden="true">
        ☾
      </span>
      <span className={compositionStyles.nightCopy}>
        <strong>Night View</strong>
        <span>Also generate an illuminated night version</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-label="Generate night view"
        aria-checked={enabled}
        onClick={() =>
          onNightViewChange
            ? onNightViewChange(!enabled)
            : update("nightView", !enabled)
        }
        className={compositionStyles.switch}
      >
        <i aria-hidden="true" />
      </button>
    </section>
  );
}

export function MockupGenerateActions({
  onGenerate,
  busy,
  hasSavedMockup,
  error,
}: Readonly<{
  onGenerate: () => void;
  busy: boolean;
  hasSavedMockup: boolean;
  error: string | null;
}>) {
  return (
    <div className={compositionStyles.generateActions}>
      <button
        type="button"
        className={compositionStyles.generateButton}
        onClick={onGenerate}
        disabled={busy}
        aria-busy={busy}
      >
        {busy
          ? "Generating mockup…"
          : hasSavedMockup
            ? "Update Mockup"
            : "Generate Mockup"}
      </button>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}

type GenerationViewState = Readonly<{
  photoKey: string;
  saved: MockupGenerationJob | null;
  pendingJobId: string | null;
  starting: boolean;
  error: string | null;
}>;

export function savedMockupImageUrl(
  job: MockupGenerationJob | null,
  cleanupVersionId: string | null,
  nightView: boolean,
): string | null {
  if (
    !job ||
    job.status !== "SUCCEEDED" ||
    job.cleanupVersionId !== cleanupVersionId
  )
    return null;
  return (nightView ? job.nightUrl : null) ?? job.dayUrl;
}

function storedJson(key: string): unknown {
  try {
    const value = window.localStorage.getItem(key);
    return value ? (JSON.parse(value) as unknown) : null;
  } catch {
    return null;
  }
}

function pendingMockupKey(photoKey: string): string {
  return `signflow:mockup-generation-pending:${photoKey}`;
}

function sameMockupPlacement(
  left: MockupPromptPlacement,
  right: MockupPromptPlacement,
): boolean {
  return (
    Math.abs(left.centerX - right.centerX) < 0.000001 &&
    Math.abs(left.centerY - right.centerY) < 0.000001 &&
    Math.abs(left.widthRatio - right.widthRatio) < 0.000001 &&
    Math.abs(left.rotationDegrees - right.rotationDegrees) < 0.000001
  );
}

function projectMetadataFromApi(value: unknown): {
  name: string | null;
  appearances: Record<string, SignAppearance>;
} {
  if (!value || typeof value !== "object")
    return { name: null, appearances: {} };
  const root = value as { project?: unknown; signs?: unknown };
  const project =
    root.project && typeof root.project === "object"
      ? (root.project as { client_name?: unknown; name?: unknown })
      : null;
  const name = [project?.client_name, project?.name].find(
    (candidate) => typeof candidate === "string" && candidate.trim(),
  );
  const appearances: Record<string, SignAppearance> = {};
  if (Array.isArray(root.signs)) {
    for (const candidate of root.signs) {
      if (!candidate || typeof candidate !== "object") continue;
      const sign = candidate as Record<string, unknown>;
      if (typeof sign.id !== "string" && typeof sign.id !== "number") continue;
      const id = String(sign.id);
      const shape = sign.pin_shape;
      appearances[id] = {
        id,
        name: typeof sign.name === "string" ? sign.name : "Sign",
        color:
          typeof sign.color === "string" && /^#[0-9a-f]{6}$/i.test(sign.color)
            ? sign.color
            : "#94A3B8",
        shape:
          shape === "WALL" ||
          shape === "MONUMENT" ||
          shape === "PYLON" ||
          shape === "DIAMOND"
            ? shape
            : "WALL",
        border:
          typeof sign.border === "boolean"
            ? sign.border
            : typeof sign.show_border === "boolean"
              ? sign.show_border
              : true,
        pinLabel:
          typeof sign.pin_label === "string" && sign.pin_label.trim()
            ? sign.pin_label.trim()
            : "S?",
      };
    }
  }
  return { name: typeof name === "string" ? name.trim() : null, appearances };
}

function fallbackAppearance(
  sign: MockupWorkspace["signs"][number],
  index: number,
): SignAppearance {
  return {
    id: sign.id,
    name: sign.name,
    color: "#94A3B8",
    shape: "WALL",
    border: true,
    pinLabel: `S${index + 1}`,
  };
}

export function MockupEditor({
  projectId,
  signId,
  access,
  accountIdentity,
}: Readonly<{
  projectId: string;
  signId: string;
  access: WorkspaceAccess;
  accountIdentity: AccountIdentity | null;
}>) {
  const canRead = access === "MEMBER" || access === "SESSION_PENDING";
  const [workspace, setWorkspace] = useState<MockupWorkspace | null>(null);
  const [projectName, setProjectName] = useState<string | null>(null);
  const [signAppearances, setSignAppearances] = useState<
    Record<string, SignAppearance>
  >({});
  const [status, setStatus] = useState<EditorStatus>(
    canRead ? "LOADING" : "READY",
  );
  const [error, setError] = useState<string | null>(null);
  const [artworkUploadBusy, setArtworkUploadBusy] = useState(false);
  const [artworkUploadError, setArtworkUploadError] = useState<string | null>(
    null,
  );
  const [previewArtworks, setPreviewArtworks] = useState<
    readonly MockupAsset[]
  >([]);
  const [generation, setGeneration] = useState<GenerationViewState | null>(
    null,
  );
  const [previewModeByPhoto, setPreviewModeByPhoto] = useState<
    Record<string, "DAY" | "NIGHT">
  >({});
  const [editingPlacementPhotoKey, setEditingPlacementPhotoKey] = useState<
    string | null
  >(null);
  const { preferences: displayPreferences, update: updateDisplayPreference } =
    useMockupCompositionPreferences(projectId);
  const generationStartRef = useRef(false);
  const [retry, setRetry] = useState(0);
  const [selectedSignId, setSelectedSignId] = useState(signId);
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [unit, setUnit] = useState<Unit>("IN");
  const [openMenu, setOpenMenu] = useState<"group" | null>(null);
  const [cleanupStatusTarget, setCleanupStatusTarget] =
    useState<HTMLDivElement | null>(null);
  const [cardControlsTarget, setCardControlsTarget] =
    useState<HTMLDivElement | null>(null);
  const [comparisonLabelsTarget, setComparisonLabelsTarget] =
    useState<HTMLElement | null>(null);
  const [photoZoomOpen, setPhotoZoomOpen] = useState(false);
  const [photoZoomPosition, setPhotoZoomPosition] = useState(0);
  const [photoZoomArtworks, setPhotoZoomArtworks] = useState<
    readonly Readonly<{
      id: string;
      assetUrl: string;
      x: number;
      y: number;
      width: number;
      heightRatio: number;
    }>[]
  >([]);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [naturalPhotoSize, setNaturalPhotoSize] = useState<{
    id: string;
    width: number;
    height: number;
  } | null>(null);
  const menuRoot = useRef<HTMLDivElement>(null);
  const groupTrigger = useRef<HTMLButtonElement>(null);
  const photoZoomTrigger = useRef<HTMLButtonElement>(null);
  const photoZoomCloseButton = useRef<HTMLButtonElement>(null);
  const photoZoomDialog = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const placementEditStartRef = useRef<MockupPromptPlacement | null>(null);

  useEffect(() => {
    if (!canRead) return;
    let active = true;
    const controller = new AbortController();
    void loadMockupWorkspace(projectId, { signal: controller.signal })
      .then((next) => {
        if (!active) return;
        setWorkspace(next);
        setStatus("READY");
        setError(null);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setStatus("ERROR");
        setError(
          reason instanceof Error ? reason.message : "MOCKUP_WORKSPACE_FAILED",
        );
      });
    void fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then(async (response) =>
        response.ok
          ? ((await response.json()) as { workspace?: unknown }).workspace
          : null,
      )
      .then((value) => {
        if (!active) return;
        const metadata = projectMetadataFromApi(value);
        setProjectName(metadata.name);
        setSignAppearances(metadata.appearances);
      })
      .catch(() => {
        /* The photo workspace remains usable if project metadata is unavailable. */
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [canRead, projectId, retry]);

  useEffect(() => {
    if (!openMenu) return;
    function onPointerDown(event: PointerEvent) {
      if (!menuRoot.current?.contains(event.target as Node)) setOpenMenu(null);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenMenu(null);
        groupTrigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenu]);

  useEffect(() => {
    if (!photoZoomOpen) return;
    const dialog = photoZoomDialog.current;
    if (!dialog) return;
    const trigger = photoZoomTrigger.current;
    if (!dialog.open) dialog.showModal();
    photoZoomCloseButton.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      window.requestAnimationFrame(() => {
        if (trigger?.isConnected) trigger.focus({ preventScroll: true });
      });
    };
  }, [photoZoomOpen]);

  const selectedSign =
    workspace?.signs.find((sign) => sign.id === selectedSignId) ?? null;
  const selectedPhoto =
    selectedSign?.photos.find((photo) => photo.id === selectedPhotoId) ??
    selectedSign?.photos[0] ??
    null;
  const photoArtworks = useMemo(
    () =>
      selectedSign && selectedPhoto
        ? selectedSign.artworks.filter(
            (artwork) =>
              artwork.photoVersionId == null ||
              artwork.photoVersionId === selectedPhoto.id,
          )
        : [],
    [selectedPhoto, selectedSign],
  );
  const initialCleanup =
    selectedSign && selectedPhoto
      ? currentCleanupBackground({
          cleanupSessionId: selectedPhoto.cleanupSessionId,
          activeCleanupVersionId: selectedPhoto.activeCleanupVersionId,
          cleanups: selectedSign.cleanups,
        })
      : null;
  const cleanPlateId = initialCleanup?.id ?? null;
  const currentSignId = selectedSign?.id;
  const currentPhotoId = selectedPhoto?.id;
  const generationPhotoKey =
    currentSignId && currentPhotoId
      ? `${projectId}:${currentSignId}:${currentPhotoId}:${cleanPlateId ?? "original"}`
      : null;
  const currentGeneration =
    generation?.photoKey === generationPhotoKey ? generation : null;
  const initialGeneratedPlacement = useMemo(
    () =>
      artworkPlacementFromSavedGeneration(currentGeneration?.saved?.placement),
    [currentGeneration?.saved?.placement],
  );
  const nightImageAvailable = Boolean(
    currentGeneration?.saved?.status === "SUCCEEDED" &&
      currentGeneration.saved.cleanupVersionId === cleanPlateId &&
      currentGeneration.saved.nightUrl,
  );
  const previewMode = generationPhotoKey
    ? (previewModeByPhoto[generationPhotoKey] ??
      (nightImageAvailable && displayPreferences.nightView ? "NIGHT" : "DAY"))
    : "DAY";
  const savedAfterImageUrl = savedMockupImageUrl(
    currentGeneration?.saved ?? null,
    cleanPlateId,
    previewMode === "NIGHT",
  );
  const placementEditAvailable =
    Boolean(savedAfterImageUrl) && previewArtworks.length === 1;
  const placementEditing =
    placementEditAvailable &&
    editingPlacementPhotoKey === generationPhotoKey &&
    !currentGeneration?.starting &&
    !currentGeneration?.pendingJobId;

  function changePreviewMode(mode: "DAY" | "NIGHT") {
    if (!generationPhotoKey || (mode === "NIGHT" && !nightImageAvailable))
      return;
    setPreviewModeByPhoto((current) => ({
      ...current,
      [generationPhotoKey]: mode,
    }));
  }

  useEffect(() => {
    if (!generationPhotoKey || !currentSignId || !currentPhotoId) return;
    const key = generationPhotoKey;
    const controller = new AbortController();
    let pendingJobId: string | null = null;
    try {
      const stored = window.sessionStorage.getItem(pendingMockupKey(key));
      if (stored && /^[1-9]\d{0,18}$/.test(stored)) pendingJobId = stored;
    } catch {
      // A running job remains readable through its server-side record.
    }
    setGeneration({
      photoKey: key,
      saved: null,
      pendingJobId,
      starting: false,
      error: null,
    });
    if (cleanPlateId) {
      void loadCurrentMockupGeneration(
        projectId,
        currentSignId,
        currentPhotoId,
        { signal: controller.signal },
      )
        .then(({ job }) => {
          if (
            controller.signal.aborted ||
            job?.cleanupVersionId !== cleanPlateId
          )
            return;
          setGeneration((current) =>
            current?.photoKey === key
              ? { ...current, saved: current.saved ?? job }
              : current,
          );
        })
        .catch(() => {
          // A page read must not block Cleanup or announce an old backend error.
        });
    }
    return () => controller.abort();
  }, [
    generationPhotoKey,
    cleanPlateId,
    projectId,
    currentSignId,
    currentPhotoId,
  ]);

  useEffect(() => {
    const jobId = currentGeneration?.pendingJobId;
    if (!generationPhotoKey || !jobId || !cleanPlateId) return;
    const key = generationPhotoKey;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let readFailures = 0;
    const read = async () => {
      try {
        const { job } = await loadMockupGenerationJob(projectId, jobId, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        readFailures = 0;
        if (job.cleanupVersionId !== cleanPlateId) {
          setGeneration((current) =>
            current?.photoKey === key
              ? { ...current, pendingJobId: null }
              : current,
          );
          return;
        }
        if (job.status === "QUEUED" || job.status === "RUNNING") {
          timer = setTimeout(() => void read(), 2_500);
          return;
        }
        if (job.status === "SUCCEEDED") {
          publishProjectArtifactChange(projectId);
        }
        try {
          window.sessionStorage.removeItem(pendingMockupKey(key));
        } catch {
          // Keep the UI result even if browser storage is unavailable.
        }
        setGeneration((current) =>
          current?.photoKey === key
            ? {
                ...current,
                saved: job.status === "SUCCEEDED" ? job : current.saved,
                pendingJobId: null,
                starting: false,
                error:
                  job.status === "SUCCEEDED"
                    ? null
                    : "Mockup could not be generated. Your saved image is unchanged.",
              }
            : current,
        );
      } catch {
        if (controller.signal.aborted) return;
        readFailures += 1;
        if (readFailures < 3) {
          timer = setTimeout(() => void read(), 2_500);
          return;
        }
        setGeneration((current) =>
          current?.photoKey === key
            ? {
                ...current,
                pendingJobId: null,
                error:
                  "Mockup status could not be checked. Reload to see the result.",
              }
            : current,
        );
      }
    };
    void read();
    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [
    generationPhotoKey,
    currentGeneration?.pendingJobId,
    cleanPlateId,
    projectId,
  ]);

  async function generateMockup(): Promise<void> {
    if (generationStartRef.current || currentGeneration?.pendingJobId) return;
    if (!selectedSign || !selectedPhoto || !generationPhotoKey) return;
    const key = generationPhotoKey;
    const fail = (message: string) =>
      setGeneration((current) =>
        current?.photoKey === key
          ? { ...current, starting: false, error: message }
          : current,
      );
    if (!cleanPlateId) {
      fail("Remove the existing sign before generating a mockup.");
      return;
    }
    if (previewArtworks.length !== 1) {
      fail("Select one uploaded artwork to generate a mockup.");
      return;
    }
    if (
      previewArtworks[0]?.photoVersionId != null &&
      previewArtworks[0].photoVersionId !== selectedPhoto.id
    ) {
      fail("Select artwork uploaded to this photo.");
      return;
    }
    setEditingPlacementPhotoKey(null);
    const artwork = previewArtworks[0];
    let command: Parameters<typeof submitMockupGeneration>[0];
    try {
      const savedPreferences = storedJson(
        `signflow:mockup-composition:${projectId}`,
      );
      const placements = storedJson(
        `signflow:mockup-artwork-placement:${projectId}:${selectedPhoto.id}`,
      );
      const spec = generationSpecFromPreferences(savedPreferences);
      const placement = generationPlacementForArtwork(placements, artwork.id);
      const preferenceRecord =
        savedPreferences && typeof savedPreferences === "object"
          ? (savedPreferences as { nightView?: unknown })
          : null;
      const draft = {
        projectId,
        signId: selectedSign.id,
        photoVersionId: selectedPhoto.id,
        cleanupVersionId: cleanPlateId,
        artworkVersionId: artwork.id,
        spec,
        placement,
        nightView:
          preferenceRecord?.nightView !== false ||
          Boolean(currentGeneration?.saved?.nightUrl),
      };
      const idempotencyKey = await generationIdempotencyKey(draft);
      command = { ...draft, idempotencyKey };
    } catch (error) {
      fail(
        error instanceof Error &&
          error.message === "MOCKUP_BACKER_SPEC_REQUIRED"
          ? "Choose another mount before generating this mockup."
          : "Check the selected mockup settings and try again.",
      );
      return;
    }
    generationStartRef.current = true;
    setGeneration((current) =>
      current?.photoKey === key
        ? { ...current, starting: true, error: null }
        : current,
    );
    try {
      const started = await submitMockupGeneration(command);
      try {
        window.sessionStorage.setItem(pendingMockupKey(key), started.jobId);
      } catch {
        // The server-side job still continues if browser storage is unavailable.
      }
      setGeneration((current) =>
        current?.photoKey === key
          ? {
              ...current,
              pendingJobId: started.jobId,
              starting: false,
              error: null,
            }
          : current,
      );
    } catch (error) {
      const code =
        error instanceof MockupGenerationClientError ? error.code : null;
      fail(
        code === "MOCKUP_SCHEMA_NOT_DEPLOYED" ||
          code === "MOCKUP_MODEL_NOT_APPROVED"
          ? "Mockup generation is not available yet. Your saved image is unchanged."
          : code === "MOCKUP_JOB_ALREADY_RUNNING"
            ? "A mockup is already being generated for this photo."
            : code === "MOCKUP_PREVIOUS_RESULT_UNCONFIRMED"
              ? "A previous mockup is still being checked. Your saved image is unchanged."
              : "Mockup could not be started. Your saved image is unchanged.",
      );
    } finally {
      generationStartRef.current = false;
    }
  }
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const { width: stageWidth } = stage.getBoundingClientRect();
      const isNarrow = window.matchMedia("(max-width: 767px)").matches;
      const width = Math.max(1, stageWidth - (isNarrow ? 120 : 140));
      const height = window.innerHeight * (isNarrow ? 0.7 : 0.72);
      setStageSize((current) =>
        current.width === width && current.height === height
          ? current
          : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [selectedPhoto?.id]);
  const naturalSize =
    selectedPhoto && naturalPhotoSize?.id === selectedPhoto.id
      ? naturalPhotoSize
      : null;
  const photoWidth = naturalSize?.width ?? selectedPhoto?.widthPixels ?? null;
  const photoHeight =
    naturalSize?.height ?? selectedPhoto?.heightPixels ?? null;
  const photoScale =
    photoWidth && photoHeight && stageSize.width && stageSize.height
      ? Math.min(stageSize.width / photoWidth, stageSize.height / photoHeight)
      : null;
  const fittedPhotoSize =
    photoScale && photoWidth && photoHeight
      ? { width: photoWidth * photoScale, height: photoHeight * photoScale }
      : undefined;
  const zoomBeforeImageUrl = selectedPhoto
    ? originalProjectAssetUrl(selectedPhoto.assetUrl)
    : null;
  const zoomAfterImageUrl = selectedPhoto
    ? originalProjectAssetUrl(
        savedAfterImageUrl ??
          initialCleanup?.assetUrl ??
          selectedPhoto.assetUrl,
      )
    : null;
  const zoomCanCompare = Boolean(
    (savedAfterImageUrl || initialCleanup?.assetUrl) &&
      zoomBeforeImageUrl !== zoomAfterImageUrl,
  );

  function openPhotoZoom() {
    if (!selectedPhoto) return;
    const showEditableArtwork = Boolean(
      initialCleanup?.assetUrl && !savedAfterImageUrl,
    );
    const artworkPlacementKey = `signflow:mockup-artwork-placement:${projectId}:${selectedPhoto.id}`;
    setPhotoZoomArtworks(
      showEditableArtwork
        ? previewArtworks.map((artwork, index) => {
            const savedPlacement = savedPhotoZoomPlacement(
              artworkPlacementKey,
              artwork.id,
            );
            const placement = savedPlacement ?? {
              x: (index + 0.5) / previewArtworks.length,
              y: 0.35,
              width: 0.62 / previewArtworks.length,
            };
            return {
              id: artwork.id,
              assetUrl: originalProjectAssetUrl(artwork.assetUrl),
              ...placement,
              heightRatio:
                Math.max(1, artwork.heightPixels ?? 400) /
                Math.max(1, artwork.widthPixels ?? 1000),
            };
          })
        : [],
    );
    setPhotoZoomPosition(0);
    photoZoomTrigger.current?.focus({ preventScroll: true });
    setPhotoZoomOpen(true);
  }

  function closePhotoZoom() {
    setPhotoZoomOpen(false);
  }

  const referenceMeasurement = selectedPhoto
    ? currentCoreMeasurementForPhoto(
        selectedSign ?? undefined,
        selectedPhoto.id,
      )
    : null;
  const photoChoices = useMemo(
    () =>
      workspace?.signs.flatMap((sign, index) =>
        sign.photos.map((photo, photoIndex) => ({
          sign,
          photo,
          appearance:
            signAppearances[sign.id] ?? fallbackAppearance(sign, index),
          photoIndex,
        })),
      ) ?? [],
    [workspace, signAppearances],
  );
  const currentAppearance = selectedSign
    ? (signAppearances[selectedSign.id] ??
      fallbackAppearance(
        selectedSign,
        workspace?.signs.findIndex((sign) => sign.id === selectedSign.id) ?? 0,
      ))
    : null;
  const projectHref = `/projects/${encodeURIComponent(projectId)}?stage=mockups`;

  async function uploadArtwork(
    file: File,
    photoVersionId: string,
  ): Promise<string | null> {
    if (!selectedSign || selectedPhoto?.id !== photoVersionId) return null;
    setArtworkUploadBusy(true);
    setArtworkUploadError(null);
    try {
      const assetId = await uploadProjectAsset({
        projectId,
        signId: selectedSign.id,
        photoVersionId,
        kind: "ARTWORK",
        file,
      });
      const next = await loadMockupWorkspace(projectId);
      setWorkspace(next);
      setStatus("READY");
      return assetId;
    } catch (reason) {
      setArtworkUploadError(
        reason instanceof Error
          ? reason.message
          : "PROJECT_ASSET_UPLOAD_FAILED",
      );
      return null;
    } finally {
      setArtworkUploadBusy(false);
    }
  }

  return (
    <ApplicationShell
      active="projects"
      organizationName="SignFlow"
      organizationRole={access === "MEMBER" ? "member" : "read only"}
      breadcrumb={["Projects", projectName ?? "Project", "New mockup"]}
      access={access}
      accountIdentity={accountIdentity}
      signInNext={projectHref}
      variant="project-reference"
      forceLight
    >
      <main className={styles.workspace}>
        <header className={styles.heading}>
          <Link className={styles.backLink} href={projectHref}>
            ← Back to Project
          </Link>
          {currentAppearance ? (
            <SignPinIcon
              className={styles.pin}
              color={currentAppearance.color}
              label={currentAppearance.pinLabel}
              shape={currentAppearance.shape}
              border={currentAppearance.border}
            />
          ) : null}
          <h1>{selectedSign?.name ?? "New mockup"}</h1>
          {selectedSign ? (
            <>
              <span className={styles.slash} aria-hidden="true">
                /
              </span>
              <span className={styles.mockupName}>Mockup 1</span>
            </>
          ) : null}
        </header>
        {status === "LOADING" ? (
          <div className={styles.message} role="status">
            Loading project photos…
          </div>
        ) : null}
        {!canRead ? (
          <div className={styles.message} role="status">
            <h2>Project access required</h2>
            <p>
              Sign in and select an active workspace to view this project’s
              photos.
            </p>
            <Link href={`/sign-in?next=${encodeURIComponent(projectHref)}`}>
              Sign in
            </Link>
          </div>
        ) : null}
        {status === "ERROR" ? (
          <div className={styles.message} role="alert">
            <h2>Photos could not be loaded</h2>
            <p>{error}</p>
            <button
              type="button"
              onClick={() => {
                setStatus("LOADING");
                setRetry((value) => value + 1);
              }}
            >
              Retry
            </button>
          </div>
        ) : null}
        {status === "READY" && workspace && !selectedSign ? (
          <div className={styles.message} role="status">
            <h2>Sign not found</h2>
            <p>This sign is not in the project’s current Mockup workspace.</p>
            <Link href={projectHref}>Back to Mockups</Link>
          </div>
        ) : null}
        {status === "READY" && selectedSign && !selectedPhoto ? (
          <div className={styles.message} role="status">
            <h2>No site photo for {selectedSign.name}</h2>
            <p>Add a real photo in Survey before starting this mockup.</p>
            <Link
              href={`/projects/${encodeURIComponent(projectId)}?stage=survey`}
            >
              Open Survey
            </Link>
          </div>
        ) : null}

        {status === "READY" && selectedSign && selectedPhoto ? (
          <section
            ref={setComparisonLabelsTarget}
            className={styles.stage}
            aria-label={`Photo for ${selectedSign.name}`}
            aria-busy={Boolean(
              currentGeneration?.starting || currentGeneration?.pendingJobId,
            )}
            style={
              fittedPhotoSize ? { height: fittedPhotoSize.height } : undefined
            }
          >
            <div className={styles.cardHeader}>
              <div
                ref={setCardControlsTarget}
                className={styles.cleanupControlsSlot}
              />
              <div className={styles.topControls} ref={menuRoot}>
                <MockupDayNightToggle
                  mode={previewMode}
                  nightAvailable={nightImageAvailable}
                  onChange={changePreviewMode}
                />
                {placementEditAvailable ? (
                  <MockupPlacementToggle
                    editing={placementEditing}
                    disabled={Boolean(
                      currentGeneration?.starting ||
                        currentGeneration?.pendingJobId,
                    )}
                    onChange={(editing) => {
                      const artwork = previewArtworks[0];
                      if (editing) {
                        try {
                          placementEditStartRef.current =
                            currentGeneration?.saved?.placement ??
                            (artwork
                              ? generationPlacementForArtwork(
                                  storedJson(
                                    `signflow:mockup-artwork-placement:${projectId}:${selectedPhoto.id}`,
                                  ),
                                  artwork.id,
                                )
                              : null);
                        } catch {
                          placementEditStartRef.current = null;
                        }
                        setEditingPlacementPhotoKey(generationPhotoKey);
                        return;
                      }

                      setEditingPlacementPhotoKey(null);
                      const startingPlacement = placementEditStartRef.current;
                      placementEditStartRef.current = null;
                      if (!startingPlacement || !artwork) return;
                      try {
                        const latestPlacement = generationPlacementForArtwork(
                          storedJson(
                            `signflow:mockup-artwork-placement:${projectId}:${selectedPhoto.id}`,
                          ),
                          artwork.id,
                        );
                        if (
                          !sameMockupPlacement(
                            startingPlacement,
                            latestPlacement,
                          )
                        ) {
                          void generateMockup();
                        }
                      } catch {
                        // The regular Generate/Update action reports invalid drafts.
                      }
                    }}
                  />
                ) : null}
                <div
                  className={`${styles.controlWithPopover} ${styles.groupControl}`}
                >
                  <button
                    ref={groupTrigger}
                    className={styles.overlayButton}
                    type="button"
                    aria-expanded={openMenu === "group"}
                    aria-controls="mockup-group-menu"
                    onClick={() =>
                      setOpenMenu(openMenu === "group" ? null : "group")
                    }
                  >
                    <Icon name="group" /> Group
                  </button>
                  {openMenu === "group" ? (
                    <div
                      id="mockup-group-menu"
                      className={styles.popover}
                      role="status"
                    >
                      <strong>{selectedSign.name}</strong>
                      <p>
                        This photo belongs to this Sign. Group editing is not
                        available in this editor.
                      </p>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
            <div ref={stageRef} className={styles.mediaWell}>
              <div className={styles.photoFrame} style={fittedPhotoSize}>
                <CleanupPhotoCanvas
                  key={cleanupPhotoCanvasKey(
                    projectId,
                    selectedSign.id,
                    selectedPhoto.id,
                  )}
                  projectId={projectId}
                  signId={selectedSign.id}
                  photoVersionId={selectedPhoto.id}
                  assetUrl={selectedPhoto.assetUrl}
                  initialCleanupKnown={
                    selectedPhoto.cleanupSessionId !== undefined
                  }
                  initialCleanupAssetUrl={initialCleanup?.assetUrl ?? null}
                  initialCleanupCanStart={
                    selectedPhoto.cleanupSessionId === null &&
                    workspace?.imageCleanup?.available === true
                  }
                  afterArtworks={previewArtworks}
                  generatedAfterUrl={savedAfterImageUrl}
                  editGeneratedPlacement={placementEditing}
                  initialGeneratedPlacement={initialGeneratedPlacement}
                  onGeneratedImageError={() =>
                    setGeneration((current) =>
                      current?.photoKey === generationPhotoKey
                        ? {
                            ...current,
                            saved: null,
                            error:
                              "Saved mockup image could not be loaded. Reload to retry.",
                          }
                        : current,
                    )
                  }
                  onPhotoClick={openPhotoZoom}
                  width={photoWidth}
                  height={photoHeight}
                  signName={selectedSign.name}
                  adapter={CLEANUP_ADAPTER}
                  onImageLoad={(width, height) =>
                    setNaturalPhotoSize({ id: selectedPhoto.id, width, height })
                  }
                  onCommitted={() => setRetry((value) => value + 1)}
                  statusTarget={cleanupStatusTarget}
                  controlsTarget={cardControlsTarget}
                  comparisonLabelsTarget={comparisonLabelsTarget}
                />
                <button
                  ref={photoZoomTrigger}
                  type="button"
                  className={styles.photoZoomTrigger}
                  aria-label="Open enlarged photo"
                  title="Open enlarged photo"
                  onClick={openPhotoZoom}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="10.8" cy="10.8" r="6.6" />
                    <path d="m16 16 4.5 4.5M10.8 7.7v6.2M7.7 10.8h6.2" />
                  </svg>
                </button>
              </div>
            </div>
            <div className={styles.cardFooter}>
              <div className={styles.bottomControls}>
                <span
                  className={styles.gridBadge}
                  title={
                    referenceMeasurement?.accuracy ===
                    "CALIBRATION_REVIEW_REQUIRED"
                      ? "Field reference; calibration review required before firm dimensions."
                      : undefined
                  }
                >
                  {gridLabel(referenceMeasurement !== null)}
                </span>
                <div
                  className={styles.unitSelector}
                  role="group"
                  aria-label="Display unit"
                >
                  {UNITS.map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      aria-pressed={unit === choice}
                      className={unit === choice ? styles.activeUnit : ""}
                      onClick={() => setUnit(choice)}
                    >
                      {choice}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {currentGeneration?.starting || currentGeneration?.pendingJobId ? (
              <div
                className={styles.generationOverlay}
                data-testid="mockup-generation-overlay"
                role="status"
                aria-live="polite"
              >
                <span className={styles.generationOverlayMessage}>
                  <span
                    className={styles.generationSpinner}
                    aria-hidden="true"
                  />
                  Generating your 3D sign… This may take a few minutes.
                </span>
              </div>
            ) : null}
          </section>
        ) : null}

        <div className={styles.footer}>
          <div
            ref={setCleanupStatusTarget}
            className={styles.cleanupStatusSlot}
          />
          <div
            className={styles.thumbnails}
            role="group"
            aria-label="Project site photos"
          >
            {photoChoices.map(({ sign, photo, appearance, photoIndex }) => {
              const selected =
                selectedSign?.id === sign.id && selectedPhoto?.id === photo.id;
              const savedCleanup = currentCleanupBackground({
                cleanupSessionId: photo.cleanupSessionId,
                activeCleanupVersionId: photo.activeCleanupVersionId,
                cleanups: sign.cleanups,
              });
              const warmSavedCleanup = async () => {
                const warmUrls = [
                  projectAssetVariantUrl(photo.assetUrl, "display"),
                  ...(savedCleanup?.assetUrl
                    ? [projectAssetVariantUrl(savedCleanup.assetUrl, "display")]
                    : []),
                ];
                await Promise.allSettled(
                  warmUrls.map((assetUrl) => warmCleanupImage(assetUrl)),
                );
              };
              return (
                <button
                  key={`${sign.id}:${photo.id}`}
                  type="button"
                  className={`${styles.thumbnailButton} ${selected ? styles.thumbnailSelected : ""}`}
                  aria-pressed={selected}
                  aria-label={`View ${sign.name}, photo ${photoIndex + 1}`}
                  onPointerEnter={() => void warmSavedCleanup()}
                  onFocus={() => void warmSavedCleanup()}
                  onClick={() => {
                    setSelectedSignId(sign.id);
                    setSelectedPhotoId(photo.id);
                    setOpenMenu(null);
                    void warmSavedCleanup();
                  }}
                >
                  <SignPinIcon
                    className={styles.pin}
                    color={appearance.color}
                    label={appearance.pinLabel}
                    shape={appearance.shape}
                    border={appearance.border}
                  />
                  <span className={styles.thumbnailImage}>
                    <Image
                      src={projectAssetVariantUrl(photo.assetUrl, "thumbnail")}
                      alt=""
                      fill
                      unoptimized
                      sizes="48px"
                      loading="lazy"
                      fetchPriority="low"
                      onError={(event) => {
                        event.currentTarget.src = photo.assetUrl;
                      }}
                    />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        {status === "READY" && selectedSign && selectedPhoto ? (
          <div className={styles.appendedComposition}>
            <MockupCompositionPanel
              projectId={projectId}
              signId={selectedSign.id}
              photoVersionId={selectedPhoto.id}
              signName={selectedSign.name}
              artworks={photoArtworks}
              busy={artworkUploadBusy}
              uploading={artworkUploadBusy}
              uploadError={artworkUploadError}
              onUpload={(file, _mode, photoVersionId) =>
                uploadArtwork(file, photoVersionId)
              }
              onActiveArtworksChange={setPreviewArtworks}
            />
            <MockupNightViewCard
              projectId={projectId}
              nightView={displayPreferences.nightView}
              onNightViewChange={(enabled) => {
                updateDisplayPreference("nightView", enabled);
                if (generationPhotoKey) {
                  setPreviewModeByPhoto((current) => {
                    const next = { ...current };
                    delete next[generationPhotoKey];
                    return next;
                  });
                }
              }}
            />
            <MockupGenerateActions
              onGenerate={() => void generateMockup()}
              hasSavedMockup={Boolean(savedAfterImageUrl)}
              busy={Boolean(
                currentGeneration?.starting || currentGeneration?.pendingJobId,
              )}
              error={currentGeneration?.error ?? null}
            />
          </div>
        ) : null}
        {selectedPhoto ? (
          <dialog
            ref={photoZoomDialog}
            className={styles.photoZoomDialog}
            aria-labelledby="mockup-photo-zoom-title"
            aria-describedby="mockup-photo-zoom-description"
            data-testid="photo-zoom-dialog"
            onCancel={(event) => {
              event.preventDefault();
              closePhotoZoom();
            }}
            onClick={(event) => {
              if (event.target === event.currentTarget) closePhotoZoom();
            }}
          >
            <div className={styles.photoZoomContent}>
              <header className={styles.photoZoomHeader}>
                <div>
                  <h2 id="mockup-photo-zoom-title">Photo details</h2>
                  <span
                    className={styles.photoZoomMode}
                    aria-label={
                      previewMode === "NIGHT" ? "Night view" : "Day view"
                    }
                  >
                    {previewMode === "NIGHT" ? "Night view" : "Day view"}
                  </span>
                </div>
                <button
                  ref={photoZoomCloseButton}
                  type="button"
                  className={styles.photoZoomClose}
                  aria-label="Close enlarged photo"
                  onClick={closePhotoZoom}
                >
                  <span aria-hidden="true">×</span>
                  <span>Close</span>
                </button>
              </header>
              <p id="mockup-photo-zoom-description" className={styles.srOnly}>
                Inspect the current photo at full size. Use the comparison
                slider to reveal the original image.
              </p>
              <div
                className={styles.photoZoomMedia}
                data-testid="photo-zoom-media"
                style={
                  photoWidth && photoHeight
                    ? {
                        aspectRatio: `${photoWidth} / ${photoHeight}`,
                        width: `min(88vw, calc(72dvh * ${photoWidth / photoHeight}))`,
                        height: `min(72dvh, calc(88vw / ${photoWidth / photoHeight}))`,
                      }
                    : undefined
                }
              >
                {zoomAfterImageUrl ? (
                  <Image
                    className={styles.photoZoomImage}
                    src={zoomAfterImageUrl}
                    alt={`After image, ${previewMode.toLowerCase()} view`}
                    fill
                    unoptimized
                    sizes="92vw"
                    priority
                    fetchPriority="high"
                    decoding="async"
                  />
                ) : null}
                {photoZoomArtworks.map((artwork) => (
                  <span
                    key={artwork.id}
                    className={styles.photoZoomArtwork}
                    style={{
                      left: `${artwork.x * 100}%`,
                      top: `${artwork.y * 100}%`,
                      width: `${artwork.width * 100}%`,
                      aspectRatio: `1 / ${artwork.heightRatio}`,
                    }}
                  >
                    <Image
                      src={artwork.assetUrl}
                      alt=""
                      fill
                      unoptimized
                      sizes="70vw"
                    />
                  </span>
                ))}
                {zoomCanCompare && zoomBeforeImageUrl ? (
                  <div
                    className={styles.photoZoomBefore}
                    style={{
                      clipPath: `inset(0 ${100 - photoZoomPosition}% 0 0)`,
                    }}
                  >
                    <Image
                      className={styles.photoZoomImage}
                      src={zoomBeforeImageUrl}
                      alt="Original photo before cleanup"
                      fill
                      unoptimized
                      sizes="92vw"
                      priority
                      fetchPriority={photoZoomPosition > 0 ? "high" : "low"}
                      decoding="async"
                    />
                  </div>
                ) : null}
              </div>
              {zoomCanCompare ? (
                <div className={styles.photoZoomComparison}>
                  <span>Before</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={photoZoomPosition}
                    aria-label="Before and after comparison"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={photoZoomPosition}
                    aria-valuetext={`${photoZoomPosition}% before image`}
                    onChange={(event) =>
                      setPhotoZoomPosition(Number(event.currentTarget.value))
                    }
                  />
                  <span>After</span>
                </div>
              ) : (
                <p className={styles.photoZoomCurrentPhoto}>Current photo</p>
              )}
            </div>
          </dialog>
        ) : null}
      </main>
    </ApplicationShell>
  );
}
