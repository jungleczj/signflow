"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { checkProgress, type ChecklistSnapshot } from "@signflow/workflow-core";

import type {
  MockupAsset,
  MockupSign,
  MockupWorkspace,
} from "../../../src/lib/projects/mockup-read-model";
import {
  loadSurveyPhotoDetail,
  saveSurveyPhotoState,
  type SurveyPhotoDetailRecord,
} from "../../../src/lib/projects/survey-photo-client";
import { SignPinIcon, type SignAppearance } from "../sign-map-editor";
import styles from "./project-survey-reference.module.css";
import {
  hasCoreMeasurement,
  SurveyPhotoDialog,
  SurveyPhotoWithMeasurements,
  type SurveyPhotoMeasurement,
} from "./survey-photo-dialog";
import { SurveyStatusDialog } from "./survey-status-dialog";
import { isSurveyPhotoReady } from "./survey-status-model";

type Props = Readonly<{
  projectName: string;
  projectStatusLabel?: string;
  projectId: string;
  address: string;
  signs: readonly SignAppearance[];
  assets: MockupWorkspace | null;
  busy: boolean;
  error: string | null;
  onUpload: (signId: string, files: FileList | File[]) => void;
  onOpenSign: (signId: string, photoId?: string) => void;
  onBack: () => void;
  onPhotoChanged: () => Promise<void>;
  emptySigns?: ReactNode;
  checklist?: Readonly<{
    snapshot: ChecklistSnapshot | null;
    loading: boolean;
    error: string | null;
    pendingKeys: readonly string[];
    savingKeys: readonly string[];
    onOpen: () => void;
    onChange: (key: string, checked: boolean) => void;
    onRetry: () => void;
  }>;
}>;

