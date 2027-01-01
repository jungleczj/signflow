"use client";

import { supportsFilm, validFilm, validSupport, channelSupport } from "@signflow/vertical-signage/mockup-text-composition";
import Image from "next/image";
import Link from "next/link";
import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { validateMockupTextLineInput } from "@signflow/vertical-signage/mockup-text-composition";
import {
  prepareTextComposition,
  persistPreparedTextArtwork,
  textGenerationError,
} from "../../../../../src/lib/projects/mockup-text-client";
import type {
  MockupPromptPlacement,
  MockupPromptSpec,
} from "@signflow/vertical-signage";

import { ApplicationShell } from "../../../../application-shell";
import {
  UpgradeDialogBridge,
  type OpenUpgradeDialog,
} from "../../../../upgrade-dialog-context";
import { projectProposalHref } from "../../../project-ui-model";
import type { AccountIdentity } from "../../../../../src/lib/auth/account-presentation";
import type { WorkspaceAccess } from "../../../../../src/lib/auth/workspace-access";
import {
  loadMockupWorkspace,
  uploadProjectAssetWithResult,
} from "../../../../../src/lib/projects/mockup-client";
import { currentCleanupBackground } from "../../../../../src/lib/projects/cleanup-background";
import {
  loadCleanupWorkspace,
  submitCleanupCommand,
} from "../../../../../src/lib/projects/cleanup-session-client";
import {
  originalProjectAssetUrl,
  projectAssetThumbnailUrl,
  projectAssetVariantUrl,
} from "../../../../../src/lib/projects/project-asset-url";
import {
  cancelMockupGenerationJob,
  loadCurrentMockupGeneration,
  loadMockupGenerationJob,
  MockupGenerationClientError,
  refineMockupGenerationJob,
  submitMockupGeneration,
  type MockupGenerationJob,
  type MockupGenerationStart,
} from "../../../../../src/lib/projects/mockup-generation-client";
import { subscribeMockupJobTerminal } from "../../../../../src/lib/projects/mockup-job-notification";
import { reuseWorkspaceDisplayUrls } from "../../../../../src/lib/projects/mockup-workspace-display";
import {
  acceptReviewedMockupGeneration,
  MockupGenerationLifecycleClientError,
  restoreMockupGeneration,
} from "../../../../../src/lib/projects/mockup-generation-lifecycle-client";
import {
  visibleMockupGeneration,
  type GeneratedMockupGeneration,
  type MockupAsset,
  type MockupSign,
  type MockupWorkspace,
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
import {
  browserPhotoArtworkSelectionStorage,
  persistPhotoArtworkSelection,
  readPersistedPhotoArtworkSelection,
  removePhotoArtworkAssignment,
} from "../../photo-artwork-selection";
import {
  mockupCompositionStorageKey,
  useMockupCompositionPreferences,
  type MockupCompositionPreferences,
} from "../../mockup-composition-preferences";
import { SignPinIcon, type SignAppearance } from "../../../sign-map-editor";
import { currentCoreMeasurementsForPhoto } from "../../survey-status-model";
import {
  publishProjectArtifactChange,
  subscribeProjectArtifactChanges,
} from "../../../../../src/lib/projects/project-artifacts-events";
import { subscribeProjectRealtimeChange } from "../../../../../src/lib/projects/project-realtime-events";
import { findClearLabelOffset } from "./mockup-label-collision";
import { ProposalDetails } from "./proposal-details";
import { readLegacyArtworkInk } from "./proposal-details-diagrams";
import {
  draftArtworksForPhoto,
  proposalArtworkForSign,
} from "./proposal-details-artwork";
import {
  legacyArtworkSource,
  proposalDetailsForMockup,
  proposalMeasurementsForPhoto,
  withArtworkPreviews,
} from "./proposal-details-data";
import { calculateSavedProposalBudget } from "./proposal-price-client";
import {
  loadPersistedBudget,
  readPreview,
  savePersistedBudget,
  type PersistedBudgetInput,
} from "./proposal-budget-persistence";
import {
  proposalProjectContext,
  type ProposalProjectContext,
} from "./proposal-context";
import { submitProjectWorkflowAction } from "../../../../../src/lib/projects/project-workflow-client";
import { LocalSignCodesCard } from "./local-sign-codes-card";
import { localSignCodeTypeForMockup } from "./local-sign-codes-sign-type";

import {
  MockupTextLinesEditor,
  type TextLinesEditorHandle,
} from "../../mockup-text-lines";
import {
  parseTextLine,
  textLinesStorageKey,
  type TextLine,
} from "../../mockup-text-lines-model";
import {
  textDraftOverlayIds,
  textLinePreviewArtwork,
} from "../../mockup-text-preview";
import type { CleanupAfterArtwork } from "./cleanup-controls";
import compositionStyles from "../../project-mockup-composition.module.css";
import { SignEditing, SignToolbar, NightRequest, isFlatSign } from "./sign-toolbar";
import { cabinetSpec, type CabinetDraft } from "./cabinet-draft";
import { CabinetCanvas, CabinetSnapshots, CabinetPreview, CABINET_TYPE } from "./cabinet-preview";
import { CabinetDrawing, type CabinetLayer } from "./cabinet-drawing";
import styles from "./mockup-editor.module.css";
import {
  CleanupPhotoCanvas,
  type CleanupSessionAdapter,
} from "./cleanup-controls-session";
import { isSignedStorageAssetUrl } from "./cleanup-controls";
import {
  createPendingMockupRead,
  readAutomaticParent,
  resolvePendingMockupId,
} from "./mockup-pending-read";
import type { ArtworkEstimates, MockupDisplayUnit } from "./mockup-dimensions";
import {
  createMockupGenerationPreviewCache,
  type MockupGenerationPreviewCacheKey,
} from "./mockup-generation-preview-cache";
import { cleanupPhotoCanvasKey } from "./cleanup-ui-model";
import {
  uploadArtworkWithMockupRestoreReference,
  workspaceWithoutReplacedMockup,
} from "./mockup-artwork-restore";
import {
  artworkPlacementFromSavedGeneration,
  compositionPreferencesFromSavedGeneration,
  generationIdempotencyKey,
  generationNightViewForPhoto,
  generationPlacementForArtwork,
  generationSpecFromPreferences,
  savedGenerationPreviewMode,
} from "./mockup-generation-input";
import {
  ArtworkCropDialog,
  ArtworkReplacementConfirmation,
  savedPhotoMockupGenerationIdForReplacement,
} from "./artwork-crop-dialog";
import { ArtworkLibraryPickerDialog } from "./artwork-library-picker-dialog";
import {
  artworkContentHash,
  artworkEditUploadIdentity,
  hasPhotoArtwork,
  isArtworkAssignmentConflict,
  optimisticReplacePhotoArtwork,
  optimisticUploadPhotoArtwork,
  persistArtworkAndRefreshWorkspace,
  refreshArtworkAfterConflict,
  retryArtworkWorkspaceRefresh as readArtworkWorkspaceRefresh,
  type SavedArtworkVersion,
} from "./artwork-save";

type Unit = MockupDisplayUnit;
type EditorStatus = "LOADING" | "READY" | "ERROR";
type PhotoZoomPlacement = Readonly<{ x: number; y: number; width: number; heightRatio?: number }>;
type PhotoZoomFallback = Readonly<{
  primaryUrl: string;
  fallbackUrl: string;
}>;
type ArtworkWorkspaceReadRetry = Readonly<{
  signId: string;
  photoVersionId: string;
  savedAsset: SavedArtworkVersion;
}>;

function artworkWorkspaceRetryKey(signId: string, photoVersionId: string) {
  return `${signId}:${photoVersionId}`;
}

export type MockupEditorRouteSelection = Readonly<{
  routeSignId: string;
  selectedSignId: string;
  selectedPhotoId: string | null;
}>;

export function reconcileMockupEditorSelectionForRoute(
  current: MockupEditorRouteSelection,
  nextRouteSignId: string,
): MockupEditorRouteSelection {
  if (current.routeSignId === nextRouteSignId) return current;
  return {
    routeSignId: nextRouteSignId,
    selectedSignId: nextRouteSignId,
    selectedPhotoId: null,
  };
}

export async function uploadArtworkWithCurrentGenerationGuard({
  file,
  mode,
  inspectCurrentGeneration,
  confirmReplacement,
  onUpload,
}: Readonly<{
  file: File;
  mode: "replace" | "append";
  inspectCurrentGeneration?: () => Promise<
    Readonly<{ generationId: string | null; inProgress: boolean }>
  >;
  confirmReplacement: (generationId: string) => Promise<boolean>;
  onUpload: (
    file: File,
    mode: "replace" | "append",
    expectedCurrentGenerationId?: string,
  ) => Promise<string | null>;
}>): Promise<
  | Readonly<{ status: "uploaded"; assetId: string }>
  | Readonly<{ status: "upload-failed" }>
  | Readonly<{ status: "cancelled" | "blocked" }>
> {
  const current = inspectCurrentGeneration
    ? await inspectCurrentGeneration()
    : { generationId: null, inProgress: false };
  if (current.inProgress) return { status: "blocked" };
  if (
    mode === "replace" &&
    current.generationId &&
    !(await confirmReplacement(current.generationId))
  ) {
    return { status: "cancelled" };
  }

  const assetId = await onUpload(file, mode, current.generationId ?? undefined);
  return assetId
    ? { status: "uploaded", assetId }
    : { status: "upload-failed" };
}

export async function inspectPhotoMockupForArtworkReplacement(
  readGeneration: (
    currentJobId?: string | null,
  ) => Promise<MockupGenerationJob | null>,
  currentJobId?: string | null,
): Promise<Readonly<{ generationId: string | null; inProgress: boolean }>> {
  const job = await readGeneration(currentJobId);
  if (job?.status === "QUEUED" || job?.status === "RUNNING") {
    return { generationId: null, inProgress: true };
  }
  return {
    generationId: savedPhotoMockupGenerationIdForReplacement(job),
    inProgress: false,
  };
}

export function savedMockupPreviewCacheKeyForPhoto(
  projectId: string,
  signId: string,
  photoVersionId: string,
  activeCleanupVersionId: string | null,
  generation:
    | Pick<
        GeneratedMockupGeneration,
        | "photoVersionId"
        | "currentJobId"
        | "currentCleanupVersionId"
        | "dayAsset"
      >
    | null
    | undefined,
): MockupGenerationPreviewCacheKey | null {
  if (
    !generation ||
    generation.photoVersionId !== photoVersionId ||
    !generation.currentJobId ||
    generation.currentCleanupVersionId !== activeCleanupVersionId ||
    !generation.dayAsset
  ) {
    return null;
  }
  return {
    projectId,
    signId,
    photoVersionId,
    jobId: generation.currentJobId,
    cleanupVersionId: generation.currentCleanupVersionId,
  };
}

function savedMockupPreviewCacheKeyForJob(
  projectId: string,
  signId: string,
  photoVersionId: string,
  activeCleanupVersionId: string | null,
  job: MockupGenerationJob | null | undefined,
): MockupGenerationPreviewCacheKey | null {
  if (
    !job ||
    job.status !== "SUCCEEDED" ||
    job.cleanupVersionId !== activeCleanupVersionId ||
    !job.dayUrl
  ) {
    return null;
  }
  return {
    projectId,
    signId,
    photoVersionId,
    jobId: job.id,
    cleanupVersionId: job.cleanupVersionId,
  };
}

function mockupPhotoKey(
  projectId: string,
  signId: string,
  photoVersionId: string,
) {
  return `${projectId}:${signId}:${photoVersionId}`;
}

type PreviewCacheGeneration = Readonly<{
  id: string;
  status: string;
  cleanupVersionId: string | null;
  dayUrl: string | null;
  nightUrl?: string | null;
}>;

export function loadMockupPreviewFromCache<T extends PreviewCacheGeneration>(
  cache: ReturnType<typeof createMockupGenerationPreviewCache>,
  key: MockupGenerationPreviewCacheKey | null,
  readAuthorizedGeneration: (
    key: MockupGenerationPreviewCacheKey,
  ) => Promise<T | null>,
  decodeDayPreview: (generation: T) => Promise<void>,
  onGenerationRead?: (generation: T) => void,
): Promise<T | null> {
  return key
    ? cache.load(
        key,
        async (cacheKey) => {
          const generation = await readAuthorizedGeneration(cacheKey);
          if (generation) onGenerationRead?.(generation);
          return generation;
        },
        decodeDayPreview,
      )
    : Promise.resolve(null);
}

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
    const { heightRatio } = placement;
    return typeof heightRatio === "number" && heightRatio >= 0.01 && heightRatio <= 0.9
      ? { x, y, width, heightRatio } : { x, y, width };
  } catch {
    return null;
  }
}

function copyArtworkPlacement(
  projectId: string,
  photoVersionId: string,
  fromArtworkId: string,
  toArtworkId: string,
): void {
  const storageKey = `signflow:mockup-artwork-placement:${projectId}:${photoVersionId}`;
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(storageKey) ?? "{}",
    );
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
    const placements = parsed as Record<string, unknown>;
    const previous = placements[fromArtworkId];
    if (!previous || typeof previous !== "object" || Array.isArray(previous))
      return;
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({ ...placements, [toArtworkId]: previous }),
    );
  } catch {
    // The edited artwork still saves if local placement storage is unavailable.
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

export function artworksForPhoto(
  artworks: readonly MockupAsset[],
  photoVersionId: string,
): MockupAsset[] {
  return artworks.filter((artwork) =>
    isArtworkAvailableForPhoto(artwork, photoVersionId),
  );
}

function isArtworkAvailableForPhoto(
  artwork: MockupAsset,
  photoVersionId: string,
): boolean {
  // Legacy artwork predates photo assignments. Preserve its historical visibility
  // across photos; only explicit assignments to another photo are excluded.
  return (
    artwork.photoVersionId == null || artwork.photoVersionId === photoVersionId
  );
}

function photoPreviewArtworkKey(signId: string, photoVersionId: string) {
  return `${signId}:${photoVersionId}`;
}

export function updatePhotoPreviewArtworks(
  current: Readonly<Record<string, readonly MockupAsset[]>>,
  signId: string,
  photoVersionId: string,
  artworks: readonly MockupAsset[],
): Readonly<Record<string, readonly MockupAsset[]>> {
  return {
    ...current,
    [photoPreviewArtworkKey(signId, photoVersionId)]: artworks,
  };
}

export function currentPreviewArtworksForPhoto(
  byPhoto: Readonly<Record<string, readonly MockupAsset[]>>,
  signId: string,
  photoVersionId: string,
  assignedArtworks: readonly MockupAsset[],
): MockupAsset[] {
  const key = photoPreviewArtworkKey(signId, photoVersionId);
  const selected = Object.prototype.hasOwnProperty.call(byPhoto, key)
    ? (byPhoto[key] ?? [])
    : assignedArtworks;
  return selected.filter(
    (artwork) =>
      isArtworkAvailableForPhoto(artwork, photoVersionId) &&
      assignedArtworks.some((assigned) => assigned.id === artwork.id),
  );
}

function ActionIcon({
  name,
}: Readonly<{
  name:
    | "download"
    | "close"
    | "share"
    | "proposal"
    | "editor"
    | "refine"
    | "refresh"
    | "delete";
}>) {
  const paths: Record<typeof name, ReactNode> = {
    download: (
      <>
        <path d="M12 3v12m0 0 4-4m-4 4-4-4" />
        <path d="M5 17v4h14v-4" />
      </>
    ),
    close: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 2.5 2.5L16 9" />
      </>
    ),
    share: (
      <>
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="m8.7 10.6 6.6-4.2m-6.6 7 6.6 4.2" />
      </>
    ),
    proposal: (
      <>
        <path d="M7 3h7l5 5v12H7z" />
        <path d="M14 3v5h5m-9 5h5m-5 4h5" />
        <path d="m3 16 4-4 2 2-4 4-3 1z" />
      </>
    ),
    editor: <path d="m4 16 9-9 4 4-9 9H4zm7-7 4 4M15 5l2-2 4 4-2 2" />,
    refine: (
      <>
        <path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5z" />
        <path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
      </>
    ),
    refresh: (
      <path d="M20 7v5h-5M4 17v-5h5m10-2a7 7 0 0 0-12-3L4 9m16 6-3 2a7 7 0 0 1-12-3" />
    ),
    delete: (
      <>
        <path d="M4 7h16m-10 4v7m4-7v7M6 7l1 14h10l1-14M9 7V4h6v3" />
      </>
    ),
  };

  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      data-icon={name}
    >
      {paths[name]}
    </svg>
  );
}

export function MockupPhotoActionBar({
  proposalExists = false,
  onOpenProposal,
  onToggleProposal,
  onNewMockup,
  onRefine,
  proposalExpanded = false,
  newMockupBusy = false,
}: Readonly<{
  proposalExists?: boolean;
  onOpenProposal?: () => void;
  onToggleProposal?: () => void;
  onNewMockup?: () => void;
  onRefine?: () => void;
  proposalExpanded?: boolean;
  newMockupBusy?: boolean;
}> = {}) {
  const proposalLabel = proposalExists ? "Edit Proposal" : "Build Proposal";
  const editorLabel = proposalExpanded ? "Hide Editor" : "Show Editor";
  return (
    <div
      className={styles.photoActionBar}
      role="group"
      aria-label="Mockup actions"
    >
      <button
        type="button"
        className={`${styles.photoActionButton} ${styles.photoActionDownload}`}
        aria-label="Download"
      >
        <ActionIcon name="download" />
        <span>Download</span>
        <span className={styles.photoActionChevron} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={styles.photoActionButton}
        aria-label="Share"
      >
        <ActionIcon name="share" />
        <span>Share</span>
        <span className={styles.photoActionChevron} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={styles.photoActionButton}
        aria-label={proposalLabel}
        onClick={onOpenProposal}
        aria-expanded={proposalExpanded}
        aria-controls="mockup-proposal-details"
      >
        <ActionIcon name="proposal" />
        <span>{proposalLabel}</span>
      </button>
      <button
        type="button"
        className={`${styles.photoActionButton} ${styles.photoActionHideEditor}`}
        aria-label={editorLabel}
        aria-expanded={proposalExpanded}
        aria-controls="mockup-proposal-details"
        onClick={onToggleProposal}
      >
        <ActionIcon name="editor" />
        <span>{editorLabel}</span>
      </button>
      <button
        type="button"
        className={styles.photoActionButton}
        aria-label="Refine"
        title="Refine · 1 credit"
        disabled={!onRefine}
        onClick={onRefine}
      >
        <ActionIcon name="refine" />
        <span>Refine</span>
      </button>
      <button
        type="button"
        className={styles.photoActionButton}
        aria-label="New Mockup"
        disabled={newMockupBusy}
        onClick={onNewMockup ?? (() => {})}
      >
        <ActionIcon name="refresh" />
        <span>{newMockupBusy ? "Starting…" : "New Mockup"}</span>
      </button>
      <button
        type="button"
        className={`${styles.photoActionButton} ${styles.photoActionDelete}`}
        aria-label="Delete"
      >
        <ActionIcon name="delete" />
        <span>Delete</span>
      </button>
    </div>
  );
}

type MockupCompositionValues = ReturnType<
  typeof useMockupCompositionPreferences
>["preferences"];
type MockupPreferenceUpdater = ReturnType<
  typeof useMockupCompositionPreferences
>["update"];
type MockupColorUpdater = ReturnType<
  typeof useMockupCompositionPreferences
>["updateColor"];

function artworkPreferencesStorageKey(
  projectId: string,
  signId: string,
  photoVersionId: string,
): string {
  return `signflow:mockup-artwork-preferences:${projectId}:${signId}:${photoVersionId}`;
}

function savedArtworkPreferences(
  value: unknown,
): Record<string, MockupCompositionValues> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([id, preferences]) =>
        /^[1-9]\d{0,18}$/.test(id) &&
        preferences &&
        typeof preferences === "object" &&
        !Array.isArray(preferences),
    ),
  ) as Record<string, MockupCompositionValues>;
}

export function generationSpecForArtwork(
  photoPreferences: unknown,
  artworkPreferences: Readonly<Record<string, unknown>>,
  artworkId: string,
): MockupPromptSpec {
  const photo =
    photoPreferences &&
    typeof photoPreferences === "object" &&
    !Array.isArray(photoPreferences)
      ? photoPreferences
      : {};
  const local = artworkPreferences[artworkId];
  return generationSpecFromPreferences({
    ...photo,
    ...(local && typeof local === "object" && !Array.isArray(local)
      ? local
      : {}),
  });
}

