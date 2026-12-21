export type ProjectAddressRateLimitDecision = Readonly<
  | { allowed: true }
  | {
      allowed: false;
      retryAfterSeconds: number;
      reason: "RATE_LIMITED" | "TOO_MANY_IN_FLIGHT";
    }
>;

export type ProjectAddressRateLimiter = Readonly<{
  consume(key: string, now?: number): ProjectAddressRateLimitDecision;
  release(key: string): void;
}>;

type RateLimitEntry = {
  timestamps: number[];
  inFlight: number;
};

const DEFAULT_MAX_REQUESTS = 30;
const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX_CONCURRENT = 4;
const MAX_TRACKED_KEYS = 512;

export function createProjectAddressRateLimiter(options: Readonly<{
  maxRequests?: number;
  windowMs?: number;
  maxConcurrent?: number;
  now?: () => number;
}> = {}): ProjectAddressRateLimiter {
  const maxRequests = options.maxRequests ?? DEFAULT_MAX_REQUESTS;
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const maxConcurrent = options.maxConcurrent ?? DEFAULT_MAX_CONCURRENT;
  const now = options.now ?? Date.now;
  const entries = new Map<string, RateLimitEntry>();

  return {
    consume(key, at = now()) {
      const entry = entries.get(key) ?? { timestamps: [], inFlight: 0 };
      const cutoff = at - windowMs;
      while (entry.timestamps.length && entry.timestamps[0] <= cutoff) {
        entry.timestamps.shift();
      }

      if (entry.timestamps.length >= maxRequests) {
        entries.set(key, entry);
        return {
          allowed: false,
          retryAfterSeconds: retryAfterSeconds(entry.timestamps[0], windowMs, at),
          reason: "RATE_LIMITED",
        };
      }
      if (entry.inFlight >= maxConcurrent) {
        entries.set(key, entry);
        return { allowed: false, retryAfterSeconds: 1, reason: "TOO_MANY_IN_FLIGHT" };
      }

      entry.timestamps.push(at);
      entry.inFlight += 1;
      entries.set(key, entry);
      evictIdleEntries(entries, cutoff);
      return { allowed: true };
    },
    release(key) {
      const entry = entries.get(key);
      if (!entry) return;
      entry.inFlight = Math.max(0, entry.inFlight - 1);
    },
  };
}

export const sharedProjectAddressRateLimiter: ProjectAddressRateLimiter =
  createProjectAddressRateLimiter();

function retryAfterSeconds(firstTimestamp: number, windowMs: number, at: number): number {
  return Math.max(1, Math.ceil((firstTimestamp + windowMs - at) / 1_000));
}

function evictIdleEntries(entries: Map<string, RateLimitEntry>, cutoff: number): void {
  if (entries.size <= MAX_TRACKED_KEYS) return;
  for (const [key, entry] of entries) {
    if (
      entry.inFlight === 0 &&
      (entry.timestamps.length === 0 || entry.timestamps[entry.timestamps.length - 1] <= cutoff)
    ) {
      entries.delete(key);
    }
  }
}