export function ProjectSurveyReference({
  projectName,
  projectStatusLabel,
  projectId,
  address,
  signs,
  assets,
  busy,
  error,
  onUpload,
  onOpenSign,
  onBack,
  onPhotoChanged,
  checklist,
  emptySigns,
}: Props) {
  const [statusOpen, setStatusOpen] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const [selectedPhoto, setSelectedPhoto] = useState<{
    originalPhotoVersionId: string;
  } | null>(null);
  const [photoDetail, setPhotoDetail] =
    useState<SurveyPhotoDetailRecord | null>(null);
  const [photoDetailError, setPhotoDetailError] = useState<string | null>(null);
  const [thumbnailDetails, setThumbnailDetails] = useState<
    Readonly<Record<string, SurveyPhotoDetailRecord | null>>
  >({});
  const thumbnailLoadSequence = useRef(0);
  const photoLoadSequence = useRef(0);
  const dismissedPhotoId = useRef<string | null>(null);
  const photoTrigger = useRef<HTMLButtonElement | null>(null);
  const statusTrigger = useRef<HTMLButtonElement>(null);
  const signsHeading = useRef<HTMLHeadingElement>(null);
  const [generalFiles, setGeneralFiles] = useState<readonly File[] | null>(
    null,
  );
  const generalInput = useRef<HTMLInputElement>(null);
  const generalCapture = useRef<HTMLInputElement>(null);
  const generalTrigger = useRef<HTMLButtonElement>(null);
  const assignDialog = useRef<HTMLDialogElement>(null);
  const signAssets = new Map(
    assets?.signs.map((sign) => [sign.id, sign]) ?? [],
  );
  const selectedSignAssets = assets?.signs.find((sign) =>
    sign.photos.some(
      (photo) =>
        (photo.originalPhotoVersionId ?? photo.id) ===
        selectedPhoto?.originalPhotoVersionId,
    ),
  );
  const selectedSign = signs.find((sign) => sign.id === selectedSignAssets?.id);
  const selectedPhotoIndex =
    selectedSignAssets?.photos.findIndex(
      (photo) =>
        (photo.originalPhotoVersionId ?? photo.id) ===
        selectedPhoto?.originalPhotoVersionId,
    ) ?? -1;
  const selectedPhotoAsset =
    selectedPhotoIndex >= 0
      ? selectedSignAssets?.photos[selectedPhotoIndex]
      : undefined;
  const photoCount = signs.reduce(
    (count, sign) => count + (signAssets.get(sign.id)?.photos.length ?? 0),
    0,
  );
  const photoEvidenceBySign = new Map(
    signs.map((sign) => {
      const signAssetsForPhoto = signAssets.get(sign.id);
      return [
        sign.id,
        (signAssetsForPhoto?.photos ?? []).map((photo) =>
          surveyPhotoEvidence(
            photo,
            signAssetsForPhoto,
            thumbnailDetails[photo.originalPhotoVersionId ?? photo.id],
          ),
        ),
      ] as const;
    }),
  );
  const readyBySign = new Map(
    signs.map((sign) => [
      sign.id,
      photoEvidenceBySign.get(sign.id)?.some((photo) => photo.ready) ?? false,
    ]),
  );
  const evidence = {
    ready: [...readyBySign.values()].filter(Boolean).length,
    total: signs.length,
  };
  const readyCount = evidence.ready;
  const checks = checklist?.snapshot
    ? checkProgress(checklist.snapshot.items)
    : null;
  const nextCheck = checklist?.snapshot?.items.find((item) => !item.checked);
  const activePhotos = useMemo(
    () => assets?.signs.flatMap((entry) => entry.photos) ?? [],
    [assets],
  );

  useEffect(() => {
    const sequence = ++thumbnailLoadSequence.current;
    const activeIds = new Set(
      activePhotos.map((photo) => photo.originalPhotoVersionId ?? photo.id),
    );
    setThumbnailDetails((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([rootId]) => activeIds.has(rootId)),
      ),
    );
    if (activePhotos.length === 0) {
      return;
    }
    void Promise.all(
      activePhotos.map(async (photo) => {
        const originalId = photo.originalPhotoVersionId ?? photo.id;
        try {
          const record = await loadSurveyPhotoDetail(projectId, originalId);
          return [originalId, record] as const;
        } catch {
          return [originalId, null] as const;
        }
      }),
    ).then((entries) => {
      if (thumbnailLoadSequence.current !== sequence) return;
      setThumbnailDetails((current) => mergeThumbnailDetails(current, entries));
    });
    return () => {
      if (thumbnailLoadSequence.current === sequence) {
        thumbnailLoadSequence.current += 1;
      }
    };
  }, [activePhotos, projectId]);

  useEffect(() => {
    const photoId = searchParams.get("photoId");
    if (
      !photoId ||
      photoId === dismissedPhotoId.current ||
      selectedPhoto ||
      !assets
    )
      return;
    const exists = assets.signs.some((sign) =>
      sign.photos.some(
        (photo) => (photo.originalPhotoVersionId ?? photo.id) === photoId,
      ),
    );
    if (exists) setSelectedPhoto({ originalPhotoVersionId: photoId });
  }, [assets, searchParams, selectedPhoto]);

  useEffect(() => {
    const dialog = assignDialog.current;
    if (!dialog) return;
    if (generalFiles && !dialog.open) dialog.showModal();
    if (!generalFiles && dialog.open) dialog.close();
  }, [generalFiles]);

  useEffect(() => {
    if (!selectedPhoto) return;
    const sequence = ++photoLoadSequence.current;
    setPhotoDetail(null);
    setPhotoDetailError(null);
    void loadSurveyPhotoDetail(projectId, selectedPhoto.originalPhotoVersionId)
      .then((record) => {
        if (photoLoadSequence.current === sequence) {
          setPhotoDetail(record);
          setThumbnailDetails((current) =>
            mergeThumbnailDetails(current, [
              [selectedPhoto.originalPhotoVersionId, record],
            ]),
          );
        }
      })
      .catch((reason) => {
        if (photoLoadSequence.current === sequence)
          setPhotoDetailError(
            reason instanceof Error
              ? reason.message
              : "SURVEY_PHOTO_DETAIL_FAILED",
          );
      });
    return () => {
      photoLoadSequence.current += 1;
    };
  }, [projectId, selectedPhoto]);

  function closePhoto() {
    const originalPhotoVersionId = selectedPhoto?.originalPhotoVersionId;
    dismissedPhotoId.current = originalPhotoVersionId ?? null;
    setSelectedPhoto(null);
    setPhotoDetail(null);
    setPhotoDetailError(null);
    if (searchParams.get("photoId"))
      router.replace(`/projects/${projectId}?stage=survey`);
    requestAnimationFrame(() => {
      const currentThumbnail = originalPhotoVersionId
        ? document.querySelector<HTMLButtonElement>(
            `[data-survey-photo-original-id="${originalPhotoVersionId}"]`,
          )
        : null;
      (
        currentThumbnail ??
        (photoTrigger.current?.isConnected ? photoTrigger.current : null) ??
        signsHeading.current
      )?.focus({ preventScroll: true });
    });
  }

  async function mutatePhoto(
    operation: (
      record: SurveyPhotoDetailRecord,
      originalPhotoVersionId: string,
    ) => Promise<void>,
    reloadDetail = true,
  ) {
    if (!selectedPhoto || !photoDetail)
      throw new Error("SURVEY_PHOTO_DETAIL_UNAVAILABLE");
    const originalPhotoVersionId = selectedPhoto.originalPhotoVersionId;
    await operation(photoDetail, originalPhotoVersionId);
    await onPhotoChanged();
    if (reloadDetail) {
      const next = await loadSurveyPhotoDetail(
        projectId,
        originalPhotoVersionId,
      );
      setPhotoDetail(next);
      setThumbnailDetails((current) =>
        mergeThumbnailDetails(current, [[originalPhotoVersionId, next]]),
      );
    } else {
      closePhoto();
    }
  }

  function chooseGeneralFiles(files: FileList | File[]) {
    const selected = Array.from(files);
    if (selected.length > 0) setGeneralFiles(selected);
  }

  function closeAssignment() {
    setGeneralFiles(null);
    requestAnimationFrame(() =>
      generalTrigger.current?.focus({ preventScroll: true }),
    );
  }

  return (
    <section
      className={styles.page}
      data-testid="project-survey-drilldown"
      aria-label="Edit Survey"
    >
      <header className={styles.pageHeader} data-purpose="survey-title-info">
        <button
          className={styles.back}
          type="button"
          onClick={onBack}
          aria-label="Back to Project"
        >
          <Icon name="back" /> Back to Project
        </button>
        <h1>Edit Survey</h1>
        <strong>{projectName}</strong>
        {projectStatusLabel ? (
          <p className={styles.projectStatus}>Project status: {projectStatusLabel}</p>
        ) : null}
        <p className={styles.address}>
          <Icon name="location" />
          {address || "Project address not provided"}
        </p>
      </header>

      <section
        className={styles.checklist}
        data-purpose="pm-checklist-card"
        aria-labelledby="survey-checklist-heading"
      >
        <div className={styles.checklistMain}>
          <span className={styles.checklistBadge} aria-hidden="true">
            {checks ? `${checks.completed}/${checks.total}` : "—"}
          </span>
          <div>
            <div className={styles.checklistHeading}>
              <h2 id="survey-checklist-heading">PM checklist</h2>
              <span className={styles.unconfigured}>
                {checks
                  ? `${checks.completed}/${checks.total} complete`
                  : checklist?.loading
                    ? "Loading"
                    : "Unavailable"}
              </span>
            </div>
            <p>
              {checks
                ? nextCheck
                  ? `Next: ${nextCheck.label}`
                  : "All checks complete"
                : checklist?.loading
                  ? "Loading checklist…"
                  : "Open to review survey status"}
            </p>
            <div className={styles.chips}>
              <span>
                PM {checks ? `${checks.completed}/${checks.total}` : "—"}
              </span>
              <span>Signs {signs.length}</span>
              <span>
                {photoCount === 0
                  ? "No photos"
                  : `${photoCount} photo${photoCount === 1 ? "" : "s"}`}
              </span>
            </div>
          </div>
        </div>
        <button
          ref={statusTrigger}
          className={styles.openPm}
          type="button"
          onClick={() => {
            setStatusOpen(true);
            checklist?.onOpen();
          }}
        >
          Open <Icon name="chevron" />
        </button>
      </section>

      <section
        className={styles.photos}
        data-purpose="photos-overview-container"
        aria-labelledby="survey-photos-heading"
      >
        <div className={styles.photosHeading}>
          <h2 id="survey-photos-heading">Photos ({photoCount})</h2>
          <p>
            Upload photos of the installation location. You can add markups
            after uploading.
          </p>
        </div>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        {busy ? (
          <p className={styles.busy} role="status">
            Saving survey photos…
          </p>
        ) : null}

        <div className={styles.metrics} aria-label="Survey evidence summary">
          <Metric label="Ready Signs" value={readyCount} total={signs.length} />
          <Metric
            label="Needs Sign Evidence"
            value={signs.length - readyCount}
          />
          <div className={styles.metric}>
            <span>Flagged Exceptions</span>
            <strong aria-label="Not available">—</strong>
          </div>
        </div>

        <div className={styles.general}>
          <div className={styles.generalHeading}>
            <div>
              <h3>General project photos</h3>
              <p>
                Choose a Sign for each upload. Photos are not stored as
                project-wide evidence.
              </p>
            </div>
            <button
              className={styles.smallButton}
              type="button"
              disabled={busy || signs.length === 0}
              onClick={() => generalCapture.current?.click()}
            >
              <Icon name="camera" />
              Take Photo
            </button>
          </div>
          <input
            ref={generalInput}
            className={styles.fileInput}
            type="file"
            accept="image/png,image/jpeg"
            disabled={busy}
            multiple
            aria-label="Choose general project photos"
            onChange={(event) => {
              chooseGeneralFiles(event.currentTarget.files ?? []);
              event.currentTarget.value = "";
            }}
          />
          <input
            ref={generalCapture}
            className={styles.fileInput}
            type="file"
            accept="image/png,image/jpeg"
            disabled={busy}
            capture="environment"
            aria-label="Take a general project photo"
            onChange={(event) => {
              chooseGeneralFiles(event.currentTarget.files ?? []);
              event.currentTarget.value = "";
            }}
          />
          <button
            ref={generalTrigger}
            className={styles.dropzone}
            type="button"
            disabled={busy || signs.length === 0}
            onClick={() => generalInput.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              if (!busy && signs.length > 0)
                chooseGeneralFiles(event.dataTransfer.files);
            }}
          >
            <span className={styles.uploadIcon}>
              <Icon name="upload" />
            </span>
            <strong>Drag and drop files here</strong>
            <span>
              or <em>click to browse</em>
            </span>
          </button>
          {signs.length === 0 ? (
            <p className={styles.helper}>
              Add a Sign before uploading survey photos.
            </p>
          ) : null}
        </div>

        <div className={styles.signsHeading}>
          <h2 ref={signsHeading} tabIndex={-1}>
            Project signs
          </h2>
          <p>Capture photos and field evidence per Sign.</p>
        </div>
        {signs.length === 0 ? (
          (emptySigns ?? (
            <p className={styles.empty}>
              No Signs are available for this Project yet.
            </p>
          ))
        ) : (
          <div className={styles.signList}>
            {signs.map((sign) => (
              <SurveySignCard
                key={sign.id}
                sign={sign}
                photos={photoEvidenceBySign.get(sign.id) ?? []}
                ready={readyBySign.get(sign.id) ?? false}
                busy={busy}
                onUpload={onUpload}
                onOpenSign={onOpenSign}
                onOpenPhoto={(_signId, originalPhotoVersionId, trigger) => {
                  photoTrigger.current = trigger;
                  dismissedPhotoId.current = null;
                  setSelectedPhoto({ originalPhotoVersionId });
                }}
              />
            ))}
          </div>
        )}
      </section>

      <SurveyStatusDialog
        open={statusOpen}
        snapshot={checklist?.snapshot ?? null}
        loading={checklist?.loading ?? false}
        error={checklist?.error ?? null}
        pendingKeys={checklist?.pendingKeys ?? []}
        savingKeys={checklist?.savingKeys ?? []}
        evidence={{
          ...evidence,
          firstMissingLabel:
            signs.find((sign) => !readyBySign.get(sign.id))?.pinLabel ?? null,
        }}
        onChange={(key, checked) => checklist?.onChange(key, checked)}
        onRetry={() => checklist?.onRetry()}
        onClose={() => {
          setStatusOpen(false);
          requestAnimationFrame(() => statusTrigger.current?.focus());
        }}
        onReview={() => {
          setStatusOpen(false);
          requestAnimationFrame(() => {
            signsHeading.current?.focus();
            signsHeading.current?.scrollIntoView({ block: "center" });
          });
        }}
      />

      {selectedPhoto && !photoDetail && !photoDetailError ? (
        <p role="status" className={styles.busy}>
          Loading survey photo details…
        </p>
      ) : null}
      {selectedPhoto && photoDetailError ? (
        <p role="alert" className={styles.error}>
          Photo details unavailable: {photoDetailError}{" "}
          <button type="button" onClick={closePhoto}>
            Dismiss
          </button>
        </p>
      ) : null}
      {selectedSign && selectedPhotoAsset && photoDetail ? (
        <SurveyPhotoDialog
          photo={selectedPhotoAsset}
          photoNumber={selectedPhotoIndex + 1}
          sign={selectedSign}
          signs={signs}
          calibrated={
            photoEvidenceBySign
              .get(selectedSign.id)
              ?.find(
                (evidence) =>
                  (evidence.photo.originalPhotoVersionId ??
                    evidence.photo.id) ===
                  (selectedPhotoAsset.originalPhotoVersionId ??
                    selectedPhotoAsset.id),
              )?.ready ?? false
          }
          detail={photoDetail.detail}
          onClose={closePhoto}
          onAssignSign={(signId) =>
            mutatePhoto((record, originalId) =>
              saveSurveyPhotoState(projectId, originalId, record.stateVersion, {
                signId,
              }),
            )
          }
          onSaveDirection={(direction) =>
            mutatePhoto((record, originalId) =>
              saveSurveyPhotoState(projectId, originalId, record.stateVersion, {
                facadeDirection: direction,
              }),
            )
          }
          onSaveNotes={(notes) =>
            mutatePhoto((record, originalId) =>
              saveSurveyPhotoState(projectId, originalId, record.stateVersion, {
                note: notes,
              }),
            )
          }
          onOpenEditor={(mode) =>
            router.push(
              `/projects/${projectId}/survey-photos/${selectedPhotoAsset.originalPhotoVersionId ?? selectedPhotoAsset.id}/edit?mode=${mode}`,
            )
          }
          onRemovePhoto={() =>
            mutatePhoto(
              (record, originalId) =>
                saveSurveyPhotoState(
                  projectId,
                  originalId,
                  record.stateVersion,
                  { removed: true },
                ),
              false,
            )
          }
        />
      ) : null}

      <dialog
        ref={assignDialog}
        className={styles.dialog}
        aria-labelledby="survey-assign-title"
        onCancel={(event) => {
          event.preventDefault();
          closeAssignment();
        }}
        onClose={(event) => {
          if (!event.currentTarget.open) setGeneralFiles(null);
        }}
      >
        <h2 id="survey-assign-title">Choose a Sign for these photos</h2>
        <p>Survey photos need a Sign before they can be saved.</p>
        <div className={styles.dialogSigns}>
          {signs.map((sign) => (
            <button
              key={sign.id}
              type="button"
              disabled={busy}
              onClick={() => {
                if (generalFiles) onUpload(sign.id, [...generalFiles]);
                closeAssignment();
              }}
            >
              <SignPinIcon
                color={sign.color}
                shape={sign.shape}
                border={sign.border}
                label={sign.pinLabel}
              />
              {sign.name}
            </button>
          ))}
        </div>
        <button
          className={styles.dialogCancel}
          type="button"
          onClick={closeAssignment}
        >
          Cancel
        </button>
      </dialog>
    </section>
  );
}

