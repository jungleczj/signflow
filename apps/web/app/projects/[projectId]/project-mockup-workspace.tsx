"use client";
import { currentCleanupBackground } from "../../../src/lib/projects/cleanup-background";
import { subscribeProjectArtifactChanges } from "../../../src/lib/projects/project-artifacts-events";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  loadMockupWorkspace,
  submitMockupCommand,
  uploadProjectAsset,
  uploadRenderAsset,
} from "../../../src/lib/projects/mockup-client";
import type {
  MockupSign,
  MockupWorkspace,
} from "../../../src/lib/projects/mockup-read-model";
import {
  placementAnchorFromPointer,
  renderKindsForAccuracy,
  renderMockup,
} from "../../../src/lib/projects/mockup-renderer";
import type { ProjectStageKey } from "../project-ui-model";
import type {
  ProjectDraftAction,
  ProjectStageDraft,
} from "./project-stage-drafts";
import { ProjectSignForm } from "./project-sign-form";
import { ProjectSurveyReference } from "./project-survey-reference";
import {
  createSurveyChecklistController,
  type SurveyChecklistState,
} from "./survey-checklist-state";
import type { SignAppearance } from "../sign-map-editor";
import { ProjectMockupComposition } from "./project-mockup-composition";
import {
  currentConcepts,
  currentFieldCalibratedMeasurement,
  currentPricingReadyConcepts,
  type CurrentMockupEvidence,
  type CurrentSurveyOverviewEvidence,
} from "./project-overview-model";

type Props = Readonly<{
  projectId: string;
  expectedProjectVersion: number;
  mode: "survey" | "mockups";
  projectName?: string;
  projectStatusLabel?: string;
  address?: string;
  signs?: readonly SignAppearance[];
  draft: ProjectStageDraft;
  workflowState: "IDLE" | "SAVING" | "ERROR";
  workflowError: string | null;
  onDraftAction: (action: ProjectDraftAction) => void;
  onStageChange: (stage: ProjectStageKey) => void;
  onProjectRefresh: () => void;
  onWorkspaceChange: (workspace: MockupWorkspace | null) => void;
  onSurveyChecklistChange?: (
    snapshot: SurveyChecklistState["snapshot"],
    error: string | null,
  ) => void;
  currentSurveyEvidence?: CurrentSurveyOverviewEvidence;
}>;

