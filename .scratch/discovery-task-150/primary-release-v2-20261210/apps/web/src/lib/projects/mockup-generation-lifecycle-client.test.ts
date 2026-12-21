import { describe, expect, it, vi } from "vitest";
import {
  archiveMockupGeneration,
  MockupGenerationLifecycleClientError,
  restoreMockupGeneration,
} from "./mockup-generation-lifecycle-client";

const command = {
  projectId: "11",
  signId: "39",
  photoVersionId: "19",
  jobId: "801",
};

function successResponse(result: Record<string, unknown>) {
  return new Response(JSON.stringify({ ...result, traceId: "trace-1" }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

describe("mockup generation lifecycle client", () => {
  it("archives the exact saved job with an idempotency key", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      successResponse({
        jobId: command.jobId,
        archived: true,
        replayed: false,
      }),
    );

    await expect(
      archiveMockupGeneration(command, {
        fetcher,
        idempotencyKey: "archive-1",
      }),
    ).resolves.toMatchObject({ archived: true, jobId: command.jobId });
    expect(fetcher).toHaveBeenCalledWith(
      "/api/projects/11/mockup/generation",
      expect.objectContaining({
        method: "DELETE",
        credentials: "same-origin",
        headers: expect.objectContaining({ "idempotency-key": "archive-1" }),
        body: JSON.stringify({
          signId: "39",
          photoVersionId: "19",
          jobId: "801",
        }),
      }),
    );
  });

  it("restores the exact archived job with an idempotency key", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      successResponse({
        jobId: command.jobId,
        artworkVersionId: "98",
        restored: true,
        replayed: false,
      }),
    );

    await expect(
      restoreMockupGeneration(
        {
          ...command,
          expectedCurrentGenerationId: null,
          expectedCurrentArtworkVersionIds: [],
        },
        {
          fetcher,
          idempotencyKey: "restore-1",
        },
      ),
    ).resolves.toMatchObject({ restored: true, jobId: command.jobId });
    expect(fetcher).toHaveBeenCalledWith(
      "/api/projects/11/mockup/generation",
      expect.objectContaining({
        method: "PUT",
        credentials: "same-origin",
        headers: expect.objectContaining({ "idempotency-key": "restore-1" }),
      }),
    );
  });

  it("surfaces safe lifecycle codes and trace ids for real failures", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ code: "MOCKUP_SOURCE_STALE", traceId: "trace-2" }),
        {
          status: 409,
          headers: { "content-type": "application/json" },
        },
      ),
    );

    await expect(
      archiveMockupGeneration(command, {
        fetcher,
        idempotencyKey: "archive-2",
      }),
    ).rejects.toMatchObject({
      code: "MOCKUP_SOURCE_STALE",
      status: 409,
      traceId: "trace-2",
    } satisfies Partial<MockupGenerationLifecycleClientError>);
  });

  it("rejects invalid IDs without issuing a request", async () => {
    const fetcher = vi.fn();
    await expect(
      archiveMockupGeneration({ ...command, jobId: "0" }, { fetcher }),
    ).rejects.toMatchObject({ code: "MOCKUP_LIFECYCLE_COMMAND_INVALID" });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
