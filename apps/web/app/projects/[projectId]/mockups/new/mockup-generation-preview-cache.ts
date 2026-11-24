export type MockupGenerationPreviewCacheKey = Readonly<{
  projectId: string;
  signId: string;
  photoVersionId: string;
  jobId: string;
  cleanupVersionId: string | null;
}>;

export type MockupGenerationPreviewCacheOptions = Readonly<{
  ttlMs?: number;
  maxEntries?: number;
  now?: () => number;
}>;

type PreviewGeneration = Readonly<{
  id: string;
  status: string;
  cleanupVersionId: string | null;
  dayUrl: string | null;
  nightUrl?: string | null;
}>;

type CacheEntry<T> = {
  expiresAt: number | null;
  promise: Promise<T | null>;
};

const DEFAULT_TTL_MS = 5 * 60 * 1000;
const DEFAULT_MAX_ENTRIES = 32;

/**
 * Creates a bounded, in-memory cache for already-authorized saved mockup reads.
 * Keep an instance scoped to the browser session; its callbacks must use the
 * existing project-authorized GET and decode the returned saved image URLs.
 */
export function createMockupGenerationPreviewCache(
  options: MockupGenerationPreviewCacheOptions = {},
) {
  const entries = new Map<string, CacheEntry<PreviewGeneration>>();
  const now = options.now ?? Date.now;
  const ttlMs = validTtl(options.ttlMs);
  const maxEntries = validMaxEntries(options.maxEntries);

  return {
    load<T extends PreviewGeneration>(
      key: MockupGenerationPreviewCacheKey,
      readAuthorizedGeneration: (
        key: MockupGenerationPreviewCacheKey,
      ) => Promise<T | null>,
      decodePreview: (generation: T) => Promise<void>,
    ): Promise<T | null> {
      const cacheKey = serializeKey(key);
      const current = entries.get(cacheKey);

      if (
        current &&
        (current.expiresAt === null || current.expiresAt > now())
      ) {
        touch(entries, cacheKey, current);
        return current.promise as Promise<T | null>;
      }
      if (current) entries.delete(cacheKey);

      evictExpired(entries, now());
      while (entries.size >= maxEntries) {
        const oldestKey = entries.keys().next().value;
        if (oldestKey === undefined) break;
        entries.delete(oldestKey);
      }

      const entry: CacheEntry<PreviewGeneration> = {
        expiresAt: null,
        promise: Promise.resolve(null),
      };
      entries.set(cacheKey, entry);

      const pending = (async () => {
        try {
          const generation = await readAuthorizedGeneration(key);
          if (!generation) {
            removeIfCurrent(entries, cacheKey, entry);
            return null;
          }

          if (
            generation.id !== key.jobId ||
            generation.cleanupVersionId !== key.cleanupVersionId
          ) {
            removeIfCurrent(entries, cacheKey, entry);
            return null;
          }

          if (
            generation.status !== "SUCCEEDED" ||
            (!generation.dayUrl && !generation.nightUrl)
          ) {
            removeIfCurrent(entries, cacheKey, entry);
            return generation;
          }

          await decodePreview(generation);
          if (entries.get(cacheKey) === entry) {
            entry.expiresAt = now() + ttlMs;
          }
          return generation;
        } catch (error) {
          removeIfCurrent(entries, cacheKey, entry);
          throw error;
        }
      })();

      entry.promise = pending;
      return pending;
    },

    clear(): void {
      entries.clear();
    },

    clearForPhoto(
      photo: Readonly<{
        projectId: string;
        signId: string;
        photoVersionId: string;
      }>,
    ): void {
      for (const cacheKey of entries.keys()) {
        const [projectId, signId, photoVersionId] = JSON.parse(cacheKey) as [
          string,
          string,
          string,
        ];
        if (
          projectId === photo.projectId &&
          signId === photo.signId &&
          photoVersionId === photo.photoVersionId
        ) {
          entries.delete(cacheKey);
        }
      }
    },
  };
}

function serializeKey(key: MockupGenerationPreviewCacheKey): string {
  return JSON.stringify([
    key.projectId,
    key.signId,
    key.photoVersionId,
    key.jobId,
    key.cleanupVersionId,
  ]);
}

function touch<T>(entries: Map<string, T>, key: string, value: T): void {
  entries.delete(key);
  entries.set(key, value);
}

function evictExpired<T extends { expiresAt: number | null }>(
  entries: Map<string, T>,
  now: number,
): void {
  for (const [key, entry] of entries) {
    if (entry.expiresAt !== null && entry.expiresAt <= now) {
      entries.delete(key);
    }
  }
}

function removeIfCurrent<T>(
  entries: Map<string, T>,
  key: string,
  entry: T,
): void {
  if (entries.get(key) === entry) entries.delete(key);
}

function validTtl(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, value)
    : DEFAULT_TTL_MS;
}

function validMaxEntries(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(1, Math.floor(value))
    : DEFAULT_MAX_ENTRIES;
}