export function ProjectMockupWorkspace(props: Props) {
  const { projectId, onWorkspaceChange, onProjectRefresh, onSurveyChecklistChange } = props;
  const latestRead = useRef<AbortController | null>(null);
  const [workspace, setWorkspace] = useState<MockupWorkspace | null>(null);
  const [activeSignId, setActiveSignId] = useState("");
  const [activeSurveyPhotoId, setActiveSurveyPhotoId] = useState<string | null>(
    null,
  );
  const [surveySignOpen, setSurveySignOpen] = useState(false);
  const [state, setState] = useState<"LOADING" | "READY" | "SAVING" | "ERROR">(
    "LOADING",
  );
  const [error, setError] = useState<string | null>(null);
  const checklistController = useRef<ReturnType<
    typeof createSurveyChecklistController
  > | null>(null);
  const [checklist, setChecklist] = useState<SurveyChecklistState>({
    projectId: null,
    snapshot: null,
    loading: false,
    error: null,
    pending: {},
    conflict: false,
  });

  useEffect(() => {
    if (props.mode !== "survey") return;
    const controller = createSurveyChecklistController();
    checklistController.current = controller;
    const unsubscribe = controller.subscribe(() => {
      const next = controller.getState();
      setChecklist(next);
      if (next.projectId === projectId && !next.loading)
        onSurveyChecklistChange?.(next.snapshot, next.error?.message ?? null);
    });
    void controller.load(projectId);
    return () => {
      unsubscribe();
      controller.dispose();
      checklistController.current = null;
    };
  }, [projectId, props.mode, onSurveyChecklistChange]);

  const refresh = useCallback(async () => {
    latestRead.current?.abort();
    const controller = new AbortController();
    latestRead.current = controller;
    try {
      const next = await loadMockupWorkspace(projectId, { signal: controller.signal });
      if (controller.signal.aborted) return null;
      setWorkspace(next);
      onWorkspaceChange(next);
      setActiveSignId((current) =>
        next.signs.some((sign) => sign.id === current)
          ? current
          : (next.signs[0]?.id ?? ""),
      );
      setState("READY");
      setError(null);
      return next;
    } catch (reason) {
      if (controller.signal.aborted) return null;
      setState("ERROR");
      setError(
        reason instanceof Error ? reason.message : "MOCKUP_WORKSPACE_FAILED",
      );
      onWorkspaceChange(null);
      return null;
    }
  }, [projectId, onWorkspaceChange]);

  const refreshAfterPhotoChange = useCallback(async () => {
    await refresh();
    onProjectRefresh();
  }, [refresh, onProjectRefresh]);

  useEffect(() => {
    void refresh();
    return () => latestRead.current?.abort();
  }, [refresh]);
  useEffect(
    () =>
      subscribeProjectArtifactChanges(projectId, () => {
        void checklistController.current?.load(projectId);
        void refresh();
      }),
    [projectId, refresh],
  );
  const sign =
    workspace?.signs.find((entry) => entry.id === activeSignId) ??
    workspace?.signs[0] ??
    null;

  async function execute<T>(operation: () => Promise<T>): Promise<T | null> {
    setState("SAVING");
    setError(null);
    try {
      const result = await operation();
      await refresh();
      return result;
    } catch (reason) {
      setState("READY");
      setError(
        reason instanceof Error ? reason.message : "MOCKUP_OPERATION_FAILED",
      );
      return null;
    }
  }

  if (state === "LOADING")
    return (
      <section className="stage-result-panel" aria-busy="true">
        <div>
          <h2>{props.mode === "survey" ? "Survey" : "Mockups"}</h2>
          <p>Loading persisted Project assets…</p>
        </div>
      </section>
    );
  if (!workspace || state === "ERROR")
    return (
      <section className="stage-result-panel">
        <div>
          <h2>Real asset workspace unavailable</h2>
          <p>
            No sample data has been substituted. Apply the pending Survey/Mockup
            migration and create the private project-assets bucket, then retry.
          </p>
          <p className="form-message error" role="alert">
            {error}
          </p>
        </div>
        <button
          className="button secondary"
          type="button"
          onClick={() => void refresh()}
        >
          Retry
        </button>
      </section>
    );
  if (!sign && props.mode !== "survey")
    return (
      <section className="mockup-workspace">
        <header className="mockup-workspace-header">
          <div>
            <span className="eyebrow-row">
              <span className="eyebrow-dot" /> Project setup required
            </span>
            <h2>Add a Sign to begin Mockups</h2>
            <p>
              Create the real Sign record, then upload its Logo or artwork here.
            </p>
          </div>
        </header>
        <article className="project-card project-sign-manager inline-stage-sign-form">
          <div className="project-card-heading">
            <div>
              <h2>Sign details</h2>
              <p>
                The same Sign will carry Survey, Artwork and Mockup versions.
              </p>
            </div>
          </div>
          <ProjectSignForm
            projectId={props.projectId}
            expectedVersion={props.expectedProjectVersion}
            onSaved={async (result) => {
              setActiveSignId(result.signId);
              await refresh();
              props.onProjectRefresh();
            }}
          />
        </article>
      </section>
    );

  if (props.mode === "survey" && !surveySignOpen) {
    return (
      <ProjectSurveyReference
        projectId={projectId}
        projectName={props.projectName ?? "Project"}
        projectStatusLabel={props.projectStatusLabel ?? "Loading status…"}
        address={props.address ?? ""}
        signs={props.signs ?? []}
        assets={workspace}
        currentSurveyEvidence={props.currentSurveyEvidence}
        busy={state === "SAVING"}
        error={error}
        onPhotoChanged={refreshAfterPhotoChange}
        emptySigns={
          <div className="project-sign-manager inline-stage-sign-form">
            <h3>Add a Sign to begin Survey</h3>
            <ProjectSignForm
              projectId={projectId}
              expectedVersion={props.expectedProjectVersion}
              onSaved={async (result) => {
                setActiveSignId(result.signId);
                await refresh();
                props.onProjectRefresh();
              }}
            />
          </div>
        }
        checklist={{
          snapshot:
            checklist.projectId === projectId ? checklist.snapshot : null,
          loading: checklist.loading,
          error:
            checklist.error?.message ??
            Object.values(checklist.pending).find(
              (item) => item.status === "failed" && item.retryable,
            )?.error?.message ??
            null,
          pendingKeys: Object.keys(checklist.pending),
          savingKeys: Object.entries(checklist.pending)
            .filter(([, item]) => item.status === "saving")
            .map(([key]) => key),
          onOpen: () => {
            void checklistController.current?.load(projectId);
          },
          onChange: (key, checked) => {
            void checklistController.current?.change(key, checked);
          },
          onRetry: () => {
            const failed = Object.entries(checklist.pending).find(
              ([, item]) => item.status === "failed" && item.retryable,
            );
            if (failed) void checklistController.current?.retry(failed[0]);
            else void checklistController.current?.load(projectId);
          },
        }}
        onBack={() => props.onStageChange("details")}
        onOpenSign={(signId, photoId) => {
          setActiveSignId(signId);
          setActiveSurveyPhotoId(photoId ?? null);
          setSurveySignOpen(true);
        }}
        onUpload={(signId, files) => {
          const selected = Array.from(files);
          void execute(async () => {
            for (const file of selected) {
              await uploadProjectAsset({
                projectId,
                signId,
                kind: "PHOTO",
                file,
              });
            }
          });
        }}
      />
    );
  }

  if (!sign) return null;

  return (
    <section className="mockup-workspace">
      {props.mode === "survey" ? (
        <button
          className="button secondary"
          type="button"
          onClick={() => setSurveySignOpen(false)}
        >
          Back to Survey
        </button>
      ) : null}
      <header className="mockup-workspace-header">
        <div>
          <span className="eyebrow-row">
            <span className="eyebrow-dot" /> Versioned Project assets
          </span>
          <h2>
            {props.mode === "survey"
              ? "Survey & measurement"
              : "Artwork & Mockup"}
          </h2>
          <p>
            {props.mode === "survey"
              ? "Upload the real storefront photo, then calibrate a measured reference line."
              : "Place the real customer artwork on the surveyed storefront and render review assets."}
          </p>
        </div>
        <label>
          Sign
          <select
            value={sign.id}
            onChange={(event) => setActiveSignId(event.target.value)}
          >
            {workspace.signs.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        </label>
      </header>
      {props.mode === "survey" ? (
        <SurveyAssets
          key={sign.id}
          projectId={props.projectId}
          sign={sign}
          initialPhotoId={activeSurveyPhotoId}
          draft={props.draft}
          busy={state === "SAVING" || props.workflowState === "SAVING"}
          error={error ?? props.workflowError}
          execute={execute}
          onDraftAction={props.onDraftAction}
        />
      ) : (
        <MockupAssets
          projectId={props.projectId}
          sign={sign}
          busy={state === "SAVING"}
          error={error}
          execute={execute}
          onStageChange={props.onStageChange}
          onProjectRefresh={props.onProjectRefresh}
          currentSurveyEvidence={props.currentSurveyEvidence}
        />
      )}
    </section>
  );
}

function SurveyAssets({
  projectId,
  sign,
  initialPhotoId,
  draft,
  busy,
  error,
  execute,
  onDraftAction,
}: Readonly<{
  projectId: string;
  sign: MockupSign;
  initialPhotoId: string | null;
  draft: ProjectStageDraft;
  busy: boolean;
  error: string | null;
  execute: <T>(operation: () => Promise<T>) => Promise<T | null>;
  onDraftAction: (action: ProjectDraftAction) => void;
}>) {
  const router = useRouter();
  const [photoId, setPhotoId] = useState(
    sign.photos.some((photo) => photo.id === initialPhotoId)
      ? initialPhotoId!
      : (sign.photos[0]?.id ?? ""),
  );
  const [points, setPoints] = useState<readonly { x: number; y: number }[]>([]);
  const photo =
    sign.photos.find((asset) => asset.id === photoId) ?? sign.photos[0] ?? null;
  useEffect(() => {
    if (!sign.photos.some((asset) => asset.id === photoId))
      setPhotoId(sign.photos[0]?.id ?? "");
  }, [sign, photoId]);
  const latestMeasurement = photo
    ? (sign.measurements.find((item) => item.photoVersionId === photo.id) ??
      null)
    : null;
  function markPoint(event: React.MouseEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const next = {
      x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
      y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)),
    };
    setPoints((current) => (current.length >= 2 ? [next] : [...current, next]));
  }
  return (
    <div className="mockup-two-column">
      <article className="project-card asset-stage-card">
        <div className="project-card-heading">
          <div>
            <h2>1. Site photo</h2>
            <p>Original bytes are private, content-addressed and immutable.</p>
          </div>
          <UploadButton
            label="Upload photo"
            accept="image/png,image/jpeg"
            disabled={busy}
            onFile={(file) =>
              execute(() =>
                uploadProjectAsset({
                  projectId,
                  signId: sign.id,
                  kind: "PHOTO",
                  file,
                }),
              )
            }
          />
        </div>
        {photo ? (
          <>
            <div
              className="asset-photo-frame calibration-frame"
              style={{
                aspectRatio: `${photo.widthPixels ?? 4} / ${photo.heightPixels ?? 3}`,
                minHeight: 0,
              }}
              onClick={markPoint}
              role="button"
              tabIndex={0}
              aria-label="Select the two endpoints of the measured reference"
            >
              <Image
                unoptimized
                fill
                sizes="(max-width: 1023px) 100vw, 65vw"
                src={photo.assetUrl}
                alt="Uploaded storefront survey"
              />
              {points.map((point, index) => (
                <span
                  key={`${point.x}-${point.y}`}
                  className="calibration-point"
                  style={{
                    left: `${point.x * 100}%`,
                    top: `${point.y * 100}%`,
                  }}
                >
                  {index + 1}
                </span>
              ))}
            </div>
            <div className="asset-picker">
              {sign.photos.map((asset) => (
                <button
                  key={asset.id}
                  className={asset.id === photo.id ? "active" : ""}
                  type="button"
                  onClick={() => {
                    setPhotoId(asset.id);
                    setPoints([]);
                  }}
                >
                  Photo v{asset.id}
                </button>
              ))}
            </div>
          </>
        ) : (
          <EmptyAsset text="Upload the real storefront or building photo. No example image is shown." />
        )}
      </article>
      <div className="mockup-control-stack">
        <article className="project-card">
          <div className="project-card-heading">
            <div>
              <h2>2. Scale calibration</h2>
              <p>Click two endpoints that match one field measurement.</p>
            </div>
          </div>
          {photo ? (
            <form
              className="stage-work-form compact"
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                if (
                  points.length !== 2 ||
                  !photo.widthPixels ||
                  !photo.heightPixels
                )
                  return;
                void execute(() =>
                  submitMockupCommand({
                    projectId,
                    signId: sign.id,
                    command: "CALIBRATE_PHOTO",
                    payload: {
                      photoVersionId: photo.id,
                      start: points[0],
                      end: points[1],
                      imageWidthPixels: photo.widthPixels,
                      imageHeightPixels: photo.heightPixels,
                      realLengthInches: Number(data.get("realLengthInches")),
                      verificationErrorPercent: Number(
                        data.get("verificationErrorPercent"),
                      ),
                    },
                  }).then(() => undefined),
                );
              }}
            >
              <label>
                Actual reference length (in)
                <input
                  name="realLengthInches"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                />
              </label>
              <label>
                Verification error (%)
                <input
                  name="verificationErrorPercent"
                  type="number"
                  min="0"
                  step="0.1"
                  defaultValue="0"
                  required
                />
              </label>
              <button
                className="button primary"
                type="submit"
                disabled={
                  busy ||
                  points.length !== 2 ||
                  !photo.widthPixels ||
                  !photo.heightPixels
                }
              >
                Save calibration
              </button>
            </form>
          ) : (
            <EmptyAsset text="A photo is required before calibration." />
          )}
          <AccuracyBadge measurement={latestMeasurement} />
        </article>
        <article className="project-card">
          <div className="project-card-heading">
            <div>
              <h2>3. Site conditions</h2>
              <p>Shared downstream context remains attached to the Project.</p>
            </div>
          </div>
          <form
            className="stage-work-form compact"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              onDraftAction({
                type: "SAVE_SURVEY",
                measurementReference: String(
                  data.get("measurementReference") ?? "",
                ),
                conditions: String(data.get("conditions") ?? ""),
              });
            }}
          >
            <label>
              Measurement reference
              <input
                name="measurementReference"
                required
                defaultValue={draft.survey.measurementReference}
              />
            </label>
            <label>
              Mounting, access, power and obstructions
              <textarea
                name="conditions"
                rows={4}
                required
                defaultValue={draft.survey.conditions}
              />
            </label>
            <div className="stage-form-actions">
              <button
                className="button secondary"
                type="submit"
                disabled={busy}
              >
                Save site conditions
              </button>
              <button
                className="button primary"
                type="button"
                disabled={!photo}
                onClick={() =>
                  router.push(
                    `/projects/${encodeURIComponent(projectId)}/mockups/new?signId=${encodeURIComponent(sign.id)}`,
                  )
                }
              >
                Use in Mockups
              </button>
            </div>
          </form>
        </article>
        {error ? (
          <p className="form-message error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function MockupAssets({
  projectId,
  sign,
  busy,
  error,
  execute,
  onStageChange,
  onProjectRefresh,
  currentSurveyEvidence,
}: Readonly<{
  projectId: string;
  sign: MockupSign;
  busy: boolean;
  error: string | null;
  execute: <T>(operation: () => Promise<T>) => Promise<T | null>;
  onStageChange: (stage: ProjectStageKey) => void;
  onProjectRefresh: () => void;
  currentSurveyEvidence?: CurrentMockupEvidence;
}>) {
  const router = useRouter();
  const photo = sign.photos[0] ?? null;
  const artworks = sign.artworks.filter(
    (item) => item.photoVersionId == null || item.photoVersionId === photo?.id,
  );
  const artwork = artworks[0] ?? null;
  const cleanup = photo
    ? currentCleanupBackground({
        photoVersionId: photo.id,
        cleanupSessionId:
          photo.cleanupSessionId !== undefined
            ? photo.cleanupSessionId
            : sign.cleanupSessionId,
        cleanupSessionStatus:
          photo.cleanupSessionStatus !== undefined
            ? photo.cleanupSessionStatus
            : sign.cleanupSessionStatus,
        activeCleanupVersionId:
          photo.activeCleanupVersionId !== undefined
            ? photo.activeCleanupVersionId
            : sign.activeCleanupVersionId,
        cleanups: sign.cleanups,
      })
    : null;
  const displayPhotoUrl = cleanup?.assetUrl ?? photo?.assetUrl ?? null;
  const measurement = photo
    ? currentFieldCalibratedMeasurement(sign, photo.id, currentSurveyEvidence)
    : null;
  const [anchorX, setAnchorX] = useState(0.5);
  const [anchorY, setAnchorY] = useState(0.42);
  const [widthRatio, setWidthRatio] = useState(0.36);
  const [rotation, setRotation] = useState(0);
  const [widthInches, setWidthInches] = useState(72);
  const [raceway, setRaceway] = useState(false);
  const [faceColor, setFaceColor] = useState("#F4F0E6");
  const [nightView, setNightView] = useState(true);
  const latestConcept = currentConcepts(sign, currentSurveyEvidence)[0] ?? null;
  const latestConceptFaceColor = latestConcept?.spec.faceColor;
  const latestConceptRaceway = latestConcept?.spec.raceway;
  useEffect(() => {
    if (
      latestConceptFaceColor === undefined ||
      latestConceptRaceway === undefined
    )
      return;
    setFaceColor(latestConceptFaceColor);
    setRaceway(latestConceptRaceway);
  }, [latestConceptFaceColor, latestConceptRaceway]);
  const pricingReadyConceptIds = new Set(
    currentPricingReadyConcepts(sign, currentSurveyEvidence).map(
      (concept) => concept.id,
    ),
  );
  const latestJob = latestConcept?.renderJobs[0] ?? null;
  const renderAssets = latestJob?.assets ?? [];

  function moveArtwork(event: React.PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const anchor = placementAnchorFromPointer({
      clientX: event.clientX,
      clientY: event.clientY,
      left: bounds.left,
      top: bounds.top,
      width: bounds.width,
      height: bounds.height,
    });
    setAnchorX(anchor.x);
    setAnchorY(anchor.y);
  }

  function moveArtworkWithKeyboard(event: React.KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 0.05 : 0.01;
    const movement = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }[event.key];
    if (!movement) return;
    event.preventDefault();
    setAnchorX((current) => Math.max(0, Math.min(1, current + movement[0])));
    setAnchorY((current) => Math.max(0, Math.min(1, current + movement[1])));
  }

  async function renderPersistedConcept(conceptId: string) {
    const persisted = await loadMockupWorkspace(projectId);
    const persistedSign = persisted.signs.find((entry) => entry.id === sign.id);
    const concept = persistedSign?.concepts.find(
      (entry) => entry.id === conceptId,
    );
    const job = concept?.renderJobs[0];
    const conceptPhoto = persistedSign?.photos.find(
      (entry) => entry.id === concept?.photoVersionId,
    );
    const conceptArtwork = persistedSign?.artworks.find(
      (entry) => entry.id === concept?.artworkVersionId,
    );
    if (!concept || !job || !conceptPhoto || !conceptArtwork)
      throw new Error("RENDER_CONTEXT_NOT_FOUND");
    const conceptCleanup = concept.cleanupVersionId
      ? persistedSign?.cleanups.find(
          (entry) => entry.id === concept.cleanupVersionId,
        )
      : null;
    const scene = {
      photoUrl: conceptCleanup?.assetUrl ?? conceptPhoto.assetUrl,
      artworkUrl: conceptArtwork.assetUrl,
      anchorX: concept.placement.anchorX,
      anchorY: concept.placement.anchorY,
      widthRatio: concept.placement.widthRatio,
      rotationDegrees: concept.placement.rotationDegrees,
      raceway: concept.spec.raceway,
      faceColor: concept.spec.faceColor,
      brightness: concept.adjustments.brightness,
      shadow: concept.adjustments.shadow,
      bloom: concept.adjustments.bloom,
      widthInches: concept.placement.widthInches,
    };
    const renderKinds = renderKindsForAccuracy(concept.accuracy).filter(
      (kind) => nightView || kind !== "NIGHT",
    );
    for (const kind of renderKinds) {
      const blob = await renderMockup(scene, kind);
      await uploadRenderAsset({
        projectId,
        signId: sign.id,
        conceptVersionId: concept.id,
        renderJobId: job.id,
        assetKind: kind,
        blob,
      });
    }
  }

  return (
    <>
      <div className="mockup-two-column">
        <article className="project-card asset-stage-card">
          <div className="project-card-heading">
            <div>
              <h2>1. Placement</h2>
              <p>
                Artwork geometry stays deterministic; AI never redraws the Logo.
              </p>
            </div>
            <UploadButton
              label="Upload artwork"
              accept="image/png,image/jpeg,image/svg+xml"
              disabled={busy}
              onFile={async (file) => {
                if (!photo) return;
                await execute(() =>
                  uploadProjectAsset({
                    projectId,
                    signId: sign.id,
                    photoVersionId: photo.id,
                    kind: "ARTWORK",
                    file,
                  }),
                );
              }}
            />
          </div>
          {photo && displayPhotoUrl ? (
            <div
              className="asset-photo-frame placement-frame"
              style={{
                aspectRatio: `${photo.widthPixels ?? 4} / ${photo.heightPixels ?? 3}`,
                minHeight: 0,
              }}
              role="application"
              tabIndex={artwork && cleanup ? 0 : -1}
              aria-label={
                artwork && cleanup
                  ? "Artwork placement canvas. Drag or use arrow keys to position the artwork."
                  : "Storefront photo preview"
              }
              onPointerDown={(event) => {
                if (!artwork || !cleanup) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                moveArtwork(event);
              }}
              onPointerMove={(event) => {
                if (
                  artwork &&
                  cleanup &&
                  event.currentTarget.hasPointerCapture(event.pointerId)
                )
                  moveArtwork(event);
              }}
              onPointerUp={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId))
                  event.currentTarget.releasePointerCapture(event.pointerId);
              }}
              onKeyDown={moveArtworkWithKeyboard}
            >
              <Image
                unoptimized
                fill
                sizes="(max-width: 1023px) 100vw, 65vw"
                src={displayPhotoUrl}
                alt={cleanup ? "Cleaned storefront" : "Surveyed storefront"}
              />
              {artwork && cleanup ? (
                <Image
                  unoptimized
                  className="placed-artwork"
                  src={artwork.assetUrl}
                  alt="Customer artwork placement"
                  width={artwork.widthPixels ?? 1000}
                  height={artwork.heightPixels ?? 400}
                  style={{
                    left: `${anchorX * 100}%`,
                    top: `${anchorY * 100}%`,
                    width: `${widthRatio * 100}%`,
                    height: "auto",
                    transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
                    filter: `drop-shadow(0 ${Math.max(2, widthRatio * 18)}px ${Math.max(3, widthRatio * 28)}px rgb(0 0 0 / 45%))`,
                  }}
                />
              ) : null}
            </div>
          ) : (
            <EmptyAsset text="Return to Survey and upload a real storefront photo first." />
          )}
          {!artwork ? (
            <EmptyAsset text="Upload the customer's real Logo or artwork. No placeholder is used." />
          ) : null}
          {!photo ? (
            <div className="stage-form-actions padded">
              <button
                className="button secondary"
                type="button"
                onClick={() => onStageChange("survey")}
              >
                Complete Survey
              </button>
            </div>
          ) : null}
        </article>
        <div className="mockup-control-stack">
          <article className="project-card">
            <div className="project-card-heading">
              <div>
                <h2>AI storefront cleanup</h2>
                <p>
                  Review the removal area, background repair and Original in the
                  Cleanup editor.
                </p>
              </div>
            </div>
            <div className="mockup-controls">
              <p
                className={`accuracy-badge ${cleanup ? "success" : "warning"}`}
              >
                {cleanup
                  ? `Clean plate v${cleanup.id} is in use`
                  : "Original photo is in use. Open the editor to check Cleanup availability."}
              </p>
              <Link
                className="button secondary"
                href={`/projects/${encodeURIComponent(projectId)}/mockups/new?signId=${encodeURIComponent(sign.id)}`}
              >
                {cleanup ? "Review Cleanup / Original" : "Open Cleanup editor"}
              </Link>
            </div>
          </article>
          <article className="project-card">
            <div className="project-card-heading">
              <div>
                <h2>2. Sign specification</h2>
                <p>
                  Drag the Logo on the photo, then fine-tune its dimensions.
                </p>
              </div>
            </div>
            <div className="mockup-controls">
              <Range
                label="Horizontal position"
                value={anchorX}
                min={0.1}
                max={0.9}
                step={0.01}
                onChange={setAnchorX}
              />
              <Range
                label="Vertical position"
                value={anchorY}
                min={0.1}
                max={0.9}
                step={0.01}
                onChange={setAnchorY}
              />
              <Range
                label="Artwork width"
                value={widthRatio}
                min={0.1}
                max={0.8}
                step={0.01}
                onChange={setWidthRatio}
              />
              <Range
                label="Rotation"
                value={rotation}
                min={-15}
                max={15}
                step={0.5}
                onChange={setRotation}
              />
              {measurement ? (
                <label>
                  Exact width (in)
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={widthInches}
                    onChange={(event) =>
                      setWidthInches(Number(event.target.value))
                    }
                  />
                </label>
              ) : (
                <p className="accuracy-badge warning">
                  VISUAL_ONLY · no exact size or firm quote
                </p>
              )}
            </div>
          </article>
          {latestConcept ? (
            <ConceptResults
              concept={latestConcept}
              pricingReady={pricingReadyConceptIds.has(latestConcept.id)}
              assets={renderAssets}
              busy={busy}
              onRefine={() =>
                execute(async () => {
                  const refinedId = await submitMockupCommand({
                    projectId,
                    signId: sign.id,
                    command: "REFINE_CONCEPT",
                    payload: {
                      sourceConceptVersionId: latestConcept.id,
                      brightness: 1.1,
                      shadow: 0.5,
                      bloom: 0.8,
                    },
                  });
                  await renderPersistedConcept(refinedId);
                })
              }
              onAccept={() =>
                execute(async () => {
                  await submitMockupCommand({
                    projectId,
                    signId: sign.id,
                    command: "ACCEPT_CONCEPT",
                    payload: {
                      conceptVersionId: latestConcept.id,
                      note: "Accepted from Project Mockup results",
                    },
                  });
                  onProjectRefresh();
                })
              }
              onPrice={() => onStageChange("proposal")}
            />
          ) : null}
          {error ? (
            <p className="form-message error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </div>
      <ProjectMockupComposition
        projectId={projectId}
        signId={sign.id}
        photoVersionId={photo?.id ?? ""}
        signName={sign.name}
        artworks={artworks}
        signType={latestConcept?.spec.signType ?? null}
        faceColor={faceColor}
        onFaceColorChange={setFaceColor}
        raceway={raceway}
        onRacewayChange={setRaceway}
        nightView={nightView}
        onNightViewChange={setNightView}
        busy={busy}
        onUpload={(file, _mode, photoVersionId) =>
          photoVersionId
            ? execute(() =>
                uploadProjectAsset({
                  projectId,
                  signId: sign.id,
                  photoVersionId,
                  kind: "ARTWORK",
                  file,
                }),
              )
            : Promise.resolve(null)
        }
        onGenerate={() =>
          router.push(
            `/projects/${encodeURIComponent(projectId)}/mockups/new?signId=${encodeURIComponent(sign.id)}`,
          )
        }
      />
    </>
  );
}

