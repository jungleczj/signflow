import { afterEach, expect, it, vi } from "vitest";

import {
  createPendingMockupRead,
  resolvePendingMockupId,
  readAutomaticParent,
} from "./mockup-pending-read";

const photoKey = "42:8:72";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function holdRead(_url: string, init: RequestInit) {
  return new Promise<Response>((_resolve, reject) => {
    const signal = init.signal!;
    signal.addEventListener("abort", () => reject(signal.reason), {
      once: true,
    });
  });
}

function success() {
  return Response.json({
    job: {
      id: "89",
      status: "SUCCEEDED",
      cleanupVersionId: "22",
      dayUrl: "/saved-day",
      nightUrl: null,
      errorCode: null,
    },
  });
}

it("keeps reading the pending job when refreshing an older saved preview", async () => {
  const fetcher = vi.fn(async () => success());
  vi.stubGlobal("fetch", fetcher);
  const watch = createPendingMockupRead("42", "89", photoKey);
  const result = watch.read();
  watch.invalidate(photoKey, { preserveSaved: true });
  watch.invalidate("42:8:73");
  await expect(result).resolves.toMatchObject({ job: { id: "89" } });
  expect(watch.signal.aborted).toBe(false);
  expect(fetcher).toHaveBeenCalledOnce();
});

it("bounds a stalled read without cancelling the job watcher or resubmitting", async () => {
  vi.useFakeTimers();
  const fetcher = vi
    .fn(holdRead)
    .mockImplementationOnce(holdRead)
    .mockResolvedValue(success());
  vi.stubGlobal("fetch", fetcher);
  const watch = createPendingMockupRead("42", "89", photoKey);
  const attempt = watch.read();
  const rejected = expect(attempt).rejects.toMatchObject({
    name: "AbortError",
  });
  await vi.advanceTimersByTimeAsync(15_000);
  expect(fetcher.mock.calls[0]![1].signal?.aborted).toBe(true);
  await rejected;
  expect(watch.signal.aborted).toBe(false);
  expect(fetcher).toHaveBeenCalledOnce();
  await expect(watch.read()).resolves.toMatchObject({
    job: { status: "SUCCEEDED" },
  });
  expect(fetcher).toHaveBeenCalledTimes(2);
  for (const [url, init] of fetcher.mock.calls) {
    expect(url).toBe("/api/projects/42/mockup/generation?jobId=89");
    expect(init.method ?? "GET").toBe("GET");
  }
  expect(vi.getTimerCount()).toBe(0);
});

it("cancels the pending read when the same photo is invalidated", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", holdRead);
  const watch = createPendingMockupRead("42", "89", photoKey);
  const attempt = watch.read();
  watch.invalidate(photoKey);
  await expect(attempt).rejects.toMatchObject({ name: "AbortError" });
  expect(watch.signal.aborted).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

it("requests a fresh callback only for a confirmed recoverable queue, without replacing the preview", async () => {
  const fetcher = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === "POST") return new Response(null, { status: 202 });
    return Response.json({
      job: {
        id: "89",
        status: "QUEUED",
        canResume: true,
        cleanupVersionId: "22",
        dayUrl: null,
        nightUrl: null,
        errorCode: null,
        preview: { candidateId: "a", dayUrl: "/temporary", nightUrl: null },
      },
    });
  });
  vi.stubGlobal("fetch", fetcher);
  const watch = createPendingMockupRead("42", "89", photoKey);
  await expect(watch.read()).resolves.toMatchObject({
    job: { preview: { dayUrl: "/temporary" } },
  });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls[1]).toEqual([
    "/api/projects/42/mockup/generation?resume=89",
    expect.objectContaining({
      method: "POST",
      headers: { "idempotency-key": "resume:89" },
      credentials: "same-origin",
    }),
  ]);
  watch.abort();
});

it("bounds callback requests for a persistently idle queue and resets after a new lease", async () => {
  vi.useFakeTimers();
  let status = "QUEUED";
  let posts = 0;
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    if (init.method === "POST") {
      posts++;
      return new Response(null, { status: 202 });
    }
    return Response.json({
      job: {
        id: "89",
        status,
        canResume: status === "QUEUED",
        cleanupVersionId: "22",
        dayUrl: null,
        nightUrl: null,
        errorCode: null,
      },
    });
  });
  const watch = createPendingMockupRead("42", "89", photoKey);
  for (let i = 0; i < 8; i++) {
    await watch.read();
    await vi.advanceTimersByTimeAsync(30_000);
  }
  expect(posts).toBe(3);
  status = "RUNNING";
  await watch.read();
  status = "QUEUED";
  await watch.read();
  expect(posts).toBe(4);
});

it("retries a failed preview once with a fresh URL for that job only", async () => {
  let url = "/expired";
  vi.stubGlobal("fetch", async () =>
    Response.json({
      job: {
        id: "89",
        status: "RUNNING",
        cleanupVersionId: "22",
        dayUrl: null,
        nightUrl: null,
        errorCode: null,
        preview: { candidateId: "same", dayUrl: url, nightUrl: null },
      },
    }),
  );
  const watch = createPendingMockupRead("42", "89", photoKey);
  watch.rejectPreview("same", url);
  watch.rejectPreview("same", url);
  expect((await watch.read()).job.preview).toBeNull();
  url = "/new-signature";
  expect((await watch.read()).job.preview?.dayUrl).toBe(url);
  watch.rejectPreview("same", url);
  url = "/another-signature";
  expect((await watch.read()).job.preview).toBeNull();
  const next = createPendingMockupRead("42", "89", photoKey);
  expect((await next.read()).job.preview?.dayUrl).toBe(url);
});

it("reconnects the newest running job for this photo and cleanup without replaying completed work", () => {
  const queued = {
    photoVersionId: "72",
    latestJobId: "9007199254740993",
    latestStatus: "QUEUED",
    activeCleanupVersionId: null,
  } as const;
  const resolve = (stored: string | null, completed: string | null = null) =>
    resolvePendingMockupId(queued, "72", null, stored, completed);
  expect(resolve(null)).toBe(queued.latestJobId);
  expect(resolve("9007199254740992")).toBe(queued.latestJobId);
  expect(resolve("9007199254740994")).toBe("9007199254740994");
  expect(resolve(null, queued.latestJobId)).toBeNull();
  expect(resolve("81", "9007199254740994")).toBeNull();
  expect(resolvePendingMockupId(queued, "71", null, null, null)).toBeNull();
  expect(resolvePendingMockupId(queued, "72", "10", null, null)).toBeNull();
  expect(
    resolvePendingMockupId(
      { ...queued, latestStatus: "MANUAL_REVIEW" },
      "72",
      null,
      "83",
      null,
    ),
  ).toBeNull();
  expect(resolvePendingMockupId(undefined, "72", null, "83", null)).toBe("83");
  expect(
    resolvePendingMockupId(undefined, "72", null, "invalid", null),
  ).toBeNull();
});

it("only reattaches the original automatic parent to its matching child", () => {
  const candidateId = "c".repeat(32);
  expect(readAutomaticParent("84", "84:83:" + candidateId)).toEqual({
    parentId: "83",
    candidateId,
  });
  for (const record of [
    "81:80:" + candidateId,
    "84:85:" + candidateId,
    "84:83:bad",
    null,
  ])
    expect(readAutomaticParent("84", record)).toBeNull();
});
