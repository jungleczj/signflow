"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { SurveyPhotoEditor } from "../../../survey-photo-editor";
import type {
  ProcessPhotoInput,
  SurveyPhotoMeasurementInput,
} from "../../../survey-photo-dialog";
import type { MockupAsset } from "../../../../../../src/lib/projects/mockup-read-model";
import {
  loadSurveyPhotoDetail,
  processSurveyPhoto,
  removeSurveyPhotoMeasurement,
  restoreSurveyPhotoEnhancement,
  restoreSurveyPhotoSquareUp,
  saveSurveyPhotoMeasurement,
  type SurveyPhotoDetailRecord,
} from "../../../../../../src/lib/projects/survey-photo-client";
import {
  surveyPhotoEditorMode,
  surveyPhotoEditorPath,
} from "./survey-photo-edit-navigation";
import styles from "./survey-photo-edit-page.module.css";

export function SurveyPhotoEditPage({
  projectId,
  photoId,
}: Readonly<{ projectId: string; photoId: string }>) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mode = surveyPhotoEditorMode(searchParams.get("mode"));
  const titleId = useId();
  const descriptionId = useId();
  const [record, setRecord] = useState<SurveyPhotoDetailRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [measurementPrompt, setMeasurementPrompt] = useState(false);
  const [editorEpoch, setEditorEpoch] = useState(0);
  const measurementPromptDialog = useRef<HTMLDialogElement>(null);
  const measurementPromptPrimary = useRef<HTMLButtonElement>(null);
  const measurementPromptSecondary = useRef<HTMLButtonElement>(null);
  const measurementPromptReturnFocus = useRef<HTMLElement | null>(null);

  const reload = useCallback(async () => {
    const next = await loadSurveyPhotoDetail(projectId, photoId);
    setRecord(next);
    return next;
  }, [projectId, photoId]);

  useEffect(() => {
    let active = true;
    void loadSurveyPhotoDetail(projectId, photoId)
      .then((next) => {
        if (active) {
          setRecord(next);
          setError(null);
        }
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "SURVEY_PHOTO_DETAIL_FAILED",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [projectId, photoId]);

  useEffect(() => {
    const dialog = measurementPromptDialog.current;
    if (!dialog || !measurementPrompt) return;
    if (!dialog.open) dialog.showModal();
    measurementPromptPrimary.current?.focus();
  }, [measurementPrompt]);

  function backToPhoto() {
    router.replace(`/projects/${projectId}?stage=survey&photoId=${photoId}`);
  }

  function closeMeasurementPrompt() {
    setMeasurementPrompt(false);
    requestAnimationFrame(() => {
      const returnFocus = measurementPromptReturnFocus.current;
      if (returnFocus?.isConnected) {
        returnFocus.focus();
        return;
      }
      document
        .querySelector<HTMLButtonElement>("[data-square-up-apply]")
        ?.focus();
    });
  }

  function constrainPromptFocus(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    if (
      event.shiftKey &&
      document.activeElement === measurementPromptPrimary.current
    ) {
      event.preventDefault();
      measurementPromptSecondary.current?.focus();
    } else if (
      !event.shiftKey &&
      document.activeElement === measurementPromptSecondary.current
    ) {
      event.preventDefault();
      measurementPromptPrimary.current?.focus();
    }
  }

  async function run(
    action: (current: SurveyPhotoDetailRecord) => Promise<void>,
    after?: () => void,
  ) {
    if (!record || busy) return;
    setBusy(true);
    setError(null);
    try {
      await action(record);
      await reload();
      after?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "SURVEY_PHOTO_FAILED");
    } finally {
      setBusy(false);
    }
  }

  if (loading)
    return (
      <main className={styles.state} role="status">
        Loading survey photo…
      </main>
    );
  if (!record)
    return (
      <main className={styles.state} role="alert">
        {error ?? "Survey photo unavailable."}{" "}
        <button type="button" onClick={backToPhoto}>
          Back to Survey
        </button>
      </main>
    );

  const asset: MockupAsset = {
    id: record.currentPhotoVersionId,
    originalPhotoVersionId: photoId,
    hash: "",
    contentType: "image/jpeg",
    widthPixels: null,
    heightPixels: null,
    createdAt: "",
    assetUrl: record.currentAssetUrl,
  };

  return (
    <main className={styles.page} data-testid="survey-photo-immersive-editor">
      <SurveyPhotoEditor
        key={`${mode}:${record.currentPhotoVersionId}:${editorEpoch}`}
        titleId={titleId}
        descriptionId={descriptionId}
        photo={asset}
        currentProcessingKind={record.currentProcessingKind}
        originalAssetUrl={record.detail.originalAssetUrl}
        enhancementComparison={record.enhancementComparison}
        mode={mode}
        measurements={record.detail.measurements.filter(
          (item) => item.photoVersionId === asset.id,
        )}
        busy={busy}
        error={error}
        onBack={backToPhoto}
        onProcess={(input: ProcessPhotoInput) => {
          const returnFocus = document.activeElement;
          void run(
            (current) =>
              processSurveyPhoto(
                projectId,
                photoId,
                current.stateVersion,
                input,
              ),
            () => {
              if (input.operation === "SQUARE_UP") {
                measurementPromptReturnFocus.current =
                  returnFocus instanceof HTMLElement ? returnFocus : null;
                setMeasurementPrompt(true);
              }
            },
          );
        }}
        onSaveMeasurement={(input: SurveyPhotoMeasurementInput) =>
          void run(
            (current) =>
              saveSurveyPhotoMeasurement(
                projectId,
                photoId,
                current.stateVersion,
                input,
              ),
            () => setEditorEpoch((value) => value + 1),
          )
        }
        onRemoveMeasurement={(measurementId: string) =>
          void run(
            (current) =>
              removeSurveyPhotoMeasurement(
                projectId,
                photoId,
                current.stateVersion,
                measurementId,
              ),
            () => setEditorEpoch((value) => value + 1),
          )
        }
        onRestore={() =>
          void run((current) =>
            restoreSurveyPhotoEnhancement(
              projectId,
              photoId,
              current.stateVersion,
            ),
          )
        }
        onRestoreSquareUp={() =>
          void run((current) =>
            restoreSurveyPhotoSquareUp(
              projectId,
              photoId,
              current.stateVersion,
            ),
          )
        }
      />
      {measurementPrompt ? (
        <dialog
          ref={measurementPromptDialog}
          className={styles.prompt}
          aria-labelledby={`${titleId}-measurement-prompt-title`}
          aria-describedby={`${descriptionId}-measurement-prompt-description`}
          onCancel={(event) => {
            event.preventDefault();
            closeMeasurementPrompt();
          }}
          onKeyDown={constrainPromptFocus}
        >
          <h2 id={`${titleId}-measurement-prompt-title`}>Add a measurement</h2>
          <p id={`${descriptionId}-measurement-prompt-description`}>
            This photo is squared up. Add the core measurement line next.
          </p>
          <div>
            <button
              ref={measurementPromptPrimary}
              type="button"
              onClick={() => {
                setMeasurementPrompt(false);
                router.replace(
                  surveyPhotoEditorPath(projectId, photoId, "measure"),
                );
              }}
            >
              Add measurement line
            </button>
            <button
              ref={measurementPromptSecondary}
              type="button"
              onClick={closeMeasurementPrompt}
            >
              No thanks
            </button>
          </div>
        </dialog>
      ) : null}
    </main>
  );
}
