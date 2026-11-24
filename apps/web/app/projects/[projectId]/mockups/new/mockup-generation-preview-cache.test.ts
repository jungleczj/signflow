import { describe, expect, it, vi } from "vitest";

import { createMockupGenerationPreviewCache } from "./mockup-generation-preview-cache";

type PreviewJob = Readonly<{
  id: string;
  status: "SUCCEEDED" | "FAILED";
  cleanupVersionId: string | null;
  dayUrl: string | null;
}>;

function key(
  overrides: Partial<{
    projectId: string;
    signId: string;
    photoVersionId: string;
    jobId: string;
    cleanupVersionId: string | null;
  }> = {},
) {
  return {
    projectId: "11",
    signId: "4",
    photoVersionId: "19",
    jobId: "job-1",
    cleanupVersionId: "cleanup-7",
    ...overrides,
  };
}

function job(overrides: Partial<PreviewJob> = {}): PreviewJob {
  return {
    id: "job-1",
    status: "SUCCEEDED",
    cleanupVersionId: "cleanup-7",
    dayUrl: "/saved/day.webp",
    ...overrides,
  };
}

describe("loadCachedMockupGenerationPreview", () => {
  it("shares one authorized read and decode for the same photo and saved job", async () => {
    const read = vi.fn(async () => job());
    const decode = vi.fn(async () => undefined);
    const cache = createMockupGenerationPreviewCache();
    const request = () => cache.load(key(), read, decode);

    const [first, second] = await Promise.all([request(), request()]);

    expect(first).toEqual(job());
    expect(second).toEqual(job());
    expect(read).toHaveBeenCalledTimes(1);
    expect(decode).toHaveBeenCalledTimes(1);
  });

  it("keeps different photos and generation jobs isolated", async () => {
    const read = vi.fn(async (requestKey: ReturnType<typeof key>) =>
      job({
        id: requestKey.jobId,
        cleanupVersionId: requestKey.cleanupVersionId,
      }),
    );
    const decode = vi.fn(async () => undefined);
    const cache = createMockupGenerationPreviewCache();

    await cache.load(key(), read, decode);
    await cache.load(key({ photoVersionId: "20" }), read, decode);
    await cache.load(key({ jobId: "job-2" }), read, decode);
    await cache.load(key({ projectId: "12" }), read, decode);
    await cache.load(key({ signId: "5" }), read, decode);
    await cache.load(key({ cleanupVersionId: "cleanup-8" }), read, decode);

    expect(read).toHaveBeenCalledTimes(6);
    expect(decode).toHaveBeenCalledTimes(6);
  });

  it("invalidates only the saved previews for an artwork-updated photo", async () => {
    const read = vi.fn(async (requestKey: ReturnType<typeof key>) =>
      job({
        id: requestKey.jobId,
        cleanupVersionId: requestKey.cleanupVersionId,
      }),
    );
    const decode = vi.fn(async () => undefined);
    const cache = createMockupGenerationPreviewCache();
    const targetPhoto = key({ photoVersionId: "photo-a" });
    const otherPhoto = key({ photoVersionId: "photo-b" });

    await cache.load(targetPhoto, read, decode);
    await cache.load(otherPhoto, read, decode);
    cache.clearForPhoto({
      projectId: "11",
      signId: "4",
      photoVersionId: "photo-a",
    });
    await cache.load(targetPhoto, read, decode);
    await cache.load(otherPhoto, read, decode);

    expect(read).toHaveBeenCalledTimes(3);
    expect(decode).toHaveBeenCalledTimes(3);
  });

  it("reuses a decoded preview only until its TTL expires", async () => {
    let now = 1_000;
    const read = vi.fn(async () => job());
    const decode = vi.fn(async () => undefined);
    const options = { now: () => now, ttlMs: 500 };
    const cache = createMockupGenerationPreviewCache(options);

    await cache.load(key(), read, decode);
    now += 499;
    await cache.load(key(), read, decode);
    expect(read).toHaveBeenCalledTimes(1);

    now += 1;
    await cache.load(key(), read, decode);

    expect(read).toHaveBeenCalledTimes(2);
    expect(decode).toHaveBeenCalledTimes(2);
  });

  it("does not retain a failed authorized read so a later call can retry", async () => {
    const read = vi
      .fn<() => Promise<PreviewJob>>()
      .mockRejectedValueOnce(new Error("read failed"))
      .mockResolvedValueOnce(job());
    const decode = vi.fn(async () => undefined);
    const cache = createMockupGenerationPreviewCache();

    await expect(cache.load(key(), read, decode)).rejects.toThrow(
      "read failed",
    );
    await expect(cache.load(key(), read, decode)).resolves.toEqual(job());

    expect(read).toHaveBeenCalledTimes(2);
    expect(decode).toHaveBeenCalledTimes(1);
  });

  it("does not retain a preview when image decoding fails", async () => {
    const read = vi.fn(async () => job());
    const decode = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("decode failed"))
      .mockResolvedValueOnce(undefined);
    const cache = createMockupGenerationPreviewCache();

    await expect(cache.load(key(), read, decode)).rejects.toThrow(
      "decode failed",
    );
    await expect(cache.load(key(), read, decode)).resolves.toEqual(job());

    expect(read).toHaveBeenCalledTimes(2);
    expect(decode).toHaveBeenCalledTimes(2);
  });

  it("does not cache a non-successful generation", async () => {
    const read = vi.fn(async () => job({ status: "FAILED" }));
    const decode = vi.fn(async () => undefined);
    const cache = createMockupGenerationPreviewCache();

    await cache.load(key(), read, decode);
    await cache.load(key(), read, decode);

    expect(read).toHaveBeenCalledTimes(2);
    expect(decode).not.toHaveBeenCalled();
  });

  it("bounds memory by evicting the least recently used saved preview", async () => {
    const read = vi.fn(async (requestKey: ReturnType<typeof key>) =>
      job({
        id: requestKey.jobId,
        cleanupVersionId: requestKey.cleanupVersionId,
      }),
    );
    const decode = vi.fn(async () => undefined);
    const cache = createMockupGenerationPreviewCache({ maxEntries: 2 });

    await cache.load(key({ photoVersionId: "photo-a" }), read, decode);
    await cache.load(key({ photoVersionId: "photo-b" }), read, decode);
    await cache.load(key({ photoVersionId: "photo-a" }), read, decode);
    await cache.load(key({ photoVersionId: "photo-c" }), read, decode);
    await cache.load(key({ photoVersionId: "photo-b" }), read, decode);

    expect(read).toHaveBeenCalledTimes(4);
  });
});