function ConceptResults({
  concept,
  pricingReady,
  assets,
  busy,
  onRefine,
  onAccept,
  onPrice,
}: Readonly<{
  concept: MockupSign["concepts"][number];
  pricingReady: boolean;
  assets: readonly { id: string; kind: string; assetUrl: string }[];
  busy: boolean;
  onRefine: () => void;
  onAccept: () => void;
  onPrice: () => void;
}>) {
  const succeeded = concept.renderJobs[0]?.status === "SUCCEEDED";
  return (
    <article className="project-card concept-results">
      <div className="project-card-heading">
        <div>
          <h2>3. Review result</h2>
          <p>
            Concept v{concept.id} · {concept.accuracy.replaceAll("_", " ")}
          </p>
        </div>
      </div>
      <div className="render-result-grid">
        {assets.map((asset) => (
          <figure key={asset.id}>
            <Image
              unoptimized
              width={800}
              height={600}
              src={asset.assetUrl}
              alt={`${asset.kind.toLocaleLowerCase("en-US")} Mockup result`}
            />
            <figcaption>{asset.kind}</figcaption>
          </figure>
        ))}
      </div>
      <div className="stage-form-actions padded">
        <button
          className="button secondary"
          type="button"
          disabled={busy || !succeeded}
          onClick={onRefine}
        >
          Refine lighting
        </button>
        <button
          className="button primary"
          type="button"
          disabled={busy || !succeeded || concept.decision === "ACCEPTED"}
          onClick={onAccept}
        >
          {concept.decision === "ACCEPTED"
            ? "Concept accepted"
            : "Accept concept"}
        </button>
        <button
          className="button secondary"
          type="button"
          disabled={!pricingReady}
          onClick={onPrice}
        >
          Calculate price
        </button>
      </div>
      {concept.accuracy !== "FIELD_CALIBRATED" ? (
        <p className="form-message">
          Visual review is available. Calibrate the Survey before firm pricing.
        </p>
      ) : null}
    </article>
  );
}
function UploadButton({
  label,
  accept,
  disabled,
  onFile,
}: Readonly<{
  label: string;
  accept: string;
  disabled: boolean;
  onFile: (file: File) => void;
}>) {
  return (
    <label
      className={`button secondary upload-button${disabled ? " disabled" : ""}`}
    >
      {label}
      <input
        className="sr-only"
        type="file"
        accept={accept}
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.currentTarget.value = "";
        }}
      />
    </label>
  );
}
function EmptyAsset({ text }: Readonly<{ text: string }>) {
  return (
    <div className="empty-asset">
      <strong>Real asset required</strong>
      <span>{text}</span>
    </div>
  );
}
function Range({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: Readonly<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}>) {
  return (
    <label>
      {label}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}
function AccuracyBadge({
  measurement,
}: Readonly<{ measurement: MockupSign["measurements"][number] | null }>) {
  return (
    <p
      className={`accuracy-badge${measurement?.accuracy === "FIELD_CALIBRATED" ? " success" : " warning"}`}
    >
      {measurement
        ? `${measurement.accuracy.replaceAll("_", " ")} · ${measurement.verificationErrorPercent}% verification error`
        : "VISUAL_ONLY · no reference scale saved"}
    </p>
  );
}
