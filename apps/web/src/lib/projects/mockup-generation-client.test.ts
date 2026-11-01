import { describe, expect, it, vi } from "vitest";

import {
  MockupGenerationClientError,
  loadCurrentMockupGeneration,
  loadMockupGenerationJob,
  submitMockupGeneration,
} from "./mockup-generation-client";

const command = {
  projectId: "11",
  signId: "39",
  photoVersionId: "19",
  cleanupVersionId: "42",
  artworkVersionId: "57",
  idempotencyKey: "generate-once",
  spec: {
    signType: "Channel Letters" as const,
    fabrication: "Channel Letters",
    material: "Acrylic" as const,
    mounting: "Flush Mount" as const,
    lighting: "Halo" as const,
    face: {
      enabled: true,
      color: { source: "CUSTOM" as const, srgb: "#662288" },
    },
    return: {
      enabled: true,
      color: { source: "CUSTOM" as const, srgb: "#111111" },
    },
    led: {
      enabled: true,
      color: { source: "CUSTOM" as const, srgb: "#662288" },
    },
    backer: { enabled: false as const },
  },
  placement: {
    centerX: 0.5,
    centerY: 0.3,
    widthRatio: 0.4,
    rotationDegrees: 0,
  },
  nightView: true,
};

describe("mockup generation browser client", () => {
  it("starts a generation with the signed-in session and stable intent key", async () => {
    const fetcher = vi.fn(async () =>
      Response.json(
        {
          jobId: "83",
          status: "QUEUED",
          traceId: "trace-start",
        },
        { status: 202 },
      ),
    );

    await expect(submitMockupGeneration(command, { fetcher })).resolves.toEqual(
      {
        jobId: "83",
        status: "QUEUED",
        traceId: "trace-start",
      },
    );
    expect(fetcher).toHaveBeenCalledWith("/api/projects/11/mockup/generation", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "generate-once",
      },
      body: JSON.stringify({
        signId: "39",
        photoVersionId: "19",
        cleanupVersionId: "42",
        artworkVersionId: "57",
        spec: command.spec,
        placement: command.placement,
        nightView: true,
      }),
    });
  });

  it("reads one job without caching and preserves cancellation", async () => {
    const abort = new AbortController();
    const fetcher = vi.fn(async () =>
      Response.json({
        job: {
          id: "83",
          status: "SUCCEEDED",
          cleanupVersionId: "42",
          dayUrl: "https://example.test/day.png",
          nightUrl: "https://example.test/night.png",
          errorCode: null,
        },
        traceId: "trace-read",
      }),
    );

    await expect(
      loadMockupGenerationJob("11", "83", { fetcher, signal: abort.signal }),
    ).resolves.toEqual({
      job: {
        id: "83",
        status: "SUCCEEDED",
        cleanupVersionId: "42",
        dayUrl: "https://example.test/day.png",
        nightUrl: "https://example.test/night.png",
        errorCode: null,
      },
      traceId: "trace-read",
    });
    expect(fetcher).toHaveBeenCalledWith(
      "/api/projects/11/mockup/generation?jobId=83",
      { cache: "no-store", credentials: "same-origin", signal: abort.signal },
    );
  });

  it("restores the server-persisted sign placement with the saved images", async () => {
    const placement = {
      centerX: 0.63,
      centerY: 0.41,
      widthRatio: 0.52,
      rotationDegrees: 0,
    };
    const fetcher = vi.fn(async () =>
      Response.json({
        job: {
          id: "83",
          status: "SUCCEEDED",
          cleanupVersionId: "42",
          dayUrl: "/api/projects/11/assets/day",
          nightUrl: "/api/projects/11/assets/night",
          placement,
          errorCode: null,
        },
        traceId: "trace-placement",
      }),
    );

    await expect(
      loadCurrentMockupGeneration("11", "39", "19", { fetcher }),
    ).resolves.toMatchObject({ job: { placement } });
  });

  it("loads the current saved generation for one Sign/photo without starting a new job", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        job: {
          id: "83",
          status: "SUCCEEDED",
          cleanupVersionId: "42",
          dayUrl: "/api/projects/11/assets/day",
          nightUrl: null,
          errorCode: null,
        },
        traceId: "trace-current",
      }),
    );
    await expect(
      loadCurrentMockupGeneration("11", "39", "19", { fetcher }),
    ).resolves.toEqual({
      job: {
        id: "83",
        status: "SUCCEEDED",
        cleanupVersionId: "42",
        dayUrl: "/api/projects/11/assets/day",
        nightUrl: null,
        errorCode: null,
      },
      traceId: "trace-current",
    });
    expect(fetcher).toHaveBeenCalledWith(
      "/api/projects/11/mockup/generation?signId=39&photoVersionId=19",
      { cache: "no-store", credentials: "same-origin" },
    );
  });

  it("returns null when the selected Sign/photo has no saved generation", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({ job: null, traceId: "trace-empty" }),
    );
    await expect(
      loadCurrentMockupGeneration("11", "39", "20", { fetcher }),
    ).resolves.toEqual({ job: null, traceId: "trace-empty" });
  });

  it("rejects a non-null job without its cleanup version identity", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        job: {
          id: "83",
          status: "SUCCEEDED",
          dayUrl: "/api/projects/11/assets/day",
          nightUrl: null,
          errorCode: null,
        },
        traceId: "trace-invalid",
      }),
    );
    await expect(
      loadCurrentMockupGeneration("11", "39", "19", { fetcher }),
    ).rejects.toMatchObject({
      code: "MOCKUP_GENERATION_RESPONSE_INVALID",
      traceId: "trace-invalid",
    } satisfies Partial<MockupGenerationClientError>);
  });

  it("does not leak server HTML or arbitrary error details", async () => {
    const fetcher = vi.fn(
      async () =>
        new Response("<html>secret token</html>", {
          status: 500,
          headers: { "content-type": "text/html" },
        }),
    );
    await expect(
      loadMockupGenerationJob("11", "83", { fetcher }),
    ).rejects.toMatchObject({
      code: "MOCKUP_GENERATION_RESPONSE_INVALID",
      status: 500,
      traceId: null,
    } satisfies Partial<MockupGenerationClientError>);
  });

  it("uses a stable API error code and trace without exposing raw messages", async () => {
    const fetcher = vi.fn(async () =>
      Response.json(
        {
          code: "MOCKUP_MODEL_UNAVAILABLE",
          traceId: "trace-failed",
          error: "private credential value",
        },
        { status: 503 },
      ),
    );
    await expect(
      submitMockupGeneration(command, { fetcher }),
    ).rejects.toMatchObject({
      code: "MOCKUP_MODEL_UNAVAILABLE",
      status: 503,
      traceId: "trace-failed",
    } satisfies Partial<MockupGenerationClientError>);
  });

  it("rejects a response with no task ID instead of treating it as success", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({ status: "QUEUED" }, { status: 202 }),
    );
    await expect(
      submitMockupGeneration(command, { fetcher }),
    ).rejects.toMatchObject({
      code: "MOCKUP_GENERATION_RESPONSE_INVALID",
    } satisfies Partial<MockupGenerationClientError>);
  });
});
