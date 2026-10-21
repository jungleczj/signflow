"use client";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CleanupWorkspace,
  CleanupOperation,
  CleanupCommandResult,
} from "../../../../../src/lib/projects/cleanup-session-contract";
import {
  CleanupComparison,
  CleanupSelection,
  CleanupToolbar,
} from "./cleanup-controls";
import { AutomaticCleanupOptions } from "./cleanup-automatic-options";
import {
  nextAutomaticCleanupStep,
  type AutomaticCleanupIntent,
} from "./cleanup-automatic-flow";
import {
  cleanupPresentation,
  cleanupSessionView,
  cleanupControlAvailability,
  type CleanupPolygon,
} from "./cleanup-ui-model";
import styles from "./cleanup-controls.module.css";
import {
  cleanupStatusMessage,
  startCleanupStatusPolling,
} from "./cleanup-status-polling";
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
export type CleanupPhotoCanvasProps = {
  projectId: string;
  signId: string;
  photoVersionId: string;
  assetUrl: string;
  width: number | null;
  height: number | null;
  signName: string;
  adapter: CleanupSessionAdapter;
  onImageLoad: (width: number, height: number) => void;
  onCommitted: () => void;
};
export function CleanupPhotoCanvas({
  projectId,
  signId,
  photoVersionId,
  assetUrl,
  width,
  height,
  signName,
  adapter,
  onImageLoad,
  onCommitted,
}: CleanupPhotoCanvasProps) {
  const [workspace, setWorkspace] = useState<CleanupWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [readFeedback, setReadFeedback] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [goal, setGoal] = useState<
    "REMOVE_RESIDUAL" | "REPAIR_TEXTURE" | "REPAIR_SEAM"
  >("REMOVE_RESIDUAL");
  const [selectedDetection, setSelectedDetection] = useState<{
    jobId: string;
    candidateId: string;
  } | null>(null);
  const [removeMask, setRemoveMask] = useState<readonly CleanupPolygon[]>([]);
  const [keepMask, setKeepMask] = useState<readonly CleanupPolygon[]>([]);
  const [position, setPosition] = useState(50);
  const [refresh, setRefresh] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const alive = useRef(false);
  const sequence = useRef(0);
  const revision = useRef(0);
  const writePending = useRef(false);
  const automaticIntent = useRef<AutomaticCleanupIntent | null>(null);
  const detectionSeen = useRef<string | null>(null);
  const candidateSeen = useRef<string | null>(null);
  const lastIntent = useRef<{ canonical: string; key: string } | null>(null);
  const view = cleanupSessionView(workspace, assetUrl);
  const previewVersion = view.candidate ?? view.unappliedReference;
  const presentation = cleanupPresentation({
    width,
    height,
    activeAssetUrl: view.activeAssetUrl,
    baselineAssetUrl: view.baselineAssetUrl,
    candidate: previewVersion
      ? {
          id: previewVersion.id,
          assetUrl: previewVersion.assetUrl,
          width: previewVersion.widthPixels,
          height: previewVersion.heightPixels,
          qaPassed: true,
        }
      : null,
  });
  const busy = submitting || Boolean(view.pendingJobId);
  const dimensionFeedback =
    previewVersion && width && height && !presentation.canApply
      ? "The candidate dimensions differ from this photo. Discard the candidate and try again."
      : null;
  const {
    generationAvailable,
    detectionAvailable,
    refinementAvailable,
    writesApproved,
  } = cleanupControlAvailability(workspace);
  const available = view.correctionVersion
    ? refinementAvailable
    : generationAvailable;
  const unavailableReason = loading
    ? "Loading Cleanup history…"
    : !workspace
      ? "Cleanup history is unavailable. Retry before making changes."
      : !workspace.sourceCurrent
        ? "This photo is no longer current. Reopen the current Survey photo."
        : !available
          ? `Cleanup is unavailable (${view.correctionVersion ? (workspace.operationCapabilities?.refine.code ?? "MODEL_NOT_APPROVED") : workspace.capability.code}).`
          : !workspace.writesApproved
            ? "Cleanup is awaiting interface acceptance."
            : null;

  const acceptRead = useCallback(
    (next: CleanupWorkspace) => {
      if ((next.session?.revision ?? 0) < revision.current) return;
      revision.current = next.session?.revision ?? 0;
      setWorkspace(next);
      setLoading(false);
      const detection =
        next.candidates.length === 1 && !next.candidates[0].ambiguous
          ? next.candidates[0]
          : null;
      if (detection && detectionSeen.current !== detection.jobId) {
        detectionSeen.current = detection.jobId;
        setRemoveMask(detection.removeMask);
        setKeepMask(detection.keepMask);
        setSelectedDetection({
          jobId: detection.jobId,
          candidateId: detection.id,
        });
        const detectedGoal = next.jobs.find(
          (job) => job.id === detection.jobId,
        )?.correctionGoal;
        if (detectedGoal) setGoal(detectedGoal);
        setFeedback(
          automaticIntent.current
            ? "Sign detected. Removing the sign…"
            : "Review the detected area, then choose Clean.",
        );
      }
      const nextCandidate = cleanupSessionView(next, assetUrl).candidate;
      if (nextCandidate && candidateSeen.current !== nextCandidate.id) {
        candidateSeen.current = nextCandidate.id;
        setPosition(50);
        setFeedback(
          "Cleanup preview ready. Compare the result, then Apply or Discard.",
        );
        setSelectedDetection(null);
        setRemoveMask([]);
        setKeepMask([]);
      }
      const failed = next.jobs.find(
        (job) =>
          job.sessionRevision === next.session?.revision &&
          ["FAILED", "REJECTED", "MANUAL_REVIEW", "STALE"].includes(job.status),
      );
      if (failed) {
        setFeedback(
          `Cleanup needs attention (${failed.errorCode ?? failed.status}). Your active photo is unchanged.`,
        );
      }
    },
    [assetUrl],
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
      initiallyPending: Boolean(view.pendingJobId),
      acceptRead: (next) => {
        acceptRead(next);
        return Boolean(cleanupSessionView(next, assetUrl).pendingJobId);
      },
      onReadFeedback: (message) => {
        setLoading(false);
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
    view.pendingJobId,
  ]);

  useEffect(
    () => () => {
      automaticIntent.current = null;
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
    async (
      operation: CleanupOperation,
      options?: {
        automatic?: boolean;
        detection?: { jobId: string; candidateId: string };
      },
    ) => {
      if (
        !workspace ||
        !writesApproved ||
        writePending.current ||
        (operation === "DETECT" && !detectionAvailable) ||
        (operation === "GENERATE" && !generationAvailable) ||
        (operation === "REFINE" && !refinementAvailable)
      )
        return;
      const sourceVersion = view.correctionVersion;
      const jobId = view.decisionJobId;
      const detection = options?.detection ?? selectedDetection;
      if (operation === "APPLY" && !view.candidate) return;
      if (operation === "CANCEL" && !jobId) return;
      if ((operation === "GENERATE" || operation === "REFINE") && !detection)
        return;
      const payload = {
        photoVersionId,
        sessionId: workspace.session?.id ?? null,
        expectedRevision: workspace.session?.revision ?? 0,
        ...(operation === "APPLY" ||
        operation === "REFINE" ||
        (operation === "DETECT" && sourceVersion)
          ? { cleanupVersionId: sourceVersion?.id }
          : {}),
        ...(operation === "CANCEL" ? { jobId } : {}),
        ...(operation === "GENERATE" || operation === "REFINE"
          ? {
              detectionJobId: detection!.jobId,
              candidateId: detection!.candidateId,
              correctionText: prompt.trim(),
            }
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
      if (
        operation === "DETECT" ||
        ["APPLY", "RESTORE", "CANCEL"].includes(operation)
      )
        automaticIntent.current = null;
      setSubmitting(true);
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
        revision.current = result.revision;
        if (options?.automatic && operation === "DETECT" && result.jobId) {
          automaticIntent.current = {
            sessionId: result.sessionId,
            revision: result.revision,
            jobId: result.jobId,
          };
        }
        const next = await adapter.load(projectId, signId, photoVersionId);
        if (!alive.current) return;
        acceptRead(next);
        if (operation === "DETECT" && !next.candidates.length) {
          setSelectedDetection(null);
          setRemoveMask([]);
          setKeepMask([]);
        }
        if (["APPLY", "RESTORE", "CANCEL"].includes(operation)) {
          setRemoveMask([]);
          setKeepMask([]);
          setSelectedDetection(null);
          setMenuOpen(false);
        }
        if (operation === "APPLY" || operation === "RESTORE") onCommitted();
        setRefresh((value) => value + 1);
      } catch (reason) {
        if (alive.current) {
          automaticIntent.current = null;
          setFeedback(
            reason instanceof Error ? reason.message : "CLEANUP_COMMAND_FAILED",
          );
        }
      } finally {
        writePending.current = false;
        if (alive.current) setSubmitting(false);
      }
    },
    [
      workspace,
      writesApproved,
      detectionAvailable,
      generationAvailable,
      refinementAvailable,
      view.correctionVersion,
      view.decisionJobId,
      view.candidate,
      selectedDetection,
      photoVersionId,
      prompt,
      goal,
      projectId,
      signId,
      adapter,
      acceptRead,
      onCommitted,
    ],
  );

  useEffect(() => {
    if (!workspace || submitting || !automaticIntent.current) return;
    const step = nextAutomaticCleanupStep(workspace, automaticIntent.current);
    if (step.kind === "wait") return;
    // Consume the explicit click intent before dispatch: rerenders cannot submit twice.
    automaticIntent.current = null;
    if (step.kind === "generate")
      void command(step.operation, { detection: step.detection });
    if (step.kind === "choose")
      setFeedback(
        "More than one possible sign was detected. Use the arrow to confirm the target before cleanup.",
      );
    if (step.kind === "empty")
      setFeedback(
        "No removable sign was detected. Your active photo is unchanged.",
      );
  }, [workspace, submitting, command]);

  return (
    <>
      <Image
        className={styles.comparisonPhoto}
        src={presentation.baseUrl}
        alt={`Site photo for ${signName}`}
        fill
        unoptimized
        sizes="100vw"
        priority
        onLoad={(event) =>
          onImageLoad(
            event.currentTarget.naturalWidth,
            event.currentTarget.naturalHeight,
          )
        }
      />
      {presentation.candidateUrl ? (
        <CleanupComparison
          beforeUrl={presentation.baseUrl}
          afterUrl={presentation.candidateUrl}
          position={position}
          onPositionChange={setPosition}
        />
      ) : (
        <CleanupSelection
          target={null}
          removeMask={removeMask}
          keepMask={keepMask}
          onAddPolygon={() => {}}
        />
      )}
      <div className={styles.sessionControls} ref={root}>
        <CleanupToolbar
          available={detectionAvailable && available}
          writesApproved={writesApproved}
          unavailableReason={
            !detectionAvailable
              ? `Automatic detection is unavailable (${workspace?.operationCapabilities?.detect.code ?? "MODEL_NOT_APPROVED"}). Ask the administrator to check the worker and approved model configuration.`
              : (unavailableReason ?? "")
          }
          busy={busy}
          canRestore={presentation.canRestore || Boolean(previewVersion)}
          candidateReady={Boolean(previewVersion)}
          menuOpen={menuOpen}
          onDetect={() => {
            setMenuOpen(false);
            void command("DETECT", { automatic: true });
          }}
          onRestore={() => {
            void command("RESTORE");
          }}
          onMenuChange={setMenuOpen}
        />
        {menuOpen ? (
          <AutomaticCleanupOptions
            prompt={prompt}
            onPromptChange={setPrompt}
            goal={goal}
            canRepair={Boolean(view.correctionVersion)}
            onGoalChange={(next) => {
              setGoal(next);
              setSelectedDetection(null);
            }}
            canDetect={detectionAvailable && writesApproved}
            onDetect={() => {
              void command("DETECT");
            }}
            busy={busy}
            canGenerate={
              available &&
              writesApproved &&
              Boolean(workspace?.session) &&
              Boolean(selectedDetection)
            }
            canApply={
              Boolean(view.candidate) &&
              presentation.canApply &&
              writesApproved &&
              removeMask.length === 0 &&
              keepMask.length === 0
            }
            hasCandidate={Boolean(previewVersion)}
            canDiscard={Boolean(view.decisionJobId)}
            selectedId={selectedDetection?.candidateId ?? null}
            feedback={
              readFeedback ?? feedback ?? dimensionFeedback ?? unavailableReason
            }
            onGenerate={() => {
              void command(view.correctionVersion ? "REFINE" : "GENERATE");
            }}
            onApply={() => {
              void command("APPLY");
            }}
            onDiscard={() => {
              void command("CANCEL");
            }}
            candidates={workspace?.candidates ?? []}
            onCandidateSelect={(id) => {
              const candidate = workspace?.candidates.find(
                (entry) => entry.id === id,
              );
              if (candidate) {
                setRemoveMask(candidate.removeMask);
                setKeepMask(candidate.keepMask);
                setSelectedDetection({
                  jobId: candidate.jobId,
                  candidateId: candidate.id,
                });
                setFeedback(
                  `Selected ${candidate.label}. Review its area, then choose Clean.`,
                );
              }
            }}
          />
        ) : null}
      </div>
      <div className={styles.sessionStatus} role="status">
        {cleanupStatusMessage({
          loading,
          busy,
          feedback,
          readFeedback,
          fallback:
            dimensionFeedback ??
            (!detectionAvailable
              ? `Automatic detection is unavailable (${workspace?.operationCapabilities?.detect.code ?? "MODEL_NOT_APPROVED"}). Check worker and approved model configuration.`
              : unavailableReason),
        })}
        {view.candidate && presentation.candidateUrl ? (
          <>
            <span> Candidate · not applied</span>
            <button
              type="button"
              disabled={!writesApproved || busy || !presentation.canApply}
              onClick={() => {
                void command("APPLY");
              }}
            >
              Apply
            </button>
            <button
              type="button"
              disabled={!writesApproved || busy}
              onClick={() => {
                void command("CANCEL");
              }}
            >
              Discard
            </button>
          </>
        ) : null}
        {view.unappliedReference ? (
          <span>
            {" "}
            Earlier candidate · not applied. Refine or discard this attempt.
          </span>
        ) : null}
        {!loading &&
        (!workspace || view.pendingJobId || feedback || readFeedback) ? (
          <button
            type="button"
            onClick={() => setRefresh((value) => value + 1)}
          >
            Refresh status
          </button>
        ) : null}
      </div>
    </>
  );
}
