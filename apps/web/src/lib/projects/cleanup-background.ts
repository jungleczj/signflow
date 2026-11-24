type Entry = {
  id: string;
  photoVersionId?: string | null;
  status: string;
  assetUrl: string | null;
  sessionOwned?: boolean;
};
export function currentCleanupBackground<T extends Entry>(input: {
  photoVersionId?: string | null;
  cleanupSessionId?: string | null;
  activeCleanupVersionId?: string | null;
  cleanups: readonly T[];
}): T | null {
  if (input.cleanupSessionId !== undefined) {
    if (input.cleanupSessionId === null || input.cleanupSessionId === "")
      return null;
    return (
      input.cleanups.find(
        (x) =>
          x.id === input.activeCleanupVersionId &&
          x.status === "SUCCEEDED" &&
          x.assetUrl !== null,
      ) ?? null
    );
  }
  return (
    input.cleanups.find(
      (x) =>
        input.photoVersionId != null &&
        x.photoVersionId === input.photoVersionId &&
        !x.sessionOwned &&
        x.status === "SUCCEEDED" &&
        x.assetUrl !== null,
    ) ?? null
  );
}
