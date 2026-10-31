import { afterEach, describe, expect, it, vi } from "vitest";
import { loadMockupWorkspace, uploadProjectAsset } from "./mockup-client";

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

  it("sends artwork upload with its selected photo version", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({ assetVersionId: "93" }, { status: 201 }),
    );
    vi.stubGlobal("fetch", fetcher);

    await expect(
      uploadProjectAsset({
        projectId: "41",
        signId: "12",
        photoVersionId: "72",
        kind: "ARTWORK",
        file: new File(["<svg></svg>"], "logo.svg", {
          type: "image/svg+xml",
        }),
      }),
    ).resolves.toBe("93");

    const body = fetcher.mock.calls[0]?.[1]?.body;
    expect(body).toBeInstanceOf(FormData);
    expect((body as FormData).get("photoVersionId")).toBe("72");
  });
});
