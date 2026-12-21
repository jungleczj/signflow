import { randomUUID } from "node:crypto";
import type { CleanupPreviewContinuation } from "./cleanup-preview";

export type CleanupPreviewContinuationOwner = Readonly<{
  actorUserId: string;
  organizationId: string;
  projectId: string;
  signId: string;
  photoVersionId: string;
}>;

export type StoredCleanupPreviewContinuation = Readonly<{
  actorUserId: string;
  organizationId: string;
  projectId: string;
  signId: string;
  photoVersionId: string;
  continuation: CleanupPreviewContinuation;
}>;

type Entry = Readonly<{
  value: StoredCleanupPreviewContinuation;
  expiresAt: number;
}>;

const DEFAULT_TTL_MS = 15 * 60 * 1000;
const DEFAULT_MAX_ENTRIES = 64;

/**
 * Process-local state for a development-only, no-history Cleanup preview.
 * Entries contain detection geometry and hashes, never source or output bytes.
 */
export function createCleanupPreviewContinuationStore(options?: {
  now?: () => number;
  ttlMs?: number;
  maxEntries?: number;
  createId?: () => string;
}) {
  const entries = new Map<string, Entry>();
  const now = options?.now ?? Date.now;
  const ttlMs = Math.max(1, options?.ttlMs ?? DEFAULT_TTL_MS);
  const maxEntries = Math.max(1, options?.maxEntries ?? DEFAULT_MAX_ENTRIES);
  const createId = options?.createId ?? randomUUID;

  const prune = () => {
    const time = now();
    for (const [id, entry] of entries) {
      if (entry.expiresAt <= time) entries.delete(id);
    }
  };

  const insert = (value: StoredCleanupPreviewContinuation): string => {
    prune();
    while (entries.size >= maxEntries) {
      const oldest = entries.keys().next().value;
      if (oldest === undefined) break;
      entries.delete(oldest);
    }
    const id = createId();
    entries.set(id, { value: snapshot(value), expiresAt: now() + ttlMs });
    return id;
  };

  return {
    issue(value: StoredCleanupPreviewContinuation): string {
      return insert(value);
    },

    read(
      id: string,
      owner: CleanupPreviewContinuationOwner,
    ): StoredCleanupPreviewContinuation | null {
      prune();
      const entry = entries.get(id);
      if (!entry || !sameOwner(entry.value, owner)) return null;
      return entry.value;
    },

    rotate(
      id: string,
      owner: CleanupPreviewContinuationOwner,
      next: StoredCleanupPreviewContinuation,
    ): string | null {
      prune();
      const entry = entries.get(id);
      if (!entry || !sameOwner(entry.value, owner) || !sameOwner(next, owner))
        return null;
      entries.delete(id);
      return insert(next);
    },

    revoke(id: string, owner: CleanupPreviewContinuationOwner): boolean {
      prune();
      const entry = entries.get(id);
      if (!entry || !sameOwner(entry.value, owner)) return false;
      return entries.delete(id);
    },
  };
}

function sameOwner(
  value: CleanupPreviewContinuationOwner,
  owner: CleanupPreviewContinuationOwner,
): boolean {
  return (
    value.actorUserId === owner.actorUserId &&
    value.organizationId === owner.organizationId &&
    value.projectId === owner.projectId &&
    value.signId === owner.signId &&
    value.photoVersionId === owner.photoVersionId
  );
}

function snapshot(
  value: StoredCleanupPreviewContinuation,
): StoredCleanupPreviewContinuation {
  return {
    actorUserId: value.actorUserId,
    organizationId: value.organizationId,
    projectId: value.projectId,
    signId: value.signId,
    photoVersionId: value.photoVersionId,
    continuation: {
      ...value.continuation,
      polygon: value.continuation.polygon.map((point) => ({ ...point })),
      detection: { ...value.continuation.detection },
      score: { ...value.continuation.score },
    },
  };
}
