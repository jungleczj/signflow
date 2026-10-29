"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { ApplicationShell } from "../../../../application-shell";
import type { AccountIdentity } from "../../../../../src/lib/auth/account-presentation";
import type { WorkspaceAccess } from "../../../../../src/lib/auth/workspace-access";
import { loadMockupWorkspace } from "../../../../../src/lib/projects/mockup-client";
import { currentCleanupBackground } from "../../../../../src/lib/projects/cleanup-background";
import {
  loadCleanupWorkspace,
  submitCleanupCommand,
} from "../../../../../src/lib/projects/cleanup-session-client";
import { projectAssetVariantUrl } from "../../../../../src/lib/projects/project-asset-url";
import type {
  MockupAsset,
  MockupWorkspace,
} from "../../../../../src/lib/projects/mockup-read-model";
import { SignPinIcon, type SignAppearance } from "../../../sign-map-editor";
import { currentCoreMeasurementForPhoto } from "../../survey-status-model";

import styles from "./mockup-editor.module.css";
import {
  CleanupPhotoCanvas,
  type CleanupSessionAdapter,
} from "./cleanup-controls-session";
import { cleanupPhotoCanvasKey } from "./cleanup-ui-model";

type Unit = "IN" | "FT" | "CM" | "M" | "PX";
type EditorStatus = "LOADING" | "READY" | "ERROR";

const UNITS: readonly Unit[] = ["IN", "FT", "CM", "M", "PX"];
const CLEANUP_ADAPTER: CleanupSessionAdapter = {
  load: loadCleanupWorkspace,
  submit: submitCleanupCommand,
};

const warmedCleanupAssetUrls = new Set<string>();

