export type PhotoArtworkSelectionStorage = Pick<Storage, "getItem" | "setItem">;

export function browserPhotoArtworkSelectionStorage(): PhotoArtworkSelectionStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readPhotoArtworkSelection(
  storage: PhotoArtworkSelectionStorage | null,
  storageKey: string,
  availableArtworkIds: readonly string[],
): string[] {
  return (
    readPersistedPhotoArtworkSelection(
      storage,
      storageKey,
      availableArtworkIds,
    ) ?? (availableArtworkIds[0] ? [availableArtworkIds[0]] : [])
  );
}

/**
 * Reads only an explicitly persisted photo assignment.
 *
 * `null` means the user has not made a persisted choice (or storage is
 * unavailable/corrupt), while `[]` is an intentional empty selection.
 */
export function readPersistedPhotoArtworkSelection(
  storage: PhotoArtworkSelectionStorage | null,
  storageKey: string,
  availableArtworkIds: readonly string[],
): string[] | null {
  try {
    const saved = storage?.getItem(storageKey) ?? null;
    if (saved === null) return null;

    const parsed: unknown = JSON.parse(saved);
    if (Array.isArray(parsed)) {
      const available = parsed.filter(
        (id): id is string =>
          typeof id === "string" && availableArtworkIds.includes(id),
      );
      return parsed.length > 0 && available.length === 0 ? null : available;
    }
  } catch {
    // Unreadable storage is equivalent to having no persisted choice.
  }

  return null;
}

export function persistPhotoArtworkSelection(
  storage: PhotoArtworkSelectionStorage | null,
  storageKey: string,
  artworkIds: readonly string[],
): void {
  try {
    storage?.setItem(storageKey, JSON.stringify(artworkIds));
  } catch {
    // Keep the in-memory selection if browser storage is unavailable.
  }
}

export function removePhotoArtworkAssignment(
  storage: PhotoArtworkSelectionStorage | null,
  storageKey: string,
  currentArtworkIds: readonly string[],
  artworkId: string,
): string[] {
  const nextArtworkIds = currentArtworkIds.filter((id) => id !== artworkId);
  persistPhotoArtworkSelection(storage, storageKey, nextArtworkIds);
  return nextArtworkIds;
}