function SurveySignCard({
  sign,
  photos,
  ready,
  busy,
  onUpload,
  onOpenSign,
  onOpenPhoto,
}: Readonly<{
  sign: SignAppearance;
  photos: readonly SurveyPhotoEvidence[];
  ready: boolean;
  busy: boolean;
  onUpload: Props["onUpload"];
  onOpenSign: Props["onOpenSign"];
  onOpenPhoto: (
    signId: string,
    photoId: string,
    trigger: HTMLButtonElement,
  ) => void;
}>) {
  const browseInput = useRef<HTMLInputElement>(null);
  const captureInput = useRef<HTMLInputElement>(null);
  const status = ready
    ? "Ready"
    : photos.length > 0
      ? "Needs calibration"
      : "Needs photo";
  return (
    <article
      className={`${styles.signCard} ${ready ? styles.readyCard : ""}`}
      data-testid="survey-sign-card"
      data-sign-id={sign.id}
    >
      <div className={styles.signInfo}>
        <div>
          <div className={styles.signTitle}>
            <SignPinIcon
              color={sign.color}
              shape={sign.shape}
              border={sign.border}
              label={sign.pinLabel}
            />
            <h3>
              <button
                type="button"
                aria-label={`Open ${sign.name} survey`}
                onClick={() => onOpenSign(sign.id)}
              >
                {sign.name}
              </button>
            </h3>
            <UnavailableAction label="Rename sign" icon="edit" />
          </div>
          <div className={styles.signStatus}>
            <span className={ready ? styles.readyStatus : styles.needsStatus}>
              {status}
            </span>
            <span>
              {photos.length} photo{photos.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>
        <div className={styles.signActions}>
          <UnavailableAction label="Add field note" icon="note" />
          <button
            className={styles.takePhoto}
            type="button"
            disabled={busy}
            onClick={() => captureInput.current?.click()}
          >
            <Icon name="camera" />
            Take Photo
          </button>
          <UnavailableAction label="Defer to later" />
          <UnavailableAction label="Unable to survey" />
        </div>
      </div>
      <div className={styles.signEvidence}>
        <input
          ref={browseInput}
          className={styles.fileInput}
          type="file"
          accept="image/png,image/jpeg"
          disabled={busy}
          multiple
          aria-label={`Choose photos for ${sign.name}`}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            if (files.length) onUpload(sign.id, files);
            event.currentTarget.value = "";
          }}
        />
        <input
          ref={captureInput}
          className={styles.fileInput}
          type="file"
          accept="image/png,image/jpeg"
          disabled={busy}
          capture="environment"
          aria-label={`Take a photo for ${sign.name}`}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            if (files.length) onUpload(sign.id, files);
            event.currentTarget.value = "";
          }}
        />
        <button
          className={styles.signDropzone}
          type="button"
          disabled={busy}
          onClick={() => browseInput.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            if (!busy) {
              const files = Array.from(event.dataTransfer.files);
              if (files.length) onUpload(sign.id, files);
            }
          }}
        >
          <span className={styles.uploadIcon}>
            <Icon name="upload" />
          </span>
          <strong>Add photos to {sign.pinLabel || sign.name}</strong>
          <span>
            Drag here or <em>click to browse</em>
          </span>
        </button>
        {photos.length > 0 ? (
          <div className={styles.photoGrid} aria-label={`${sign.name} photos`}>
            {photos.map((evidence, index) => {
              const photo = evidence.photo;
              const originalPhotoVersionId =
                photo.originalPhotoVersionId ?? photo.id;
              const measurements = evidence.measurements;
              const measurementState = evidence.hasCoreMeasurement
                ? ", measurement saved"
                : measurements === undefined
                  ? ""
                  : ", Add measurement";
              return (
                <button
                  key={photo.id}
                  data-survey-photo-original-id={originalPhotoVersionId}
                  type="button"
                  onClick={(event) =>
                    onOpenPhoto(
                      sign.id,
                      originalPhotoVersionId,
                      event.currentTarget,
                    )
                  }
                  aria-label={`Open ${sign.name} photo ${index + 1}${measurementState}`}
                >
                  <SurveyPhotoWithMeasurements
                    photo={photo}
                    alt={`${sign.name} survey photo ${index + 1}`}
                    measurements={measurements}
                    variant="thumbnail"
                  />
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </article>
  );
}

type SurveyPhotoEvidence = Readonly<{
  photo: MockupAsset;
  measurements?: readonly SurveyPhotoMeasurement[];
  hasCoreMeasurement: boolean;
  ready: boolean;
}>;

function mergeThumbnailDetails(
  current: Readonly<Record<string, SurveyPhotoDetailRecord | null>>,
  entries: readonly (readonly [string, SurveyPhotoDetailRecord | null])[],
): Readonly<Record<string, SurveyPhotoDetailRecord | null>> {
  const next = { ...current };
  for (const [rootId, record] of entries) {
    const previous = next[rootId];
    if (
      previous &&
      (!record ||
        previous.stateVersion > record.stateVersion ||
        BigInt(previous.currentPhotoVersionId) >
          BigInt(record.currentPhotoVersionId))
    )
      continue;
    next[rootId] = record;
  }
  return next;
}

function surveyPhotoEvidence(
  photo: MockupAsset,
  sign: MockupSign | undefined,
  detail: SurveyPhotoDetailRecord | null | undefined,
): SurveyPhotoEvidence {
  const projectedCoreMeasurement = isSurveyPhotoReady(sign, photo.id);
  if (detail === undefined || detail === null)
    return {
      photo,
      hasCoreMeasurement: projectedCoreMeasurement,
      ready: projectedCoreMeasurement,
    };
  if (BigInt(detail.currentPhotoVersionId) < BigInt(photo.id)) {
    return {
      photo,
      measurements: projectedCoreMeasurement ? undefined : [],
      hasCoreMeasurement: projectedCoreMeasurement,
      ready: projectedCoreMeasurement,
    };
  }
  const originalPhotoVersionId = photo.originalPhotoVersionId ?? photo.id;
  const measurements = detail.detail.measurements.filter(
    (measurement) =>
      measurement.photoVersionId === detail.currentPhotoVersionId,
  );
  const hasCore = hasCoreMeasurement(measurements);
  return {
    photo: {
      ...photo,
      id: detail.currentPhotoVersionId,
      originalPhotoVersionId,
      assetUrl: detail.currentAssetUrl,
    },
    measurements,
    hasCoreMeasurement: hasCore,
    ready: detail.detail.assignedSignId === sign?.id && hasCore,
  };
}

function Metric({
  label,
  value,
  total,
}: Readonly<{ label: string; value: number; total?: number }>) {
  return (
    <div className={styles.metric}>
      <span>{label}</span>
      <strong>
        {value}
        {total !== undefined ? <small>/{total}</small> : null}
      </strong>
    </div>
  );
}

function UnavailableAction({
  label,
  icon,
}: Readonly<{ label: string; icon?: "edit" | "note" }>) {
  return (
    <button
      className={icon === "edit" ? styles.rename : styles.unavailable}
      type="button"
      aria-disabled="true"
      disabled
      title={`${label} is not available yet`}
    >
      {icon ? <Icon name={icon} /> : null}
      {icon === "edit" ? <span className={styles.srOnly}>{label}</span> : label}
    </button>
  );
}

function Icon({
  name,
}: Readonly<{
  name: "back" | "location" | "chevron" | "camera" | "upload" | "edit" | "note";
}>) {
  const paths = {
    back: <path d="M10 19 3 12l7-7M3 12h18" />,
    location: (
      <>
        <path d="M18 10c0 5-6 11-6 11S6 15 6 10a6 6 0 1 1 12 0Z" />
        <circle cx="12" cy="10" r="2" />
      </>
    ),
    chevron: <path d="m9 5 7 7-7 7" />,
    camera: (
      <>
        <path d="M3 9a2 2 0 0 1 2-2h2l2-3h6l2 3h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9Z" />
        <circle cx="12" cy="13" r="3" />
      </>
    ),
    upload: (
      <>
        <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M8 8l4-4 4 4M12 4v12" />
      </>
    ),
    edit: (
      <>
        <path d="m4 20 4-1 11-11a2 2 0 0 0-3-3L5 16l-1 4ZM14 6l4 4" />
      </>
    ),
    note: (
      <>
        <path d="M7 3h8l4 4v14H5V3h2ZM15 3v4h4M8 12h8M8 16h7" />
      </>
    ),
  };
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
