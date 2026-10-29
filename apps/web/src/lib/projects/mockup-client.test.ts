import { afterEach, describe, expect, it, vi } from "vitest";
import { loadMockupWorkspace } from "./mockup-client";

describe("loadMockupWorkspace", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("fails visibly when the read request never returns", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn<typeof fetch>(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () => reject(new DOMException("Aborted", "AbortError")),
            { once: true },
          );
        }),
    );
    vi.stubGlobal("fetch", fetcher);

    const operation = loadMockupWorkspace("11");
    let errorMessage: string | null = null;
    void operation.catch((error: unknown) => {
      errorMessage = error instanceof Error ? error.message : String(error);
    });
    await vi.advanceTimersByTimeAsync(30_000);

    expect(errorMessage).toBe("MOCKUP_WORKSPACE_TIMEOUT");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
  });
});
