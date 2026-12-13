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
  cleanupSessionStatus?: string | null;
  activeCleanupVersionId?: string | null;
  cleanups: readonly T[];
}): T | null {
  const usable = (x: T) =>
    x.status === "SUCCEEDED" &&
    x.assetUrl !== null &&
    (input.photoVersionId == null ||
      x.photoVersionId == null ||
      x.photoVersionId === input.photoVersionId);
  if (input.cleanupSessionId !== undefined) {
    if (input.cleanupSessionId === null || input.cleanupSessionId === "")
      return null;
    // RESTORED is the durable record of the user's explicit Original click.
    if (input.cleanupSessionStatus === "RESTORED") return null;
    return (
      input.cleanups.find(
        (x) => x.id === input.activeCleanupVersionId && usable(x),
      ) ??
      // On reload or redeploy, saved After is the default until Original is
      // explicitly selected. Cleanups are projected newest first.
      input.cleanups.find(
        (x) =>
          usable(x) &&
          (input.photoVersionId == null ||
            x.photoVersionId === input.photoVersionId),
      ) ??
      null
    );
  }
  return (
    input.cleanups.find(
      (x) =>
        input.photoVersionId != null &&
        x.photoVersionId === input.photoVersionId &&
        !x.sessionOwned &&
        usable(x),
    ) ?? null
  );
}
