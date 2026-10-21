type Entry = {
  id: string;
  status: string;
  assetUrl: string | null;
  sessionOwned?: boolean;
};
export function currentCleanupBackground<T extends Entry>(input: {
  cleanupSessionId?: string | null;
  activeCleanupVersionId?: string | null;
  cleanups: readonly T[];
}): T | null {
  if (input.cleanupSessionId)
    return (
      input.cleanups.find(
        (x) =>
          x.id === input.activeCleanupVersionId &&
          x.status === "SUCCEEDED" &&
          x.assetUrl !== null,
      ) ?? null
    );
  return (
    input.cleanups.find(
      (x) => !x.sessionOwned && x.status === "SUCCEEDED" && x.assetUrl !== null,
    ) ?? null
  );
}
