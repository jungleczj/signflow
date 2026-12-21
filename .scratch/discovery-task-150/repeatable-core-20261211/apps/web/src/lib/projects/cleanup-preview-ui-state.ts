export type CleanupPreviewUiCandidate = Readonly<{
  assetUrl: string;
  width: number;
  height: number;
  label: string;
  confidence: number;
  maskMarginPx: number;
  continuationId: string;
  qaPassed: boolean;
  reviewed: boolean;
}>;

export type CleanupPreviewUiState = Readonly<{
  candidate: CleanupPreviewUiCandidate | null;
  applied: boolean;
  continuationId: string | null;
}>;

export type CleanupPreviewUiAction =
  | { type: "PREVIEW_READY"; candidate: CleanupPreviewUiCandidate }
  | { type: "APPLY" }
  | { type: "RESTORE" }
  | { type: "DISCARD" }
  | { type: "CONTINUATION_INVALID" }
  | { type: "SET_REVIEWED"; reviewed: boolean }
  | { type: "RESET" };

export const INITIAL_CLEANUP_PREVIEW_UI_STATE: CleanupPreviewUiState = {
  candidate: null,
  applied: false,
  continuationId: null,
};

export function cleanupPreviewUiReducer(
  state: CleanupPreviewUiState,
  action: CleanupPreviewUiAction,
): CleanupPreviewUiState {
  switch (action.type) {
    case "PREVIEW_READY":
      return {
        candidate: action.candidate,
        applied: false,
        continuationId: action.candidate.continuationId || null,
      };
    case "APPLY":
      return state.candidate ? { ...state, applied: true } : state;
    case "RESTORE":
    case "DISCARD":
      return {
        candidate: null,
        applied: false,
        continuationId: state.continuationId,
      };
    case "CONTINUATION_INVALID":
      return {
        ...state,
        candidate: state.candidate
          ? { ...state.candidate, continuationId: "" }
          : null,
        continuationId: null,
      };
    case "SET_REVIEWED":
      return state.candidate
        ? {
            ...state,
            candidate: { ...state.candidate, reviewed: action.reviewed },
          }
        : state;
    case "RESET":
      return INITIAL_CLEANUP_PREVIEW_UI_STATE;
  }
}