function warmCleanupImage(assetUrl: string): void {
  if (typeof window === "undefined" || warmedCleanupAssetUrls.has(assetUrl))
    return;
  warmedCleanupAssetUrls.add(assetUrl);
  const image = new window.Image();
  image.decoding = "async";
  image.fetchPriority = "low";
  image.onload = () => {
    void image.decode().catch(() => undefined);
  };
  image.onerror = () => warmedCleanupAssetUrls.delete(assetUrl);
  image.src = assetUrl;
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

export function gridLabel(hasCoreReference: boolean): string {
  return hasCoreReference ? "1ft grid" : "VISUAL_ONLY · No scale";
}

export function MockupCompositionPanel({
  signName,
  artworks,
}: Readonly<{
  signName: string;
  artworks: readonly MockupAsset[];
}>) {
  const hasArtwork = artworks.length > 0;
  return (
    <section className={styles.compositionPanel} aria-label="Composition">
      <h2>Composition</h2>
      <div className={styles.compositionSectionLabel}>Artwork</div>
      {hasArtwork ? (
        <div className={styles.compositionActiveState}>
          {artworks.map((artwork) => (
            <article className={styles.artworkCard} key={artwork.id}>
              <div className={styles.artworkTopRow}>
                <div className={styles.artworkIdentity}>
                  <span className={styles.artworkThumbnail}>
                    <Image
                      src={projectAssetVariantUrl(artwork.assetUrl, "thumbnail")}
                      alt=""
                      fill
                      unoptimized
                      sizes="48px"
                    />
                  </span>
                  <button
                    type="button"
                    className={styles.compositionSelect}
                    disabled
                    title="Sign type editing is not available in this editor"
                  >
                    Sign type not set <Icon name="chevron" />
                  </button>
                </div>
                <div className={styles.artworkActions}>
                  <button type="button" disabled aria-label="Crop artwork">
                    Crop
                  </button>
                  <button type="button" disabled aria-label="Remove artwork">
                    ×
                  </button>
                </div>
              </div>
              <p className={styles.artworkDimensions}>
                {artwork.widthPixels && artwork.heightPixels
                  ? `${artwork.widthPixels} × ${artwork.heightPixels} px`
                  : `Artwork for ${signName}`}
              </p>
              <div className={styles.fabricationOptions}>
                <div className={styles.subsectionLabel}>Fabrication</div>
                <div className={styles.fabricationSelectors}>
                  {["Lighting", "Mount", "Material"].map((label) => (
                    <button
                      type="button"
                      className={styles.compositionSelect}
                      disabled
                      key={label}
                    >
                      {label} not set <Icon name="chevron" />
                    </button>
                  ))}
                </div>
                <div className={styles.fabricationGrid}>
                  {[
                    ["Face", "#000000"],
                    ["Return", "#000000"],
                    ["LED", "#FFFFFF"],
                  ].map(([label, color]) => (
                    <div className={styles.fabricationCard} key={label}>
                      <span
                        className={styles.fabricationToggle}
                        aria-hidden="true"
                      />
                      <span className={styles.fabricationCopy}>
                        <strong>{label}</strong>
                        <span>Specification not set</span>
                      </span>
                      <span
                        className={styles.fabricationColor}
                        style={{ backgroundColor: color }}
                        aria-hidden="true"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </article>
          ))}
          <button type="button" className={styles.addArtwork} disabled>
            + Add another artwork
          </button>
          <button type="button" className={styles.importArtwork} disabled>
            Import from Library
          </button>
        </div>
      ) : (
        <div className={styles.compositionEmptyState}>
          <p>Add artwork or text to start building your sign</p>
          <div className={styles.emptyActions}>
            <button type="button" disabled>
              Upload Artwork
            </button>
            <button type="button" disabled>
              From Library
            </button>
            <button type="button" disabled>
              + Add Text
            </button>
          </div>
          <span className={styles.artworkRequirement}>
            <i aria-hidden="true" /> Enter text or upload logo
          </span>
        </div>
      )}
      <div className={styles.textLinesHeader}>
        <strong>Text Lines</strong>
        <button type="button" disabled>
          + Add Line
        </button>
      </div>
    </section>
  );
}

export function MockupNightViewCard() {
  return (
    <section className={styles.nightViewCard} aria-label="Night View">
      <span className={styles.nightIcon} aria-hidden="true">
        ☾
      </span>
      <span className={styles.nightCopy}>
        <strong>Night View</strong>
        <span>Also generate an illuminated night version</span>
      </span>
      <button type="button" role="switch" aria-checked="false" disabled>
        <i aria-hidden="true" />
      </button>
    </section>
  );
}

function MockupGenerateActions() {
  return (
    <div className={styles.generateActions}>
      <button type="button" className={styles.generateMockup} disabled>
        Generate Mockup
      </button>
    </div>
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
  const [retry, setRetry] = useState(0);
  const [selectedSignId, setSelectedSignId] = useState(signId);
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [unit, setUnit] = useState<Unit>("IN");
  const [openMenu, setOpenMenu] = useState<"group" | null>(null);
  const [cleanupStatusTarget, setCleanupStatusTarget] =
    useState<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [naturalPhotoSize, setNaturalPhotoSize] = useState<{
    id: string;
    width: number;
    height: number;
  } | null>(null);
  const menuRoot = useRef<HTMLDivElement>(null);
  const groupTrigger = useRef<HTMLButtonElement>(null);
  const stageRef = useRef<HTMLElement>(null);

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

  const selectedSign =
    workspace?.signs.find((sign) => sign.id === selectedSignId) ?? null;
  const selectedPhoto =
    selectedSign?.photos.find((photo) => photo.id === selectedPhotoId) ??
    selectedSign?.photos[0] ??
    null;
  const initialCleanup =
    selectedSign && selectedPhoto
      ? currentCleanupBackground({
          cleanupSessionId: selectedPhoto.cleanupSessionId,
          activeCleanupVersionId: selectedPhoto.activeCleanupVersionId,
          cleanups: selectedSign.cleanups,
        })
      : null;
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const { width, height } = stage.getBoundingClientRect();
      setStageSize({ width, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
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
            ref={stageRef}
            className={styles.stage}
            aria-label={`Photo for ${selectedSign.name}`}
          >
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
                width={photoWidth}
                height={photoHeight}
                signName={selectedSign.name}
                adapter={CLEANUP_ADAPTER}
                onImageLoad={(width, height) =>
                  setNaturalPhotoSize({ id: selectedPhoto.id, width, height })
                }
                onCommitted={() => setRetry((value) => value + 1)}
                statusTarget={cleanupStatusTarget}
              />
              <div className={styles.topControls} ref={menuRoot}>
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
              const warmSavedCleanup = () => {
                if (savedCleanup?.assetUrl)
                  warmCleanupImage(
                    projectAssetVariantUrl(savedCleanup.assetUrl, "display"),
                  );
              };
              return (
                <button
                  key={`${sign.id}:${photo.id}`}
                  type="button"
                  className={`${styles.thumbnailButton} ${selected ? styles.thumbnailSelected : ""}`}
                  aria-pressed={selected}
                  aria-label={`View ${sign.name}, photo ${photoIndex + 1}`}
                  onPointerEnter={warmSavedCleanup}
                  onFocus={warmSavedCleanup}
                  onClick={() => {
                    setSelectedSignId(sign.id);
                    setSelectedPhotoId(photo.id);
                    setOpenMenu(null);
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
      </main>
    </ApplicationShell>
  );
}
