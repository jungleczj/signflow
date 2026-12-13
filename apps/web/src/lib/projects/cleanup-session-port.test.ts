import { describe, expect, it, vi } from "vitest";
import { createCleanupSessionPort } from "./cleanup-session-port";

describe("cleanup session persistence port", () => {
  it.each([
    ["42501", "PROJECT_ACCESS_DENIED"],
    ["23505", "CLEANUP_DATABASE_FAILED"],
  ])("maps only the safe database permission code (%s)", async (code, expected) => {
    const port = createCleanupSessionPort({
      rpc: async () => ({
        data: null,
        error: { code, message: "PROJECT_ACCESS_DENIED private detail", details: "private" },
      }),
    });
    await expect(port.applyCommand({
      projectId: "41",
      signId: "12",
      operation: "GENERATE",
      payload: { photoVersionId: "91", sessionId: null, expectedRevision: 0 },
      idempotencyKey: "direct-cleanup",
      commandHash: "a".repeat(64),
      traceId: "trace-1",
    })).rejects.toEqual(new Error(expected));
  });

  it.each(["GENERATE", "REFINE"] as const)(
    "routes %s directly to the image-model command RPC",
    async (operation) => {
      const rpc = vi.fn(async () => ({
        data: {
          sessionId: "10",
          revision: 1,
          jobId: "30",
          status: "GENERATING",
          activeCleanupVersionId: null,
          replayed: false,
        },
        error: null,
      }));
      const port = createCleanupSessionPort({ rpc });

      await port.applyCommand({
        projectId: "41",
        signId: "12",
        operation,
        payload: {
          photoVersionId: "91",
          sessionId: operation === "GENERATE" ? null : "10",
          expectedRevision: operation === "GENERATE" ? 0 : 2,
        },
        idempotencyKey: "direct-cleanup",
        commandHash: "a".repeat(64),
        traceId: "trace-1",
      });

      expect(rpc).toHaveBeenCalledWith(
        "apply_direct_cleanup_session_command",
        expect.objectContaining({ p_operation: operation }),
      );
    },
  );
});
