import { describe, expect, it, vi } from "vitest";
import {
  handleMockupGenerationArchive,
  handleMockupGenerationRestore,
  type MockupGenerationLifecycleHttpDependencies,
} from "./mockup-generation-lifecycle-http";

function deps(): MockupGenerationLifecycleHttpDependencies {
  return {
    verifiedActorUserId: async () => "user-1",
    archiveCurrentJob: vi.fn(async () => ({
      jobId: "77",
      archived: true as const,
      replayed: false,
    })),
    restoreArchivedJob: vi.fn(async () => ({
      jobId: "77",
      artworkVersionId: "98",
      restored: true as const,
      replayed: false,
    })),
    acceptReviewedJob: vi.fn(async () => ({
      jobId: "77",
      accepted: true as const,
      replayed: false,
    })),
    traceId: () => "lifecycle-trace",
  };
}

function request(
  method: "DELETE" | "PUT",
  body: unknown = {
    signId: "39",
    photoVersionId: "19",
    jobId: "77",
    expectedCurrentGenerationId: null,
    expectedCurrentArtworkVersionIds: [],
  },
) {
  return new Request(
    "https://signflow.test/api/projects/11/mockup/generation",
    {
      method,
      headers: {
        "content-type": "application/json",
        "idempotency-key": "render-action-1",
      },
      body: JSON.stringify(body),
    },
  );
}

describe("mockup generation lifecycle HTTP", () => {
  it("archives only the expected persisted current render", async () => {
    const d = deps();
    const response = await handleMockupGenerationArchive(
      request("DELETE"),
      "11",
      d,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      jobId: "77",
      archived: true,
      replayed: false,
      traceId: "lifecycle-trace",
    });
    expect(d.archiveCurrentJob).toHaveBeenCalledWith({
      actorUserId: "user-1",
      projectId: "11",
      signId: "39",
      photoVersionId: "19",
      jobId: "77",
      idempotencyKey: "render-action-1",
      traceId: "lifecycle-trace",
    });
    expect(d.restoreArchivedJob).not.toHaveBeenCalled();
  });

  it("restores a persisted render with an explicit idempotent command", async () => {
    const d = deps();
    const response = await handleMockupGenerationRestore(
      request("PUT"),
      "11",
      d,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      jobId: "77",
      artworkVersionId: "98",
      restored: true,
      replayed: false,
      traceId: "lifecycle-trace",
    });
    expect(d.restoreArchivedJob).toHaveBeenCalledWith({
      actorUserId: "user-1",
      projectId: "11",
      signId: "39",
      photoVersionId: "19",
      jobId: "77",
      idempotencyKey: "render-action-1",
      traceId: "lifecycle-trace",
      expectedCurrentGenerationId: null,
      expectedCurrentArtworkVersionIds: [],
    });
    expect(d.archiveCurrentJob).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated requests and malformed identities before writes", async () => {
    const unauthorized = deps();
    unauthorized.verifiedActorUserId = async () => null;
    expect(
      (
        await handleMockupGenerationArchive(
          request("DELETE"),
          "11",
          unauthorized,
        )
      ).status,
    ).toBe(401);
    expect(unauthorized.archiveCurrentJob).not.toHaveBeenCalled();

    const malformed = deps();
    expect(
      (
        await handleMockupGenerationArchive(
          request("DELETE", { signId: "0", photoVersionId: "19", jobId: "77" }),
          "11",
          malformed,
        )
      ).status,
    ).toBe(400);
    expect(malformed.archiveCurrentJob).not.toHaveBeenCalled();
  });

  it("requires idempotency keys and maps stale/current conflicts safely", async () => {
    const missingKey = deps();
    const noKey = new Request(
      "https://signflow.test/api/projects/11/mockup/generation",
      {
        method: "DELETE",
        body: JSON.stringify({
          signId: "39",
          photoVersionId: "19",
          jobId: "77",
        }),
      },
    );
    expect(
      (await handleMockupGenerationArchive(noKey, "11", missingKey)).status,
    ).toBe(400);
    expect(missingKey.archiveCurrentJob).not.toHaveBeenCalled();

    const stale = deps();
    stale.archiveCurrentJob = vi.fn(async () => {
      throw new Error("MOCKUP_GENERATION_NOT_CURRENT");
    });
    const response = await handleMockupGenerationArchive(
      request("DELETE"),
      "11",
      stale,
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      code: "MOCKUP_GENERATION_NOT_CURRENT",
      traceId: "lifecycle-trace",
    });

    for (const code of [
      "MOCKUP_GENERATION_NOT_READY",
      "MOCKUP_GENERATION_CURRENT_CONFLICT",
      "MOCKUP_SOURCE_STALE",
      "MOCKUP_JOB_ALREADY_RUNNING",
      "IDEMPOTENCY_CONFLICT",
    ]) {
      const conflicting = deps();
      conflicting.restoreArchivedJob = vi.fn(async () => {
        throw new Error(code);
      });
      expect(
        (await handleMockupGenerationRestore(request("PUT"), "11", conflicting))
          .status,
      ).toBe(409);
    }
  });

  it("does not expose raw persistence errors", async () => {
    const d = deps();
    d.restoreArchivedJob = vi.fn(async () => {
      throw new Error("secret database detail");
    });
    const response = await handleMockupGenerationRestore(
      request("PUT"),
      "11",
      d,
    );
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      code: "MOCKUP_LIFECYCLE_FAILED",
      traceId: "lifecycle-trace",
    });

    const accessDenied = deps();
    accessDenied.archiveCurrentJob = vi.fn(async () => {
      throw new Error("MOCKUP_ACCESS_DENIED");
    });
    expect(
      (
        await handleMockupGenerationArchive(
          request("DELETE"),
          "11",
          accessDenied,
        )
      ).status,
    ).toBe(403);
  });
});
