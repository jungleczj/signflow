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
  it("keeps only validated published element identities for additive edits", async () => {
    const fetcher = async () =>
      Response.json({
        job: {
          id: "83",
          status: "SUCCEEDED",
          cleanupVersionId: "42",
          dayUrl: "https://example.test/day.png",
          nightUrl: null,
          errorCode: null,
          renderedArtworkVersionIds: ["41", "42"],
          renderedTextLineIds: ["headline"],
        },
      });
    const { job } = await loadMockupGenerationJob("11", "83", { fetcher });
    expect(job.renderedArtworkVersionIds).toEqual(["41", "42"]);
    expect(job.renderedTextLineIds).toEqual(["headline"]);

    const malformed = async () =>
      Response.json({
        job: {
          id: "83",
          status: "SUCCEEDED",
          cleanupVersionId: "42",
          dayUrl: "https://example.test/day.png",
          nightUrl: null,
          errorCode: null,
          renderedArtworkVersionIds: ["../private"],
          renderedTextLineIds: ["headline", "headline"],
        },
      });
    const invalid = await loadMockupGenerationJob("11", "83", {
      fetcher: malformed,
    });
    expect(invalid.job.renderedArtworkVersionIds).toBeUndefined();
    expect(invalid.job.renderedTextLineIds).toBeUndefined();
  });

  it("reads an unsaved running preview without treating it as the published image", async () => {
    const fetcher = async () =>
      Response.json({
        job: {
          id: "83",
          status: "RUNNING",
          cleanupVersionId: "42",
          dayUrl: null,
          nightUrl: null,
          preview: {
            candidateId: "candidate-1",
            dayUrl: "https://example.test/temporary-day.png",
            nightUrl: "https://example.test/temporary-night.png",
          },
          errorCode: null,
        },
      });
    const { job } = await loadMockupGenerationJob("11", "83", { fetcher });
    expect(job.dayUrl).toBeNull();
    expect(job.nightUrl).toBeNull();
    expect(job.preview).toEqual({
      candidateId: "candidate-1",
      dayUrl: "https://example.test/temporary-day.png",
      nightUrl: "https://example.test/temporary-night.png",
    });
  });

  it("rejects a malformed temporary preview", async () => {
    const fetcher = async () =>
      Response.json({
        job: {
          id: "83",
          status: "RUNNING",
          cleanupVersionId: "42",
          dayUrl: null,
          nightUrl: null,
          preview: { candidateId: "../private", dayUrl: "", nightUrl: null },
          errorCode: null,
        },
      });
    await expect(
      loadMockupGenerationJob("11", "83", { fetcher }),
    ).rejects.toMatchObject({ code: "MOCKUP_GENERATION_RESPONSE_INVALID" });
  });

  it("keeps only validated public card geometry from a job response", async () => {
    const bounds = { x: 0.1, y: 0.2, width: 0.6, height: 0.4 };
    const responseJob = {
      id: "83",
      status: "SUCCEEDED",
      cleanupVersionId: "42",
      dayUrl: "https://example.test/day.png",
      nightUrl: null,
      errorCode: null,
      cardTextGeometry: [
        {
          id: "saved-line",
          bounds: { ...bounds, token: "private-token" },
          underlayPath: "private-object-path",
          token: "private-token",
        },
      ],
    };
    const fetcher = async () => Response.json({ job: responseJob });
    const { job } = await loadMockupGenerationJob("11", "83", { fetcher });
    expect(job.cardTextGeometry).toEqual([{ id: "saved-line", bounds }]);
    expect(JSON.stringify(job)).not.toContain("private-token");
    expect(JSON.stringify(job)).not.toContain("private-object-path");
    responseJob.cardTextGeometry[0]!.bounds.width = 1;
    const { job: invalid } = await loadMockupGenerationJob("11", "83", {
      fetcher,
    });
    expect(invalid.cardTextGeometry).toBeUndefined();
    expect(invalid.dayUrl).toBe(responseJob.dayUrl);
  });

  it("submits the selected original photo when Cleanup was never run", async () => {
    const fetcher = vi.fn(
      async (_url: RequestInfo | URL, _init?: RequestInit) =>
        Response.json(
          { jobId: "84", status: "QUEUED", traceId: "trace-raw" },
          { status: 202 },
        ),
    );
    await expect(
      submitMockupGeneration(
        { ...command, cleanupVersionId: null },
        { fetcher },
      ),
    ).resolves.toMatchObject({ jobId: "84" });
    const request = fetcher.mock.calls[0]?.[1];
    expect(JSON.parse(String(request?.body))).toMatchObject({
      signId: "39",
      photoVersionId: "19",
      cleanupVersionId: null,
      artworkVersionId: "57",
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });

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
          spec: command.spec,
          nightView: false,
          artworkVersionId: command.artworkVersionId,
          errorCode: null,
        },
        traceId: "trace-placement",
      }),
    );

    await expect(
      loadCurrentMockupGeneration("11", "39", "19", { fetcher }),
    ).resolves.toMatchObject({
      job: {
        placement,
        spec: command.spec,
        nightView: false,
        artworkVersionId: command.artworkVersionId,
      },
    });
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

  it("reads the photo's projected current job directly when its id is available", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        job: {
          id: "83",
          status: "SUCCEEDED",
          cleanupVersionId: null,
          dayUrl: "/api/projects/11/assets/day",
          nightUrl: "/api/projects/11/assets/night",
          errorCode: null,
        },
        traceId: "trace-current-job",
      }),
    );

    await expect(
      loadCurrentMockupGeneration("11", "39", "19", {
        currentJobId: "83",
        fetcher,
      }),
    ).resolves.toMatchObject({
      job: { id: "83", status: "SUCCEEDED", cleanupVersionId: null },
      traceId: "trace-current-job",
    });
    expect(fetcher).toHaveBeenCalledWith(
      "/api/projects/11/mockup/generation?jobId=83",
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

  it("reads a saved generation based on an original photo", async () => {
    const fetcher = vi.fn(async () =>
      Response.json({
        job: {
          id: "84",
          status: "SUCCEEDED",
          cleanupVersionId: null,
          dayUrl: "/api/projects/11/assets/day",
          nightUrl: null,
          errorCode: null,
        },
        traceId: "trace-raw",
      }),
    );
    await expect(
      loadCurrentMockupGeneration("11", "39", "19", { fetcher }),
    ).resolves.toMatchObject({
      job: { id: "84", cleanupVersionId: null, status: "SUCCEEDED" },
    });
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
