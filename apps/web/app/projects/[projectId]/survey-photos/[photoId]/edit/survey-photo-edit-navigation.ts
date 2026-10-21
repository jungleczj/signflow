export type SurveyPhotoEditorMode = "square" | "measure" | "enhance";

export function surveyPhotoEditorMode(
  value: string | readonly string[] | null | undefined,
): SurveyPhotoEditorMode {
  return value === "square" || value === "enhance" ? value : "measure";
}

export function surveyPhotoEditorPath(
  projectId: string,
  photoId: string,
  mode: SurveyPhotoEditorMode,
): string {
  return `/projects/${projectId}/survey-photos/${photoId}/edit?mode=${mode}`;
}

export function surveyPhotoEditorSignInPath(editorPath: string): string {
  return `/login?next=${encodeURIComponent(editorPath)}`;
}
