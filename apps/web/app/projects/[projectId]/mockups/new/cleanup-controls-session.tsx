"use client";
import Image from "next/image";
import {
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import type {
  CleanupWorkspace,
  CleanupOperation,
  CleanupCommandResult,
} from "../../../../../src/lib/projects/cleanup-session-contract";
import type { ArtworkEstimates, MockupDisplayUnit } from "./mockup-dimensions";
import {
  originalProjectAssetUrl,
  projectAssetVariantUrl,
} from "../../../../../src/lib/projects/project-asset-url";
import {
  CleanupComparison,
  CleanupToolbar,
  CleanupProgressOverlay,
  CleanupStatusPanel,
  isSignedStorageAssetUrl,
  type CleanupAfterArtwork,
  type CleanupArtworkPlacement,
} from "./cleanup-controls";
import { AutomaticCleanupOptions } from "./cleanup-automatic-options";
import { readyAutomaticCleanupVersion } from "./cleanup-automatic-flow";
import { acceptCleanupCommandReceipt } from "./cleanup-command-flow";
import {
  cleanupPresentation,
  cleanupSessionView,
  cleanupControlAvailability,
  cleanupStatusPanelVisible,
  cleanupStatusIsError,
  cleanupToolbarRestoreControls,
  cleanupJobFailureFeedback,
  cleanupPhotoCanvasKey,
  cleanupStatusFallback,
} from "./cleanup-ui-model";
import styles from "./cleanup-controls.module.css";
import {
  CLEANUP_OVERLAY_MAX_MS,
  cleanupProgressMessage,
  cleanupProcessingOverlayVisible,
  cleanupStatusMessage,
  sanitizeCleanupFailureFeedback,
  startCleanupStatusPolling,
} from "./cleanup-status-polling";
import {
  cleanupPreviewAction,
  createCleanupPreviewDeadline,
  createCleanupPreviewFormData,
} from "../../../../../src/lib/projects/cleanup-preview-client";
import {
  cleanupPreviewUiReducer,
  INITIAL_CLEANUP_PREVIEW_UI_STATE,
} from "../../../../../src/lib/projects/cleanup-preview-ui-state";
export type CleanupSessionAdapter = {
  load: (
    projectId: string,
    signId: string,
    photoVersionId: string,
    options?: { signal?: AbortSignal },
  ) => Promise<CleanupWorkspace>;
  submit: (
    projectId: string,
    signId: string,
    operation: CleanupOperation,
    payload: Readonly<Record<string, unknown>>,
    idempotencyKey?: string,
  ) => Promise<CleanupCommandResult>;
};

// Keep failures observable when a user switches away while a job is running.
// Module lifetime intentionally ends on a full page reload, so old history is
// not re-announced on every visit.
const watchedCleanupJobsByPhoto = new Map<string, Set<string>>();

function watchedCleanupJobs(
  projectId: string,
  signId: string,
  photoVersionId: string,
): Set<string> {
  const key = cleanupPhotoCanvasKey(projectId, signId, photoVersionId);
  let jobs = watchedCleanupJobsByPhoto.get(key);
  if (!jobs) {
    jobs = new Set<string>();
    watchedCleanupJobsByPhoto.set(key, jobs);
  }
  return jobs;
}

export type CleanupPhotoCanvasProps = {
  projectId: string;
  signId: string;
  photoVersionId: string;
  assetUrl: string;
  assetFallbackUrl?: string | null;
  initialCleanupKnown?: boolean;
  initialCleanupAssetUrl?: string | null;
  initialCleanupVersionId?: string | null;
  initialCleanupFallbackAssetUrl?: string | null;
  initialCleanupCanStart?: boolean;
  afterArtworks?: readonly CleanupAfterArtwork[];
  generatedOverlayArtworkIds?: readonly string[];
  dimensionArtwork?: CleanupAfterArtwork | null;
  displayUnit?: MockupDisplayUnit;
  corePixelsPerInch?: number | null;
  coreHeightPixelsPerInch?: number;
  onArtworkEstimates?: (estimates: ArtworkEstimates | null) => void;
  dimensionsStorageKey?: string;
  onRemoveArtwork?: (artworkId: string) => void;
  generatedAfterUrl?: string | null;
  onSelectCleaned?: (show: boolean) => void;
  showingCleaned?: boolean;
  hasMockup?: boolean;
  switchDisabled?: boolean;
  editGeneratedPlacement?: boolean;
  initialGeneratedPlacement?: CleanupArtworkPlacement | null;
  onGeneratedImageError?: () => void;
  onGeneratedImageLoad?: () => void;
  toolbarOutside?: boolean;
  width: number | null;
  height: number | null;
  signName: string;
  adapter: CleanupSessionAdapter;
  onImageLoad: (width: number, height: number) => void;
  onCommitted: () => void;
  onPhotoClick?: () => void;
  statusTarget: HTMLElement | null;
  controlsTarget?: HTMLElement | null;
  comparisonLabelsTarget?: HTMLElement | null;
};

export function activeCleanupProxyFallbackUrl(
  input: Readonly<{
    candidateUrl: string | null;
    generatedAfterUrl: string | null;
    activeCleanupAssetUrl: string | null;
    activeCleanupFallbackUrl: string | null;
  }>,
): string | null {
  if (
    !input.candidateUrl ||
    input.generatedAfterUrl ||
    input.candidateUrl !== input.activeCleanupAssetUrl
  )
    return null;
  return input.activeCleanupFallbackUrl;
}

function ControlsTarget({
  target,
  children,
}: Readonly<{ target: HTMLElement | null; children: ReactNode }>) {
  return target ? createPortal(children, target) : children;
}

export function CleanupPhotoCanvas({
  projectId,
  signId,
  photoVersionId,
  assetUrl,
  assetFallbackUrl = null,
  initialCleanupKnown = false,
  initialCleanupAssetUrl = null,
  initialCleanupVersionId,
  initialCleanupFallbackAssetUrl = null,
  initialCleanupCanStart = false,
  afterArtworks = [],
  generatedOverlayArtworkIds = [],
  dimensionArtwork = null,
  displayUnit = "IN",
  corePixelsPerInch = null,
  coreHeightPixelsPerInch,
  onArtworkEstimates,
  dimensionsStorageKey,
  onRemoveArtwork,
  generatedAfterUrl = null,
  onSelectCleaned,
  showingCleaned = false,
  hasMockup = false,
  switchDisabled = false,
  editGeneratedPlacement = false,
  initialGeneratedPlacement = null,
  onGeneratedImageError,
  onGeneratedImageLoad,
  toolbarOutside = false,
  width,
  height,
  signName,
  adapter,
  onImageLoad,
  onCommitted,
  onPhotoClick,
  statusTarget,
  controlsTarget = null,
  comparisonLabelsTarget = null,
}: CleanupPhotoCanvasProps) {
  const [workspace, setWorkspace] = useState<CleanupWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittingOperation, setSubmittingOperation] =
    useState<CleanupOperation | null>(null);
  const [optimisticRestore, setOptimisticRestore] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [readFeedback, setReadFeedback] = useState<string | null>(null);
  const [statusDismissed, setStatusDismissed] = useState(false);
  const [statusHiddenAfterApply, setStatusHiddenAfterApply] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [goal, setGoal] = useState<
    "REMOVE_RESIDUAL" | "REPAIR_TEXTURE" | "REPAIR_SEAM"
  >("REMOVE_RESIDUAL");
  const [previewState, dispatchPreview] = useReducer(
    cleanupPreviewUiReducer,
    INITIAL_CLEANUP_PREVIEW_UI_STATE,
  );
  const localPreview = previewState.candidate;
  const localPreviewApplied = previewState.applied;
  const localContinuationId = previewState.continuationId;
  const [position, setPosition] = useState(0);
  const [loadedCandidateUrl, setLoadedCandidateUrl] = useState<string | null>(
    null,
  );
  const [failedCandidateUrl, setFailedCandidateUrl] = useState<string | null>(
    null,
  );
  const [animateReveal, setAnimateReveal] = useState(false);
  const [busySince, setBusySince] = useState<number | null>(null);
  const [clock, setClock] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const alive = useRef(false);
  const previewAbort = useRef<AbortController | null>(null);
  const sequence = useRef(0);
  const revision = useRef(0);
  const pendingJobIdRef = useRef<string | null>(null);
  const watchedJobIds = useRef(
    watchedCleanupJobs(projectId, signId, photoVersionId),
  );
  const writePending = useRef(false);
  const restoreWhenReady = useRef(false);
  const autoApplyAttempted = useRef<string | null>(null);
  const candidateSeen = useRef<string | null>(null);
  const lastIntent = useRef<{ canonical: string; key: string } | null>(null);
  const pendingRevealVersionId = useRef<string | null>(null);
  const publishedActiveCleanupId = useRef(initialCleanupVersionId);
  const onCommittedRef = useRef(onCommitted);
  onCommittedRef.current = onCommitted;
  const revealFrame = useRef<number | null>(null);
  const revealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const view = cleanupSessionView(workspace, assetUrl);
  const {
    generationAvailable,
    detectionAvailable,
    refinementAvailable,
    localPreviewMode,
    writesApproved,
  } = cleanupControlAvailability(workspace);
  const localCandidate =
    localPreviewMode && localPreview && !localPreviewApplied
      ? {
          id: "gemini-local-preview",
          assetUrl: localPreview.assetUrl,
          width: localPreview.width,
          height: localPreview.height,
          continuationId: localPreview.continuationId,
          qaPassed: localPreview.qaPassed,
          reviewed: localPreview.reviewed,
        }
      : null;
  const availableContinuationId =
    localPreview?.continuationId || localContinuationId;
  const cleanupAction = cleanupPreviewAction(availableContinuationId);
  const hasReusableDetection =
    !localCandidate && Boolean(availableContinuationId);
  const canRefineLocalPreview = cleanupAction === "REFINE";
  const previewVersion = view.candidate ?? view.unappliedReference;
  const candidateForComparison = localCandidate
    ? localCandidate
    : previewVersion
      ? {
          id: previewVersion.id,
          assetUrl: previewVersion.assetUrl,
          width: previewVersion.widthPixels,
          height: previewVersion.heightPixels,
          qaPassed: true,
        }
      : null;
  const resolvedActiveAssetUrl =
    localPreviewMode && localPreviewApplied && localPreview
      ? localPreview.assetUrl
      : workspace
        ? view.activeAssetUrl
        : (initialCleanupAssetUrl ?? assetUrl);
  const activeAssetUrl = optimisticRestore
    ? view.baselineAssetUrl
    : resolvedActiveAssetUrl;
  const presentation = cleanupPresentation({
    width,
    height,
    activeAssetUrl,
    baselineAssetUrl: view.baselineAssetUrl,
    candidate: candidateForComparison,
  });
  const [baseVariantFailed, setBaseVariantFailed] = useState(false);
  const [baseProxyFallbackUsed, setBaseProxyFallbackUsed] = useState(false);
  const displayBaseFallbackUrl =
    presentation.baseUrl === assetUrl &&
    isSignedStorageAssetUrl(presentation.baseUrl)
      ? assetFallbackUrl
      : null;
  const displayBaseUrl =
    baseProxyFallbackUsed && displayBaseFallbackUrl
      ? displayBaseFallbackUrl
      : baseVariantFailed
        ? originalProjectAssetUrl(presentation.baseUrl)
        : projectAssetVariantUrl(presentation.baseUrl, "display");
  const restoreControls = cleanupToolbarRestoreControls({
    localPreviewMode,
    localPreviewExists: Boolean(localPreview),
    localPreviewApplied,
    presentationCanRestore: presentation.canRestore,
    hasPersistedCandidate: Boolean(previewVersion),
  });
  const busy = submitting || Boolean(view.pendingJobId);
  const busyElapsedMs =
    busy && busySince !== null ? Math.max(0, clock - busySince) : 0;
  const showProgressOverlay = cleanupProcessingOverlayVisible(
    busy,
    busyElapsedMs,
  );
  const progressMessage = cleanupProgressMessage(
    busyElapsedMs,
    submittingOperation === "RESTORE" ? "RESTORE" : "CLEANUP",
  );
  const dimensionFeedback =
    previewVersion && width && height && !presentation.dimensionsMatch
      ? "The candidate dimensions differ from this photo. Discard the candidate and try again."
      : null;
  const canStartBeforeSessionRead =
    workspace === null && initialCleanupCanStart;
  const canRestoreBeforeSessionRead =
    workspace === null &&
    initialCleanupKnown &&
    Boolean(initialCleanupAssetUrl);
  const available =
    localPreviewMode ||
    (view.correctionVersion
      ? refinementAvailable
      : generationAvailable || canStartBeforeSessionRead);
  const approvedToWrite =
    writesApproved ||
    localPreviewMode ||
    canStartBeforeSessionRead ||
    canRestoreBeforeSessionRead;
  const sessionStatusMessage = cleanupStatusMessage({
    loading,
    busy,
    elapsedMs: busyElapsedMs,
    feedback,
    readFeedback,
    fallback: cleanupStatusFallback({
      dimensionFeedback,
    }),
  });
  const statusIsError = cleanupStatusIsError(sessionStatusMessage);
  const showSessionStatus = cleanupStatusPanelVisible({
    busy,
    dismissed: statusDismissed,
    applied:
      statusHiddenAfterApply ||
      (presentation.canRestore &&
        !candidateForComparison &&
        !feedback &&
        !readFeedback),
    error: statusIsError,
  });
  const statusTone = statusIsError ? "error" : "info";
  const imageDecisionKnown = workspace !== null || initialCleanupKnown;
  const presentedCandidateUrl =
    (!optimisticRestore ? generatedAfterUrl : null) ??
    presentation.candidateUrl ??
    (activeAssetUrl !== presentation.baseUrl ? activeAssetUrl : null) ??
    (afterArtworks.length > 0 ? presentation.baseUrl : null);
  const candidateUrl =
    presentedCandidateUrl === failedCandidateUrl ? null : presentedCandidateUrl;
  const imageReady =
    imageDecisionKnown &&
    (!candidateUrl || loadedCandidateUrl === candidateUrl);

  useEffect(() => {
    if (!busy) {
      setBusySince(null);
      setClock(0);
      return;
    }
    const now = Date.now();
    setBusySince((previous) => previous ?? now);
    setClock(now);
    const interval = setInterval(() => setClock(Date.now()), 1_000);
    return () => clearInterval(interval);
  }, [busy]);

  useEffect(() => {
    setStatusDismissed(false);
  }, [busy, feedback, readFeedback, refresh, workspace?.session?.revision]);

  useEffect(() => {
    dispatchPreview({ type: "RESET" });
    pendingRevealVersionId.current = null;
    setAnimateReveal(false);
    setStatusHiddenAfterApply(false);
    autoApplyAttempted.current = null;
    restoreWhenReady.current = false;
    setOptimisticRestore(false);
  }, [projectId, signId, photoVersionId]);

  useEffect(() => {
    const expectedVersionId = pendingRevealVersionId.current;
    if (
      !expectedVersionId ||
      busy ||
      workspace?.session?.activeCleanupVersionId !== expectedVersionId
    )
      return;

    pendingRevealVersionId.current = null;
    setPosition(100);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPosition(0);
      return;
    }

    const secondFrame = () => {
      setAnimateReveal(true);
      setPosition(0);
      revealTimer.current = setTimeout(() => {
        setAnimateReveal(false);
        revealTimer.current = null;
      }, 1200);
    };
    const firstFrame = window.requestAnimationFrame(() => {
      revealFrame.current = window.requestAnimationFrame(secondFrame);
    });
    revealFrame.current = firstFrame;

    return () => {
      if (revealFrame.current !== null) {
        window.cancelAnimationFrame(revealFrame.current);
        revealFrame.current = null;
      }
      if (revealTimer.current !== null) {
        clearTimeout(revealTimer.current);
        revealTimer.current = null;
      }
    };
  }, [busy, workspace?.session?.activeCleanupVersionId]);

  useEffect(
    () => () => {
      if (revealFrame.current !== null)
        window.cancelAnimationFrame(revealFrame.current);
      if (revealTimer.current !== null) clearTimeout(revealTimer.current);
    },
    [],
  );

  const acceptRead = useCallback(
    (next: CleanupWorkspace) => {
      if ((next.session?.revision ?? 0) < revision.current) return false;
      revision.current = next.session?.revision ?? 0;
      setWorkspace(next);
      setLoading(false);
      const nextView = cleanupSessionView(next, assetUrl);
      pendingJobIdRef.current = nextView.pendingJobId;
      if (nextView.pendingJobId || next.session?.activeCleanupVersionId)
        setFeedback(null);
      if (!next.session?.activeCleanupVersionId) {
        const restoreWasWaiting = restoreWhenReady.current;
        restoreWhenReady.current = false;
        setOptimisticRestore(false);
        if (restoreWasWaiting) {
          setSubmitting(false);
          setSubmittingOperation(null);
        }
      }
      const nextCandidate = nextView.candidate;
      if (nextCandidate && candidateSeen.current !== nextCandidate.id) {
        candidateSeen.current = nextCandidate.id;
        setPosition(50);
        setFeedback("Cleanup result ready. Applying it automatically…");
      }
      const savedJob = next.jobs.find(
        (job) =>
          watchedJobIds.current.has(job.id) &&
          (job.operation === "GENERATE" || job.operation === "REFINE") &&
          job.status === "SUCCEEDED" &&
          job.cleanupVersionId === next.session?.activeCleanupVersionId,
      );
      if (savedJob?.cleanupVersionId) {
        watchedJobIds.current.delete(savedJob.id);
        pendingRevealVersionId.current = savedJob.cleanupVersionId;
        setPosition(100);
        setAnimateReveal(false);
        setStatusHiddenAfterApply(true);
        setFeedback(null);
      }
      for (const job of next.jobs) {
        if (
          job.sessionRevision === next.session?.revision &&
          ["QUEUED", "RUNNING"].includes(job.status)
        ) {
          watchedJobIds.current.add(job.id);
        }
      }
      const failed = cleanupJobFailureFeedback(next, watchedJobIds.current);
      if (failed) {
        watchedJobIds.current.delete(failed.jobId);
        setFeedback(failed.message);
      }
      const persistedActiveAssetUrl = next.session?.activeCleanupVersionId
        ? nextView.activeAssetUrl
        : null;
      const persistedActiveCleanupId =
        next.session?.activeCleanupVersionId ?? null;
      const previousActiveCleanupId = publishedActiveCleanupId.current;
      publishedActiveCleanupId.current = persistedActiveCleanupId;
      if (
        persistedActiveCleanupId !== previousActiveCleanupId &&
        (previousActiveCleanupId !== undefined ||
          persistedActiveAssetUrl !== initialCleanupAssetUrl)
      ) {
        onCommittedRef.current();
      }
      return true;
    },
    [assetUrl, initialCleanupAssetUrl],
  );

  const runLocalPreview = useCallback(
    async (action: "DETECT" | "REFINE" = "DETECT") => {
      const refine = action === "REFINE";
      const continuationId =
        localPreview?.continuationId || localContinuationId;
      if (
        !localPreviewMode ||
        !workspace ||
        writePending.current ||
        (refine && !continuationId)
      )
        return;
      const controller = new AbortController();
      previewAbort.current?.abort();
      previewAbort.current = controller;
      writePending.current = true;
      setStatusHiddenAfterApply(false);
      setSubmittingOperation(null);
      setSubmitting(true);
      setFeedback("Loading the current Survey photo…");
      setReadFeedback(null);
      setMenuOpen(false);
      try {
        const sourceDeadline = createCleanupPreviewDeadline(
          controller.signal,
          90_000,
        );
        let sourceBlob: Blob;
        try {
          const sourceUrl = new URL(assetUrl, window.location.href);
          if (sourceUrl.origin !== window.location.origin)
            throw new Error("CLEANUP_SOURCE_READ_FAILED");
          sourceUrl.searchParams.set("download", "1");
          const source = await fetch(sourceUrl, {
            cache: "no-store",
            credentials: "same-origin",
            signal: sourceDeadline.signal,
          });
          if (!source.ok) throw new Error("CLEANUP_SOURCE_READ_FAILED");
          sourceBlob = await source.blob();
        } catch (error) {
          if (sourceDeadline.timedOut())
            throw new Error("CLEANUP_SOURCE_READ_TIMEOUT");
          throw error;
        }
        if (!sourceBlob.type.startsWith("image/"))
          throw new Error("CLEANUP_IMAGE_INVALID");
        const form = createCleanupPreviewFormData({
          signId,
          photoVersionId,
          image: sourceBlob,
          continuationId: refine ? continuationId : null,
          goal,
        });
        setFeedback(
          refine
            ? "Repairing the detected sign area with the same mask…"
            : "Checking photo access and waiting for Gemini…",
        );
        const previewDeadline = createCleanupPreviewDeadline(
          controller.signal,
          280_000,
        );
        let response: Response;
        let body: {
          code?: string;
          reason?: string;
          preview?: {
            imageBase64?: string;
            width?: number;
            height?: number;
            detection?: {
              label?: string;
              confidence?: number;
            };
            qa?: {
              maskMarginPx?: number;
              withinLimits?: boolean;
              fillAttempts?: number;
            };
            continuationId?: string;
          };
        };
        try {
          response = await fetch(
            `/api/projects/${encodeURIComponent(projectId)}/mockup/cleanup-preview`,
            {
              method: "POST",
              headers: { "idempotency-key": `preview-${crypto.randomUUID()}` },
              body: form,
              cache: "no-store",
              signal: previewDeadline.signal,
            },
          );
          body = (await response.json().catch(() => ({}))) as typeof body;
        } catch (error) {
          if (previewDeadline.timedOut())
            throw new Error("CLEANUP_PREVIEW_TIMEOUT");
          throw error;
        }
        if (
          !response.ok &&
          refine &&
          [
            "CLEANUP_PREVIEW_CONTINUATION_EXPIRED",
            "CLEANUP_SOURCE_STALE",
          ].includes(body.code ?? "")
        ) {
          dispatchPreview({ type: "CONTINUATION_INVALID" });
          throw new Error(
            body.code === "CLEANUP_SOURCE_STALE"
              ? "The Survey photo changed. Run a new Gemini preview."
              : "The previous sign detection expired. Run a new Gemini preview.",
          );
        }
        const result = body.preview;
        if (
          !response.ok ||
          !result ||
          typeof result.imageBase64 !== "string" ||
          result.imageBase64.length > 16 * 1024 * 1024 ||
          typeof result.width !== "number" ||
          typeof result.height !== "number" ||
          !Number.isSafeInteger(result.width) ||
          !Number.isSafeInteger(result.height) ||
          typeof result.detection?.label !== "string" ||
          typeof result.detection.confidence !== "number" ||
          typeof result.continuationId !== "string"
        ) {
          throw new Error(
            body.reason
              ? `${body.code ?? "CLEANUP_PREVIEW_FAILED"} (${body.reason})`
              : (body.code ?? "CLEANUP_PREVIEW_FAILED"),
          );
        }
        if (
          (width && result.width !== width) ||
          (height && result.height !== height)
        ) {
          throw new Error("CLEANUP_IMAGE_DIMENSIONS_INVALID");
        }
        dispatchPreview({
          type: "PREVIEW_READY",
          candidate: {
            assetUrl: `data:image/png;base64,${result.imageBase64}`,
            width: result.width,
            height: result.height,
            label: result.detection.label,
            confidence: result.detection.confidence,
            maskMarginPx: result.qa?.maskMarginPx ?? 0,
            continuationId: result.continuationId,
            qaPassed: result.qa?.withinLimits === true,
            reviewed: false,
          },
        });
        setFeedback(
          refine
            ? `Repaired the detected ${result.detection.label} area using the same mask.${result.qa?.withinLimits === true ? " Fill quality checks passed." : " The seam or texture score needs visual review."} Preview only; it is not saved to Cleanup history.`
            : `${result.detection.label} detected at ${Math.round(result.detection.confidence * 100)}% confidence.${result.qa?.withinLimits === true ? " Fill quality checks passed." : " The seam or texture score needs visual review."} Preview only; it is not saved to Cleanup history.`,
        );
        setPosition(50);
      } catch (error) {
        if ((error as Error).name !== "AbortError")
          setFeedback(
            error instanceof Error ? error.message : "CLEANUP_PREVIEW_FAILED",
          );
      } finally {
        writePending.current = false;
        if (alive.current) {
          setSubmitting(false);
          setSubmittingOperation(null);
        }
      }
    },
    [
      assetUrl,
      goal,
      height,
      localPreview,
      localPreviewMode,
      localContinuationId,
      photoVersionId,
      projectId,
      signId,
      width,
      workspace,
    ],
  );

  useEffect(() => {
    alive.current = true;
    const controller = new AbortController();
    let request = sequence.current;
    const stopPolling = startCleanupStatusPolling({
      read: (signal) => {
        request = ++sequence.current;
        return adapter.load(projectId, signId, photoVersionId, {
          signal: AbortSignal.any([controller.signal, signal]),
        });
      },
      isCurrent: () =>
        alive.current &&
        !controller.signal.aborted &&
        request === sequence.current,
      initiallyPending: Boolean(pendingJobIdRef.current),
      acceptRead: (next) => {
        const accepted = acceptRead(next);
        if (!accepted) return true;
        return Boolean(cleanupSessionView(next, assetUrl).pendingJobId);
      },
      onReadFeedback: (message) => {
        if (message && restoreWhenReady.current) {
          restoreWhenReady.current = false;
          setOptimisticRestore(false);
          setSubmitting(false);
          setSubmittingOperation(null);
        }
        setLoading(false);
        setStatusHiddenAfterApply(false);
        setReadFeedback(message);
      },
    });
    return () => {
      alive.current = false;
      controller.abort();
      stopPolling();
    };
  }, [
    adapter,
    projectId,
    signId,
    photoVersionId,
    assetUrl,
    refresh,
    acceptRead,
  ]);

  useEffect(
    () => () => {
      previewAbort.current?.abort();
    },
    [projectId, signId, photoVersionId],
  );

  useEffect(() => {
    if (!menuOpen) return;
    const outside = (event: globalThis.PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        root.current
          ?.querySelector<HTMLButtonElement>('[aria-label="Cleanup options"]')
          ?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [menuOpen]);

  const command = useCallback(
    async (operation: CleanupOperation, _options?: { automatic?: boolean }) => {
      if (localPreviewMode && operation === "DETECT") {
        await runLocalPreview();
        return;
      }
      const canBootstrapGenerate =
        operation === "GENERATE" &&
        workspace === null &&
        initialCleanupCanStart;
      if (
        (!workspace && !canBootstrapGenerate) ||
        (!writesApproved && !localPreviewMode && !canBootstrapGenerate) ||
        writePending.current ||
        (operation === "DETECT" && !detectionAvailable) ||
        (operation === "GENERATE" &&
          !generationAvailable &&
          !canBootstrapGenerate) ||
        (operation === "REFINE" && !refinementAvailable)
      )
        return;
      const sourceVersion = view.correctionVersion;
      const jobId = view.decisionJobId;
      if (operation === "APPLY" && !view.candidate) return;
      if (operation === "CANCEL" && !jobId) return;
      const payload = {
        photoVersionId,
        sessionId: workspace?.session?.id ?? null,
        expectedRevision: workspace?.session?.revision ?? 0,
        ...(operation === "APPLY" ||
        operation === "REFINE" ||
        (operation === "DETECT" && sourceVersion)
          ? { cleanupVersionId: sourceVersion?.id }
          : {}),
        ...(operation === "CANCEL" ? { jobId } : {}),
        ...(operation === "GENERATE" || operation === "REFINE"
          ? {
              correctionText: prompt.trim(),
            }
          : {}),
        ...(operation === "DETECT" && sourceVersion
          ? { correctionText: prompt.trim() }
          : {}),
        ...(operation === "REFINE" || (operation === "DETECT" && sourceVersion)
          ? { correctionGoal: goal }
          : {}),
      };
      const canonical = JSON.stringify({
        projectId,
        signId,
        operation,
        payload,
      });
      if (lastIntent.current?.canonical !== canonical)
        lastIntent.current = {
          canonical,
          key: `cleanup-${crypto.randomUUID()}`,
        };
      writePending.current = true;
      setOptimisticRestore(operation === "RESTORE");
      setStatusHiddenAfterApply(false);
      setSubmittingOperation(operation);
      setSubmitting(true);
      setMenuOpen(false);
      setFeedback(null);
      setReadFeedback(null);
      ++sequence.current;
      try {
        const result = await adapter.submit(
          projectId,
          signId,
          operation,
          payload,
          lastIntent.current!.key,
        );
        if (!alive.current) return;
        if (result.jobId) {
          watchedJobIds.current.add(result.jobId);
          if (operation === "GENERATE" || operation === "REFINE")
            pendingJobIdRef.current = result.jobId;
        }
        revision.current = result.revision;
        if (
          (operation === "GENERATE" || operation === "REFINE") &&
          result.jobId
        ) {
          autoApplyAttempted.current = null;
        }
        if (["APPLY", "RESTORE", "CANCEL"].includes(operation)) {
          setMenuOpen(false);
        }
        const persistedVersionConfirmed = acceptCleanupCommandReceipt(
          operation,
          result,
          operation === "APPLY" ? (payload.cleanupVersionId as string) : null,
          onCommitted,
          () => setRefresh((value) => value + 1),
        );
        if (operation === "APPLY") {
          setStatusHiddenAfterApply(persistedVersionConfirmed);
          if (persistedVersionConfirmed && result.activeCleanupVersionId) {
            pendingRevealVersionId.current = result.activeCleanupVersionId;
            setAnimateReveal(false);
            setPosition(100);
          } else {
            setFeedback(
              "Cleanup could not be confirmed as saved. Refresh status to check the result.",
            );
          }
        }
      } catch (reason) {
        if (alive.current) {
          if (operation === "RESTORE") setOptimisticRestore(false);
          setFeedback(
            sanitizeCleanupFailureFeedback(
              reason instanceof Error
                ? reason.message
                : "CLEANUP_COMMAND_FAILED",
            ),
          );
        }
      } finally {
        writePending.current = false;
        if (alive.current) {
          setSubmitting(false);
          setSubmittingOperation(null);
        }
      }
    },
    [
      workspace,
      initialCleanupCanStart,
      writesApproved,
      localPreviewMode,
      runLocalPreview,
      detectionAvailable,
      generationAvailable,
      refinementAvailable,
      view.correctionVersion,
      view.decisionJobId,
      view.candidate,
      photoVersionId,
      prompt,
      goal,
      projectId,
      signId,
      adapter,
      onCommitted,
    ],
  );

  useEffect(() => {
    if (!workspace || !restoreWhenReady.current || writePending.current) return;
    restoreWhenReady.current = false;
    void command("RESTORE");
  }, [workspace, command]);

  useEffect(() => {
    if (!workspace || submitting || writePending.current) return;
    const versionId = readyAutomaticCleanupVersion(workspace);
    if (!versionId || autoApplyAttempted.current === versionId) return;
    autoApplyAttempted.current = versionId;
    void command("APPLY");
  }, [workspace, submitting, command]);

  useEffect(() => {
    setBaseVariantFailed(false);
    setBaseProxyFallbackUsed(false);
  }, [assetFallbackUrl, presentation.baseUrl]);

  return (
    <>
      {imageDecisionKnown ? (
        <div
          className={`${styles.imageLayers} ${imageReady ? "" : styles.imageLayersPending}`}
          aria-hidden={!imageReady}
        >
          {candidateUrl ? (
            <CleanupComparison
              beforeUrl={presentation.baseUrl}
              afterUrl={candidateUrl}
              beforeFallbackUrl={
                presentation.baseUrl === assetUrl ? assetFallbackUrl : null
              }
              afterFallbackUrl={activeCleanupProxyFallbackUrl({
                candidateUrl,
                generatedAfterUrl,
                activeCleanupAssetUrl: initialCleanupAssetUrl,
                activeCleanupFallbackUrl: initialCleanupFallbackAssetUrl,
              })}
              afterArtworks={afterArtworks}
              visibleArtworkIds={
                (generatedAfterUrl || showingCleaned) && !editGeneratedPlacement
                  ? generatedOverlayArtworkIds
                  : undefined
              }
              dimensionArtwork={dimensionArtwork}
              dimensionPlacement={
                generatedAfterUrl ? initialGeneratedPlacement : null
              }
              photoWidthPixels={width}
              photoHeightPixels={height}
              corePixelsPerInch={corePixelsPerInch}
              coreHeightPixelsPerInch={coreHeightPixelsPerInch}
              onArtworkEstimates={
                editGeneratedPlacement ? undefined : onArtworkEstimates
              }
              displayUnit={displayUnit}
              dimensionsStorageKey={dimensionsStorageKey}
              onRemoveArtwork={onRemoveArtwork}
              artworkPlacementKey={`signflow:mockup-artwork-placement:${projectId}:${photoVersionId}`}
              generatedSignPlacement={Boolean(
                generatedAfterUrl && editGeneratedPlacement,
              )}
              initialGeneratedPlacement={initialGeneratedPlacement}
              position={position}
              animateReveal={animateReveal}
              labelsTarget={comparisonLabelsTarget}
              onBeforeLoad={onImageLoad}
              onAfterLoad={() => {
                setFailedCandidateUrl(null);
                setLoadedCandidateUrl(candidateUrl);
                if (generatedAfterUrl && candidateUrl === generatedAfterUrl)
                  onGeneratedImageLoad?.();
              }}
              onPhotoClick={onPhotoClick}
              onAfterError={() => {
                setFailedCandidateUrl(candidateUrl);
                if (generatedAfterUrl && candidateUrl === generatedAfterUrl) {
                  onGeneratedImageError?.();
                  return;
                }
                setReadFeedback(
                  "The saved Cleanup image could not be loaded. Refresh status to retry.",
                );
              }}
              onPositionChange={(next) => {
                if (revealTimer.current !== null) {
                  clearTimeout(revealTimer.current);
                  revealTimer.current = null;
                }
                setAnimateReveal(false);
                setPosition(next);
              }}
            />
          ) : (
            <Image
              className={styles.comparisonPhoto}
              src={displayBaseUrl}
              alt={`Site photo for ${signName}`}
              fill
              unoptimized
              sizes="100vw"
              priority
              onClick={onPhotoClick}
              onLoad={(event) =>
                onImageLoad(
                  event.currentTarget.naturalWidth,
                  event.currentTarget.naturalHeight,
                )
              }
              onError={() => {
                if (baseProxyFallbackUsed) return;
                if (displayBaseUrl !== presentation.baseUrl)
                  setBaseVariantFailed(true);
                else if (displayBaseFallbackUrl) setBaseProxyFallbackUsed(true);
              }}
            />
          )}
        </div>
      ) : null}
      {!imageReady ? (
        <div
          className={styles.imageLoading}
          role="status"
          aria-label="Cleanup image loading"
          aria-busy="true"
        >
          <span className={styles.imageLoadingMessage}>
            <span className={styles.imageLoadingSpinner} aria-hidden="true" />
            Loading latest image…
          </span>
        </div>
      ) : null}
      <CleanupProgressOverlay
        busy={showProgressOverlay}
        message={progressMessage}
      />
      <ControlsTarget target={controlsTarget}>
        <div
          className={`${styles.sessionControls} ${toolbarOutside || controlsTarget ? styles.sessionControlsOutside : ""} ${controlsTarget ? styles.sessionControlsCard : ""}`}
          ref={root}
        >
          <CleanupToolbar
            available={localPreviewMode || available}
            writesApproved={approvedToWrite}
            busy={busy}
            canRestore={restoreControls.canRestore}
            hasMockup={hasMockup}
            showingCleaned={showingCleaned}
            switchDisabled={switchDisabled}
            onSelectCleaned={
              initialCleanupAssetUrl && initialCleanupVersionId && onSelectCleaned &&
              !candidateForComparison && !localPreviewMode &&
              (!workspace || workspace.session?.activeCleanupVersionId === initialCleanupVersionId)
                ? (show) => {
                    setAnimateReveal(false);
                    setPosition(0);
                    onSelectCleaned(show);
                  }
                : undefined
            }
            menuOpen={menuOpen}
            onDetect={() => {
              setMenuOpen(false);
              if (localPreviewMode) {
                void runLocalPreview(cleanupAction);
                return;
              }
              void command(view.correctionVersion ? "REFINE" : "GENERATE");
            }}
            onRestore={() => {
              if (restoreControls.action === "LOCAL_PREVIEW" && localPreview) {
                const wasApplied = localPreviewApplied;
                dispatchPreview({ type: "RESTORE" });
                setStatusHiddenAfterApply(false);
                setFeedback(
                  wasApplied
                    ? "Original Survey photo restored in this preview."
                    : "Temporary Gemini preview discarded.",
                );
                return;
              }
              if (!workspace && canRestoreBeforeSessionRead) {
                restoreWhenReady.current = true;
                setOptimisticRestore(true);
                setSubmittingOperation("RESTORE");
                setSubmitting(true);
                setMenuOpen(false);
                setFeedback(null);
                setReadFeedback(null);
                return;
              }
              void command("RESTORE");
            }}
            onMenuChange={setMenuOpen}
          />
          {menuOpen && !busy ? (
            <AutomaticCleanupOptions
              prompt={prompt}
              onPromptChange={setPrompt}
              goal={goal}
              canRepair={
                localPreviewMode
                  ? canRefineLocalPreview
                  : Boolean(view.correctionVersion)
              }
              onGoalChange={(next) => {
                setGoal(next);
              }}
              canDetect={localPreviewMode ? !localCandidate : false}
              onDetect={() => {
                if (localPreviewMode) void runLocalPreview("DETECT");
              }}
              busy={busy}
              canGenerate={
                localPreviewMode
                  ? canRefineLocalPreview
                  : available && approvedToWrite
              }
              canApply={
                localPreviewMode
                  ? Boolean(localCandidate) && presentation.canApply
                  : Boolean(view.candidate) &&
                    presentation.canApply &&
                    writesApproved
              }
              hasCandidate={Boolean(previewVersion) || Boolean(localCandidate)}
              canDiscard={
                localPreviewMode
                  ? Boolean(localCandidate)
                  : Boolean(view.decisionJobId)
              }
              selectedId={null}
              feedback={statusTarget ? null : sessionStatusMessage}
              previewOnly={localPreviewMode}
              reuseDetectedArea={localPreviewMode && hasReusableDetection}
              visualReviewRequired={
                Boolean(localCandidate) && localPreview?.qaPassed === false
              }
              visualReviewConfirmed={
                Boolean(localCandidate) && localPreview?.reviewed === true
              }
              onVisualReview={(reviewed) => {
                dispatchPreview({ type: "SET_REVIEWED", reviewed });
              }}
              onGenerate={() => {
                if (localPreviewMode) {
                  void runLocalPreview(cleanupAction);
                  return;
                }
                void command(view.correctionVersion ? "REFINE" : "GENERATE");
              }}
              onApply={() => {
                if (localPreviewMode && localCandidate) {
                  dispatchPreview({ type: "APPLY" });
                  setStatusHiddenAfterApply(true);
                  setMenuOpen(false);
                  setFeedback(
                    "Applied to this mockup page only. It is not saved to Cleanup history.",
                  );
                  return;
                }
                setMenuOpen(false);
                void command("APPLY");
              }}
              onDiscard={() => {
                if (localPreviewMode) {
                  dispatchPreview({ type: "DISCARD" });
                  setStatusHiddenAfterApply(false);
                  setFeedback("Temporary Gemini preview discarded.");
                  return;
                }
                void command("CANCEL");
              }}
              candidates={workspace?.candidates ?? []}
              onCandidateSelect={() => {}}
            />
          ) : null}
        </div>
      </ControlsTarget>
      {statusTarget && showSessionStatus && sessionStatusMessage
        ? createPortal(
            <CleanupStatusPanel
              message={sessionStatusMessage}
              tone={statusTone}
              onDismiss={() => setStatusDismissed(true)}
            >
              {!loading &&
              (readFeedback || busyElapsedMs >= CLEANUP_OVERLAY_MAX_MS) ? (
                <button
                  type="button"
                  onClick={() => setRefresh((value) => value + 1)}
                >
                  Refresh status
                </button>
              ) : null}
              {view.pendingJobId && busyElapsedMs >= CLEANUP_OVERLAY_MAX_MS ? (
                <button type="button" onClick={() => void command("CANCEL")}>
                  Cancel
                </button>
              ) : null}
            </CleanupStatusPanel>,
            statusTarget,
          )
        : null}
    </>
  );
}