function MockupFabricationControls({
  preferences,
  artworkId,
  cabinetKey,
  artworkUrl,
  busy,
  update,
  updateColor,
}: Readonly<{
  preferences: MockupCompositionValues;
  artworkId: string;
  cabinetKey: string;
  artworkUrl?: string;
  busy: boolean;
  update: MockupPreferenceUpdater;
  updateColor: MockupColorUpdater;
}>) {
  if (preferences.signType === CABINET_TYPE) {
    return (
      <CabinetPreview
        storageKey={`${cabinetKey}:artwork:${artworkId}`}
        artworkId={artworkId}
        artworkUrl={artworkUrl}
        disabled={busy}
      />
    );
  }
  const flat = isFlatSign(preferences.signType);
  return (
    <div className={compositionStyles.fabrication}>
      <div className={compositionStyles.sectionLabel}>Fabrication</div>
      {!flat && <div className={compositionStyles.selectors}>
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
      </div>}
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
        ).filter(({label})=>!flat || label==="Face").map(({ label, color, enabledKey, sourceKey, colorKey }) => (
          <div className={compositionStyles.fabricationCard} key={label}>
            <MockupSwitch
              label={`${label} fabrication`}
              defaultChecked={preferences[enabledKey]}
              onChange={(value) => update(enabledKey, value)}
            />
            <span className={compositionStyles.fabricationCopy}>
              <strong>{label}</strong>
              <MockupSourcePicker
                label={`${label} color source`}
                name={`${label.toLowerCase()}-source-${artworkId}`}
                defaultValue={preferences[sourceKey]}
                onChange={(value) => update(sourceKey, value)}
              />
            </span>
            <MockupColorPicker
              label={`${label} color`}
              defaultValue={preferences[colorKey] || color}
              onChange={(value) => updateColor(sourceKey, colorKey, value)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function savedArtworkSpec(
  spec: MockupPromptSpec,
): MockupPromptSpec | undefined {
  return spec.composition ? spec.composition.artworkElements[0]?.spec : spec;
}

function sameArtworkIds(previous: readonly string[], next: readonly string[]) {
  return previous.length === next.length && previous.every((id, index) => id === next[index]);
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
  workspaceRefreshPending = false,
  onRetryWorkspaceRefresh,
  onUpload,
  inspectCurrentGeneration,
  onActiveArtworksChange,
  onRemoveArtworkActionChange,
  onPreferencesChange,
  onTextLinesChange,
  onRemoveTextLineActionChange,
  onGenerateArtwork,
  onGenerateLine,
  savedTextSnapshot,
  savedComposition,
  savedArtworkVersionIds,
  onArtworkPreferencesChange,
  forceArtworkSelectionGenerationId,
  expanded: controlledExpanded,
  onExpandedChange,
}: Readonly<{
  projectId: string;
  signId: string;
  photoVersionId: string;
  signName: string;
  artworks: readonly MockupAsset[];
  busy: boolean;
  uploading?: boolean;
  uploadError: string | null;
  workspaceRefreshPending?: boolean;
  onRetryWorkspaceRefresh?: () => void;
  onUpload: (
    file: File,
    mode: "replace" | "append" | "replace-assignment",
    photoVersionId: string,
    replacement?: Readonly<{
      replaceArtworkVersionId?: string;
      expectedCurrentGenerationId: string | null;
    }>,
  ) => Promise<string | null>;
  inspectCurrentGeneration?: () => Promise<
    Readonly<{ generationId: string | null; inProgress: boolean }>
  >;
  onActiveArtworksChange?: (
    signId: string,
    photoVersionId: string,
    artworks: readonly MockupAsset[],
  ) => void;
  onRemoveArtworkActionChange?: (
    action: ((artworkId: string) => void) | null,
  ) => void;
  onPreferencesChange?: (preferences: MockupCompositionPreferences) => void;
  onTextLinesChange?: (
    signId: string,
    photoVersionId: string,
    lines: readonly TextLine[],
  ) => void;
  onRemoveTextLineActionChange?: (
    action: ((lineId: string) => void) | null,
  ) => void;
  onGenerateArtwork?: (artworkId: string) => void;
  onGenerateLine?: (lineId: string) => void;
  savedTextSnapshot?: Readonly<{
    generationId: string;
    lines: readonly TextLine[];
    placements?: readonly Readonly<{
      id: string;
      placement: MockupPromptPlacement;
    }>[];
  }>;
  savedComposition?: Readonly<{
    generationId: string;
    spec: MockupPromptSpec;
    nightView: boolean;
    artworkVersionId?: string;
  }>;
  savedArtworkVersionIds?: readonly string[];
  onArtworkPreferencesChange?: (
    signId: string,
    photoVersionId: string,
    preferences: Readonly<Record<string, MockupCompositionValues>>,
  ) => void;
  forceArtworkSelectionGenerationId?: string | null;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}>) {
  const [activeArtworkIds, setActiveArtworkIds] = useState<string[]>(() =>
    artworks.map((artwork) => artwork.id),
  );
  const [selectionLoaded, setSelectionLoaded] = useState(false);
  const selectionWasPersisted = useRef(false);
  const artworkSelectionDirty = useRef(false);
  const [localExpanded, setLocalExpanded] = useState(true);
  const expanded = controlledExpanded ?? localExpanded;
  const setExpanded = (next: boolean | ((current: boolean) => boolean)) => {
    const resolved = typeof next === "function" ? next(expanded) : next;
    if (controlledExpanded === undefined) setLocalExpanded(resolved);
    onExpandedChange?.(resolved);
  };
  const contentId = useId();
  const appendInput = useRef<HTMLInputElement>(null);
  const textEditor = useRef<TextLinesEditorHandle>(null);
  const publishTextLines = useCallback(
    (lines: readonly TextLine[]) => {
      onTextLinesChange?.(signId, photoVersionId, lines);
    },
    [onTextLinesChange, signId, photoVersionId],
  );
  useEffect(() => {
    onRemoveTextLineActionChange?.((id) => textEditor.current?.removeLine(id));
    return () => onRemoveTextLineActionChange?.(null);
  }, [onRemoveTextLineActionChange]);
  const [cropEditor, setCropEditor] = useState<Readonly<{
    artwork: MockupAsset;
    trigger: HTMLButtonElement;
  }> | null>(null);
  const [libraryPickerMode, setLibraryPickerMode] = useState<
    "replace" | "append" | null
  >(null);
  const [artworkUploadChecking, setArtworkUploadChecking] = useState(false);
  const [artworkUploadPreflightError, setArtworkUploadPreflightError] =
    useState<string | null>(null);
  const [pendingArtworkReplacement, setPendingArtworkReplacement] =
    useState<Readonly<{
      generationId: string;
      resolve: (confirmed: boolean) => void;
    }> | null>(null);
  const artworkUploadBusy =
    busy || artworkUploadChecking || pendingArtworkReplacement !== null;
  const selectionKey = `signflow:mockup-artworks:${projectId}:${signId}:${photoVersionId}`;
  const { preferences, update, updateColor, restore, preferencesLoaded } =
    useMockupCompositionPreferences(projectId, {}, { signId, photoVersionId });
  const artworkPreferencesKey = artworkPreferencesStorageKey(
    projectId,
    signId,
    photoVersionId,
  );
  const [artworkPreferencesById, setArtworkPreferencesById] = useState<
    Record<string, MockupCompositionValues>
  >({});
  const artworkPreferencesRef = useRef(artworkPreferencesById);
  const [artworkPreferencesLoaded, setArtworkPreferencesLoaded] =
    useState(false);
  const restoredArtworkGenerationId = useRef<string | null>(null);
  const forcedArtworkGenerationId = useRef<string | null>(null);
  useEffect(() => {
    setArtworkPreferencesLoaded(false);
    const next = savedArtworkPreferences(storedJson(artworkPreferencesKey));
    artworkPreferencesRef.current = next;
    setArtworkPreferencesById(next);
    setArtworkPreferencesLoaded(true);
  }, [artworkPreferencesKey]);
  useEffect(() => {
    if (!artworkPreferencesLoaded || !savedComposition) return;
    const elements =
      savedComposition.spec.composition?.artworkElements ??
      (savedComposition.artworkVersionId
        ? [
            {
              artworkVersionId: savedComposition.artworkVersionId,
              spec: savedComposition.spec,
            },
          ]
        : []);
    if (!elements.length) return;
    const newerGeneration =
      restoredArtworkGenerationId.current !== null &&
      restoredArtworkGenerationId.current !== savedComposition.generationId;
    const forceRestore =
      forceArtworkSelectionGenerationId === savedComposition.generationId &&
      forcedArtworkGenerationId.current !== savedComposition.generationId;
    let legacyStandaloneChoice = false;
    if (
      !savedComposition.spec.composition &&
      !newerGeneration &&
      !forceRestore &&
      restoredArtworkGenerationId.current === null
    ) {
      try {
        legacyStandaloneChoice = Boolean(
          window.localStorage.getItem(
            mockupCompositionStorageKey(projectId, { signId, photoVersionId }),
          ),
        );
      } catch {
        // Use the in-memory saved spec when storage cannot be read.
      }
    }
    let changed = false;
    const next = { ...artworkPreferencesRef.current };
    for (const element of elements) {
      if (legacyStandaloneChoice && !next[element.artworkVersionId]) continue;
      if (next[element.artworkVersionId] && !newerGeneration && !forceRestore)
        continue;
      next[element.artworkVersionId] =
        compositionPreferencesFromSavedGeneration(
          element.spec,
          savedComposition.nightView,
        );
      changed = true;
    }
    restoredArtworkGenerationId.current = savedComposition.generationId;
    if (forceRestore)
      forcedArtworkGenerationId.current = savedComposition.generationId;
    if (!changed) return;
    artworkPreferencesRef.current = next;
    setArtworkPreferencesById(next);
    try {
      window.localStorage.setItem(artworkPreferencesKey, JSON.stringify(next));
    } catch {
      // The readback still restores the visible controls in this session.
    }
  }, [
    artworkPreferencesKey,
    artworkPreferencesLoaded,
    forceArtworkSelectionGenerationId,
    photoVersionId,
    projectId,
    savedComposition,
    signId,
  ]);
  useEffect(() => {
    if (artworkPreferencesLoaded)
      onArtworkPreferencesChange?.(
        signId,
        photoVersionId,
        artworkPreferencesById,
      );
  }, [
    artworkPreferencesById,
    artworkPreferencesLoaded,
    onArtworkPreferencesChange,
    photoVersionId,
    signId,
  ]);
  function editArtworkPreferences(
    artworkId: string,
    change: Partial<MockupCompositionValues>,
  ) {
    const current = artworkPreferencesRef.current;
    const original = current[artworkId] ?? preferences;
    const type = change.signType ?? original.signType;
    const mount = change.mount ?? original.mount;
    const next = {
      ...current,
      [artworkId]: {
        ...original,
        ...change,
        ...(change.mount !== undefined || change.signType !== undefined
          ? {support:validSupport(original.support,type,mount) ? original.support : channelSupport(type,mount)}
          : {}),
        ...(change.signType && !supportsFilm(change.signType) ? {film:undefined} : {}),
      },
    };
    artworkPreferencesRef.current = next;
    setArtworkPreferencesById(next);
    try {
      window.localStorage.setItem(artworkPreferencesKey, JSON.stringify(next));
    } catch {
      // Keep this photo's unsaved choice in memory if storage is unavailable.
    }
  }
  const restoredGenerationId = useRef<string | null>(null);
  const forcedRestoredGenerationId = useRef<string | null>(null);

  useEffect(() => {
    if (preferencesLoaded) onPreferencesChange?.(preferences);
  }, [onPreferencesChange, preferences, preferencesLoaded]);

  useEffect(() => {
    const forceRestore =
      savedComposition &&
      forceArtworkSelectionGenerationId === savedComposition.generationId &&
      forcedRestoredGenerationId.current !== savedComposition.generationId;
    if (
      !preferencesLoaded ||
      !savedComposition ||
      (restoredGenerationId.current === savedComposition.generationId &&
        !forceRestore)
    ) {
      return;
    }
    restoredGenerationId.current = savedComposition.generationId;
    const artworkSpec = savedArtworkSpec(savedComposition.spec);
    if (artworkSpec) {
      restore(
        compositionPreferencesFromSavedGeneration(
          artworkSpec,
          savedComposition.nightView,
        ),
        { generationId: savedComposition.generationId, force: !!forceRestore },
      );
    }
    if (forceRestore)
      forcedRestoredGenerationId.current = savedComposition.generationId;
    onExpandedChange?.(true);
  }, [
    forceArtworkSelectionGenerationId,
    onExpandedChange,
    preferencesLoaded,
    restore,
    savedComposition,
  ]);

  useEffect(() => {
    const savedIds = readPersistedPhotoArtworkSelection(
      browserPhotoArtworkSelectionStorage(),
      selectionKey,
      artworks.map((artwork) => artwork.id),
    );
    selectionWasPersisted.current = savedIds !== null;
    const ids = savedIds ?? artworks.map((artwork) => artwork.id);
    setActiveArtworkIds((prev) => sameArtworkIds(prev, ids) ? prev : ids);
    setSelectionLoaded(true);
  }, [artworks, selectionKey]);

  useEffect(() => {
    const composition = savedComposition?.spec.composition;
    const savedTextPlacements =
      savedTextSnapshot?.placements ?? composition?.textLines ?? [];
    if (composition || savedTextPlacements.length) {
      try {
        const key = `signflow:mockup-artwork-placement:${projectId}:${photoVersionId}`;
        const saved = JSON.parse(window.localStorage.getItem(key) ?? "{}");
        const elements = [
          ...savedTextPlacements.map((line) => ({
            id: `text-line:${line.id}`,
            placement: line.placement,
          })),
          ...(composition?.artworkElements ?? []).map((artwork) => ({
            id: artwork.artworkVersionId,
            placement: artwork.placement,
          })),
        ];
        for (const { id, placement } of elements) {
          if (!saved[id])
            saved[id] = {
              x: placement.centerX,
              y: placement.centerY,
              width: placement.widthRatio,
              heightRatio: placement.heightRatio,
            };
        }
        window.localStorage.setItem(key, JSON.stringify(saved));
      } catch {
        /* Current in-memory draft remains available if storage is unavailable. */
      }
    }
    const savedArtworkId = savedComposition?.artworkVersionId;
    const forceArtworkSelection =
      forceArtworkSelectionGenerationId === savedComposition?.generationId;
    if (
      (savedArtworkVersionIds || composition) &&
      selectionLoaded &&
      (!artworkSelectionDirty.current || forceArtworkSelection)
    ) {
      if (selectionWasPersisted.current && !forceArtworkSelection) return;
      const ids = (
        savedArtworkVersionIds ??
        composition?.artworkElements.map(
          (artwork) => artwork.artworkVersionId,
        ) ??
        []
      ).filter((id) => artworks.some((artwork) => artwork.id === id));
      selectionWasPersisted.current = true;
      setActiveArtworkIds((prev) => sameArtworkIds(prev, ids) ? prev : ids);
      persistPhotoArtworkSelection(
        browserPhotoArtworkSelectionStorage(),
        selectionKey,
        ids,
      );
      return;
    }
    if (
      !selectionLoaded ||
      !savedArtworkId ||
      (artworkSelectionDirty.current && !forceArtworkSelection) ||
      !artworks.some((artwork) => artwork.id === savedArtworkId)
    ) {
      return;
    }
    if (forceArtworkSelection) artworkSelectionDirty.current = false;
    selectionWasPersisted.current = true;
    setActiveArtworkIds((prev) => sameArtworkIds(prev, [savedArtworkId]) ? prev : [savedArtworkId]);
    persistPhotoArtworkSelection(
      browserPhotoArtworkSelectionStorage(),
      selectionKey,
      [savedArtworkId],
    );
  }, [
    artworks,
    forceArtworkSelectionGenerationId,
    savedComposition?.artworkVersionId,
    savedComposition?.generationId,
    savedComposition?.spec.composition,
    savedArtworkVersionIds,
    savedTextSnapshot?.placements,
    projectId,
    photoVersionId,
    selectionKey,
    selectionLoaded,
  ]);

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
    setActiveArtworkIds((current) => current.every((id) => available.has(id))
      ? current : current.filter((id) => available.has(id)));
  }, [artworks]);

  async function uploadArtwork(file: File, mode: "replace" | "append") {
    setArtworkUploadPreflightError(null);
    setArtworkUploadChecking(true);
    try {
      const result = await uploadArtworkWithCurrentGenerationGuard({
        file,
        mode,
        inspectCurrentGeneration,
        confirmReplacement: (generationId) =>
          new Promise((resolve) =>
            setPendingArtworkReplacement({ generationId, resolve }),
          ),
        onUpload: (selectedFile, selectedMode, expectedCurrentGenerationId) => {
          artworkSelectionDirty.current = true;
          return onUpload(
            selectedFile,
            selectedMode,
            photoVersionId,
            expectedCurrentGenerationId === undefined
              ? undefined
              : { expectedCurrentGenerationId },
          );
        },
      });
      if (result.status === "blocked") {
        setArtworkUploadPreflightError(
          "A mockup is being generated for this photo. Try again when it finishes.",
        );
        return;
      }
      if (result.status !== "uploaded") return;
      const assetId = result.assetId;
      setActiveArtworkIds((current) => {
        const next =
          mode === "replace" ? [assetId] : [...new Set([...current, assetId])];
        persistPhotoArtworkSelection(
          browserPhotoArtworkSelectionStorage(),
          selectionKey,
          next,
        );
        return next;
      });
    } catch {
      setArtworkUploadPreflightError(
        "Could not verify this photo's saved mockup. No artwork was uploaded.",
      );
    } finally {
      setArtworkUploadChecking(false);
    }
  }

  function resolveArtworkReplacement(confirmed: boolean) {
    const pending = pendingArtworkReplacement;
    if (!pending) return;
    setPendingArtworkReplacement(null);
    pending.resolve(confirmed);
  }

  async function uploadLibraryArtwork(file: File, mode: "replace" | "append") {
    setLibraryPickerMode(null);
    await uploadArtwork(file, mode);
  }

  async function applyArtworkEdit(
    artwork: MockupAsset,
    file: File,
    expectedCurrentGenerationId: string | null,
  ): Promise<boolean> {
    const assetId = await onUpload(file, "replace-assignment", photoVersionId, {
      replaceArtworkVersionId: artwork.id,
      expectedCurrentGenerationId,
    });
    if (!assetId) return false;
    copyArtworkPlacement(projectId, photoVersionId, artwork.id, assetId);
    const next = activeArtworkIds.map((id) =>
      id === artwork.id ? assetId : id,
    );
    persistPhotoArtworkSelection(
      browserPhotoArtworkSelectionStorage(),
      selectionKey,
      next,
    );
    setActiveArtworkIds(next);
    return true;
  }

  const activeArtworks = useMemo(
    () => artworks.filter((artwork) => activeArtworkIds.includes(artwork.id)),
    [activeArtworkIds, artworks],
  );
  const removeArtworkFromCurrentPhoto = useCallback(
    (artworkId: string) => {
      artworkSelectionDirty.current = true;
      const next = removePhotoArtworkAssignment(
        browserPhotoArtworkSelectionStorage(),
        selectionKey,
        activeArtworkIds,
        artworkId,
      );
      setActiveArtworkIds(next);
    },
    [activeArtworkIds, selectionKey],
  );
  useEffect(() => {
    if (!selectionLoaded) return;
    onActiveArtworksChange?.(signId, photoVersionId, activeArtworks);
  }, [
    activeArtworks,
    onActiveArtworksChange,
    photoVersionId,
    selectionLoaded,
    signId,
  ]);
  useEffect(() => {
    onRemoveArtworkActionChange?.(removeArtworkFromCurrentPhoto);
    return () => onRemoveArtworkActionChange?.(null);
  }, [onRemoveArtworkActionChange, removeArtworkFromCurrentPhoto]);
  const hasArtwork = activeArtworks.length > 0;
  const firstLogoMode =
    savedArtworkVersionIds?.length === 0 && savedTextSnapshot?.lines.length
      ? "append"
      : "replace";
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
        {hasArtwork ? (
          <div>
            <div className={compositionStyles.sectionLabel}>Artwork</div>
            {activeArtworks.map((artwork, index) => (
              <article
                className={compositionStyles.artworkCard}
                key={artwork.id}
              >
                <SignToolbar
                  id={artwork.id}
                  values={artworkPreferencesById[artwork.id] ?? preferences}
                  options={SIGN_TYPE_OPTIONS}
                  disabled={busy}
                  update={patch=>editArtworkPreferences(artwork.id,{
                    ...patch,
                    ...(patch.faceColor ? {faceEnabled:true,faceSource:"CUSTOM" as const} : {}),
                    ...(patch.returnColor ? {returnEnabled:true,returnSource:"CUSTOM" as const} : {}),
                    ...(patch.lighting ? {ledEnabled:patch.lighting!=="Non-illuminated"} : {}),
                  })}
                />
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
                      defaultValue={
                        artworkPreferencesById[artwork.id]?.signType ??
                        preferences.signType
                      }
                      onChange={(value) =>
                        editArtworkPreferences(artwork.id, { signType: value })
                      }
                    />
                  </div>
                  <div
                    className={`${compositionStyles.artworkActions} ${styles.artworkActions}`}
                  >
                    <button
                      type="button"
                      aria-label={`Generate mockup for artwork ${index + 1}`}
                      disabled={busy || !onGenerateArtwork}
                      onClick={() => onGenerateArtwork?.(artwork.id)}
                    >
                      Generate Mockup
                    </button>
                    <button
                      type="button"
                      className={`${styles.artworkIconButton} ${styles.cropArtworkButton}`}
                      aria-label="Crop artwork"
                      title="Crop artwork"
                      disabled={busy}
                      onClick={(event) =>
                        setCropEditor({
                          artwork,
                          trigger: event.currentTarget,
                        })
                      }
                    >
                      <svg
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                        focusable="false"
                        data-icon="crop"
                      >
                        <path d="M6 2v14a2 2 0 0 0 2 2h14" />
                        <path d="M18 22V8a2 2 0 0 0-2-2H2" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className={`${styles.artworkIconButton} ${styles.removeArtworkButton}`}
                      aria-label="Remove artwork"
                      title="Remove artwork from the current photo"
                      onClick={() => removeArtworkFromCurrentPhoto(artwork.id)}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                        focusable="false"
                        data-icon="remove"
                      >
                        <path d="m6 6 12 12M18 6 6 18" />
                      </svg>
                    </button>
                  </div>
                </div>
                {cropEditor?.artwork.id === artwork.id ? (
                  <ArtworkCropDialog
                    artwork={artwork}
                    busy={busy}
                    error={uploadError}
                    trigger={cropEditor.trigger}
                    inspectCurrentGeneration={
                      inspectCurrentGeneration ??
                      (async () => ({ generationId: null, inProgress: false }))
                    }
                    onApply={(file, _removeBackground, expectedGenerationId) =>
                      applyArtworkEdit(artwork, file, expectedGenerationId)
                    }
                    onClose={() => setCropEditor(null)}
                  />
                ) : null}
                <p className={compositionStyles.dimensions}>
                  {artwork.widthPixels && artwork.heightPixels
                    ? `${artwork.widthPixels} × ${artwork.heightPixels} px`
                    : `Artwork for ${signName}`}
                </p>
                <MockupFabricationControls
                  preferences={
                    artworkPreferencesById[artwork.id] ?? preferences
                  }
                  artworkId={artwork.id}
                  cabinetKey={`${projectId}:${signId}:${photoVersionId}`}
                  artworkUrl={artwork.assetUrl}
                  busy={busy}
                  update={(key, value) =>
                    editArtworkPreferences(artwork.id, {
                      [key]: value,
                      ...(value === "CUSTOM" && key === "faceSource"
                        ? { faceEnabled: true }
                        : {}),
                      ...(value === "CUSTOM" && key === "returnSource"
                        ? { returnEnabled: true }
                        : {}),
                      ...(value === "CUSTOM" && key === "ledSource"
                        ? { ledEnabled: true }
                        : {}),
                    })
                  }
                  updateColor={(sourceKey, colorKey, value) =>
                    editArtworkPreferences(artwork.id, {
                      [sourceKey]: "CUSTOM",
                      [colorKey]: value,
                      ...(sourceKey === "faceSource"
                        ? { faceEnabled: true }
                        : sourceKey === "returnSource"
                          ? { returnEnabled: true }
                          : { ledEnabled: true }),
                    })
                  }
                />
              </article>
            ))}
          </div>
        ) : (
          <>
            {savedComposition && !savedComposition.spec.composition ? (
              <article className={compositionStyles.artworkCard}>
                <div className={compositionStyles.artworkTopRow}>
                  <MockupOptionPicker
                    label="Sign type"
                    options={SIGN_TYPE_OPTIONS}
                    defaultValue={preferences.signType}
                    onChange={(value) => update("signType", value)}
                  />
                </div>
                <MockupFabricationControls
                  preferences={preferences}
                  artworkId={`saved-${savedComposition.generationId}`}
                  cabinetKey={`${projectId}:${signId}:${photoVersionId}`}
                  artworkUrl={artworks.find(
                    (asset) => asset.id === savedComposition.artworkVersionId,
                  )?.assetUrl}
                  busy={busy}
                  update={update}
                  updateColor={updateColor}
                />
              </article>
            ) : null}
          </>
        )}
        <MockupTextLinesEditor
          key={textLinesStorageKey(projectId, signId, photoVersionId)}
          storageKey={textLinesStorageKey(projectId, signId, photoVersionId)}
          signTypes={SIGN_TYPE_OPTIONS}
          disabled={busy}
          onGenerateLine={onGenerateLine}
          editorRef={textEditor}
          onChange={publishTextLines}
          savedSnapshot={savedTextSnapshot}
        />
        {hasArtwork ? (
          <div className={compositionStyles.secondaryActions}>
            <label className={compositionStyles.uploadButton}>
              {uploading ? "Uploading…" : "Upload Artwork"}
              <input
                className={compositionStyles.srOnly}
                type="file"
                accept="image/png,image/jpeg,image/svg+xml"
                disabled={artworkUploadBusy}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) void uploadArtwork(file, "replace");
                  event.currentTarget.value = "";
                }}
              />
            </label>
            <button
              type="button"
              disabled={artworkUploadBusy}
              onClick={() => appendInput.current?.click()}
            >
              + Add another artwork
            </button>
            <input
              ref={appendInput}
              className={compositionStyles.srOnly}
              type="file"
              accept="image/png,image/jpeg,image/svg+xml"
              disabled={artworkUploadBusy}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) void uploadArtwork(file, "append");
                event.currentTarget.value = "";
              }}
            />
            <button
              type="button"
              disabled={artworkUploadBusy}
              onClick={() => setLibraryPickerMode("append")}
            >
              Import from Library
            </button>
          </div>
        ) : (
          <div className={compositionStyles.addArtwork}>
            <div className={compositionStyles.sectionLabel}>Artwork</div>
            <div className={compositionStyles.emptyArtwork}>
              {savedComposition ? null : (
                <p>Add artwork or text to start building your sign</p>
              )}
              <div className={compositionStyles.emptyActions}>
                <label className={compositionStyles.uploadButton}>
                  {uploading ? "Uploading…" : "Upload Artwork"}
                  <input
                    className={compositionStyles.srOnly}
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml"
                    disabled={artworkUploadBusy}
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      if (file) void uploadArtwork(file, firstLogoMode);
                      event.currentTarget.value = "";
                    }}
                  />
                </label>
                <button
                  type="button"
                  disabled={artworkUploadBusy}
                  onClick={() => setLibraryPickerMode(firstLogoMode)}
                >
                  From Library
                </button>
                <button
                  type="button"
                  disabled={artworkUploadBusy}
                  onClick={() => textEditor.current?.addLine()}
                >
                  + Add Text
                </button>
              </div>
              {savedComposition ? null : (
                <span className={compositionStyles.requirement}>
                  Enter text or upload logo
                </span>
              )}
            </div>
          </div>
        )}
        {pendingArtworkReplacement ? (
          <ArtworkReplacementConfirmation
            onKeep={() => resolveArtworkReplacement(false)}
            onReplace={() => resolveArtworkReplacement(true)}
          />
        ) : null}
        {libraryPickerMode ? (
          <ArtworkLibraryPickerDialog
            onClose={() => setLibraryPickerMode(null)}
            onPick={(file) =>
              void uploadLibraryArtwork(file, libraryPickerMode)
            }
          />
        ) : null}
        {artworkUploadPreflightError ? (
          <p className="form-message error" role="alert">
            {artworkUploadPreflightError}
          </p>
        ) : null}
        {uploadError ? (
          <p className="form-message error" role="alert">
            {uploadError}
          </p>
        ) : null}
        {workspaceRefreshPending ? (
          <div role="status">
            <p className={compositionStyles.requirement}>
              Artwork was saved. Its latest version could not be loaded yet.
            </p>
            <button
              type="button"
              className={compositionStyles.uploadButton}
              disabled={busy}
              onClick={onRetryWorkspaceRefresh}
            >
              {busy ? "Refreshing…" : "Retry refresh"}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function MockupNightViewCard({
  projectId = "preview",
  nightView,
  compositionScope,
  savedComposition,
  forceSavedCompositionGenerationId,
  onNightViewChange,
}: Readonly<{
  projectId?: string;
  nightView?: boolean;
  compositionScope?: Readonly<{ signId: string; photoVersionId: string }>;
  savedComposition?: Readonly<{
    generationId: string;
    spec: MockupPromptSpec;
    nightView: boolean;
  }>;
  forceSavedCompositionGenerationId?: string | null;
  onNightViewChange?: (enabled: boolean) => void;
}>) {
  const { preferences, update, restore, preferencesLoaded } =
    useMockupCompositionPreferences(projectId, {}, compositionScope);
  const restoredGenerationId = useRef<string | null>(null);
  const forcedRestoredGenerationId = useRef<string | null>(null);
  useEffect(() => {
    if (preferencesLoaded) onNightViewChange?.(preferences.nightView);
  }, [onNightViewChange, preferences.nightView, preferencesLoaded]);
  useEffect(() => {
    const forceRestore =
      savedComposition &&
      forceSavedCompositionGenerationId === savedComposition.generationId &&
      forcedRestoredGenerationId.current !== savedComposition.generationId;
    if (
      !preferencesLoaded ||
      !savedComposition ||
      (restoredGenerationId.current === savedComposition.generationId &&
        !forceRestore)
    ) {
      return;
    }
    restoredGenerationId.current = savedComposition.generationId;
    const artworkSpec = savedArtworkSpec(savedComposition.spec);
    restore(
      artworkSpec
        ? compositionPreferencesFromSavedGeneration(
            artworkSpec,
            savedComposition.nightView,
          )
        : { nightView: savedComposition.nightView },
      { generationId: savedComposition.generationId, force: !!forceRestore },
    );
    if (forceRestore)
      forcedRestoredGenerationId.current = savedComposition.generationId;
  }, [
    forceSavedCompositionGenerationId,
    preferencesLoaded,
    restore,
    savedComposition,
  ]);
  const nightRequest=useContext(NightRequest);
  useEffect(()=>{
    if(!nightRequest) return;
    nightRequest.current=()=>update("nightView",true);
    return ()=>{nightRequest.current=null;};
  },[nightRequest,update]);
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
        onClick={() => {
          const next = !enabled;
          update("nightView", next);
        }}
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
  canRestoreArchived,
  restoreBusy,
  onRestore,
}: Readonly<{
  onGenerate?: () => void;
  busy: boolean;
  hasSavedMockup: boolean;
  error: string | null;
  acceptBusy?: boolean;
  onAcceptReview?: () => void;
  canRestoreArchived: boolean;
  restoreBusy: boolean;
  onRestore: () => void;
}>) {
  return (
    <div className={compositionStyles.generateActions}>
      <button
        type="button"
        className={compositionStyles.generateButton}
        onClick={onGenerate}
        disabled={busy || !onGenerate}
        aria-busy={busy}
      >
        {busy
          ? "Generating mockup…"
          : hasSavedMockup
            ? "Update Mockup"
            : "Generate Mockup"}
      </button>
      {canRestoreArchived ? (
        <button
          type="button"
          className={compositionStyles.restoreMockupButton}
          onClick={onRestore}
          disabled={restoreBusy}
          aria-busy={restoreBusy}
        >
          {restoreBusy ? "Restoring…" : "Restore removed mockup"}
        </button>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}

export function isReviewableMockupCandidate(
  job: MockupGenerationJob,
  cleanupVersionId: string | null,
  activeArtworkId: string | null,
): boolean {
  if (
    job.status !== "MANUAL_REVIEW" ||
    job.cleanupVersionId !== cleanupVersionId ||
    !activeArtworkId ||
    job.artworkVersionId !== activeArtworkId
  )
    return false;
  if (job.errorCode?.startsWith("MOCKUP_DAY_FAILED_"))
    return !job.dayUrl && Boolean(job.nightUrl);
  return (
    Boolean(job.dayUrl) &&
    (job.errorCode === "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED" ||
      job.errorCode === "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED" ||
      job.errorCode === "MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED")
  );
}

const bestCandidateCode = "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED";
const unchangedRefinementCode = "MOCKUP_REFINEMENT_UNCHANGED";

// This projection cannot be used as an approved generation or a review action.
type MockupDisplayCandidate = Pick<
  MockupGenerationJob,
  | "id"
  | "dayUrl"
  | "nightUrl"
  | "nightView"
  | "canRefine"
  | "autoRefine"
  | "cancelCandidateId"
  | "refinementRequired"
> &
  Readonly<{ inputs?: MockupGenerationJob }>;

export function mockupDisplayCandidate(
  job: MockupGenerationJob,
  cleanupVersionId: string | null,
  previous?: MockupDisplayCandidate | null,
): MockupDisplayCandidate | null {
  const unchanged = job.errorCode === unchangedRefinementCode;
  if (
    job.status !== "MANUAL_REVIEW" ||
    (job.errorCode !== bestCandidateCode && !unchanged) ||
    job.cleanupVersionId !== cleanupVersionId
  )
    return null;
  const retainDay = unchanged || previous?.refinementRequired?.day === false;
  const retainNight =
    unchanged || previous?.refinementRequired?.night === false;
  const dayUrl = (retainDay && previous?.dayUrl) || job.dayUrl;
  const nightUrl = (retainNight && previous?.nightUrl) || job.nightUrl;
  if (!dayUrl && !nightUrl) return null;
  return {
    id: job.id,
    dayUrl,
    nightUrl,
    nightView: previous?.nightView ?? job.nightView,
    canRefine: job.canRefine,
    autoRefine: job.autoRefine,
    cancelCandidateId: job.cancelCandidateId,
    refinementRequired: job.refinementRequired,
    inputs: job,
  };
}

export function createMockupRefinementRequest(
  submit = refineMockupGenerationJob,
) {
  const attempts = new Map<
    string,
    {
      key: string;
      pending?: Promise<MockupGenerationStart>;
    }
  >();
  return (projectId: string, source: MockupDisplayCandidate) => {
    if (source.canRefine !== true || (!source.dayUrl && !source.nightUrl))
      return null;
    const required = source.refinementRequired;
    if (required?.day === false && required.night === false)
      return "MOCKUP_ALREADY_QUALIFIED" as const;

    const scope = `signflow:mockup-refine:${projectId}:${source.id}`;
    let attempt = attempts.get(scope);
    if (attempt?.pending) return attempt.pending;
    if (!attempt) {
      let key = `mockup-refine-${crypto.randomUUID()}`;
      try {
        const retry = window.sessionStorage.getItem(scope);
        if (retry && /^mockup-refine-[a-f0-9-]{36}$/.test(retry)) key = retry;
        else window.sessionStorage.setItem(scope, key);
      } catch {
        // In-memory retries still share a key with browser storage disabled.
      }
      attempt = { key };
      attempts.set(scope, attempt);
    }
    const request = submit(projectId, source.id, attempt.key);
    attempt.pending = request;
    void request.then(
      () => {
        attempts.delete(scope);
        try {
          window.sessionStorage.removeItem(scope);
        } catch {
          // A stale key only replays the same child job.
        }
      },
      () => {
        // Never start another paid operation on an ambiguous network failure.
        attempt.pending = undefined;
      },
    );
    return request;
  };
}

export function mockupCanvasPreview(
  saved: MockupGenerationJob | null,
  candidate: MockupDisplayCandidate | null,
  temporary: MockupGenerationJob["preview"],
  preferredMode?: "DAY" | "NIGHT",
) {
  const nightImageAvailable = Boolean(
    temporary ? temporary.nightUrl : (candidate?.nightUrl ?? saved?.nightUrl),
  );
  const defaultNight =
    candidate && !temporary
      ? Boolean(
          candidate.nightUrl && (!candidate.dayUrl || candidate.nightView),
        )
      : temporary
        ? Boolean(temporary.nightUrl && !temporary.dayUrl)
        : saved?.nightView;
  const requestedMode =
    preferredMode ??
    savedGenerationPreviewMode(nightImageAvailable, defaultNight);
  const previewMode: "DAY" | "NIGHT" =
    nightImageAvailable &&
    (requestedMode === "NIGHT" || Boolean(temporary && !temporary.dayUrl))
      ? "NIGHT"
      : "DAY";
  const field = previewMode === "NIGHT" ? "nightUrl" : "dayUrl";
  const candidateUrl = temporary ? null : candidate?.[field];
  return {
    previewMode,
    nightImageAvailable,
    imageUrl: temporary?.[field] ?? candidateUrl ?? saved?.[field] ?? null,
    showingCandidate: Boolean(candidateUrl && candidateUrl !== saved?.[field]),
  } as const;
}

type GenerationViewState = Readonly<{
  photoKey: string;
  saved: MockupGenerationJob | null;
  displayCandidate?: MockupDisplayCandidate | null;
  refining?: boolean;
  refinementNoticeId?: string | null;
  cancellation?: "REQUESTING" | "REVIEWING" | null;
  nightRequired?: boolean;
  temporaryPreview?: NonNullable<MockupGenerationJob["preview"]> | null;
  temporaryPreviewVisible?: boolean;
  pendingInputs?: MockupGenerationJob | null;
  allowWorkspacePreview?: boolean;
  review?: MockupGenerationJob | null;
  pendingJobId: string | null;
  starting: boolean;
  error: string | null;
  traceId?: string | null;
}>;

export function mockupGenerationProgressMessage(
  hasTemporaryPreview: boolean,
): string {
  return hasTemporaryPreview
    ? "Refining your mockup…"
    : "Generating your 3D sign… This may take a few minutes.";
}

export function canCancelMockupGeneration(
  jobId: string | null | undefined,
  preview: MockupGenerationJob["preview"],
  nightRequired: boolean,
  loaded: Readonly<{
    candidateId: string;
    day: boolean;
    night: boolean;
  }> | null,
): boolean {
  return Boolean(
    jobId &&
      preview?.dayUrl &&
      loaded?.candidateId === preview.candidateId &&
      loaded.day &&
      (!nightRequired || (preview.nightUrl && loaded.night)),
  );
}

export function MockupGenerationProgress({
  hasPreview,
  canCancel,
  stopping,
  onCancel,
}: Readonly<{
  hasPreview: boolean;
  canCancel: boolean;
  stopping: boolean;
  onCancel(): void;
}>) {
  return (
    <div
      className={`${styles.generationOverlay} ${hasPreview ? styles.generationOverlayPreview : ""}`}
      data-testid="mockup-generation-overlay"
      role="status"
      aria-live="polite"
    >
      <span className={styles.generationOverlayMessage}>
        <span className={styles.generationSpinner} aria-hidden="true" />
        <span>
          {stopping
            ? "Finishing review…"
            : mockupGenerationProgressMessage(hasPreview)}
        </span>
        {canCancel ? (
          <button
            type="button"
            className={styles.generationCancel}
            disabled={stopping}
            onClick={onCancel}
            title="Keep these images and stop further generation"
          >
            {stopping ? "Stopping…" : "Cancel"}
          </button>
        ) : null}
      </span>
    </div>
  );
}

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

/** Only approved results can provide placement, proposal and saved state. */
export function selectMockupPreviewJob(
  saved: MockupGenerationJob | null | undefined,
  cleanupVersionId: string | null,
): MockupGenerationJob | null {
  return saved?.status === "SUCCEEDED" &&
    saved.cleanupVersionId === cleanupVersionId &&
    saved.dayUrl
    ? saved
    : null;
}

type MockupAdditiveTarget = Readonly<{
  kind: "artwork" | "text" | "batch";
  id: string;
}>;
type SavedElementReadback = MockupGenerationJob &
  Readonly<{
    renderedArtworkVersionIds?: readonly string[];
    renderedTextLineIds?: readonly string[];
  }>;

/** Only append when the saved image's complete element inventory is known. */
export function additiveMockupTargetForSavedGeneration(
  saved: SavedElementReadback | null,
  artworkIds: readonly string[],
  textLineIds: readonly string[],
): MockupAdditiveTarget | "READBACK_UNAVAILABLE" | null {
  if (
    !saved ||
    !(
      saved.status === "SUCCEEDED" ||
      (saved.status === "MANUAL_REVIEW" &&
        saved.dayUrl &&
        [bestCandidateCode, unchangedRefinementCode].includes(
          saved.errorCode ?? "",
        ))
    )
  )
    return null;
  if (!saved.renderedArtworkVersionIds || !saved.renderedTextLineIds)
    return "READBACK_UNAVAILABLE";
  const existingArtworkIds = new Set(saved.renderedArtworkVersionIds);
  const existingTextLineIds = new Set(saved.renderedTextLineIds);
  const additions: MockupAdditiveTarget[] = [...new Set(artworkIds).values()]
    .filter((id) => !existingArtworkIds.has(id))
    .map((id) => ({ kind: "artwork" as const, id }));
  additions.push(
    ...[...new Set(textLineIds).values()]
      .filter((id) => !existingTextLineIds.has(id))
      .map((id) => ({ kind: "text" as const, id })),
  );
  return additions.length > 1
    ? { kind: "batch", id: "all" }
    : (additions[0] ?? null);
}

function withTraceReference(message: string, traceId: string | null): string {
  return traceId ? `${message} Reference ID: ${traceId}` : message;
}

function includesCabinet(spec: MockupGenerationJob["spec"]): boolean {
  return Boolean(
    spec?.cabinet ||
    spec?.composition?.textLines.some((line) => line.cabinet) ||
    spec?.composition?.artworkElements.some((element) => element.spec.cabinet),
  );
}

export function mockupGenerationFailureMessage(
  errorCode: string | null,
  traceId: string | null,
  status: MockupGenerationJob["status"],
  hasCabinet = false,
): string | null {
  if (errorCode === "MOCKUP_ALREADY_QUALIFIED")
    return "Images are already perfect. No refinement needed.";
  if (
    status === "MANUAL_REVIEW" &&
    (errorCode === bestCandidateCode || errorCode === unchangedRefinementCode)
  )
    return null;
  if (errorCode === "MOCKUP_CREDIT_QUOTA_EXCEEDED")
    return withTraceReference(
      "AI image credits are used up. Upgrade your plan to keep generating mockups. Your saved image is unchanged.",
      traceId,
    );
  if (errorCode === "MOCKUP_PHOTO_SCENE_REVIEW_REQUIRED")
    return withTraceReference(
      "Image candidates were generated, but automated quality review is not yet available. No new image was saved; your saved image is unchanged.",
      traceId,
    );
  if (
    errorCode === "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED" ||
    errorCode === "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED" ||
    errorCode === "MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED"
  )
    return withTraceReference(
      "Mockup generation stopped for a quality check. No new image was saved; your saved image is unchanged.",
      traceId,
    );

  let message: string;
  if (errorCode?.startsWith("MOCKUP_DAY_FAILED_")) {
    message =
      "The DAY image could not be completed. No new mockup was saved. Your saved image is unchanged.";
  } else if (errorCode === "MOCKUP_AI_REVIEW_NO_ELIGIBLE_CANDIDATE") {
    message =
      "No 3D image was available to publish. Your saved image is unchanged.";
  } else if (errorCode === "MOCKUP_PAID_SUBMISSION_AMBIGUOUS") {
    message =
      "The image request may have reached the provider, but completion was not confirmed. Do not retry yet; use the Reference ID to check its status. Your saved image is unchanged.";
  } else if (errorCode === "MOCKUP_CARD_REGION_OVERLAP") {
    message =
      "This placement overlaps an existing 3D sign. Move or resize the card before generating.";
  } else if (errorCode === "MOCKUP_CARD_LEGACY_UPDATE_UNSUPPORTED") {
    message =
      "This saved sign was generated before individual cards could be edited. Its 3D image is still available.";
  } else if (errorCode === "MOCKUP_QUEUE_EXPIRED") {
    message =
      "The generation did not start before its queue expired. You can try Update Mockup again. Your saved image is unchanged.";
  } else if (errorCode === "MOCKUP_PHOTO_SCENE_SCHEMA_UNAVAILABLE") {
    message =
      "Mockup generation is waiting for the photo scene classification update. The image provider was not called. Your saved image is unchanged.";
  } else if (
    errorCode === "MOCKUP_PROVIDER_REQUEST_FAILED" ||
    /^MOCKUP_PROVIDER_(FETCH|RESPONSE_BODY)_(DNS|CONNECT|TLS|SOCKET|UNKNOWN)$/.test(
      errorCode ?? "",
    ) ||
    errorCode === "MOCKUP_PROVIDER_TIMEOUT"
  ) {
    message =
      "The image provider could not be reached. Check the network proxy, then try Update Mockup again. Your saved image is unchanged.";
  } else if (errorCode === "MOCKUP_PROVIDER_PAYMENT_REQUIRED") {
    message =
      "The image service requires billing attention before generation can continue. Ask your administrator to check the connected image service. Your saved image is unchanged.";
  } else if (errorCode === "MOCKUP_PROVIDER_RATE_LIMITED") {
    message =
      "The image provider is rate-limiting requests. Wait briefly, then try Update Mockup again. Your saved image is unchanged.";
  } else if (
    errorCode === "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT" ||
    errorCode === "MOCKUP_SCENE_DRIFT"
  ) {
    message = hasCabinet
      ? "The generated image changed the cabinet size or position, or altered the storefront. Your saved image is unchanged."
      : "The generated image changed the storefront outside the sign area, so it was rejected. Review the sign placement and try again. Your saved image is unchanged.";
  } else if (hasCabinet && errorCode === "MOCKUP_NIGHT_SIGN_NOT_LIT") {
    message =
      "The NIGHT image did not show enough internal lighting across the cabinet face. Your saved image is unchanged.";
  } else if (errorCode === "MOCKUP_NIGHT_SCENE_UNCHANGED") {
    message =
      "The NIGHT image did not make the scene visibly darker, so it was rejected. Keep Night View enabled and try again. Your saved image is unchanged.";
  } else if (errorCode === "MOCKUP_NIGHT_LIGHT_NOT_LOCALIZED") {
    message =
      "The NIGHT image did not show the selected sign light fading into the surrounding area, so it was rejected. Review the lighting and LED settings, then try again. Your saved image is unchanged.";
  } else if (
    errorCode === "MOCKUP_PLACEMENT_INVALID" ||
    errorCode === "MOCKUP_PLACEMENT_OUTSIDE_PHOTO"
  ) {
    message =
      "The sign placement is outside the usable photo area. Adjust its position or size, then try again. Your saved image is unchanged.";
  } else if (status === "MANUAL_REVIEW" && !errorCode) {
    message =
      "Mockup generation stopped for review. No new image was saved; your saved image is unchanged.";
  } else {
    message = errorCode
      ? `Mockup could not be generated (${errorCode}). Your saved image is unchanged.`
      : "Mockup could not be generated. Your saved image is unchanged.";
  }
  return withTraceReference(message, traceId);
}

export function savedCompositionForPhoto(
  job: MockupGenerationJob | null | undefined,
  cleanupVersionId: string | null,
): Readonly<{
  generationId: string;
  spec: MockupPromptSpec;
  nightView: boolean;
  artworkVersionId?: string;
}> | null {
  if (
    !job ||
    job.status !== "SUCCEEDED" ||
    job.cleanupVersionId !== cleanupVersionId ||
    !job.spec
  ) {
    return null;
  }
  return {
    generationId: job.id,
    spec: job.spec,
    nightView: job.nightView ?? Boolean(job.nightUrl),
    ...(job.artworkVersionId ? { artworkVersionId: job.artworkVersionId } : {}),
  };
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

function pendingMockupTraceKey(photoKey: string): string {
  return `signflow:mockup-generation-trace:${photoKey}`;
}

function archivedMockupKey(photoKey: string): string {
  return `signflow:mockup-generation-archived:${photoKey}`;
}

function readArchivedMockupId(photoKey: string): string | null {
  try {
    const value = window.localStorage.getItem(archivedMockupKey(photoKey));
    return value && /^[1-9]\d{0,18}$/.test(value) ? value : null;
  } catch {
    return null;
  }
}

function writeArchivedMockupId(photoKey: string, jobId: string | null): void {
  try {
    const key = archivedMockupKey(photoKey);
    if (jobId) window.localStorage.setItem(key, jobId);
    else window.localStorage.removeItem(key);
  } catch {
    // The in-memory restore remains available for this page session.
  }
}

function sameMockupPlacement(
  left: MockupPromptPlacement,
  right: MockupPromptPlacement,
): boolean {
  return (
    Math.abs(left.centerX - right.centerX) < 0.000001 &&
    Math.abs(left.centerY - right.centerY) < 0.000001 &&
    Math.abs(left.widthRatio - right.widthRatio) < 0.000001 &&
    Math.abs((left.heightRatio ?? 0) - (right.heightRatio ?? 0)) < 0.000001 &&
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

// Rotating signed URLs alone must not reset a local draft or reload its price.
function workspaceRevision(workspace: MockupWorkspace) {
  return JSON.stringify(workspace, (key, value) =>
    key.endsWith("Url") ? undefined : value,
  );
}

export function MockupEditor({
  projectId,
  signId,
  photoId = "",
  access,
  accountIdentity,
  initialWorkspace = null,
  canGenerateMockups: initialCanGenerate = false,
  roleLabel,
}: Readonly<{
  projectId: string;
  signId: string;
  photoId?: string;
  access: WorkspaceAccess;
  accountIdentity: AccountIdentity | null;
  initialWorkspace?: MockupWorkspace | null;
  canGenerateMockups?: boolean;
  roleLabel?: string;
}>) {
  const canRead = access === "MEMBER" || access === "SESSION_PENDING";
  const [workspace, setWorkspace] = useState<MockupWorkspace | null>(
    canRead ? initialWorkspace : null,
  );
  const canGenerateMockups = canRead &&
    (workspace?.canGenerateMockups ?? initialCanGenerate);
  const [projectName, setProjectName] = useState<string | null>(null);
  const [proposalContext, setProposalContext] =
    useState<ProposalProjectContext | null>(null);
  const [proposalOpen, setProposalOpen] = useState(false);
  const editorScrollTarget = useRef("mockup-composition");
  const [metadataRefresh, setMetadataRefresh] = useState(0);
  const [closeDealError, setCloseDealError] = useState<string | null>(null);
  const [newMockupBusy, setNewMockupBusy] = useState(false);
  const openUpgradeDialogRef = useRef<OpenUpgradeDialog | null>(null);
  const captureUpgradeDialog = useCallback((open: OpenUpgradeDialog) => {
    openUpgradeDialogRef.current = open;
  }, []);

  const startNewMockup = useCallback(async () => {
    if (newMockupBusy) return;
    const version = proposalContext?.version;
    if (!version) {
      setCloseDealError(
        "Project version is unavailable. Refresh and try again.",
      );
      return;
    }
    setNewMockupBusy(true);
    setCloseDealError(null);
    try {
      await submitProjectWorkflowAction({
        projectId,
        expectedVersion: version,
        action: "SELECT_CONCEPT",
        payload: { conceptName: "New Mockup" },
      });
      setMetadataRefresh((value) => value + 1);
    } catch (error) {
      setCloseDealError(
        error instanceof Error
          ? `${error.message}. Refresh and try again.`
          : "Could not start a new mockup.",
      );
    } finally {
      setNewMockupBusy(false);
    }
  }, [newMockupBusy, proposalContext?.version, projectId]);

  useEffect(() => {
    if (canRead && signId) {
      editorScrollTarget.current = "mockup-composition";
      setProposalOpen(true);
    }
  }, [canRead, signId]);

  const [signAppearances, setSignAppearances] = useState<
    Record<string, SignAppearance>
  >({});
  const [status, setStatus] = useState<EditorStatus>(
    canRead && !initialWorkspace ? "LOADING" : "READY",
  );

  useEffect(() => {
    if (!proposalOpen || status !== "READY") return;
    const frame = requestAnimationFrame(() => {
      document.getElementById(editorScrollTarget.current)?.scrollIntoView({
        block: "start",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [proposalOpen, status]);
  const [error, setError] = useState<string | null>(null);
  const [artworkUploadBusy, setArtworkUploadBusy] = useState(false);
  const [artworkUploadError, setArtworkUploadError] = useState<string | null>(
    null,
  );
  const [artworkWorkspaceReadRetries, setArtworkWorkspaceReadRetries] =
    useState<Record<string, ArtworkWorkspaceReadRetry>>({});
  const [artworkWorkspaceReadBusy, setArtworkWorkspaceReadBusy] =
    useState(false);
  const artworkPreviewObjectUrls = useRef(new Map<string, string>());
  const [derivedTextArtworkIds, setDerivedTextArtworkIds] = useState<
    readonly string[]
  >([]);
  const [
    loadedDerivedTextArtworkProjectId,
    setLoadedDerivedTextArtworkProjectId,
  ] = useState<string | null>(null);
  useEffect(() => {
    const saved = storedJson(`signflow:mockup-text-artifacts:${projectId}`);
    // Restore a stable snapshot for this project. A replayed state updater
    // must not create new artwork lists and restart the selection effects.
    const ids = Array.isArray(saved)
      ? saved.filter(
          (id): id is string =>
            typeof id === "string" && /^[1-9]\d{0,18}$/.test(id),
        )
      : [];
    setDerivedTextArtworkIds([...new Set(ids)]);
    setLoadedDerivedTextArtworkProjectId(projectId);
  }, [projectId]);
  useEffect(() => {
    if (loadedDerivedTextArtworkProjectId !== projectId) return;
    try {
      window.localStorage.setItem(
        `signflow:mockup-text-artifacts:${projectId}`,
        JSON.stringify(derivedTextArtworkIds),
      );
    } catch {
      // Only a display hint; server source authorization never relies on it.
    }
  }, [derivedTextArtworkIds, loadedDerivedTextArtworkProjectId, projectId]);
  const [textAnchors, setTextAnchors] = useState<
    Readonly<Record<string, string>>
  >({});
  const [textDraft, setTextDraft] = useState<Readonly<{
    key: string;
    lines: readonly TextLine[];
  }> | null>(null);
  const [textPreview, setTextPreview] = useState<Readonly<{
    key: string;
    artworks: readonly CleanupAfterArtwork[];
    error: string | null;
  }> | null>(null);
  const registerTextLines = useCallback(
    (signId: string, photoVersionId: string, lines: readonly TextLine[]) => {
      setTextDraft({ key: `${signId}:${photoVersionId}`, lines });
    },
    [],
  );
  useEffect(() => {
    if (!textDraft) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void Promise.all(textDraft.lines.map(textLinePreviewArtwork))
        .then((artworks) => {
          if (!cancelled)
            setTextPreview({
              key: textDraft.key,
              artworks: artworks.filter((artwork) => artwork !== null),
              error: null,
            });
        })
        .catch(() => {
          if (!cancelled)
            setTextPreview({
              key: textDraft.key,
              artworks: [],
              error:
                "The text preview could not be rendered. Your draft is retained.",
            });
        });
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [textDraft]);
  const [previewArtworksByPhoto, setPreviewArtworksByPhoto] = useState<
    Readonly<Record<string, readonly MockupAsset[]>>
  >({});
  const registerActivePhotoArtworks = useCallback(
    (
      photoSignId: string,
      photoVersionId: string,
      artworks: readonly MockupAsset[],
    ) => {
      setPreviewArtworksByPhoto((current) =>
        updatePhotoPreviewArtworks(
          current,
          photoSignId,
          photoVersionId,
          artworks,
        ),
      );
    },
    [],
  );
  const [removeCurrentTextLine, setRemoveCurrentTextLine] = useState<
    ((id: string) => void) | null
  >(null);
  const registerRemoveTextLine = useCallback(
    (action: ((id: string) => void) | null) =>
      setRemoveCurrentTextLine(() => action),
    [],
  );
  const [removeCurrentPhotoArtwork, setRemoveCurrentPhotoArtwork] = useState<
    ((artworkId: string) => void) | null
  >(null);
  const registerRemoveCurrentPhotoArtwork = useCallback(
    (action: ((artworkId: string) => void) | null) =>
      setRemoveCurrentPhotoArtwork(() => action),
    [],
  );
  const [generation, setGeneration] = useState<GenerationViewState | null>(
    null,
  );
  const [failedWorkspacePreviewUrl, setFailedWorkspacePreviewUrl] = useState<
    string | null
  >(null);
  const failedWorkspacePreviewUrlRef = useRef<string | null>(null);
  const [thumbnailFallbacks, setThumbnailFallbacks] = useState<
    Record<string, string>
  >({});
  const mockupPreviewCache = useRef<ReturnType<
    typeof createMockupGenerationPreviewCache
  > | null>(null);
  if (!mockupPreviewCache.current) {
    mockupPreviewCache.current = createMockupGenerationPreviewCache();
  }
  const savedMockupJobsByPhoto = useRef(new Map<string, MockupGenerationJob>());
  // The workspace snapshot can predate a local completion when switching
  // photos. Keep just the job ID and re-read it with the usual access checks.
  const completedReviewsByPhoto = useRef(
    new Map<
      string,
      {
        summary: GeneratedMockupGeneration | undefined;
        reviewJobId: string | null;
        completedJobId: string;
      }
    >(),
  );
  const pendingMockupGenerationReads = useRef(
    new Map<string, Promise<MockupGenerationJob | null>>(),
  );
  const savedMockupReadEpochByPhoto = useRef(new Map<string, number>());
  const pendingMockupRead = useRef<ReturnType<
    typeof createPendingMockupRead
  > | null>(null);
  const failedMockupPreviewRefreshes = useRef(new Set<string>());
  const invalidateSavedMockupForPhoto = useCallback(
    (
      signId: string,
      photoVersionId: string,
      options?: { preserveSaved?: boolean },
    ) => {
      const photoKey = mockupPhotoKey(projectId, signId, photoVersionId);
      pendingMockupRead.current?.invalidate(photoKey, options);
      savedMockupReadEpochByPhoto.current.set(
        photoKey,
        (savedMockupReadEpochByPhoto.current.get(photoKey) ?? 0) + 1,
      );
      savedMockupJobsByPhoto.current.delete(photoKey);
      mockupPreviewCache.current?.clearForPhoto({
        projectId,
        signId,
        photoVersionId,
      });
      for (const readKey of pendingMockupGenerationReads.current.keys()) {
        const [readProjectId, readSignId, readPhotoVersionId] = JSON.parse(
          readKey,
        ) as [string, string, string];
        if (
          readProjectId === projectId &&
          readSignId === signId &&
          readPhotoVersionId === photoVersionId
        ) {
          pendingMockupGenerationReads.current.delete(readKey);
        }
      }
      if (!options?.preserveSaved) {
        completedReviewsByPhoto.current.delete(photoKey);
        setGeneration((current) =>
          current?.photoKey.startsWith(`${photoKey}:`)
            ? {
                ...current,
                saved: null,
                displayCandidate: null,
                pendingJobId: null,
                starting: false,
                error: null,
              }
            : current,
        );
      }
    },
    [projectId],
  );
  const readSavedMockupGeneration = useCallback(
    (
      signId: string,
      photoVersionId: string,
      cleanupVersionId: string | null,
      currentJobId?: string | null,
    ) => {
      const readKey = JSON.stringify([
        projectId,
        signId,
        photoVersionId,
        cleanupVersionId,
        currentJobId ?? null,
      ]);
      const photoKey = mockupPhotoKey(projectId, signId, photoVersionId);
      const readEpoch = savedMockupReadEpochByPhoto.current.get(photoKey) ?? 0;
      const pending = pendingMockupGenerationReads.current.get(readKey);
      if (pending) return pending;

      const request = loadCurrentMockupGeneration(
        projectId,
        signId,
        photoVersionId,
        { currentJobId },
      ).then(({ job }) => {
        if (
          (savedMockupReadEpochByPhoto.current.get(photoKey) ?? 0) !== readEpoch
        )
          return null;
        if (!job || readEpoch > 0) return job;
        const summary = workspace?.signs
          .find((sign) => sign.id === signId)
          ?.generatedMockups?.find(
            (entry) => entry.photoVersionId === photoVersionId,
          );
        return reuseWorkspaceDisplayUrls(
          job,
          summary,
          failedWorkspacePreviewUrlRef.current,
        );
      });
      pendingMockupGenerationReads.current.set(readKey, request);
      void request.then(
        () => {
          if (pendingMockupGenerationReads.current.get(readKey) === request) {
            pendingMockupGenerationReads.current.delete(readKey);
          }
        },
        () => {
          if (pendingMockupGenerationReads.current.get(readKey) === request) {
            pendingMockupGenerationReads.current.delete(readKey);
          }
        },
      );
      return request;
    },
    [projectId, workspace],
  );
  const prewarmSavedMockupPreview = useCallback(
    (
      signId: string,
      photoVersionId: string,
      activeCleanupVersionId: string | null,
      generationSummary: GeneratedMockupGeneration | undefined,
      onGenerationRead?: (job: MockupGenerationJob) => void,
    ): Promise<MockupGenerationJob | null> | null => {
      const cacheKey =
        savedMockupPreviewCacheKeyForPhoto(
          projectId,
          signId,
          photoVersionId,
          activeCleanupVersionId,
          generationSummary,
        ) ??
        savedMockupPreviewCacheKeyForJob(
          projectId,
          signId,
          photoVersionId,
          activeCleanupVersionId,
          savedMockupJobsByPhoto.current.get(
            mockupPhotoKey(projectId, signId, photoVersionId),
          ),
        );
      const photoKey = mockupPhotoKey(projectId, signId, photoVersionId);
      const photoReadEpoch =
        savedMockupReadEpochByPhoto.current.get(photoKey) ?? 0;
      const cache = mockupPreviewCache.current;
      if (!cacheKey || !cache) return null;

      return loadMockupPreviewFromCache(
        cache,
        cacheKey,
        async () => {
          const job = await readSavedMockupGeneration(
            signId,
            photoVersionId,
            activeCleanupVersionId,
            cacheKey.jobId,
          );
          if (
            job?.status === "SUCCEEDED" &&
            job.dayUrl &&
            (savedMockupReadEpochByPhoto.current.get(photoKey) ?? 0) ===
              photoReadEpoch
          ) {
            savedMockupJobsByPhoto.current.set(photoKey, job);
          }
          return job;
        },
        async (job) => {
          if (job.dayUrl) await warmCleanupImage(job.dayUrl);
        },
        onGenerationRead,
      );
    },
    [projectId, readSavedMockupGeneration],
  );
  const [archivedGenerationsByPhotoKey, setArchivedGenerationsByPhotoKey] =
    useState<Record<string, MockupGenerationJob>>({});
  const [
    forceArtworkSelectionGenerationId,
    setForceArtworkSelectionGenerationId,
  ] = useState<string | null>(null);
  const [lifecycleBusyPhotoKey, setLifecycleBusyPhotoKey] = useState<
    string | null
  >(null);
  const [previewModeByPhoto, setPreviewModeByPhoto] = useState<
    Record<string, "DAY" | "NIGHT">
  >({});
  const [editingPlacementPhotoKey, setEditingPlacementPhotoKey] = useState<
    string | null
  >(null);
  const generationStartRef = useRef(false);
  const refinementRequest = useRef<ReturnType<
    typeof createMockupRefinementRequest
  > | null>(null);
  const [loadedGenerationId, setLoadedGenerationId] = useState<string | null>(
    null,
  );
  const autoRefineRequested = useRef(new Set<string>());

  const refineMockupRef = useRef<(automatic?: boolean) => void>(() => {});
  const compositionPreferencesByPhoto = useRef(
    new Map<string, MockupCompositionPreferences>(),
  );
  const artworkPreferencesByPhoto = useRef(
    new Map<string, Readonly<Record<string, MockupCompositionPreferences>>>(),
  );
  const [photoPreferences, setPhotoPreferences] = useState<{
    key:string; values:Readonly<Record<string,MockupCompositionPreferences>>;
  } | null>(null);
  const registerArtworkPreferences = useCallback((signId:string, photoVersionId:string, values:Readonly<Record<string,MockupCompositionPreferences>>) => {
    artworkPreferencesByPhoto.current.set(mockupPhotoKey(projectId, signId, photoVersionId), values);
    setPhotoPreferences({key:signId+":"+photoVersionId,values});
  }, [projectId]);
  const [localCodeTypeByPhoto, setLocalCodeTypeByPhoto] = useState<
    Record<string, string>
  >({});
  const nightViewByPhoto = useRef(new Map<string, boolean>());
  const [retry, setRetry] = useState(0);
  const preload = useRef({ workspace: initialWorkspace, retry });
  const [routeSelection, setRouteSelection] =
    useState<MockupEditorRouteSelection>(() => ({
      routeSignId: signId,
      selectedSignId: signId,
      selectedPhotoId: /^[1-9]\d*$/.test(photoId) ? photoId : null,
    }));
  useEffect(() => {
    setRouteSelection((current) =>
      reconcileMockupEditorSelectionForRoute(current, signId),
    );
  }, [signId]);
  useEffect(() => {
    if (!/^[1-9]\d*$/.test(photoId)) return;
    setRouteSelection((current) =>
      current.selectedPhotoId === photoId
        ? current
        : { ...current, selectedPhotoId: photoId },
    );
  }, [photoId]);
  const selectedSignId = routeSelection.selectedSignId;
  const selectedPhotoId = routeSelection.selectedPhotoId;
  const setSelectedSignId = (nextSignId: string) =>
    setRouteSelection((current) => ({
      ...current,
      selectedSignId: nextSignId,
    }));
  const setSelectedPhotoId = (nextPhotoId: string | null) =>
    setRouteSelection((current) => ({
      ...current,
      selectedPhotoId: nextPhotoId,
    }));
  const [compositionExpanded, setCompositionExpanded] = useState(true);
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
  const [zoomBeforeFallback, setZoomBeforeFallback] =
    useState<PhotoZoomFallback | null>(null);
  const [zoomAfterFallback, setZoomAfterFallback] =
    useState<PhotoZoomFallback | null>(null);
  const [photoZoomArtworks, setPhotoZoomArtworks] = useState<
    readonly Readonly<{
      id: string;
      assetUrl: string;
      cabinet?: CabinetLayer;
      x: number;
      y: number;
      width: number;
      heightRatio: number;
      scaleY?: number;
    }>[]
  >([]);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [dimensionCollisionHeaderOffset, setDimensionCollisionHeaderOffset] =
    useState(0);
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
  const stageCardRef = useRef<HTMLElement>(null);
  const setStageCard = useCallback((node: HTMLElement | null) => {
    stageCardRef.current = node;
    setComparisonLabelsTarget(node);
  }, []);
  const cardHeaderRef = useRef<HTMLDivElement>(null);
  const cardFooterRef = useRef<HTMLDivElement>(null);
  const dimensionCollisionHeaderOffsetRef = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const unitSelectorRef = useRef<HTMLDivElement>(null);
  const placementEditStartRef = useRef<MockupPromptPlacement | null>(null);

  useEffect(() => {
    if (!canRead) return;
    let active = true;
    const controller = new AbortController();
    if (preload.current.workspace !== initialWorkspace) {
      preload.current = { workspace: initialWorkspace, retry };
    }
    function showWorkspace(next: MockupWorkspace) {
      if (!active) return;
      setWorkspace(next);
      revokeArtworkPreviewsIncludedIn(next);
      setStatus("READY");
      setError(null);
    }
    if (initialWorkspace && preload.current.retry === retry) {
      showWorkspace(initialWorkspace);
    } else {
      void loadMockupWorkspace(projectId, {
        signal: controller.signal,
        selectedDisplay: workspaceDisplaySelection.current,
      })
        .then(showWorkspace)
        .catch((reason: unknown) => {
          if (!active) return;
          setStatus("ERROR");
          setError(
            reason instanceof Error
              ? reason.message
              : "MOCKUP_WORKSPACE_FAILED",
          );
        });
    }
    return () => {
      active = false;
      controller.abort();
    };
  }, [canRead, initialWorkspace, projectId, retry, signId]);

  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    void fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("PROJECT_LOCATION_UNAVAILABLE");
        const body = (await response.json()) as { workspace?: unknown };
        if (!body.workspace || typeof body.workspace !== "object")
          throw new Error("PROJECT_LOCATION_INVALID");
        return body.workspace;
      })
      .then((value) => {
        if (controller.signal.aborted) return;
        const metadata = projectMetadataFromApi(value);
        setProjectName(metadata.name);
        setSignAppearances(metadata.appearances);
        setProposalContext(proposalProjectContext(value));
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setProposalContext(null);
      });
    return () => controller.abort();
  }, [canRead, projectId, retry, metadataRefresh]);

  useEffect(() => {
    if (!canRead) return;
    // Realtime publishes through the same project-scoped browser channel.
    return subscribeProjectRealtimeChange(projectId, () => {});
  }, [canRead, projectId]);

  useEffect(
    () => () => {
      for (const url of artworkPreviewObjectUrls.current.values()) {
        URL.revokeObjectURL(url);
      }
      artworkPreviewObjectUrls.current.clear();
    },
    [],
  );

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
  const workspaceDisplaySelection = useRef({
    signId: selectedSign?.id ?? signId,
    photoId: selectedPhoto?.id,
  });
  workspaceDisplaySelection.current = {
    signId: selectedSign?.id ?? signId,
    photoId: selectedPhoto?.id,
  };
  const refreshMockupWorkspace = useCallback(
    () =>
      loadMockupWorkspace(projectId, {
        selectedDisplay: workspaceDisplaySelection.current,
      }),
    [projectId],
  );
  const photoArtworks = useMemo(
    () =>
      selectedSign && selectedPhoto
        ? artworksForPhoto(selectedSign.artworks, selectedPhoto.id)
        : [],
    [selectedPhoto, selectedSign],
  );
  const visiblePhotoArtworks = useMemo(
    () =>
      photoArtworks.filter(
        (asset) => !derivedTextArtworkIds.includes(asset.id),
      ),
    [photoArtworks, derivedTextArtworkIds],
  );
  const currentPreviewArtworks = useMemo(
    () =>
      selectedSign && selectedPhoto
        ? currentPreviewArtworksForPhoto(
            previewArtworksByPhoto,
            selectedSign.id,
            selectedPhoto.id,
            photoArtworks,
          ).filter((artwork) => !derivedTextArtworkIds.includes(artwork.id))
        : [],
    [
      photoArtworks,
      previewArtworksByPhoto,
      selectedPhoto,
      selectedSign,
      derivedTextArtworkIds,
    ],
  );
  const currentTextKey =
    selectedSign && selectedPhoto
      ? `${selectedSign.id}:${selectedPhoto.id}`
      : null;
  const [cabinetLayers, setCabinetLayers] = useState(new Map<string, CabinetLayer>());
  const registerCabinet = useCallback((id: string, layer: CabinetLayer | null) => {
    setCabinetLayers((previous) => {
      const next = new Map(previous);
      if (layer) next.set(id, layer);
      else next.delete(id);
      return next;
    });
  }, []);
  const canvasPreviewArtworks = useMemo<readonly CleanupAfterArtwork[]>(
    () => {
      const assets = textPreview?.key === currentTextKey
        ? [...currentPreviewArtworks, ...textPreview.artworks]
        : currentPreviewArtworks;
      return assets.map((asset) => {
        const cabinet = cabinetLayers.get(asset.id);
        if(cabinet) return { ...asset, cabinet };
        const item = asset.id.startsWith("text-line:")
          ? textDraft?.key === currentTextKey ? textDraft.lines.find(line => "text-line:"+line.id === asset.id) : undefined
          : photoPreferences?.key === currentTextKey ? photoPreferences.values[asset.id] : undefined;
        if(item && validSupport(item.support,item.signType,item.mount)) return {...asset, support:item.support};
        if (item && isFlatSign(item.signType)) return {
          ...asset, flat: true,
          ...(validFilm(item.film, item.signType) ? {film: item.film} : {}),
        };
        return asset;
      });
    },
    [currentPreviewArtworks, textPreview, textDraft, photoPreferences, currentTextKey, cabinetLayers],
  );
  const reviewArtworkId =
    (currentTextKey && textAnchors[currentTextKey]) ||
    (currentPreviewArtworks.length === 1
      ? (currentPreviewArtworks[0]?.id ?? null)
      : null);
  const initialCleanup =
    selectedSign && selectedPhoto
      ? currentCleanupBackground({
          photoVersionId: selectedPhoto.id,
          cleanupSessionId: selectedPhoto.cleanupSessionId,
          cleanupSessionStatus: selectedPhoto.cleanupSessionStatus,
          activeCleanupVersionId: selectedPhoto.activeCleanupVersionId,
          cleanups: selectedSign.cleanups,
        })
      : null;
  const cleanPlateId = initialCleanup?.id ?? null;
  const currentSignId = selectedSign?.id;
  const currentPhotoId = selectedPhoto?.id;
  const registerCompositionPreferences = useCallback(
    (preferences: MockupCompositionPreferences) => {
      if (!currentSignId || !currentPhotoId) return;
      const photoKey = mockupPhotoKey(projectId, currentSignId, currentPhotoId);
      compositionPreferencesByPhoto.current.set(photoKey, preferences);
      setLocalCodeTypeByPhoto((current) =>
        current[photoKey] === preferences.signType
          ? current
          : { ...current, [photoKey]: preferences.signType },
      );
    },
    [projectId, currentSignId, currentPhotoId],
  );
  const selectedMockupSummary = selectedSign?.generatedMockups?.find(
    (generation) => generation.photoVersionId === currentPhotoId,
  );
  // A failed edit can leave an available review between the last approval
  // and the latest job. Match the image used by the project and Proposal.
  const visibleMockup = selectedMockupSummary
    ? visibleMockupGeneration(selectedMockupSummary, cleanPlateId)
    : null;
  const availableReviewId =
    visibleMockup?.status === "MANUAL_REVIEW" ? visibleMockup.jobId : null;
  const generationPhotoKey =
    currentSignId && currentPhotoId
      ? `${projectId}:${currentSignId}:${currentPhotoId}:${cleanPlateId ?? "original"}`
      : null;
  const currentGeneration =
    generation?.photoKey === generationPhotoKey ? generation : null;
  const activeGenerationPhoto = useRef(generationPhotoKey);
  activeGenerationPhoto.current = generationPhotoKey;
  useEffect(() => {
    const job = currentGeneration?.saved ?? currentGeneration?.review;
    if (job?.cardTextArtworkVersionIds?.length) {
      setDerivedTextArtworkIds((current) => {
        const next = [
          ...new Set([...current, ...job.cardTextArtworkVersionIds!]),
        ];
        return next.length === current.length ? current : next;
      });
    }
    if (!currentTextKey || !job?.spec?.composition || !job.artworkVersionId)
      return;
    const id = job.artworkVersionId;
    setDerivedTextArtworkIds((current) =>
      current.includes(id) ? current : [...current, id],
    );
    setTextAnchors((current) =>
      current[currentTextKey] === id
        ? current
        : { ...current, [currentTextKey]: id },
    );
  }, [currentGeneration?.saved, currentGeneration?.review, currentTextKey]);
  const archivedGeneration = generationPhotoKey
    ? (archivedGenerationsByPhotoKey[generationPhotoKey] ?? null)
    : null;
  const lifecycleBusy = lifecycleBusyPhotoKey === generationPhotoKey;
  const changingWorkspace = Boolean(
    lifecycleBusy || artworkUploadBusy || newMockupBusy ||
    currentGeneration?.pendingJobId || currentGeneration?.starting,
  );
  useEffect(() => {
    if (!canRead || !workspace || changingWorkspace) return;
    let pending: AbortController | undefined;
    const reload = async () => {
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      let denied = false;
      try {
        const next = await loadMockupWorkspace(projectId, {
          signal: controller.signal,
          selectedDisplay: workspaceDisplaySelection.current,
          fetcher: async (url, init) => {
            const response = await fetch(url, init);
            denied = [401, 403, 404].includes(response.status);
            return response;
          },
        });
        if (controller.signal.aborted) return;
        if (next.organizationId !== workspace.organizationId) {
          denied = true;
          throw new Error("PROJECT_ACCESS_DENIED");
        }
        setMetadataRefresh((value) => value + 1);
        if (workspaceRevision(next) === workspaceRevision(workspace)) return;
        if (currentSignId && currentPhotoId) {
          const summary = next.signs.find((sign) => sign.id === currentSignId)
            ?.generatedMockups?.find((job) => job.photoVersionId === currentPhotoId);
          if (summary?.currentJobId !== selectedMockupSummary?.currentJobId ||
              summary?.latestJobId !== selectedMockupSummary?.latestJobId)
            invalidateSavedMockupForPhoto(currentSignId, currentPhotoId);
        }
        setWorkspace(next);
        revokeArtworkPreviewsIncludedIn(next);
      } catch (error) {
        if (controller.signal.aborted) return;
        // Keep the last authorized snapshot during a temporary network outage.
        if (!denied && !(error instanceof Error && error.message === "MOCKUP_PROJECT_MISMATCH"))
          return;
        setWorkspace(null);
        setGeneration(null);
        setProposalContext(null);
        setStatus("ERROR");
        setError("PROJECT_ACCESS_DENIED");
      }
    };
    const stop = subscribeProjectArtifactChanges(projectId, () => void reload());
    return () => {
      pending?.abort();
      stop();
    };
  }, [
    canRead, workspace, changingWorkspace, projectId, currentSignId, currentPhotoId,
    selectedMockupSummary, invalidateSavedMockupForPhoto,
  ]);
  const previewGeneration = selectMockupPreviewJob(
    currentGeneration?.saved,
    cleanPlateId,
  );
  const temporaryPreview = currentGeneration?.pendingJobId
    ? (currentGeneration.temporaryPreview ?? null)
    : null;
  const temporaryPreviewVisible = Boolean(
    temporaryPreview && currentGeneration?.temporaryPreviewVisible,
  );
  const displayCandidate = currentGeneration?.displayCandidate ?? null;
  const refinementNoticeId = currentGeneration?.refinementNoticeId;
  useEffect(() => {
    if (!refinementNoticeId) return;
    const timer = window.setTimeout(() => {
      setGeneration((current) =>
        current?.photoKey === generationPhotoKey &&
        current.refinementNoticeId === refinementNoticeId
          ? { ...current, refinementNoticeId: null }
          : current,
      );
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [generationPhotoKey, refinementNoticeId]);
  const [loadedPreview, setLoadedPreview] = useState<Readonly<{
    candidateId: string;
    day: boolean;
    night: boolean;
  }> | null>(null);
  const cancelInFlight = useRef<string | null>(null);
  useEffect(() => {
    if (!temporaryPreview) {
      setLoadedPreview(null);
      return;
    }
    const { candidateId, dayUrl, nightUrl } = temporaryPreview;
    let active = true;
    setLoadedPreview({ candidateId, day: false, night: false });
    const images = (
      [
        ["day", dayUrl],
        ["night", nightUrl],
      ] as const
    ).flatMap(([mode, url]) => {
      if (!url) return [];
      const image = new window.Image();
      image.onload = () => {
        if (active && image.naturalWidth > 0)
          setLoadedPreview((current) =>
            current?.candidateId === candidateId
              ? { ...current, [mode]: true }
              : current,
          );
      };
      image.src = url;
      return [image];
    });
    return () => {
      active = false;
      images.forEach((image) => {
        image.onload = null;
      });
    };
  }, [temporaryPreview]);
  const initialCancellationAvailable =
    canGenerateMockups &&
    !currentGeneration?.refining &&
    canCancelMockupGeneration(
      currentGeneration?.pendingJobId,
      temporaryPreview,
      currentGeneration?.nightRequired !== false,
      loadedPreview,
    );
  const refinementSource = displayCandidate ?? previewGeneration;
  const loadRefinementPair = Boolean(
    refinementSource?.autoRefine ||
      (currentGeneration?.refining && refinementSource?.cancelCandidateId),
  );
  // Bind browser load completion to the immutable result URLs of this job.
  // An old canvas bitmap must never authorize a newer job's automatic Refine.
  // Reused unchanged images load from cache, so a subsequent automatic round
  // cannot become stuck waiting for a canvas onLoad that will not fire again.
  useEffect(() => {
    setLoadedGenerationId(null);
    if (!loadRefinementPair || !refinementSource?.id) return;
    const id = refinementSource.id;
    const urls = [
      ...new Set(
        [refinementSource.dayUrl, refinementSource.nightUrl].filter(
          (url): url is string => Boolean(url),
        ),
      ),
    ];
    if (!urls.length) return;
    let active = true;
    let remaining = urls.length;
    const images = urls.map((url) => {
      const image = new window.Image();
      image.onload = () => {
        if (active && image.naturalWidth > 0 && --remaining === 0)
          setLoadedGenerationId(id);
      };
      image.onerror = () => {
        if (!active) return;
        setGeneration((current) =>
          (current?.displayCandidate?.id ?? current?.saved?.id) === id
            ? {
                ...current!,
                error:
                  "Mockup preview image could not be loaded. Reload to retry.",
              }
            : current,
        );
      };
      image.src = url;
      return image;
    });
    return () => {
      active = false;
      images.forEach((image) => {
        image.onload = null;
        image.onerror = null;
      });
    };
  }, [
    refinementSource?.id,
    refinementSource?.dayUrl,
    refinementSource?.nightUrl,
    loadRefinementPair,
  ]);
  const automaticRefinementPending = Boolean(
    canGenerateMockups && refinementSource?.autoRefine && !currentGeneration?.error,
  );
  const chainCancellationCandidate =
    currentGeneration?.refining &&
    refinementSource?.cancelCandidateId &&
    loadedGenerationId === refinementSource.id &&
    refinementSource.dayUrl &&
    (!refinementSource.nightView || refinementSource.nightUrl)
      ? {
          candidateId: refinementSource.cancelCandidateId,
          dayUrl: refinementSource.dayUrl,
          nightUrl: refinementSource.nightUrl,
        }
      : null;
  const cancellationAvailable =
    initialCancellationAvailable ||
    Boolean(
      canGenerateMockups &&
        currentGeneration?.pendingJobId &&
        chainCancellationCandidate,
    );
  // Remember only the view for this photo, active cleanup and result. Never
  // store signed URLs or change the active cleanup when switching views.
  const resultId = displayCandidate?.id ?? previewGeneration?.id ?? visibleMockup?.jobId;
  const cleanedViewKey = generationPhotoKey && cleanPlateId && resultId
    ? `signflow:cleaned-view:${generationPhotoKey}:${resultId}`
    : null;
  const [cleanedView, setCleanedView] = useState<string | null>(null);
  useEffect(() => {
    try {
      setCleanedView(cleanedViewKey && sessionStorage.getItem(cleanedViewKey) ? cleanedViewKey : null);
    } catch {
      setCleanedView(null);
    }
  }, [cleanedViewKey]);
  const showingCleaned = !!cleanedViewKey && cleanedViewKey === cleanedView && !temporaryPreview;
  function selectCleaned(show: boolean) {
    setEditingPlacementPhotoKey(null);
    setCleanedView(show ? cleanedViewKey : null);
    if (!cleanedViewKey) return;
    try {
      if (show) sessionStorage.setItem(cleanedViewKey, "1");
      else sessionStorage.removeItem(cleanedViewKey);
    } catch {
      // In-memory selection still works if session storage is unavailable.
    }
  }
  const canRefine =
    !showingCleaned &&
    canGenerateMockups &&
    refinementSource?.canRefine === true &&
    !currentGeneration?.starting &&
    !currentGeneration?.pendingJobId &&
    !lifecycleBusy &&
    !newMockupBusy;
  useEffect(() => {
    const candidate = refinementSource;
    if (
      !candidate ||
      !automaticRefinementPending ||
      loadedGenerationId !== candidate.id ||
      autoRefineRequested.current.has(candidate.id) ||
      (!candidate.refinementRequired?.day &&
        !candidate.refinementRequired?.night) ||
      !canRefine
    )
      return;
    autoRefineRequested.current.add(candidate.id);
    queueMicrotask(() => refineMockupRef.current(true));
  }, [
    refinementSource,
    automaticRefinementPending,
    canRefine,
    generationPhotoKey,
    loadedGenerationId,
  ]);
  const { previewMode, nightImageAvailable, imageUrl, showingCandidate } =
    mockupCanvasPreview(
      previewGeneration,
      displayCandidate,
      temporaryPreview,
      generationPhotoKey ? previewModeByPhoto[generationPhotoKey] : undefined,
    );
  // Preview geometry can be displayed while QA is pending. Only a terminal
  // saved result may supply a budget, and doing so never changes QA status.
  const visibleGenerationInputs = temporaryPreview
    ? (currentGeneration?.pendingInputs ?? null)
    : (displayCandidate?.inputs ?? previewGeneration);
  const draftArtworks = useMemo(
    () =>
      draftArtworksForPhoto(visibleGenerationInputs, currentPreviewArtworks),
    [visibleGenerationInputs, currentPreviewArtworks],
  );
  const [artworkEstimates, setArtworkEstimates] =
    useState<ArtworkEstimates | null>(null);
  const generatedOverlayArtworkIds = useMemo(
    () => [
      ...(visibleGenerationInputs && !temporaryPreview
        ? draftArtworks.map((asset) => asset.id)
        : []),
      ...textDraftOverlayIds(
        textDraft?.key === currentTextKey ? textDraft.lines : [],
        visibleGenerationInputs?.cardTextLines ??
          visibleGenerationInputs?.spec?.composition?.textLines,
        cabinetLayers,
      ),
    ],
    [
      draftArtworks,
      cabinetLayers,
      visibleGenerationInputs,
      temporaryPreview,
      textDraft,
      currentTextKey,
    ],
  );
  // The authorized workspace already identifies the current saved image.
  // Load it alongside the job's Composition fields rather than after them.
  const workspacePreviewSummary =
    currentSignId &&
    currentPhotoId &&
    (!currentGeneration || currentGeneration.allowWorkspacePreview) &&
    !archivedGeneration &&
    !savedMockupReadEpochByPhoto.current.get(
      mockupPhotoKey(projectId, currentSignId, currentPhotoId),
    ) &&
    savedMockupPreviewCacheKeyForPhoto(
      projectId,
      currentSignId,
      currentPhotoId,
      cleanPlateId,
      selectedMockupSummary,
    )
      ? (visibleMockup ?? selectedMockupSummary)
      : null;

  const initialGeneratedPlacement = useMemo(
    () =>
      artworkPlacementFromSavedGeneration(visibleGenerationInputs?.placement),
    [visibleGenerationInputs?.placement],
  );
  const workspacePreviewAsset =
    previewMode === "NIGHT"
      ? workspacePreviewSummary?.nightAsset
      : workspacePreviewSummary?.dayAsset;
  const previewAfterImageUrl =
    imageUrl ??
    (workspacePreviewAsset
      ? failedWorkspacePreviewUrl === workspacePreviewAsset.assetUrl
        ? (workspacePreviewAsset.fallbackAssetUrl ?? null)
        : workspacePreviewAsset.assetUrl
      : null);
  const savedAfterImageUrl = savedMockupImageUrl(
    currentGeneration?.saved ?? null,
    cleanPlateId,
    previewMode === "NIGHT",
  );
  // An unapproved attempt can restore its editable draft controls. Its images
  // and frozen render placement are never eligible for the approved preview.
  const compositionDraft = visibleGenerationInputs ?? currentGeneration?.review;
  const savedComposition = compositionDraft?.spec
    ? {
        generationId: compositionDraft.id,
        spec: compositionDraft.spec,
        nightView:
          compositionDraft.nightView ?? Boolean(compositionDraft.nightUrl),
        artworkVersionId: compositionDraft.artworkVersionId,
      }
    : (savedCompositionForPhoto(currentGeneration?.saved, cleanPlateId) ??
      undefined);
  const cabinetSnapshots = new Map<string, CabinetDraft>();
  const snapshot = savedComposition?.spec;
  if (snapshot?.cabinet && !snapshot.composition && savedComposition) {
    cabinetSnapshots.set(`saved-${savedComposition.generationId}`, snapshot.cabinet);
    if (savedComposition.artworkVersionId)
      cabinetSnapshots.set(savedComposition.artworkVersionId, snapshot.cabinet);
  }
  for (const element of snapshot?.composition?.artworkElements ?? []) {
    if (element.spec.cabinet)
      cabinetSnapshots.set(element.artworkVersionId, element.spec.cabinet);
  }
  for (const line of [
    ...(snapshot?.composition?.textLines ?? []),
    ...(previewGeneration?.cardTextLines ?? []),
  ]) {
    if (line.cabinet) cabinetSnapshots.set(`text-line:${line.id}`, line.cabinet);
  }
  for (const element of previewGeneration?.cardElements ?? []) {
    if (element.spec?.cabinet)
      cabinetSnapshots.set(
        element.kind === "text" ? `text-line:${element.id}` : element.id,
        element.spec.cabinet,
      );
  }
  const placementEditAvailable =
    !showingCleaned &&
    !showingCandidate &&
    Boolean(previewGeneration && previewAfterImageUrl) &&
    !draftArtworks.length &&
    currentPreviewArtworks.length === 1;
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

  const refreshFailedMockupPreview = useCallback(() => {
    const key = generationPhotoKey;
    if (temporaryPreview && key) {
      const failedUrl =
        previewMode === "NIGHT"
          ? temporaryPreview.nightUrl
          : temporaryPreview.dayUrl;
      if (failedUrl)
        pendingMockupRead.current?.rejectPreview(
          temporaryPreview.candidateId,
          failedUrl,
        );
      setGeneration((current) =>
        current?.photoKey === key &&
        current.temporaryPreview?.candidateId === temporaryPreview.candidateId
          ? {
              ...current,
              temporaryPreview: null,
              temporaryPreviewVisible: false,
            }
          : current,
      );
      return;
    }
    if (showingCandidate && displayCandidate && key) {
      const field = previewMode === "NIGHT" ? "nightUrl" : "dayUrl";
      setGeneration((current) =>
        current?.photoKey === key &&
        current.displayCandidate === displayCandidate
          ? {
              ...current,
              displayCandidate: { ...displayCandidate, [field]: null },
            }
          : current,
      );
      return;
    }
    const shown = previewGeneration;
    if (!shown && workspacePreviewAsset) {
      failedWorkspacePreviewUrlRef.current = workspacePreviewAsset.assetUrl;
      setFailedWorkspacePreviewUrl(workspacePreviewAsset.assetUrl);
      return;
    }
    if (!key || !currentSignId || !currentPhotoId || !shown) return;
    const failedUrl = previewMode === "NIGHT" ? shown.nightUrl : shown.dayUrl;
    const attemptKey = `${key}:${shown.id}:${previewMode}`;
    const fail = () =>
      setGeneration((current) =>
        current?.photoKey === key && current.saved?.id === shown.id
          ? {
              ...current,
              error:
                "Mockup preview image could not be loaded. Reload to retry.",
            }
          : current,
      );
    if (!failedUrl || failedMockupPreviewRefreshes.current.has(attemptKey)) {
      fail();
      return;
    }
    failedMockupPreviewRefreshes.current.add(attemptKey);
    invalidateSavedMockupForPhoto(currentSignId, currentPhotoId, {
      preserveSaved: true,
    });
    void readSavedMockupGeneration(
      currentSignId,
      currentPhotoId,
      cleanPlateId,
      shown.id,
    )
      .then((refreshed) => {
        const refreshedUrl =
          previewMode === "NIGHT" ? refreshed?.nightUrl : refreshed?.dayUrl;
        const valid =
          refreshed?.id === shown.id &&
          refreshed.cleanupVersionId === cleanPlateId &&
          refreshed.status === "SUCCEEDED";
        if (!valid || !refreshedUrl || refreshedUrl === failedUrl)
          throw new Error("MOCKUP_PREVIEW_REFRESH_FAILED");
        savedMockupJobsByPhoto.current.set(
          mockupPhotoKey(projectId, currentSignId, currentPhotoId),
          refreshed,
        );
        setGeneration((current) =>
          current?.photoKey === key && current.saved?.id === shown.id
            ? {
                ...current,
                saved: refreshed,
                error: null,
              }
            : current,
        );
      })
      .catch(fail);
  }, [
    generationPhotoKey,
    temporaryPreview,
    displayCandidate,
    showingCandidate,
    previewGeneration,
    currentSignId,
    currentPhotoId,
    previewMode,
    cleanPlateId,
    projectId,
    invalidateSavedMockupForPhoto,
    readSavedMockupGeneration,
    workspacePreviewAsset,
  ]);

  // A card edit can switch between a generated text asset and the original
  // logo while the photo summary still points at the previous job. Only a
  // review needs to re-evaluate the artwork match when that anchor changes.
  const restoreReviewArtworkId = availableReviewId || selectedMockupSummary?.latestStatus === "MANUAL_REVIEW"
    ? reviewArtworkId : null;
  useEffect(() => {
    if (!generationPhotoKey || !currentSignId || !currentPhotoId) return;
    const key = generationPhotoKey;
    const controller = new AbortController();
    const photoKey = mockupPhotoKey(projectId, currentSignId, currentPhotoId);
    const photoReadEpoch =
      savedMockupReadEpochByPhoto.current.get(photoKey) ?? 0;
    let storedJobId: string | null = null;
    let storedParent: string | null = null;
    let pendingTraceId: string | null = null;
    try {
      storedJobId = window.sessionStorage.getItem(pendingMockupKey(key));
      storedParent = window.sessionStorage.getItem(
        pendingMockupKey(key) + ":auto",
      );
      const storedTraceId = window.sessionStorage.getItem(
        pendingMockupTraceKey(key),
      );
      if (storedTraceId && /^[A-Za-z0-9-]{1,80}$/.test(storedTraceId)) {
        pendingTraceId = storedTraceId;
      }
    } catch {
      // A running job remains readable through its server-side record.
    }
    const completed = completedReviewsByPhoto.current.get(photoKey);
    const pendingJobId = resolvePendingMockupId(
      selectedMockupSummary,
      currentPhotoId,
      cleanPlateId,
      storedJobId,
      completed?.completedJobId ?? null,
    );
    if (pendingJobId !== storedJobId) pendingTraceId = null;
    const automaticParent = readAutomaticParent(pendingJobId, storedParent);
    const reviewJobId =
      completed && completed.summary === selectedMockupSummary
        ? completed.reviewJobId
        : (availableReviewId ??
          (selectedMockupSummary?.latestStatus === "MANUAL_REVIEW"
            ? selectedMockupSummary.latestJobId
            : null));
    // Fetch both in parallel, but do not price an old approval while the
    // selected version's dimensions are still loading.
    const preferReview =
      !!availableReviewId &&
      reviewJobId === availableReviewId &&
      !automaticParent;
    let restoringReview = preferReview;
    let approvedFallback: MockupGenerationJob | null = null;
    setGeneration((current) => ({
      photoKey: key,
      refining:
        Boolean(automaticParent) ||
        Boolean(
          pendingJobId &&
            current?.photoKey === key &&
            current.pendingJobId === pendingJobId &&
            current.refining,
        ),
      displayCandidate:
        current?.photoKey === key &&
        current.displayCandidate?.id === reviewJobId
          ? current.displayCandidate
          : null,
      saved:
        current?.photoKey === key &&
        (!preferReview || current.displayCandidate?.id === reviewJobId) &&
        current.saved?.id === selectedMockupSummary?.currentJobId
          ? current.saved
          : null,
      allowWorkspacePreview: true,
      pendingJobId,
      starting: false,
      error: null,
      traceId: pendingTraceId,
    }));
    const applyCurrentGeneration = (job: MockupGenerationJob | null) => {
      if (
        controller.signal.aborted ||
        (savedMockupReadEpochByPhoto.current.get(photoKey) ?? 0) !==
          photoReadEpoch
      ) {
        return;
      }
      if (restoringReview && job?.status === "SUCCEEDED") {
        approvedFallback = job;
        return;
      }
      setGeneration((current) =>
        current?.photoKey === key
          ? { ...current, allowWorkspacePreview: false }
          : current,
      );
      if (!job || job.cleanupVersionId !== cleanPlateId) return;
      // Only reattach a parent returned by the authorized photo read. Storage
      // holds no image URLs and cannot choose which parent to download.
      if (automaticParent && job.id === automaticParent.parentId) {
        const parent = {
          ...job,
          autoRefine: false,
          cancelCandidateId: automaticParent.candidateId,
        };
        const displayCandidate = mockupDisplayCandidate(parent, cleanPlateId);
        if (displayCandidate || parent.status === "SUCCEEDED")
          setGeneration((current) =>
            current?.photoKey === key && current.pendingJobId === pendingJobId
              ? {
                  ...current,
                  displayCandidate,
                  saved: displayCandidate ? current.saved : parent,
                }
              : current,
          );
        return;
      }
      const candidate = mockupDisplayCandidate(job, cleanPlateId);
      if (candidate) {
        setGeneration((current) =>
          current?.photoKey === key &&
          !current.pendingJobId &&
          !current.starting
            ? { ...current, displayCandidate: candidate }
            : current,
        );
        return;
      }
      if (job.status === "SUCCEEDED" && job.dayUrl) {
        savedMockupJobsByPhoto.current.set(
          mockupPhotoKey(projectId, currentSignId, currentPhotoId),
          job,
        );
      }
      setGeneration((current) =>
        current?.photoKey === key
          ? { ...current, saved: current.saved ?? job }
          : current,
      );
      if (readArchivedMockupId(key) === job.id) {
        writeArchivedMockupId(key, null);
        setArchivedGenerationsByPhotoKey((current) => {
          const next = { ...current };
          delete next[key];
          return next;
        });
      }
    };
    const readCurrentGeneration = () =>
      readSavedMockupGeneration(
        currentSignId,
        currentPhotoId,
        cleanPlateId,
        automaticParent ? null : selectedMockupSummary?.currentJobId,
      );
    const warmPromise = prewarmSavedMockupPreview(
      currentSignId,
      currentPhotoId,
      cleanPlateId,
      selectedMockupSummary,
      applyCurrentGeneration,
    );
    const cachedJob = savedMockupJobsByPhoto.current.get(
      mockupPhotoKey(projectId, currentSignId, currentPhotoId),
    );
    if (
      !automaticParent &&
      cachedJob?.cleanupVersionId === cleanPlateId &&
      (!selectedMockupSummary || cachedJob.id === selectedMockupSummary.currentJobId)
    ) {
      applyCurrentGeneration(cachedJob);
    } else {
      void readCurrentGeneration()
        .then(applyCurrentGeneration)
        .catch((reason: unknown) => {
          // A page read must not block Cleanup or announce an old backend error.
          // A temporary details failure does not revoke the authorized image.
          if (
            reason instanceof MockupGenerationClientError &&
            reason.status >= 400 &&
            reason.status < 500
          )
            applyCurrentGeneration(null);
        });
    }
    if (warmPromise) {
      void warmPromise.then(applyCurrentGeneration).catch(() => {
        // The independent generation read still restores Composition fields.
      });
    }
    if (reviewJobId && (!pendingJobId || preferReview)) {
      void loadMockupGenerationJob(projectId, reviewJobId, {
        signal: controller.signal,
      })
        .then(({ job }) => {
          const terminal = completedReviewsByPhoto.current.get(photoKey);
          if (
            controller.signal.aborted ||
            (savedMockupReadEpochByPhoto.current.get(photoKey) ?? 0) !==
              photoReadEpoch ||
            (terminal !== completed && terminal?.reviewJobId !== reviewJobId) ||
            job.id !== reviewJobId
          )
            return;
          const candidate = mockupDisplayCandidate(job, cleanPlateId);
          if (candidate) {
            // The server can still display an older result after it stops
            // being eligible for another refinement.
            if (
              job.id === availableReviewId ||
              candidate.refinementRequired?.day ||
              candidate.refinementRequired?.night
            )
              setGeneration((current) =>
                current?.photoKey === key &&
                (!current.pendingJobId ||
                  current.pendingJobId === pendingJobId) &&
                !current.starting
                  ? { ...current, displayCandidate: candidate }
                  : current,
              );
            return;
          }
          const composition = job.spec?.composition;
          const candidateArtworkId =
            composition &&
            photoArtworks.some(
              (asset) =>
                asset.id === job.artworkVersionId &&
                asset.hash === composition.artworkHash,
            )
              ? job.artworkVersionId!
              : restoreReviewArtworkId;
          if (
            !isReviewableMockupCandidate(job, cleanPlateId, candidateArtworkId)
          )
            return;
          if (composition && candidateArtworkId) {
            setTextAnchors((current) =>
              current[`${currentSignId}:${currentPhotoId}`] ===
              candidateArtworkId
                ? current
                : {
                    ...current,
                    [`${currentSignId}:${currentPhotoId}`]: candidateArtworkId,
                  },
            );
          }
          setGeneration((current) =>
            current?.photoKey === key &&
            !current.pendingJobId &&
            !current.starting
              ? {
                  ...current,
                  review: job,
                  error:
                    current.error ??
                    mockupGenerationFailureMessage(
                      job.errorCode,
                      null,
                      job.status,
                      includesCabinet(job.spec ?? current.pendingInputs?.spec),
                    ),
                }
              : current,
          );
        })
        .catch(() => {
          // Keep the saved image visible if the review link cannot refresh.
        })
        .finally(() => {
          restoringReview = false;
          if (approvedFallback) applyCurrentGeneration(approvedFallback);
        });
    }
    const archivedJobId = readArchivedMockupId(key);
    if (archivedJobId) {
      void loadMockupGenerationJob(projectId, archivedJobId, {
        signal: controller.signal,
      })
        .then(({ job }) => {
          if (
            controller.signal.aborted ||
            job.status !== "SUCCEEDED" ||
            job.cleanupVersionId !== cleanPlateId
          )
            return;
          setArchivedGenerationsByPhotoKey((current) => ({
            ...current,
            [key]: job,
          }));
        })
        .catch(() => {
          // An unavailable restore candidate must not block the current image.
        });
    }
    return () => controller.abort();
  }, [
    generationPhotoKey,
    cleanPlateId,
    projectId,
    currentSignId,
    currentPhotoId,
    selectedMockupSummary,
    availableReviewId,
    restoreReviewArtworkId,
    prewarmSavedMockupPreview,
    readSavedMockupGeneration,
    photoArtworks,
  ]);

  const reviewId = currentGeneration?.review?.id;
  useEffect(() => {
    if (!reviewId || !generationPhotoKey || !currentSignId || !currentPhotoId)
      return;
    const key = generationPhotoKey;
    const controller = new AbortController();
    let inFlight = false;
    const readApproval = async () => {
      if (controller.signal.aborted || inFlight || document.hidden) return;
      inFlight = true;
      try {
        const { job } = await loadCurrentMockupGeneration(
          projectId,
          currentSignId,
          currentPhotoId,
          {
            signal: controller.signal,
          },
        );
        if (
          controller.signal.aborted ||
          activeGenerationPhoto.current !== key ||
          job?.id !== reviewId ||
          !selectMockupPreviewJob(job, cleanPlateId)
        )
          return;
        savedMockupJobsByPhoto.current.set(
          mockupPhotoKey(projectId, currentSignId, currentPhotoId),
          job,
        );
        setGeneration((current) =>
          current?.photoKey === key && current.review?.id === job.id
            ? { ...current, saved: job, review: null, error: null }
            : current,
        );
        publishProjectArtifactChange(projectId);
      } catch {
        // A transient read failure must leave the last approved image visible.
      } finally {
        inFlight = false;
      }
    };
    const stop = subscribeProjectArtifactChanges(
      projectId,
      () => void readApproval(),
    );
    const timer = window.setInterval(() => void readApproval(), 15_000);
    return () => {
      controller.abort();
      stop();
      window.clearInterval(timer);
    };
  }, [
    reviewId,
    generationPhotoKey,
    currentSignId,
    currentPhotoId,
    cleanPlateId,
    projectId,
  ]);

  async function acceptReviewedMockup(): Promise<void> {
    const key = generationPhotoKey;
    const reviewed = currentGeneration?.review;
    if (
      !key ||
      !selectedSign ||
      !selectedPhoto ||
      !reviewed?.dayUrl ||
      !isReviewableMockupCandidate(reviewed, cleanPlateId, reviewArtworkId) ||
      reviewed.errorCode?.startsWith("MOCKUP_DAY_FAILED_") ||
      currentGeneration?.pendingJobId ||
      currentGeneration?.starting ||
      lifecycleBusyPhotoKey === key
    )
      return;
    const confirmed = window.confirm(
      `Save the reviewed candidate for ${selectedSign.name}? Confirm that DAY has natural daylight with the original night lights off, the old sign is removed, the selected Face/Return/LED colors match, and any NIGHT glow fades into the surroundings. This replaces this photo's saved Mockup.`,
    );
    if (!confirmed) return;

    setLifecycleBusyPhotoKey(key);
    let committed = false;
    try {
      await acceptReviewedMockupGeneration({
        projectId,
        signId: selectedSign.id,
        photoVersionId: selectedPhoto.id,
        jobId: reviewed.id,
        expectedCurrentGenerationId:
          selectedMockupSummary?.currentJobId ??
          currentGeneration?.saved?.id ??
          null,
      });
      committed = true;
      invalidateSavedMockupForPhoto(selectedSign.id, selectedPhoto.id);
      const nextWorkspace = await refreshMockupWorkspace();
      const nextSign = nextWorkspace.signs.find(
        (sign) => sign.id === selectedSign.id,
      );
      const nextGeneration = nextSign?.generatedMockups?.find(
        (generation) => generation.photoVersionId === selectedPhoto.id,
      );
      if (nextGeneration?.currentJobId !== reviewed.id)
        throw new Error("MOCKUP_REVIEW_READBACK_MISMATCH");
      const { job } = await loadMockupGenerationJob(projectId, reviewed.id);
      if (
        job.status !== "SUCCEEDED" ||
        job.cleanupVersionId !== cleanPlateId ||
        !job.dayUrl
      )
        throw new Error("MOCKUP_REVIEW_READBACK_MISMATCH");
      savedMockupJobsByPhoto.current.set(
        mockupPhotoKey(projectId, selectedSign.id, selectedPhoto.id),
        job,
      );
      setWorkspace(nextWorkspace);
      setGeneration({
        photoKey: key,
        saved: job,
        review: null,
        pendingJobId: null,
        starting: false,
        error: null,
        traceId: null,
      });
      publishProjectArtifactChange(projectId);
    } catch (error) {
      if (committed) {
        setWorkspace(null);
        setStatus("ERROR");
        setError(
          "The reviewed mockup was saved, but its updated photo state could not be verified. Reload the project before making another change.",
        );
        publishProjectArtifactChange(projectId);
        return;
      }
      const code =
        error instanceof MockupGenerationLifecycleClientError
          ? error.code
          : null;
      setGeneration((current) =>
        current?.photoKey === key
          ? {
              ...current,
              error:
                code === "MOCKUP_SCHEMA_NOT_DEPLOYED"
                  ? "Saving reviewed candidates is not available until the database update is deployed. Your saved image is unchanged."
                  : code === "MOCKUP_GENERATION_CURRENT_CONFLICT" ||
                      code === "MOCKUP_ARTWORK_ASSIGNMENT_STALE" ||
                      code === "MOCKUP_SOURCE_STALE" ||
                      code === "MOCKUP_REVIEW_STALE"
                    ? "This photo or its artwork changed. Reload the photo and review the candidate again."
                    : "The save result could not be confirmed. Reload the photo before trying again.",
            }
          : current,
      );
    } finally {
      setLifecycleBusyPhotoKey((current) => (current === key ? null : current));
    }
  }

  async function restoreArchivedMockup(): Promise<void> {
    const key = generationPhotoKey;
    const archivedJob = archivedGeneration;
    const expectedCurrentGenerationId =
      selectedMockupSummary?.currentJobId ?? null;
    const expectedCurrentArtworkVersionIds = [
      ...new Set(photoArtworks.map((artwork) => artwork.id)),
    ].sort((left, right) =>
      BigInt(left) < BigInt(right) ? -1 : BigInt(left) > BigInt(right) ? 1 : 0,
    );
    if (
      !key ||
      !selectedSign ||
      !selectedPhoto ||
      !archivedJob ||
      currentGeneration?.starting ||
      currentGeneration?.pendingJobId ||
      selectedMockupSummary?.latestStatus === "QUEUED" ||
      selectedMockupSummary?.latestStatus === "RUNNING" ||
      lifecycleBusyPhotoKey === key
    )
      return;
    const archivedArtworkVersionId = archivedJob.artworkVersionId;
    if (!archivedArtworkVersionId) {
      setGeneration((current) =>
        current?.photoKey === key
          ? {
              ...current,
              error:
                "This saved mockup has no linked artwork version and cannot be restored as a matched pair.",
            }
          : current,
      );
      return;
    }
    const confirmed = window.confirm(
      "Restoring this saved mockup will also restore the artwork used to create it. This replaces the photo's current mockup and active artwork. Continue?",
    );
    if (!confirmed) return;

    setLifecycleBusyPhotoKey(key);
    let committed = false;
    try {
      const result = await restoreMockupGeneration({
        projectId,
        signId: selectedSign.id,
        photoVersionId: selectedPhoto.id,
        jobId: archivedJob.id,
        expectedCurrentGenerationId,
        expectedCurrentArtworkVersionIds,
      });
      committed = true;
      writeArchivedMockupId(key, null);
      setArchivedGenerationsByPhotoKey((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
      invalidateSavedMockupForPhoto(selectedSign.id, selectedPhoto.id);

      if (result.artworkVersionId !== archivedArtworkVersionId) {
        throw new Error("MOCKUP_RESTORE_ARTWORK_MISMATCH");
      }

      const nextWorkspace = await refreshMockupWorkspace();
      const restoredSign = nextWorkspace.signs.find(
        (sign) => sign.id === selectedSign.id,
      );
      const restoredPhoto = restoredSign?.photos.find(
        (photo) => photo.id === selectedPhoto.id,
      );
      const restoredGeneration = restoredSign?.generatedMockups?.find(
        (generation) => generation.photoVersionId === selectedPhoto.id,
      );
      const restoredArtwork = restoredSign
        ? artworksForPhoto(restoredSign.artworks, selectedPhoto.id).find(
            (artwork) => artwork.id === result.artworkVersionId,
          )
        : undefined;
      if (
        !restoredSign ||
        !restoredPhoto ||
        !restoredArtwork ||
        restoredGeneration?.currentJobId !== archivedJob.id
      ) {
        throw new Error("MOCKUP_RESTORE_READBACK_MISMATCH");
      }

      const restoredCleanup = currentCleanupBackground({
        photoVersionId: restoredPhoto.id,
        cleanupSessionId: restoredPhoto.cleanupSessionId,
        cleanupSessionStatus: restoredPhoto.cleanupSessionStatus,
        activeCleanupVersionId: restoredPhoto.activeCleanupVersionId,
        cleanups: restoredSign.cleanups,
      });
      const restoredPhotoKey = `${projectId}:${selectedSign.id}:${selectedPhoto.id}:${restoredCleanup?.id ?? "original"}`;
      const { job: restoredJob } = await loadCurrentMockupGeneration(
        projectId,
        selectedSign.id,
        selectedPhoto.id,
        { currentJobId: archivedJob.id },
      );
      if (
        !restoredJob ||
        restoredJob.status !== "SUCCEEDED" ||
        restoredJob.artworkVersionId !== result.artworkVersionId
      ) {
        throw new Error("MOCKUP_RESTORE_READBACK_MISMATCH");
      }

      setWorkspace(nextWorkspace);
      revokeArtworkPreviewsIncludedIn(nextWorkspace);
      setStatus("READY");
      setError(null);
      setForceArtworkSelectionGenerationId(archivedJob.id);
      savedMockupJobsByPhoto.current.set(
        mockupPhotoKey(projectId, selectedSign.id, selectedPhoto.id),
        restoredJob,
      );
      setGeneration({
        photoKey: restoredPhotoKey,
        saved: restoredJob,
        pendingJobId: null,
        starting: false,
        error: null,
      });
      publishProjectArtifactChange(projectId);
    } catch (reason) {
      const code =
        reason instanceof MockupGenerationLifecycleClientError
          ? reason.code
          : null;
      if (committed) {
        setWorkspace(null);
        setStatus("ERROR");
        setError(
          "The mockup and its linked artwork were restored, but the latest photo state could not be verified. Retry to reload both.",
        );
        publishProjectArtifactChange(projectId);
        return;
      }
      setGeneration((current) =>
        current?.photoKey === key
          ? {
              ...current,
              error:
                code === "MOCKUP_SOURCE_STALE" ||
                code === "MOCKUP_GENERATION_CURRENT_CONFLICT" ||
                code === "MOCKUP_ARTWORK_ASSIGNMENT_CONFLICT"
                  ? "This photo's mockup or artwork changed. Refresh the photo, then review and try again."
                  : "Could not restore this saved mockup. Try again.",
            }
          : current,
      );
    } finally {
      setLifecycleBusyPhotoKey((current) => (current === key ? null : current));
    }
  }

  async function cancelRemainingGeneration() {
    const jobId = currentGeneration?.pendingJobId;
    const candidate = temporaryPreview ?? chainCancellationCandidate;
    const key = generationPhotoKey;
    if (
      !key ||
      !jobId ||
      !candidate ||
      !cancellationAvailable ||
      cancelInFlight.current === jobId ||
      currentGeneration?.cancellation
    )
      return;
    cancelInFlight.current = jobId;
    setGeneration((current) =>
      current?.photoKey === key && current.pendingJobId === jobId
        ? { ...current, cancellation: "REQUESTING", error: null }
        : current,
    );
    try {
      await cancelMockupGenerationJob(
        projectId,
        jobId,
        candidate.candidateId,
        `mockup-cancel-${jobId}-${candidate.candidateId}`,
      );
      setGeneration((current) =>
        current?.photoKey === key && current.pendingJobId === jobId
          ? { ...current, cancellation: "REVIEWING" }
          : current,
      );
    } catch {
      setGeneration((current) =>
        current?.photoKey === key && current.pendingJobId === jobId
          ? {
              ...current,
              cancellation: null,
              error:
                "Could not stop further generation. Try again. Your images are retained.",
            }
          : current,
      );
    } finally {
      if (cancelInFlight.current === jobId) cancelInFlight.current = null;
    }
  }

  useEffect(() => {
    const jobId = currentGeneration?.pendingJobId;
    if (!generationPhotoKey || !jobId || !currentSignId || !currentPhotoId)
      return;
    const key = generationPhotoKey;
    const controller = createPendingMockupRead(
      projectId,
      jobId,
      mockupPhotoKey(projectId, currentSignId, currentPhotoId),
    );
    pendingMockupRead.current = controller;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let readFailures = 0;
    let connected = false;
    let readInFlight = false;
    let wakePending = false;
    let terminalObserved = false;
    const wake = () => {
      if (controller.signal.aborted || terminalObserved) return;
      if (timer) clearTimeout(timer);
      timer = null;
      if (readInFlight) {
        wakePending = true;
        return;
      }
      void read();
    };
    const read = async () => {
      readInFlight = true;
      try {
        const { job } = await controller.read();
        if (controller.signal.aborted) return;
        readFailures = 0;
        setGeneration((current) =>
          current?.photoKey === key &&
          current.pendingJobId === jobId &&
          current.error
            ? { ...current, error: null }
            : current,
        );
        if (job.cleanupVersionId !== cleanPlateId) {
          terminalObserved = true;
          setGeneration((current) =>
            current?.photoKey === key
              ? {
                  ...current,
                  pendingJobId: null,
                  temporaryPreview: null,
                  temporaryPreviewVisible: false,
                }
              : current,
          );
          return;
        }
        if (job.status === "QUEUED" || job.status === "RUNNING") {
          const candidate = job.preview;
          setGeneration((current) => {
            if (current?.photoKey !== key || current.pendingJobId !== jobId)
              return current;
            const nextPreview = current.refining
              ? null
              : current.cancellation
                ? current.temporaryPreview
                : (candidate ?? current.temporaryPreview ?? null);
            if (
              current.temporaryPreview?.candidateId ===
                nextPreview?.candidateId &&
              current.nightRequired === job.nightView
            )
              return current;
            return {
              ...current,
              temporaryPreview: nextPreview,
              pendingInputs: job,
              nightRequired: job.nightView,
              temporaryPreviewVisible:
                current.temporaryPreview?.candidateId ===
                nextPreview?.candidateId
                  ? current.temporaryPreviewVisible
                  : false,
            };
          });
          timer = setTimeout(wake, candidate ? 5_000 : 2_500);
          return;
        }
        terminalObserved = true;
        const photoKey = mockupPhotoKey(projectId, currentSignId, currentPhotoId);
        const prior = completedReviewsByPhoto.current.get(photoKey);
        const priorReviewId =
          prior && prior.summary === selectedMockupSummary
            ? prior.reviewJobId
            : availableReviewId;
        completedReviewsByPhoto.current.set(photoKey, {
          summary: selectedMockupSummary,
          completedJobId: jobId,
          reviewJobId:
            job.status === "MANUAL_REVIEW"
              ? job.id
              : job.status === "FAILED"
                ? priorReviewId
                : null,
        });
        if (job.status === "SUCCEEDED" || job.status === "MANUAL_REVIEW")
          publishProjectArtifactChange(projectId);
        if (job.status === "SUCCEEDED") {
          if (job.dayUrl && currentSignId && currentPhotoId) {
            savedMockupJobsByPhoto.current.set(
              mockupPhotoKey(projectId, currentSignId, currentPhotoId),
              job,
            );
          }
        }
        try {
          window.sessionStorage.removeItem(pendingMockupKey(key));
          window.sessionStorage.removeItem(pendingMockupKey(key) + ":auto");
          window.sessionStorage.removeItem(pendingMockupTraceKey(key));
        } catch {
          // Keep the UI result even if browser storage is unavailable.
        }
        setGeneration((current) =>
          current?.photoKey === key && current.pendingJobId === jobId
            ? {
                ...current,
                saved: job.status === "SUCCEEDED" ? job : current.saved,
                displayCandidate:
                  job.status === "FAILED"
                    ? current.displayCandidate
                    : mockupDisplayCandidate(
                        job,
                        cleanPlateId,
                        current.refining
                          ? (current.displayCandidate ?? current.saved)
                          : null,
                      ),
                // A historical candidate alone must never replay this notice.
                refinementNoticeId:
                  (current.refining || current.temporaryPreviewVisible) &&
                  !current.cancellation &&
                  job.status === "MANUAL_REVIEW" &&
                  job.autoRefine === false &&
                  (job.refinementRequired?.day || job.refinementRequired?.night)
                    ? job.id
                    : null,
                refining: false,
                cancellation: null,
                review: isReviewableMockupCandidate(
                  job,
                  cleanPlateId,
                  reviewArtworkId,
                )
                  ? job
                  : null,
                pendingJobId: null,
                temporaryPreview: null,
                temporaryPreviewVisible: false,
                starting: false,
                error:
                  job.status === "SUCCEEDED"
                    ? null
                    : job.autoRefine === true
                      ? null
                      : mockupGenerationFailureMessage(
                          job.errorCode,
                          current.traceId ?? null,
                          job.status,
                          includesCabinet(job.spec ?? current.pendingInputs?.spec),
                        ),
                traceId:
                  job.status === "SUCCEEDED" ? null : (current.traceId ?? null),
              }
            : current,
        );
      } catch {
        if (controller.signal.aborted) return;
        readFailures += 1;
        if (readFailures >= 3) {
          setGeneration((current) =>
            current?.photoKey === key && current.pendingJobId === jobId
              ? {
                  ...current,
                  error: withTraceReference(
                    "Connection interrupted. Still checking this mockup job.",
                    current.traceId ?? null,
                  ),
                }
              : current,
          );
        }
        timer = setTimeout(wake, readFailures < 3 ? 2_500 : 10_000);
      } finally {
        readInFlight = false;
        if (wakePending && !controller.signal.aborted && !terminalObserved) {
          wakePending = false;
          queueMicrotask(wake);
        }
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") wake();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", wake);
    let stopNotification: (() => void) | null = null;
    try {
      stopNotification = subscribeMockupJobTerminal(jobId, wake, (active) => {
        const wasConnected = connected;
        connected = active;
        if (wasConnected && !active) wake();
      });
    } catch {
      // A failed subscription does not stop authoritative status polling.
    }
    wake();
    return () => {
      controller.abort();
      if (pendingMockupRead.current === controller)
        pendingMockupRead.current = null;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", wake);
      stopNotification?.();
    };
  }, [
    generationPhotoKey,
    currentGeneration?.pendingJobId,
    selectedMockupSummary,
    availableReviewId,
    cleanPlateId,
    projectId,
    currentSignId,
    currentPhotoId,
    reviewArtworkId,
  ]);

  async function generateMockup(
    target?: Readonly<{ kind: "artwork" | "text"; id: string }>,
    intent: "GENERATE" | "ADJUST" = "GENERATE",
  ): Promise<void> {
    if (!canGenerateMockups || generationStartRef.current || currentGeneration?.pendingJobId) return;
    if (!selectedSign || !selectedPhoto || !generationPhotoKey) return;
    const key = generationPhotoKey;
    const fail = (message: string) =>
      setGeneration((current) =>
        current?.photoKey === key
          ? { ...current, starting: false, error: message }
          : current,
      );
    const allTextLines =
      textDraft?.key === currentTextKey
        ? textDraft.lines.filter((line) => line.text.trim())
        : [];
    let generationTarget: MockupAdditiveTarget | undefined = showingCleaned ? undefined : target;
    let textLinesToGenerate =
      target?.kind === "artwork"
        ? []
        : allTextLines.filter((line) => !target || line.id === target.id);
    let artworksToGenerate =
      target?.kind === "text"
        ? []
        : currentPreviewArtworks.filter(
            (asset) => !target || asset.id === target.id,
          );
    let generatesText = textLinesToGenerate.length > 0;
    let needsComposition =
      generatesText || (!target && artworksToGenerate.length > 1);
    if (target?.kind === "text" && !generatesText) {
      fail("Enter text in this line before generating a mockup.");
      return;
    }
    if (!generatesText && artworksToGenerate.length === 0) {
      fail("Add artwork or text before generating a mockup.");
      return;
    }
    if (
      artworksToGenerate.some(
        (asset) => asset.photoVersionId !== selectedPhoto.id,
      )
    ) {
      fail("Select artwork uploaded to this photo.");
      return;
    }
    setEditingPlacementPhotoKey(null);
    let artwork = artworksToGenerate[0];
    generationStartRef.current = true;
    setGeneration((current) =>
      current?.photoKey === key
        ? { ...current, starting: true, error: null }
        : current,
    );
    let command: Parameters<typeof submitMockupGeneration>[0];
    try {
      // The summary may be warm or stale. The server compares this exact
      // current job again under the photo lock before scheduling a card edit.
      const currentBase =
        !showingCleaned && (target || intent === "GENERATE")
          ? (
              await loadCurrentMockupGeneration(
                projectId,
                selectedSign.id,
                selectedPhoto.id,
              )
            ).job
          : null;
      if (activeGenerationPhoto.current !== key)
        throw new Error("MOCKUP_TEXT_PHOTO_CHANGED");
      if (!generationTarget && intent === "GENERATE" && currentBase) {
        const addition = additiveMockupTargetForSavedGeneration(
          currentBase,
          currentPreviewArtworks.map((asset) => asset.id),
          allTextLines.map((line) => line.id),
        );
        if (addition === "READBACK_UNAVAILABLE")
          throw new Error("MOCKUP_CARD_ELEMENT_READBACK_UNAVAILABLE");
        if (addition) {
          generationTarget = addition;
          const pendingArtworkIds = new Set(
            draftArtworksForPhoto(currentBase, currentPreviewArtworks).map(
              (asset) => asset.id,
            ),
          );
          const pendingTextIds = new Set(
            allTextLines
              .filter(
                (line) => !currentBase.renderedTextLineIds?.includes(line.id),
              )
              .map((line) => line.id),
          );
          textLinesToGenerate =
            addition.kind === "text"
              ? allTextLines.filter((line) => line.id === addition.id)
              : addition.kind === "batch"
                ? allTextLines.filter((line) => pendingTextIds.has(line.id))
                : [];
          artworksToGenerate =
            addition.kind === "artwork"
              ? currentPreviewArtworks.filter(
                  (asset) => asset.id === addition.id,
                )
              : addition.kind === "batch"
                ? currentPreviewArtworks.filter((asset) =>
                    pendingArtworkIds.has(asset.id),
                  )
                : [];
          generatesText = textLinesToGenerate.length > 0;
          needsComposition = generatesText || addition.kind === "batch";
          artwork = artworksToGenerate[0];
        }
      }
      const cardBase = generationTarget ? currentBase : null;
      if (
        cardBase &&
        (!(
          cardBase.status === "SUCCEEDED" ||
          (cardBase.status === "MANUAL_REVIEW" &&
            cardBase.dayUrl &&
            [bestCandidateCode, unchangedRefinementCode].includes(
              cardBase.errorCode ?? "",
            ))
        ) ||
          cardBase.cleanupVersionId !== cleanPlateId)
      ) {
        throw new Error("MOCKUP_GENERATION_CURRENT_CONFLICT");
      }
      const storedPreferences = storedJson(
        mockupCompositionStorageKey(projectId, {
          signId: selectedSign.id,
          photoVersionId: selectedPhoto.id,
        }),
      );
      const photoKey = mockupPhotoKey(
        projectId,
        selectedSign.id,
        selectedPhoto.id,
      );
      const currentPreferences =
        compositionPreferencesByPhoto.current.get(photoKey);
      const savedPreferences = {
        ...(storedPreferences && typeof storedPreferences === "object"
          ? storedPreferences
          : {}),
        ...currentPreferences,
        ...(nightViewByPhoto.current.has(photoKey)
          ? { nightView: nightViewByPhoto.current.get(photoKey) }
          : {}),
      };
      const artworkPreferences =
        artworkPreferencesByPhoto.current.get(photoKey) ??
        savedArtworkPreferences(
          storedJson(
            artworkPreferencesStorageKey(
              projectId,
              selectedSign.id,
              selectedPhoto.id,
            ),
          ),
        );
      const cabinetFor = (id: string) => {
        const value = cabinetLayers.get(id)?.value;
        if (!value) throw new Error("MOCKUP_CABINET_INVALID");
        return cabinetSpec(value);
      };
      const specForArtwork = (id: string) => {
        const settings = generationSpecForArtwork(savedPreferences, artworkPreferences, id);
        if(isFlatSign(settings.signType)) return {
          ...settings,lighting:"Non-illuminated" as const,mounting:"Flush Mount" as const,
          return:{...settings.return,enabled:false},led:{...settings.led,enabled:false},
          backer:{enabled:false as const},
        };
        return settings.signType === CABINET_TYPE ? cabinetFor(id) : settings;
      };
      const placements = storedJson(
        `signflow:mockup-artwork-placement:${projectId}:${selectedPhoto.id}`,
      );
      const rendered = visibleGenerationInputs ?? currentBase;
      const count = currentPreviewArtworks.length + allTextLines.length;
      const placementFor = (id: string, index: number) => {
        const stored =
          placements && typeof placements === "object"
            ? (placements as Record<string, unknown>)[id]
            : null;
        const position = generationPlacementForArtwork(
          stored
            ? placements
            : {
                [id]: {
                  x: (index + 0.5) / count,
                  y: 0.35,
                  width: 0.62 / count,
                },
              },
          id,
          intent === "GENERATE" &&
            !placementEditing &&
            rendered?.cleanupVersionId === cleanPlateId &&
            !generatedOverlayArtworkIds.includes(id)
            ? rendered
            : null,
        );
        // Explicit stretching belongs to the flat mode only. A saved logo
        // height must never change a cabinet or dimensional letter's shape.
        const flat = id.startsWith("text-line:")
          ? isFlatSign(allTextLines.find(line => "text-line:" + line.id === id)?.signType)
          : isFlatSign(specForArtwork(id).signType);
        if (flat || position.heightRatio === undefined) return position;
        const boxPosition = { ...position };
        delete boxPosition.heightRatio;
        return boxPosition;
      };
      let spec = artwork
        ? specForArtwork(artwork.id)
        : generationSpecFromPreferences(savedPreferences);
      let placement = artwork
        ? placementFor(artwork.id, currentPreviewArtworks.indexOf(artwork))
        : generationPlacementForArtwork(placements, "text");
      let artworkVersionId = artwork?.id;
      if (needsComposition) {
        const textLines = textLinesToGenerate.map((line) => {
          if (!line.signType) throw new Error("MOCKUP_TEXT_SIGN_TYPE_REQUIRED");
          const box = line.signType === CABINET_TYPE
            ? cabinetFor(`text-line:${line.id}`)
            : null;
          return validateMockupTextLineInput({
            ...line,
            ...(isFlatSign(line.signType) ? {lighting:"Non-illuminated", mount:"Flush Mount"} : {}),
            ...(box?.cabinet ? {
              cabinet: box.cabinet,
              mount: box.mounting,
              material: box.material,
              lighting: box.lighting,
              returnColor: box.cabinet.bodyColor,
              ledColor: "#FFFFFF",
            } : {}),
            placement: placementFor(
              `text-line:${line.id}`,
              currentPreviewArtworks.length + allTextLines.indexOf(line),
            ),
          });
        });
        const prepared = await prepareTextComposition({
          projectId,
          signId: selectedSign.id,
          photoVersionId: selectedPhoto.id,
          textLines,
          artworkElements: artworksToGenerate.map((asset) => ({
            artworkVersionId: asset.id,
            sourceHash: asset.hash,
            placement: placementFor(
              asset.id,
              currentPreviewArtworks.indexOf(asset),
            ),
            spec: specForArtwork(asset.id),
          })),
        });
        if (activeGenerationPhoto.current !== key)
          throw new Error("MOCKUP_TEXT_PHOTO_CHANGED");
        if (generatesText && currentTextKey) {
          const preparedPreviews = prepared.linePreviews.map((line) => ({
            id: `text-line:${line.id}`,
            assetUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(line.svg)}`,
            widthPixels: line.widthPixels,
            heightPixels: line.heightPixels,
          }));
          setTextPreview((current) => ({
            key: currentTextKey,
            artworks:
              generationTarget?.kind === "text" &&
              current?.key === currentTextKey
                ? [
                    ...new Map(
                      [...current.artworks, ...preparedPreviews].map(
                        (asset) => [asset.id, asset],
                      ),
                    ).values(),
                  ]
                : preparedPreviews,
            error: null,
          }));
        }
        const assetId = await persistPreparedTextArtwork(prepared, {
          photoKey,
          current: () => activeGenerationPhoto.current === key,
          existingArtworkId: () =>
            photoArtworks.find(
              (asset) => asset.hash === prepared.composition.artworkHash,
            )?.id ?? null,
          inspect: () =>
            inspectPhotoMockupForArtworkReplacement(
              (currentJobId) =>
                readSavedMockupGeneration(
                  selectedSign.id,
                  selectedPhoto.id,
                  cleanPlateId,
                  currentJobId,
                ),
              currentGeneration?.saved?.id,
            ),
          upload: async (file, expectedCurrentGenerationId, idempotencyKey) => {
            // An empty current slot can use the original append contract. Its
            // compare-and-set guard rejects a newly saved result in that slot.
            const id = await uploadArtwork(
              file,
              expectedCurrentGenerationId ? "keep-current-append" : "append",
              selectedPhoto.id,
              { expectedCurrentGenerationId, idempotencyKey },
            );
            if (id) {
              setDerivedTextArtworkIds((current) => [
                ...new Set([...current, id]),
              ]);
            }
            return id;
          },
        });
        if (!assetId) {
          generationStartRef.current = false;
          fail("Mockup generation was not started. Your draft is retained.");
          return;
        }
        artworkVersionId = assetId;
        spec = prepared.spec;
        placement = prepared.placement;
        if (generatesText && currentTextKey)
          setTextAnchors((current) => ({
            ...current,
            [currentTextKey]: assetId,
          }));
      }
      if (!artworkVersionId) throw new Error("MOCKUP_TEXT_COMPOSITION_INVALID");
      const draft = {
        projectId,
        signId: selectedSign.id,
        photoVersionId: selectedPhoto.id,
        cleanupVersionId: cleanPlateId,
        artworkVersionId,
        spec,
        placement,
        nightView: cardBase
          ? Boolean(cardBase.nightUrl)
          : (intent === "ADJUST" &&
              Boolean(currentGeneration?.saved?.nightUrl)) ||
            generationNightViewForPhoto(
              savedPreferences,
              currentGeneration?.saved?.nightUrl,
            ),
        ...(generationTarget
          ? {
              cardUpdate: {
                ...generationTarget,
                expectedCurrentJobId: cardBase?.id ?? null,
              },
            }
          : {}),
      };
      const idempotencyKey = await generationIdempotencyKey(draft);
      command = { ...draft, idempotencyKey };
    } catch (error) {
      generationStartRef.current = false;
      if (error instanceof Error && error.message === "MOCKUP_CABINET_INVALID") {
        fail("Check the cabinet dimensions, retainer and mount before generating.");
        return;
      }
      fail(
        error instanceof Error &&
          error.message === "MOCKUP_MULTIPLE_CARD_ADDITIONS_UNSUPPORTED"
          ? "Generate one new artwork or text sign at a time so your saved signs stay in place."
          : error instanceof Error &&
              error.message === "MOCKUP_CARD_ELEMENT_READBACK_UNAVAILABLE"
            ? "Could not verify every sign in the saved mockup. Refresh this page before updating it."
            : needsComposition
              ? textGenerationError(error)
              : error instanceof Error &&
                  error.message === "MOCKUP_BACKER_SPEC_REQUIRED"
                ? "Choose another mount before generating this mockup."
                : "Check the selected mockup settings and try again.",
      );
      return;
    }
    return submitAndWatchMockup(key, async () => {
      const started = await submitMockupGeneration(command);
      if (showingCleaned && activeGenerationPhoto.current === key) selectCleaned(false);
      if (!needsComposition && currentTextKey)
        setTextAnchors((current) => ({
          ...current,
          [currentTextKey]: command.artworkVersionId,
        }));
      return started;
    });
  }

  function refineMockup(automatic = false) {
    if (
      !canRefine ||
      !refinementSource ||
      !generationPhotoKey ||
      generationStartRef.current
    )
      return;
    const key = generationPhotoKey;
    refinementRequest.current ??= createMockupRefinementRequest();
    const request = automatic
      ? refineMockupGenerationJob(
          projectId,
          refinementSource.id,
          `mockup-auto-refine-${refinementSource.id}`,
          { automatic: true },
        )
      : refinementRequest.current(projectId, refinementSource);
    if (!request) return;
    if (request === "MOCKUP_ALREADY_QUALIFIED") {
      setGeneration((current) =>
        current?.photoKey === key
          ? {
              ...current,
              error: mockupGenerationFailureMessage(request, null, "FAILED"),
            }
          : current,
      );
      return;
    }
    void submitAndWatchMockup(
      key,
      () => request,
      true,
      automatic && refinementSource.cancelCandidateId
        ? refinementSource.id + ":" + refinementSource.cancelCandidateId
        : null,
    );
  }
  refineMockupRef.current = refineMockup;

  async function submitAndWatchMockup(
    key: string,
    submit: () => Promise<MockupGenerationStart>,
    refining = false,
    automaticParent: string | null = null,
  ) {
    generationStartRef.current = true;
    setGeneration((current) =>
      current?.photoKey === key
        ? {
            ...current,
            starting: true,
            refining,
            refinementNoticeId: null,
            temporaryPreview: null,
            temporaryPreviewVisible: false,
            error: null,
            review: null,
          }
        : current,
    );
    try {
      const started = await submit();
      try {
        window.sessionStorage.setItem(pendingMockupKey(key), started.jobId);
        if (automaticParent)
          window.sessionStorage.setItem(
            pendingMockupKey(key) + ":auto",
            started.jobId + ":" + automaticParent,
          );
        if (started.traceId) {
          window.sessionStorage.setItem(
            pendingMockupTraceKey(key),
            started.traceId,
          );
        }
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
              traceId: started.traceId,
            }
          : current,
      );
    } catch (error) {
      const code =
        error instanceof MockupGenerationClientError ? error.code : null;
      const traceId =
        error instanceof MockupGenerationClientError ? error.traceId : null;
      if (code === "MOCKUP_CREDIT_QUOTA_EXCEEDED")
        openUpgradeDialogRef.current?.();
      const message =
        code === "MOCKUP_CREDIT_QUOTA_EXCEEDED"
          ? "AI image credits are used up. Upgrade your plan to keep generating mockups. Your saved image is unchanged."
          : code === "MOCKUP_SCHEMA_NOT_DEPLOYED" ||
              code === "MOCKUP_MODEL_NOT_APPROVED"
            ? "Mockup generation is not available yet. Your saved image is unchanged."
            : code === "MOCKUP_JOB_ALREADY_RUNNING"
              ? "A mockup is already being generated for this photo."
              : code === "MOCKUP_PREVIOUS_RESULT_UNCONFIRMED"
                ? "A previous mockup is still being checked. Your saved image is unchanged."
                : code === "MOCKUP_COMMAND_INVALID"
                  ? "Mockup settings could not be accepted. Reload the page and retry; your saved image is unchanged."
                  : "Mockup could not be started. Your saved image is unchanged.";
      setGeneration((current) =>
        current?.photoKey === key
          ? {
              ...current,
              starting: false,
              refining: false,
              error:
                code === "MOCKUP_ALREADY_QUALIFIED"
                  ? mockupGenerationFailureMessage(code, traceId, "FAILED")
                  : withTraceReference(message, traceId),
            }
          : current,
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

  useEffect(() => {
    const card = stageCardRef.current;
    const header = cardHeaderRef.current;
    const footer = cardFooterRef.current;
    if (!card || !header || !footer) return;

    let frameRequest = 0;
    const commitOffset = (next: number) => {
      const normalized = Math.max(0, Math.ceil(next));
      if (Math.abs(dimensionCollisionHeaderOffsetRef.current - normalized) < 1)
        return;
      dimensionCollisionHeaderOffsetRef.current = normalized;
      setDimensionCollisionHeaderOffset(normalized);
    };
    const measure = () => {
      if (!window.matchMedia("(max-width: 767px)").matches) {
        commitOffset(0);
        return;
      }

      const marker = card.querySelector<HTMLElement>(
        "[data-sign-dimension-marker]",
      );
      if (!marker) {
        commitOffset(0);
        return;
      }

      const currentOffset = dimensionCollisionHeaderOffsetRef.current;
      const markerRect = marker.getBoundingClientRect();
      const artworkRect = marker
        .closest<HTMLElement>("[data-visible-artwork-bounds]")
        ?.getBoundingClientRect();
      const headerRect = header.getBoundingClientRect();
      const footerRect = footer.getBoundingClientRect();
      const baselineButtons = Array.from(
        header.querySelectorAll<HTMLElement>("button, [role='button']"),
      )
        .map((button) => {
          const rect = button.getBoundingClientRect();
          return {
            left: rect.left,
            right: rect.right,
            top: rect.top - currentOffset,
            bottom: rect.bottom - currentOffset,
          };
        })
        .filter((rect) => rect.right > rect.left && rect.bottom > rect.top);
      const collides = baselineButtons.some((button) =>
        [markerRect, ...(artworkRect ? [artworkRect] : [])].some(
          (obstacle) =>
            obstacle.left < button.right &&
            obstacle.right > button.left &&
            obstacle.top < button.bottom &&
            obstacle.bottom > button.top,
        ),
      );
      if (!collides) {
        commitOffset(0);
        return;
      }

      const baselineHeaderTop = headerRect.top - currentOffset;
      const nextOffset =
        Math.max(markerRect.bottom, artworkRect?.bottom ?? markerRect.bottom) +
        4 -
        baselineHeaderTop;
      const nextHeaderBottom =
        baselineHeaderTop + nextOffset + headerRect.height;
      if (nextHeaderBottom <= footerRect.top - 8) commitOffset(nextOffset);
    };
    const scheduleMeasure = () => {
      if (frameRequest) window.cancelAnimationFrame(frameRequest);
      frameRequest = window.requestAnimationFrame(() => {
        frameRequest = 0;
        measure();
      });
    };

    const resizeObserver = new ResizeObserver(scheduleMeasure);
    resizeObserver.observe(card);
    resizeObserver.observe(header);
    resizeObserver.observe(footer);
    let observedMarker: HTMLElement | null = null;
    const observeMarker = () => {
      if (observedMarker) resizeObserver.unobserve(observedMarker);
      const marker = card.querySelector<HTMLElement>(
        "[data-sign-dimension-marker]",
      );
      observedMarker = marker;
      if (observedMarker) resizeObserver.observe(observedMarker);
      scheduleMeasure();
    };
    const mutationObserver = new MutationObserver(observeMarker);
    mutationObserver.observe(card, {
      attributes: true,
      attributeFilter: ["style", "data-selected", "data-position"],
      childList: true,
      subtree: true,
    });
    window.addEventListener("resize", scheduleMeasure);
    scheduleMeasure();

    return () => {
      if (frameRequest) window.cancelAnimationFrame(frameRequest);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener("resize", scheduleMeasure);
      commitOffset(0);
    };
  }, [selectedPhoto?.id, selectedSign?.id]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    let frameRequest = 0;
    const selector = unitSelectorRef.current;
    if (!selector) return;

    const measureCollision = () => {
      const photoFrame = stage.querySelector<HTMLElement>("[data-photo-frame]");
      const overall = photoFrame?.querySelector<HTMLElement>(
        "[data-overall-dimension-label]",
      );
      if (!photoFrame || !overall) {
        overall?.removeAttribute("data-collision-position");
        overall?.style.removeProperty("--overall-label-offset-x");
        overall?.style.removeProperty("--overall-label-offset-y");
        return;
      }

      // Measure the intended Overall position before applying our previous
      // offset, then place only that label in the nearest free space. The unit
      // selector remains anchored to its normal footer position.
      overall.removeAttribute("data-collision-position");
      overall.style.removeProperty("--overall-label-offset-x");
      overall.style.removeProperty("--overall-label-offset-y");
      const frameRect = photoFrame.getBoundingClientRect();
      const overallRect = overall.getBoundingClientRect();
      const mockupStage = stage.parentElement;
      const gridBadge = stage.querySelector<HTMLElement>(
        `.${styles.gridBadge}`,
      );
      const marker = photoFrame.querySelector<HTMLElement>(
        "[data-sign-dimension-marker]",
      );
      const controls = Array.from(
        mockupStage?.querySelectorAll<HTMLElement>(
          "button, [role='button'], [role='slider']",
        ) ?? [],
      );
      const obstacles = [selector, gridBadge, marker, ...controls]
        .filter(
          (element, index, all): element is HTMLElement =>
            element !== null &&
            element !== undefined &&
            element !== overall &&
            all.indexOf(element) === index,
        )
        .map((element) => element.getBoundingClientRect())
        .filter((rect) => rect.width > 0 && rect.height > 0);
      let offset = findClearLabelOffset({
        frame: frameRect,
        label: overallRect,
        obstacles,
        gap: 8,
        inset: 8,
      });

      if (!offset.moved) {
        const unitSelectorRect = selector.getBoundingClientRect();
        const overlapsUnitSelector =
          overallRect.left < unitSelectorRect.right &&
          overallRect.right > unitSelectorRect.left &&
          overallRect.top < unitSelectorRect.bottom &&
          overallRect.bottom > unitSelectorRect.top;
        if (!overlapsUnitSelector) return;

        // On narrow photos there may not be enough vertical room to move the
        // full-size Overall pill clear of both the relocated toolbar and unit
        // switch. Compress only this colliding readout, then place it again.
        overall.setAttribute("data-collision-position", "compact");
        offset = findClearLabelOffset({
          frame: frameRect,
          label: overall.getBoundingClientRect(),
          obstacles,
          gap: 8,
          inset: 8,
        });
        if (!offset.moved) return;
      }
      overall.style.setProperty("--overall-label-offset-x", `${offset.x}px`);
      overall.style.setProperty("--overall-label-offset-y", `${offset.y}px`);
      if (overall.getAttribute("data-collision-position") !== "compact") {
        overall.setAttribute("data-collision-position", "adjusted");
      }
    };

    const scheduleMeasurement = () => {
      if (frameRequest) window.cancelAnimationFrame(frameRequest);
      frameRequest = window.requestAnimationFrame(() => {
        frameRequest = 0;
        measureCollision();
      });
    };

    const resizeObserver = new ResizeObserver(scheduleMeasurement);
    resizeObserver.observe(stage);
    resizeObserver.observe(selector);
    const observePhotoElements = () => {
      const photoFrame = stage.querySelector<HTMLElement>("[data-photo-frame]");
      const marker = photoFrame?.querySelector<HTMLElement>(
        "[data-sign-dimension-marker]",
      );
      const overall = photoFrame?.querySelector<HTMLElement>(
        "[data-overall-dimension-label]",
      );
      if (photoFrame) resizeObserver.observe(photoFrame);
      if (marker) resizeObserver.observe(marker);
      if (overall) resizeObserver.observe(overall);
    };
    observePhotoElements();

    const childObserver = new MutationObserver(() => {
      observePhotoElements();
      scheduleMeasurement();
    });
    childObserver.observe(stage, { childList: true, subtree: true });
    stage.addEventListener("pointermove", scheduleMeasurement, true);
    stage.addEventListener("pointerup", scheduleMeasurement, true);
    stage.addEventListener("keyup", scheduleMeasurement, true);
    window.addEventListener("resize", scheduleMeasurement);
    scheduleMeasurement();

    return () => {
      if (frameRequest) window.cancelAnimationFrame(frameRequest);
      resizeObserver.disconnect();
      childObserver.disconnect();
      stage.removeEventListener("pointermove", scheduleMeasurement, true);
      stage.removeEventListener("pointerup", scheduleMeasurement, true);
      stage.removeEventListener("keyup", scheduleMeasurement, true);
      window.removeEventListener("resize", scheduleMeasurement);
      const overall = stage
        .querySelector<HTMLElement>("[data-photo-frame]")
        ?.querySelector<HTMLElement>("[data-overall-dimension-label]");
      overall?.removeAttribute("data-collision-position");
      overall?.style.removeProperty("--overall-label-offset-x");
      overall?.style.removeProperty("--overall-label-offset-y");
    };
  }, [selectedPhoto?.id, currentPreviewArtworks.length]);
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
  // Keep the saved image beneath new text drafts; unchanged generated text is
  // already part of that bitmap and needs no duplicate 2D overlay.
  const canvasGeneratedImageUrl = showingCleaned ? null : previewAfterImageUrl;
  const zoomBeforeImageUrl = selectedPhoto
    ? originalProjectAssetUrl(selectedPhoto.assetUrl)
    : null;
  const zoomAfterImageUrl = selectedPhoto
    ? originalProjectAssetUrl(
        canvasGeneratedImageUrl ??
          initialCleanup?.assetUrl ??
          selectedPhoto.assetUrl,
      )
    : null;
  const zoomBeforeFallbackUrl = selectedPhoto?.fallbackAssetUrl ?? null;
  const zoomAfterFallbackUrl = canvasGeneratedImageUrl
    ? null
    : (initialCleanup?.fallbackAssetUrl ??
      selectedPhoto?.fallbackAssetUrl ??
      null);
  const renderedZoomBeforeImageUrl =
    zoomBeforeFallback?.primaryUrl === zoomBeforeImageUrl
      ? zoomBeforeFallback.fallbackUrl
      : zoomBeforeImageUrl;
  const renderedZoomAfterImageUrl =
    zoomAfterFallback?.primaryUrl === zoomAfterImageUrl
      ? zoomAfterFallback.fallbackUrl
      : zoomAfterImageUrl;
  const zoomCanCompare = Boolean(
    (canvasGeneratedImageUrl || initialCleanup?.assetUrl) &&
      zoomBeforeImageUrl !== zoomAfterImageUrl,
  );

  function openPhotoZoom() {
    if (!selectedPhoto) return;
    setZoomBeforeFallback(null);
    setZoomAfterFallback(null);
    const showEditableArtwork = Boolean(
      canvasPreviewArtworks.length > 0 &&
        ((!canvasGeneratedImageUrl && !showingCleaned) || generatedOverlayArtworkIds.length > 0),
    );
    const artworkPlacementKey = `signflow:mockup-artwork-placement:${projectId}:${selectedPhoto.id}`;
    setPhotoZoomArtworks(
      showEditableArtwork
        ? canvasPreviewArtworks
            .map((artwork, index) => {
              const savedPlacement = savedPhotoZoomPlacement(
                artworkPlacementKey,
                artwork.id,
              );
              const placement = savedPlacement ?? {
                x: (index + 0.5) / canvasPreviewArtworks.length,
                y: 0.35,
                width: 0.62 / canvasPreviewArtworks.length,
              };
              const loadedImage = stageRef.current
                ? Array.from(
                    stageRef.current.querySelectorAll<HTMLImageElement>(
                      "[data-artwork-id] img",
                    ),
                  ).find(
                    (image) =>
                      image
                        .closest("[data-artwork-id]")
                        ?.getAttribute("data-artwork-id") === artwork.id &&
                      image.complete &&
                      image.naturalWidth > 0 &&
                      image.naturalHeight > 0,
                  )
                : undefined;
              const naturalRatio =
                Math.max(1, loadedImage?.naturalHeight ?? artwork.heightPixels ?? 400) /
                Math.max(1, loadedImage?.naturalWidth ?? artwork.widthPixels ?? 1000);
              const stretchedRatio = artwork.flat && savedPlacement?.heightRatio && photoHeight && photoWidth
                ? (savedPlacement.heightRatio * photoHeight) / (placement.width * photoWidth)
                : null;
              return {
                id: artwork.id,
                assetUrl: originalProjectAssetUrl(artwork.assetUrl),
                cabinet: artwork.cabinet,
                ...placement,
                heightRatio: artwork.cabinet
                  ? artwork.cabinet.value.height / artwork.cabinet.value.width
                  : stretchedRatio ?? naturalRatio,
                scaleY: stretchedRatio ? stretchedRatio / naturalRatio : undefined,
              };
            })
            .filter(
              (artwork) =>
                (!canvasGeneratedImageUrl && !showingCleaned) ||
                generatedOverlayArtworkIds.includes(artwork.id),
            )
        : [],
    );
    setPhotoZoomPosition(0);
    photoZoomTrigger.current?.focus({ preventScroll: true });
    setPhotoZoomOpen(true);
  }

  function closePhotoZoom() {
    setPhotoZoomOpen(false);
  }

  const referenceMeasurements = selectedPhoto
    ? currentCoreMeasurementsForPhoto(
        selectedSign ?? undefined,
        selectedPhoto.id,
      )
    : { width: null, height: null };
  const referenceMeasurement =
    referenceMeasurements.width ?? referenceMeasurements.height;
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

  function revokeArtworkPreviewsIncludedIn(nextWorkspace: MockupWorkspace) {
    const savedIds = new Set(
      nextWorkspace.signs.flatMap((sign) =>
        sign.artworks.map((artwork) => artwork.id),
      ),
    );
    for (const [assetId, url] of artworkPreviewObjectUrls.current) {
      if (!savedIds.has(assetId)) continue;
      window.requestAnimationFrame(() => {
        if (artworkPreviewObjectUrls.current.get(assetId) !== url) return;
        URL.revokeObjectURL(url);
        artworkPreviewObjectUrls.current.delete(assetId);
      });
    }
  }

  async function retryArtworkWorkspaceRead() {
    if (!selectedSign || !selectedPhoto) return;
    const retryKey = artworkWorkspaceRetryKey(
      selectedSign.id,
      selectedPhoto.id,
    );
    const retryTarget = artworkWorkspaceReadRetries[retryKey];
    if (!retryTarget) return;
    setArtworkWorkspaceReadBusy(true);
    try {
      const next = await readArtworkWorkspaceRefresh(
        () => refreshMockupWorkspace(),
        (candidate, savedAsset) =>
          hasPhotoArtwork(
            candidate,
            retryTarget.signId,
            retryTarget.photoVersionId,
            savedAsset.assetVersionId,
          ),
        retryTarget.savedAsset,
      );
      setWorkspace(next);
      setStatus("READY");
      setError(null);
      setArtworkWorkspaceReadRetries((current) => {
        const remaining = { ...current };
        delete remaining[retryKey];
        return remaining;
      });
      revokeArtworkPreviewsIncludedIn(next);
    } catch {
      // The committed upload remains visible from its local preview until this GET succeeds.
    } finally {
      setArtworkWorkspaceReadBusy(false);
    }
  }

  async function uploadArtwork(
    file: File,
    mode: "replace" | "append" | "replace-assignment" | "keep-current-append",
    photoVersionId: string,
    replacement?: Readonly<{
      replaceArtworkVersionId?: string;
      idempotencyKey?: string;
      expectedCurrentGenerationId: string | null;
    }>,
  ): Promise<string | null> {
    if (!selectedSign || selectedPhoto?.id !== photoVersionId) return null;
    const uploadSignId = selectedSign.id;
    const replaceArtworkVersionId = replacement?.replaceArtworkVersionId;
    const uploadCleanupVersionId = cleanPlateId;
    const keepCurrent =
      mode === "keep-current-append" ||
      (mode === "append" && Boolean(replacement?.expectedCurrentGenerationId));
    const uploadPhotoKey = `${projectId}:${uploadSignId}:${photoVersionId}:${uploadCleanupVersionId ?? "original"}`;
    const uploadPreservingRestore = (
      input: Parameters<typeof uploadProjectAssetWithResult>[0],
    ) =>
      keepCurrent
        ? uploadProjectAssetWithResult(input)
        : uploadArtworkWithMockupRestoreReference(
            () => uploadProjectAssetWithResult(input),
            {
              photoKey: uploadPhotoKey,
              generationId: replacement?.expectedCurrentGenerationId ?? null,
              storage: browserPhotoArtworkSelectionStorage(),
              onArchived: (jobId) => {
                const rememberedJob = [
                  currentGeneration?.saved,
                  savedMockupJobsByPhoto.current.get(
                    mockupPhotoKey(projectId, uploadSignId, photoVersionId),
                  ),
                ].find((job) => job?.id === jobId);
                invalidateSavedMockupForPhoto(uploadSignId, photoVersionId);
                setWorkspace((current) =>
                  current
                    ? workspaceWithoutReplacedMockup(
                        current,
                        uploadSignId,
                        photoVersionId,
                        jobId,
                      )
                    : current,
                );
                const remember = (job: MockupGenerationJob) => {
                  if (
                    job.id !== jobId ||
                    job.status !== "SUCCEEDED" ||
                    job.cleanupVersionId !== uploadCleanupVersionId
                  )
                    return;
                  setArchivedGenerationsByPhotoKey((current) => ({
                    ...current,
                    [uploadPhotoKey]: job,
                  }));
                };
                if (rememberedJob) remember(rememberedJob);
                else
                  void loadMockupGenerationJob(projectId, jobId)
                    .then(({ job }) => remember(job))
                    .catch(() => {
                      // The durable restore reference can be reloaded on next visit.
                    });
              },
            },
          );
    setArtworkUploadBusy(true);
    setArtworkUploadError(null);
    try {
      if (mode !== "replace-assignment") {
        const retryKey = artworkWorkspaceRetryKey(uploadSignId, photoVersionId);
        const fallbackAssetHash = await artworkContentHash(file);
        const result = await persistArtworkAndRefreshWorkspace(
          async () => {
            const response = await uploadPreservingRestore({
              projectId,
              signId: uploadSignId,
              photoVersionId,
              kind: "ARTWORK",
              mode: keepCurrent ? "keep-current-append" : mode,
              ...(replacement ?? {}),
              file,
            });
            return {
              assetVersionId: response.assetVersionId,
              assetHash: response.assetHash ?? fallbackAssetHash,
              contentType: response.contentType,
              widthPixels: response.widthPixels ?? null,
              heightPixels: response.heightPixels ?? null,
              replayed: response.replayed,
            };
          },
          () => refreshMockupWorkspace(),
          (next, savedAsset) =>
            hasPhotoArtwork(
              next,
              uploadSignId,
              photoVersionId,
              savedAsset.assetVersionId,
            ),
          (savedAsset) => {
            if (!keepCurrent)
              invalidateSavedMockupForPhoto(uploadSignId, photoVersionId);
            let previewUrl = artworkPreviewObjectUrls.current.get(
              savedAsset.assetVersionId,
            );
            if (!previewUrl) {
              previewUrl = URL.createObjectURL(file);
              artworkPreviewObjectUrls.current.set(
                savedAsset.assetVersionId,
                previewUrl,
              );
            }
            const optimisticAsset: MockupAsset = {
              id: savedAsset.assetVersionId,
              photoVersionId,
              hash: savedAsset.assetHash,
              contentType: savedAsset.contentType,
              widthPixels: savedAsset.widthPixels,
              heightPixels: savedAsset.heightPixels,
              createdAt: new Date().toISOString(),
              assetUrl: previewUrl,
            };
            setWorkspace((current) =>
              current
                ? optimisticUploadPhotoArtwork(
                    current,
                    uploadSignId,
                    photoVersionId,
                    keepCurrent ? "append" : mode,
                    optimisticAsset,
                  )
                : current,
            );
            setStatus("READY");
            setError(null);
          },
        );
        if (result.workspace) {
          setWorkspace(result.workspace);
          setStatus("READY");
          setError(null);
          setArtworkWorkspaceReadRetries((current) => {
            const remaining = { ...current };
            delete remaining[retryKey];
            return remaining;
          });
          revokeArtworkPreviewsIncludedIn(result.workspace);
        } else {
          setArtworkWorkspaceReadRetries((current) => ({
            ...current,
            [retryKey]: {
              signId: uploadSignId,
              photoVersionId,
              savedAsset: result.savedAsset,
            },
          }));
        }
        return result.savedAsset.assetVersionId;
      }
      if (!replacement || !replaceArtworkVersionId) return null;

      const retryKey = artworkWorkspaceRetryKey(uploadSignId, photoVersionId);
      const identity = await artworkEditUploadIdentity({
        projectId,
        signId: uploadSignId,
        photoVersionId,
        replaceArtworkVersionId,
        expectedCurrentGenerationId: replacement.expectedCurrentGenerationId,
        file,
      });
      const result = await persistArtworkAndRefreshWorkspace(
        async () => {
          const response = await uploadPreservingRestore({
            projectId,
            signId: uploadSignId,
            photoVersionId,
            kind: "ARTWORK",
            mode: "replace-assignment",
            ...replacement,
            idempotencyKey: identity.idempotencyKey,
            file,
          });
          return {
            assetVersionId: response.assetVersionId,
            assetHash: response.assetHash ?? identity.contentHash,
            contentType: response.contentType,
            widthPixels: response.widthPixels ?? null,
            heightPixels: response.heightPixels ?? null,
            replayed: response.replayed,
          };
        },
        () => refreshMockupWorkspace(),
        (next, savedAsset) =>
          hasPhotoArtwork(
            next,
            uploadSignId,
            photoVersionId,
            savedAsset.assetVersionId,
          ),
        (savedAsset) => {
          invalidateSavedMockupForPhoto(uploadSignId, photoVersionId);
          let previewUrl = artworkPreviewObjectUrls.current.get(
            savedAsset.assetVersionId,
          );
          if (!previewUrl) {
            previewUrl = URL.createObjectURL(file);
            artworkPreviewObjectUrls.current.set(
              savedAsset.assetVersionId,
              previewUrl,
            );
          }
          const optimisticAsset: MockupAsset = {
            id: savedAsset.assetVersionId,
            photoVersionId,
            hash: savedAsset.assetHash,
            contentType: savedAsset.contentType,
            widthPixels: savedAsset.widthPixels,
            heightPixels: savedAsset.heightPixels,
            createdAt: new Date().toISOString(),
            assetUrl: previewUrl,
          };
          setWorkspace((current) =>
            current
              ? optimisticReplacePhotoArtwork(
                  current,
                  uploadSignId,
                  photoVersionId,
                  replaceArtworkVersionId,
                  optimisticAsset,
                )
              : current,
          );
          setStatus("READY");
        },
      );
      if (result.workspace) {
        setWorkspace(result.workspace);
        setStatus("READY");
        setError(null);
        setArtworkWorkspaceReadRetries((current) => {
          const remaining = { ...current };
          delete remaining[retryKey];
          return remaining;
        });
        revokeArtworkPreviewsIncludedIn(result.workspace);
      } else {
        setArtworkWorkspaceReadRetries((current) => ({
          ...current,
          [retryKey]: {
            signId: uploadSignId,
            photoVersionId,
            savedAsset: result.savedAsset,
          },
        }));
      }
      return result.savedAsset.assetVersionId;
    } catch (reason) {
      if (mode === "replace-assignment") {
        if (
          isArtworkAssignmentConflict(reason) &&
          replacement &&
          replaceArtworkVersionId
        ) {
          let refreshed: Awaited<
            ReturnType<typeof refreshArtworkAfterConflict>
          >;
          try {
            refreshed = await refreshArtworkAfterConflict(
              () => refreshMockupWorkspace(),
              uploadSignId,
              photoVersionId,
              replaceArtworkVersionId,
            );
          } catch {
            const message =
              "The photo changed while you were editing, but its latest state could not be loaded. Refresh the page before editing again.";
            setArtworkUploadError(message);
            throw new Error("ARTWORK_CONFLICT_REFRESH_FAILED");
          }

          setWorkspace(refreshed.workspace);
          setStatus("READY");
          setError(null);
          const message = refreshed.artworkStillAssigned
            ? "The photo or saved mockup changed while you were editing. The latest state is loaded; apply again to review it before saving."
            : "This artwork was replaced while you were editing. The latest photo is loaded; reopen Crop on the current artwork.";
          setArtworkUploadError(message);
          throw new Error(message);
        }
        throw reason;
      }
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

  const proposalArtwork = selectedSign
    ? proposalArtworkForSign(
        previewGeneration,
        selectedSign.artworks,
        currentPreviewArtworks,
        selectedPhoto?.id,
      )
    : null;
  const proposalMeasurements =
    selectedSign && selectedPhoto
      ? proposalMeasurementsForPhoto(selectedSign, selectedPhoto.id)
      : [];
  const showingUnapprovedInputs =
    visibleGenerationInputs && visibleGenerationInputs.status !== "SUCCEEDED";
  const displayArtwork =
    selectedSign && showingUnapprovedInputs
      ? proposalArtworkForSign(
          visibleGenerationInputs,
          selectedSign.artworks,
          currentPreviewArtworks,
          selectedPhoto?.id,
        )
      : proposalArtwork;
  const legacySource = proposalMeasurements.length
    ? legacyArtworkSource(
        displayArtwork?.generation,
        displayArtwork?.artwork,
        selectedPhoto?.id,
        projectId,
      )
    : null;
  const [legacyFace, setLegacyFace] = useState<{
    source: string;
    ink: Awaited<ReturnType<typeof readLegacyArtworkInk>>;
  } | null>(null);
  useEffect(() => {
    if (!legacySource) return;
    const controller = new AbortController();
    void readLegacyArtworkInk(legacySource, controller.signal).then((ink) => {
      if (!controller.signal.aborted)
        setLegacyFace({ source: legacySource, ink });
    });
    return () => controller.abort();
  }, [legacySource]);
  const legacyArtworkInk =
    legacyFace?.source === legacySource ? legacyFace.ink : null;
  const proposalDetails =
    selectedSign && selectedPhoto
      ? proposalDetailsForMockup({
          projectId,
          signName: selectedSign.name,
          photo: selectedPhoto,
          artworks: selectedSign.artworks,
          photoArtworks: previewGeneration
            ? currentPreviewArtworks.filter(
                (asset) => !draftArtworks.includes(asset),
              )
            : currentPreviewArtworks,
          measurement: proposalMeasurements[0] ?? null,
          measurements: proposalMeasurements,
          legacyArtworkInk: showingUnapprovedInputs ? null : legacyArtworkInk,
          generation: proposalArtwork?.generation ?? null,
          artwork: proposalArtwork?.artwork ?? null,
          savedAt: selectedMockupSummary?.currentAt ?? null,
        })
      : null;

  const displayProposalDetails =
    selectedSign && selectedPhoto && showingUnapprovedInputs
      ? proposalDetailsForMockup({
          projectId,
          signName: selectedSign.name,
          photo: selectedPhoto,
          artworks: selectedSign.artworks,
          photoArtworks: currentPreviewArtworks.filter(
            (asset) => !draftArtworks.includes(asset),
          ),
          measurement: proposalMeasurements[0] ?? null,
          measurements: proposalMeasurements,
          legacyArtworkInk,
          generation: displayArtwork?.generation ?? null,
          artwork: displayArtwork?.artwork ?? null,
          includeCandidateInputs: true,
        })
      : proposalDetails;

  const budgetGeneration = displayArtwork?.generation;
  const budgetReady =
    budgetGeneration &&
    (!legacySource || legacyArtworkInk) &&
    !temporaryPreview &&
    !currentGeneration?.pendingJobId &&
    !currentGeneration?.starting &&
    !currentGeneration?.refining &&
    budgetGeneration.autoRefine !== true &&
    budgetGeneration.cleanupVersionId === cleanPlateId &&
    budgetGeneration.dayUrl &&
    (budgetGeneration.status === "SUCCEEDED" ||
      (budgetGeneration.status === "MANUAL_REVIEW" &&
        (budgetGeneration.errorCode === bestCandidateCode ||
          budgetGeneration.errorCode === unchangedRefinementCode)));
  const persistedBudgetDetails: PersistedBudgetInput | null =
    budgetReady && displayProposalDetails
      ? {
          ...displayProposalDetails,
          projectId,
          signId: selectedSign!.id,
          photoId: selectedPhoto!.id,
          generationId: budgetGeneration.id,
        }
      : null;

  return (
    <ApplicationShell
      active="projects"
      organizationName="SignFlow"
      organizationRole={
        access === "MEMBER" ? (roleLabel ?? "member") : "read only"
      }
      breadcrumb={["Projects", projectName ?? "Project", "New mockup"]}
      access={access}
      accountIdentity={accountIdentity}
      signInNext={projectHref}
      variant="project-reference"
    >
      <UpgradeDialogBridge onReady={captureUpgradeDialog} />
      {!canGenerateMockups ? (
        <div className={styles.workspace} role="status">
          <div className={styles.heading}>
            <p>
              Your role ({roleLabel ?? "Viewer"}) can view this project but
              cannot generate mockups. Ask a workspace owner or admin to change
              your role.
            </p>
          </div>
        </div>
      ) : null}
      <SignEditing layers={cabinetLayers} expand={()=>setCompositionExpanded(true)}>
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
            ref={setStageCard}
            data-dimension-collision={
              dimensionCollisionHeaderOffset > 0 ? "relocated" : undefined
            }
            className={styles.stage}
            aria-label={`Photo for ${selectedSign.name}`}
            aria-busy={Boolean(
              currentGeneration?.starting || currentGeneration?.pendingJobId,
            )}
            style={
              fittedPhotoSize ? { height: fittedPhotoSize.height } : undefined
            }
          >
            <div
              ref={cardHeaderRef}
              className={styles.cardHeader}
              style={
                dimensionCollisionHeaderOffset > 0
                  ? {
                      transform: `translateY(${dimensionCollisionHeaderOffset}px)`,
                    }
                  : undefined
              }
            >
              <div
                ref={setCardControlsTarget}
                className={styles.cleanupControlsSlot}
              />
              <div className={styles.topControls} ref={menuRoot}>
                <MockupDayNightToggle
                  mode={showingCleaned ? "DAY" : previewMode}
                  nightAvailable={!showingCleaned && nightImageAvailable}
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
                      const artwork = currentPreviewArtworks[0];
                      if (editing) {
                        try {
                          placementEditStartRef.current =
                            previewGeneration?.placement ??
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
                          void generateMockup(undefined, "ADJUST");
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
                      {cabinetLayers.size ? Array.from(cabinetLayers, ([id, layer], index) => (
                        <button key={id} type="button" disabled={changingWorkspace}
                          onClick={() => {
                            layer.select(layer.target === "group" ? "face" : "group");
                            setOpenMenu(null);
                          }}>
                          {layer.target === "group" ? "Ungroup" : "Group"} {layer.value.mode === "face-replacement" ? "cabinet face" : "cabinet"} {index + 1}
                        </button>
                      )) : <p>This photo belongs to this Sign.</p>}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
            <div ref={stageRef} className={styles.mediaWell}>
              <div
                className={styles.photoFrame}
                data-photo-frame
                style={fittedPhotoSize}
              >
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
                  assetFallbackUrl={selectedPhoto.fallbackAssetUrl ?? null}
                  initialCleanupKnown={
                    selectedPhoto.cleanupSessionId !== undefined
                  }
                  initialCleanupAssetUrl={initialCleanup?.assetUrl ?? null}
                  initialCleanupVersionId={cleanPlateId}
                  initialCleanupFallbackAssetUrl={
                    initialCleanup?.fallbackAssetUrl ?? null
                  }
                  initialCleanupCanStart={
                    selectedPhoto.cleanupSessionId === null &&
                    workspace?.imageCleanup?.available === true
                  }
                  afterArtworks={canvasPreviewArtworks}
                  generatedOverlayArtworkIds={generatedOverlayArtworkIds}
                  dimensionArtwork={currentPreviewArtworks[0] ?? null}
                  displayUnit={unit}
                  corePixelsPerInch={
                    referenceMeasurement?.pixelsPerInch ?? null
                  }
                  coreHeightPixelsPerInch={
                    referenceMeasurements.height?.pixelsPerInch
                  }
                  onArtworkEstimates={setArtworkEstimates}
                  dimensionsStorageKey={`signflow:mockup-dimensions:${projectId}:${selectedSign.id}:${selectedPhoto.id}`}
                  onRemoveArtwork={(id) => {
                    if (id.startsWith("text-line:"))
                      removeCurrentTextLine?.(id.slice("text-line:".length));
                    else removeCurrentPhotoArtwork?.(id);
                  }}
                  generatedAfterUrl={canvasGeneratedImageUrl}
                  onSelectCleaned={selectCleaned}
                  showingCleaned={showingCleaned}
                  hasMockup={Boolean(previewAfterImageUrl)}
                  switchDisabled={changingWorkspace}
                  editGeneratedPlacement={placementEditing}
                  initialGeneratedPlacement={initialGeneratedPlacement}
                  onGeneratedImageError={refreshFailedMockupPreview}
                  onGeneratedImageLoad={() => {
                    if (!temporaryPreview || !generationPhotoKey) return;
                    setGeneration((current) =>
                      current?.photoKey === generationPhotoKey &&
                      current.temporaryPreview?.candidateId ===
                        temporaryPreview.candidateId &&
                      !current.temporaryPreviewVisible
                        ? { ...current, temporaryPreviewVisible: true }
                        : current,
                    );
                  }}
                  onPhotoClick={openPhotoZoom}
                  width={selectedPhoto.widthPixels ?? photoWidth}
                  height={selectedPhoto.heightPixels ?? photoHeight}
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
                  title="Click to zoom"
                  onClick={openPhotoZoom}
                >
                  Click to zoom
                </button>
              </div>
            </div>
            <div ref={cardFooterRef} className={styles.cardFooter}>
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
                  ref={unitSelectorRef}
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
            {currentGeneration?.starting ||
            currentGeneration?.pendingJobId ||
            automaticRefinementPending ? (
              <MockupGenerationProgress
                hasPreview={
                  temporaryPreviewVisible ||
                  Boolean(
                    refinementSource?.dayUrl || refinementSource?.nightUrl,
                  )
                }
                canCancel={Boolean(cancellationAvailable)}
                stopping={Boolean(currentGeneration?.cancellation)}
                onCancel={() => {
                  void cancelRemainingGeneration();
                }}
              />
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
                photoVersionId: photo.id,
                cleanupSessionId: photo.cleanupSessionId,
                cleanupSessionStatus: photo.cleanupSessionStatus,
                activeCleanupVersionId: photo.activeCleanupVersionId,
                cleanups: sign.cleanups,
              });
              const warmSavedCleanup = async () => {
                const savedGeneration = sign.generatedMockups?.find(
                  (generation) => generation.photoVersionId === photo.id,
                );
                const warmSavedMockup = prewarmSavedMockupPreview(
                  sign.id,
                  photo.id,
                  savedCleanup?.id ?? null,
                  savedGeneration,
                );
                const warmUrls = [
                  projectAssetVariantUrl(photo.assetUrl, "display"),
                  ...(savedCleanup?.assetUrl
                    ? [projectAssetVariantUrl(savedCleanup.assetUrl, "display")]
                    : []),
                ];
                await Promise.allSettled([
                  ...warmUrls.map((assetUrl) => warmCleanupImage(assetUrl)),
                  ...(warmSavedMockup ? [warmSavedMockup] : []),
                ]);
              };
              const thumbnailPrimary =
                photo.thumbnailUrl ??
                projectAssetThumbnailUrl(
                  photo.assetUrl,
                  photo.fallbackAssetUrl,
                );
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
                    {/* Storage already resizes these; Next Image reassigns src on error-handler renders. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={
                        thumbnailFallbacks[thumbnailPrimary] ?? thumbnailPrimary
                      }
                      alt=""
                      width={128}
                      height={96}
                      style={{
                        position: "absolute",
                        inset: 0,
                        width: "100%",
                        height: "100%",
                      }}
                      decoding="async"
                      loading="eager"
                      fetchPriority="auto"
                      onError={(event) => {
                        const fallback = projectAssetVariantUrl(
                          photo.fallbackAssetUrl ?? photo.assetUrl,
                          "thumbnail",
                        );
                        const image = event.currentTarget;
                        if (
                          image.src ===
                          new URL(fallback, image.ownerDocument.baseURI).href
                        )
                          return;
                        setThumbnailFallbacks((current) =>
                          current[thumbnailPrimary] === fallback
                            ? current
                            : { ...current, [thumbnailPrimary]: fallback },
                        );
                      }}
                    />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        {status === "READY" && photoChoices.length > 0 ? (
          <MockupPhotoActionBar
            proposalExists={proposalContext?.proposalExists ?? false}
            proposalExpanded={proposalOpen}
            newMockupBusy={newMockupBusy}
            onNewMockup={() => void startNewMockup()}
            onRefine={canRefine ? () => refineMockup() : undefined}
            onOpenProposal={() => {
              window.location.assign(
                projectProposalHref(projectId, {
                  signId: selectedSign?.id,
                  photoId: selectedPhoto?.id,
                }),
              );
            }}
            onToggleProposal={() => {
              editorScrollTarget.current = "mockup-proposal-details";
              setProposalOpen((open) => !open);
            }}
          />
        ) : null}
        {closeDealError ? (
          <p className={styles.closeDealError} role="alert">
            {closeDealError}
          </p>
        ) : null}
        {status === "READY" && selectedSign && selectedPhoto ? (
          <div id="mockup-composition" className={styles.compositionCards}>
            {textPreview?.key === currentTextKey && textPreview.error ? (
              <p role="alert">{textPreview.error}</p>
            ) : null}
            <CabinetCanvas.Provider value={registerCabinet}>
            <CabinetSnapshots.Provider value={cabinetSnapshots}>
            <MockupCompositionPanel
              key={`composition:${selectedSign.id}:${selectedPhoto.id}`}
              projectId={projectId}
              signId={selectedSign.id}
              photoVersionId={selectedPhoto.id}
              signName={selectedSign.name}
              artworks={visiblePhotoArtworks}
              busy={Boolean(
                artworkUploadBusy ||
                  artworkWorkspaceReadBusy ||
                  currentGeneration?.starting ||
                  currentGeneration?.pendingJobId,
              )}
              uploading={artworkUploadBusy}
              uploadError={artworkUploadError}
              workspaceRefreshPending={Boolean(
                artworkWorkspaceReadRetries[
                  artworkWorkspaceRetryKey(selectedSign.id, selectedPhoto.id)
                ],
              )}
              onRetryWorkspaceRefresh={() => void retryArtworkWorkspaceRead()}
              onUpload={(file, mode, photoVersionId, replacement) =>
                uploadArtwork(file, mode, photoVersionId, replacement)
              }
              onActiveArtworksChange={registerActivePhotoArtworks}
              onTextLinesChange={registerTextLines}
              onArtworkPreferencesChange={registerArtworkPreferences}
              onGenerateArtwork={canGenerateMockups
                ? (id) => void generateMockup({ kind: "artwork", id })
                : undefined}
              onGenerateLine={canGenerateMockups
                ? (id) => void generateMockup({ kind: "text", id })
                : undefined}
              onRemoveTextLineActionChange={registerRemoveTextLine}
              onRemoveArtworkActionChange={registerRemoveCurrentPhotoArtwork}
              onPreferencesChange={registerCompositionPreferences}
              savedTextSnapshot={
                previewGeneration
                  ? {
                      generationId: previewGeneration.id,
                      placements:
                        previewGeneration.cardTextLines ??
                        previewGeneration.spec?.composition?.textLines,
                      lines: (
                        previewGeneration.cardTextLines ??
                        previewGeneration.spec?.composition?.textLines ??
                        []
                      )
                        .map(parseTextLine)
                        .filter((line): line is TextLine => line !== null),
                    }
                  : undefined
              }
              savedComposition={savedComposition}
              savedArtworkVersionIds={
                (previewGeneration as SavedElementReadback | null)
                  ?.renderedArtworkVersionIds
              }
              forceArtworkSelectionGenerationId={
                forceArtworkSelectionGenerationId
              }
              expanded={compositionExpanded}
              onExpandedChange={setCompositionExpanded}
              inspectCurrentGeneration={async () => {
                if (!selectedSign || selectedPhoto?.id !== currentPhotoId) {
                  throw new Error("MOCKUP_PHOTO_CHANGED");
                }
                return inspectPhotoMockupForArtworkReplacement(
                  (currentJobId) =>
                    readSavedMockupGeneration(
                      selectedSign.id,
                      currentPhotoId,
                      cleanPlateId,
                      currentJobId,
                    ),
                  selectedMockupSummary?.currentJobId &&
                    previewGeneration &&
                    selectedMockupSummary.currentJobId !== previewGeneration.id
                    ? undefined
                    : selectedMockupSummary?.currentJobId,
                );
              }}
            />
            </CabinetSnapshots.Provider>
            </CabinetCanvas.Provider>
            <MockupNightViewCard
              key={`night-view:${selectedSign.id}:${selectedPhoto.id}`}
              projectId={projectId}
              compositionScope={{
                signId: selectedSign.id,
                photoVersionId: selectedPhoto.id,
              }}
              savedComposition={savedComposition}
              forceSavedCompositionGenerationId={
                forceArtworkSelectionGenerationId
              }
              onNightViewChange={(enabled) => {
                nightViewByPhoto.current.set(
                  mockupPhotoKey(projectId, selectedSign.id, selectedPhoto.id),
                  enabled,
                );
              }}
            />
            <MockupGenerateActions
              onGenerate={canGenerateMockups ? () => void generateMockup() : undefined}
              hasSavedMockup={Boolean(savedAfterImageUrl) && !showingCleaned}
              busy={Boolean(
                currentGeneration?.starting ||
                  currentGeneration?.pendingJobId ||
                  lifecycleBusy,
              )}
              error={currentGeneration?.error ?? null}
              acceptBusy={lifecycleBusy}
              onAcceptReview={() => void acceptReviewedMockup()}
              canRestoreArchived={Boolean(
                archivedGeneration &&
                  !currentGeneration?.starting &&
                  !currentGeneration?.pendingJobId &&
                  selectedMockupSummary?.latestStatus !== "QUEUED" &&
                  selectedMockupSummary?.latestStatus !== "RUNNING",
              )}
              restoreBusy={lifecycleBusy}
              onRestore={() => void restoreArchivedMockup()}
            />
          </div>
        ) : null}
        {proposalOpen &&
        status === "READY" &&
        selectedSign &&
        selectedPhoto &&
        proposalDetails ? (
          <div id="mockup-proposal-details">
            <ProposalDetails
              key={`${projectId}:${selectedSign.id}:${selectedPhoto.id}:${displayArtwork?.generation?.id ?? "pending"}`}
              fabricationDraftKey={
                workspace?.organizationId
                  ? `signflow:proposal-fabrication:${workspace.organizationId}:${projectId}:${selectedSign.id}:${selectedPhoto.id}:${displayArtwork?.generation?.id ?? "uncreated"}`
                  : undefined
              }
              {...withArtworkPreviews(
                displayProposalDetails ?? proposalDetails,
                draftArtworks,
                artworkEstimates,
                Boolean(visibleGenerationInputs),
                projectId,
              )}
              onCalculate={
                !persistedBudgetDetails
                  ? undefined
                  : async () => {
                      const result = await calculateSavedProposalBudget(
                        persistedBudgetDetails,
                      );
                      await savePersistedBudget(
                        persistedBudgetDetails,
                        result,
                        fetch,
                      );
                      publishProjectArtifactChange(projectId);
                      return result;
                    }
              }
              budgetRevision={metadataRefresh}
              onLoadBudget={
                persistedBudgetDetails
                  ? (signal) =>
                      loadPersistedBudget(
                        persistedBudgetDetails,
                        async (url, init) => {
                          const response = await readPreview(url, { ...init, signal });
                          if (!response.ok) throw new Error("BUDGET_READ_FAILED");
                          return response;
                        },
                        "PREVIEW",
                      )
                  : undefined
              }
              localCodes={
                <LocalSignCodesCard
                  projectId={projectId}
                  signId={selectedSign.id}
                  signType={localSignCodeTypeForMockup(
                    savedComposition,
                    proposalDetails,
                    localCodeTypeByPhoto[
                      mockupPhotoKey(
                        projectId,
                        selectedSign.id,
                        selectedPhoto.id,
                      )
                    ],
                  )}
                  refreshToken={metadataRefresh}
                  onRefresh={() => {
                    setProposalContext(null);
                    setMetadataRefresh((value) => value + 1);
                  }}
                />
              }
            />
          </div>
        ) : null}
        {refinementNoticeId &&
        displayCandidate?.id === refinementNoticeId &&
        canRefine &&
        !currentGeneration?.error ? (
          <div className={styles.refinementNotice} role="status">
            The best available images are kept. Some checks still need attention;
            you can continue with Refine.
          </div>
        ) : null}
        {selectedPhoto && photoZoomOpen ? (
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
                    src={renderedZoomAfterImageUrl ?? zoomAfterImageUrl}
                    alt={`After image, ${previewMode.toLowerCase()} view`}
                    fill
                    unoptimized
                    sizes="92vw"
                    priority
                    fetchPriority="high"
                    decoding="async"
                    onError={() => {
                      if (
                        !zoomAfterImageUrl ||
                        !zoomAfterFallbackUrl ||
                        !isSignedStorageAssetUrl(zoomAfterImageUrl)
                      )
                        return;
                      setZoomAfterFallback((current) =>
                        current?.primaryUrl === zoomAfterImageUrl
                          ? current
                          : {
                              primaryUrl: zoomAfterImageUrl,
                              fallbackUrl: zoomAfterFallbackUrl,
                            },
                      );
                    }}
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
                    {artwork.cabinet ? (
                      <CabinetDrawing {...artwork.cabinet} artworkUrl={artwork.assetUrl} onPhoto />
                    ) : <Image
                      src={artwork.assetUrl}
                      style={artwork.scaleY ? {
                        height: `${100 / artwork.scaleY}%`,
                        transformOrigin: "top",
                        transform: `scaleY(${artwork.scaleY})`,
                      } : undefined}
                      alt=""
                      fill
                      unoptimized
                      sizes="70vw"
                    />}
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
                      src={renderedZoomBeforeImageUrl ?? zoomBeforeImageUrl}
                      alt="Original photo before cleanup"
                      fill
                      unoptimized
                      sizes="92vw"
                      priority
                      fetchPriority={photoZoomPosition > 0 ? "high" : "low"}
                      decoding="async"
                      onError={() => {
                        if (
                          !zoomBeforeImageUrl ||
                          !zoomBeforeFallbackUrl ||
                          !isSignedStorageAssetUrl(zoomBeforeImageUrl)
                        )
                          return;
                        setZoomBeforeFallback((current) =>
                          current?.primaryUrl === zoomBeforeImageUrl
                            ? current
                            : {
                                primaryUrl: zoomBeforeImageUrl,
                                fallbackUrl: zoomBeforeFallbackUrl,
                              },
                        );
                      }}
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
      </SignEditing>
    </ApplicationShell>
  );
}
