import type { MockupWorkspace } from "../../../../../src/lib/projects/mockup-read-model";

export function workspaceWithoutReplacedMockup(
  workspace: MockupWorkspace,
  signId: string,
  photoVersionId: string,
  generationId: string,
): MockupWorkspace {
  return {
    ...workspace,
    signs: workspace.signs.map((sign) =>
      sign.id === signId
        ? {
            ...sign,
            generatedMockups: sign.generatedMockups?.map((generation) =>
              generation.photoVersionId === photoVersionId &&
              generation.currentJobId === generationId
                ? {
                    ...generation,
                    currentJobId: null,
                    currentCleanupVersionId: null,
                    currentAt: null,
                    dayAsset: null,
                    nightAsset: null,
                  }
                : generation,
            ),
          }
        : sign,
    ),
  };
}

export async function uploadArtworkWithMockupRestoreReference<Result>(
  upload: () => Promise<Result>,
  restore: Readonly<{
    photoKey: string;
    generationId: string | null;
    storage: Pick<Storage, "setItem"> | null;
    onArchived?: (jobId: string) => void;
  }>,
): Promise<Result> {
  const result = await upload();
  if (restore.generationId) {
    try {
      restore.onArchived?.(restore.generationId);
    } catch {
      // The upload already committed; a preview failure cannot undo that fact.
    }
    try {
      restore.storage?.setItem(
        `signflow:mockup-generation-archived:${restore.photoKey}`,
        restore.generationId,
      );
    } catch {
      // Keep the in-memory restore even when browser storage is unavailable.
    }
  }
  return result;
}
