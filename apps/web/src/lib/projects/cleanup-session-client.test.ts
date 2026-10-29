import { afterEach, expect, it, vi } from "vitest";
import {
  submitCleanupCommand,
  loadCleanupWorkspace,
} from "./cleanup-session-client";
afterEach(() => vi.unstubAllGlobals());
it("uses the signed-in same-origin session and preserves the logical retry key", async () => {
  const fetcher = vi.fn<typeof fetch>(async () =>
    Response.json({
      result: {
        sessionId: "10",
        revision: 2,
        jobId: null,
        status: "RESTORED",
        activeCleanupVersionId: null,
        replayed: true,
      },
    }),
  );
  vi.stubGlobal("fetch", fetcher);
  const payload = {
    photoVersionId: "91",
    sessionId: "10",
    expectedRevision: 1,
  };
  await submitCleanupCommand("41", "12", "RESTORE", payload, "same-key");
  await submitCleanupCommand("41", "12", "RESTORE", payload, "same-key");
  for (const call of fetcher.mock.calls)
    expect(call[1]).toMatchObject({
      credentials: "same-origin",
      headers: { "idempotency-key": "same-key" },
    });
});
it("does not send arbitrary manually supplied masks", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  await expect(
    submitCleanupCommand("41", "12", "GENERATE", {
      photoVersionId: "91",
      sessionId: "10",
      expectedRevision: 1,
      removeMask: [],
    }),
  ).rejects.toThrow("CLEANUP_BODY_INVALID");
  expect(fetcher).not.toHaveBeenCalled();
});
it("does not display server secrets in a read failure", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json(
        {
          code: "secret token value",
          traceId: "safe-trace",
          error: "private credential",
        },
        { status: 500 },
      ),
    ),
  );
  await expect(loadCleanupWorkspace("41", "12", "91")).rejects.toThrow(
    "CLEANUP_READ_FAILED · Trace safe-trace",
  );
});

it("reports an HTML status response as a Cleanup API error instead of a JSON parser error", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response("<!DOCTYPE html><title>Not Found</title>", {
          status: 404,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
    ),
  );

  await expect(loadCleanupWorkspace("41", "12", "91")).rejects.toThrow(
    "CLEANUP_ROUTE_NOT_FOUND (404)",
  );
});

it("reports an HTML response from a successful status route without exposing its markup", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response("<!DOCTYPE html><title>Unexpected page</title>", {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
    ),
  );

  await expect(loadCleanupWorkspace("41", "12", "91")).rejects.toThrow(
    "CLEANUP_RESPONSE_INVALID (200)",
  );
});
