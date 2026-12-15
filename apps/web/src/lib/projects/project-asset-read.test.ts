import { describe, expect, it, vi } from "vitest";

import {
  downloadProjectAssetByRanges,
  handleProjectAssetRead,
} from "./project-asset-read";

const hash = "b".repeat(64);
const base = {
  verifiedActorUserId: vi.fn(async () => "user-1"),
  findActiveMembership: vi.fn(async () => ({
    organizationId: "4",
    actorUserId: "user-1",
    role: "owner",
  })),
  loadWorkspace: vi.fn(async () => ({
    projectId: "12",
    organizationId: "4",
    signs: [
      {
        id: "7",
        name: "Main",
        photos: [
          {
            id: 1,
            content_hash: hash,
            mime_type: "image/png",
            width_pixels: 1,
            height_pixels: 1,
            created_at: "2026-09-21T00:00:00Z",
          },
        ],
        measurements: [],
        artworks: [],
        cleanups: [],
        concepts: [],
      },
    ],
  })),
  createSignedUrl: vi.fn(async () => "https://storage.example/signed"),
  downloadAsset: vi.fn(
    async () => new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }),
  ),
};

describe("handleProjectAssetRead", () => {
  it("uses the lightweight project asset authorization without loading the whole workspace", async () => {
    const loadWorkspace = vi.fn(base.loadWorkspace);
    const isProjectAssetReadable = vi.fn(async () => true);
    const response = await handleProjectAssetRead(
      new Request("http://local"),
      "12",
      hash,
      { ...base, loadWorkspace, isProjectAssetReadable },
    );
    expect(response.status).toBe(307);
    expect(isProjectAssetReadable).toHaveBeenCalledWith("12", hash);
    expect(loadWorkspace).not.toHaveBeenCalled();
  });

  it("redirects only when the persisted project projection owns the hash", async () => {
    const response = await handleProjectAssetRead(
      new Request("http://local"),
      "12",
      hash,
      base,
    );
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://storage.example/signed",
    );
    expect(response.headers.get("cache-control")).toBe(
      "private, max-age=300, stale-while-revalidate=60",
    );
    expect(base.createSignedUrl).toHaveBeenCalledWith({
      organizationId: "4",
      assetHash: hash,
      expiresIn: 600,
    });
  });

  it("authorizes a generated Day/Night asset from the persisted mockup projection", async () => {
    const generatedHash = "c".repeat(64);
    const loadWorkspace = vi.fn(async () => ({
      projectId: "12",
      organizationId: "4",
      signs: [
        {
          id: "7",
          name: "Main",
          photos: [],
          measurements: [],
          artworks: [],
          cleanups: [],
          concepts: [],
          generatedMockups: [
            {
              photoVersionId: "91",
              activeCleanupVersionId: "201",
              latestJobId: "301",
              latestStatus: "SUCCEEDED",
              latestCreatedAt: "2026-11-01T00:01:00Z",
              currentJobId: "301",
              currentCleanupVersionId: "201",
              currentAt: "2026-11-01T00:02:00Z",
              dayAsset: {
                contentHash: generatedHash,
                mimeType: "image/png",
                widthPixels: 1200,
                heightPixels: 800,
                createdAt: "2026-11-01T00:02:00Z",
              },
              nightAsset: null,
            },
          ],
        },
      ],
    }));
    const response = await handleProjectAssetRead(
      new Request("http://local"),
      "12",
      generatedHash,
      { ...base, loadWorkspace },
    );

    expect(response.status).toBe(307);
    expect(loadWorkspace).toHaveBeenCalledWith("user-1", "12");
    expect(base.createSignedUrl).toHaveBeenCalledWith({
      organizationId: "4",
      assetHash: generatedHash,
      expiresIn: 600,
    });
  });

  it.each([
    ["12", "4", 200],
    ["13", "4", 404],
    ["12", "5", 404],
  ] as const)(
    "checks project %s and organization %s before serving a retained candidate",
    async (projectId, organizationId, expected) => {
      const asset = {
        contentHash: "f".repeat(64),
        mimeType: "image/png",
        widthPixels: 1200,
        heightPixels: 800,
        createdAt: "2026-11-01T00:02:00Z",
      };
      const saved = {
        photoVersionId: "91",
        activeCleanupVersionId: null,
        latestJobId: "301",
        latestStatus: "MANUAL_REVIEW",
        latestCreatedAt: asset.createdAt,
        currentJobId: null,
        currentCleanupVersionId: null,
        currentAt: null,
        dayAsset: null,
        nightAsset: null,
        available: {
          jobId: "301",
          status: "MANUAL_REVIEW",
          cleanupVersionId: null,
          createdAt: asset.createdAt,
          dayAsset: asset,
          nightAsset: null,
        },
      };
      const downloadAsset = vi.fn(
        async () => new Blob(["png"], { type: "image/png" }),
      );
      const loadWorkspace = async () => ({
        projectId,
        organizationId,
        signs: [
          {
            id: "7",
            name: "Main",
            photos: [],
            measurements: [],
            artworks: [],
            cleanups: [],
            concepts: [],
            generatedMockups: [saved],
          },
        ],
      });
      const response = await handleProjectAssetRead(
        new Request("http://local?download=1"),
        "12",
        asset.contentHash,
        { ...base, loadWorkspace, downloadAsset },
      );
      expect(response.status).toBe(expected);
      expect(downloadAsset).toHaveBeenCalledTimes(expected === 200 ? 1 : 0);
    },
  );

  it("signs a bounded display image transformation for authorized photos", async () => {
    const createSignedUrl = vi.fn(async () => "https://storage.example/signed");
    const response = await handleProjectAssetRead(
      new Request("http://local?variant=display"),
      "12",
      hash,
      { ...base, createSignedUrl },
    );

    expect(response.status).toBe(307);
    expect(createSignedUrl).toHaveBeenCalledWith({
      organizationId: "4",
      assetHash: hash,
      expiresIn: 600,
      transform: { width: 1600, quality: 82 },
    });
  });

  it("falls back to the authorized original when Storage cannot sign a transformed image", async () => {
    const createSignedUrl = vi
      .fn()
      .mockRejectedValueOnce(new Error("TRANSFORM_NOT_AVAILABLE"))
      .mockResolvedValueOnce("https://storage.example/original");
    const response = await handleProjectAssetRead(
      new Request("http://local?variant=display"),
      "12",
      hash,
      { ...base, createSignedUrl },
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://storage.example/original",
    );
    expect(createSignedUrl).toHaveBeenNthCalledWith(1, {
      organizationId: "4",
      assetHash: hash,
      expiresIn: 600,
      transform: { width: 1600, quality: 82 },
    });
    expect(createSignedUrl).toHaveBeenNthCalledWith(2, {
      organizationId: "4",
      assetHash: hash,
      expiresIn: 600,
    });
  });

  it("signs a small crop for photo thumbnails", async () => {
    const createSignedUrl = vi.fn(async () => "https://storage.example/signed");
    const response = await handleProjectAssetRead(
      new Request("http://local?variant=thumbnail"),
      "12",
      hash,
      { ...base, createSignedUrl },
    );

    expect(response.status).toBe(307);
    expect(createSignedUrl).toHaveBeenCalledWith({
      organizationId: "4",
      assetHash: hash,
      expiresIn: 600,
      transform: {
        width: 128,
        height: 96,
        resize: "cover",
        quality: 70,
      },
    });
  });

  it("rejects unsupported asset variants", async () => {
    const createSignedUrl = vi.fn(async () => "https://storage.example/signed");
    const response = await handleProjectAssetRead(
      new Request("http://local?variant=original-full-resolution"),
      "12",
      hash,
      { ...base, createSignedUrl },
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      code: "PROJECT_ASSET_VARIANT_INVALID",
    });
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it("streams an authorized project photo through the same origin when requested for image processing", async () => {
    const downloadAsset = vi.fn(
      async () => new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }),
    );
    const createSignedUrl = vi.fn(async () => "https://storage.example/signed");
    const response = await handleProjectAssetRead(
      new Request("http://local?download=1"),
      "12",
      hash,
      { ...base, downloadAsset, createSignedUrl },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toBe(
      "private, max-age=300, stale-while-revalidate=60",
    );
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([
      1, 2, 3,
    ]);
    expect(downloadAsset).toHaveBeenCalledWith({
      organizationId: "4",
      assetHash: hash,
    });
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it("serves authorized SVG artwork through the same origin with a restrictive policy", async () => {
    const downloadAsset = vi.fn(
      async () =>
        new Blob(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], {
          type: "image/svg+xml",
        }),
    );
    const response = await handleProjectAssetRead(
      new Request("http://local?download=1"),
      "12",
      hash,
      { ...base, downloadAsset },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/svg+xml");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-security-policy")).toContain(
      "sandbox",
    );
    expect(await response.text()).toContain("<svg");
  });

  it("rejects non-image bodies from the authorized image processing endpoint", async () => {
    const response = await handleProjectAssetRead(
      new Request("http://local?download=1"),
      "12",
      hash,
      {
        ...base,
        downloadAsset: async () =>
          new Blob(["not an image"], { type: "text/html" }),
      },
    );

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({
      code: "PROJECT_ASSET_CONTENT_INVALID",
    });
  });

  it("does not sign an arbitrary storage hash", async () => {
    const response = await handleProjectAssetRead(
      new Request("http://local"),
      "12",
      "c".repeat(64),
      base,
    );
    expect(response.status).toBe(404);
  });

  it("allows an authorized historical Survey photo hash without putting it back in the active workspace", async () => {
    const oldHash = "a".repeat(64);
    const isProjectAssetReadable = vi.fn(async () => true);
    const loadWorkspace = vi.fn(base.loadWorkspace);
    const response = await handleProjectAssetRead(
      new Request("http://local"),
      "12",
      oldHash,
      {
        ...base,
        loadWorkspace,
        isProjectAssetReadable,
      },
    );
    expect(response.status).toBe(307);
    expect(isProjectAssetReadable).toHaveBeenCalledWith("12", oldHash);
    expect(loadWorkspace).not.toHaveBeenCalled();
  });

  it("falls back to the persisted workspace when lightweight authorization returns false", async () => {
    const loadWorkspace = vi.fn(base.loadWorkspace);
    const isProjectAssetReadable = vi.fn(async () => false);
    const response = await handleProjectAssetRead(
      new Request("http://local"),
      "12",
      hash,
      {
        ...base,
        loadWorkspace,
        isProjectAssetReadable,
      },
    );
    expect(response.status).toBe(307);
    expect(loadWorkspace).toHaveBeenCalledWith("user-1", "12");
  });

  it("falls back to the persisted workspace when lightweight authorization is unavailable", async () => {
    const loadWorkspace = vi.fn(base.loadWorkspace);
    const isProjectAssetReadable = vi.fn(async () => {
      throw new Error("RPC_UNAVAILABLE");
    });
    const response = await handleProjectAssetRead(
      new Request("http://local"),
      "12",
      hash,
      {
        ...base,
        loadWorkspace,
        isProjectAssetReadable,
      },
    );
    expect(response.status).toBe(307);
    expect(loadWorkspace).toHaveBeenCalledWith("user-1", "12");
  });
});

describe("downloadProjectAssetByRanges", () => {
  it("requests identity encoding so Storage exposes byte-range metadata", async () => {
    const source = new TextEncoder().encode('<svg id="logo"></svg>');
    const expectedHash = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", source)),
      (byte) => byte.toString(16).padStart(2, "0"),
    ).join("");
    const fetcher = vi.fn(
      async (_url: URL | RequestInfo, init?: RequestInit) => {
        const requestHeaders = new Headers(init?.headers);
        if (init?.method === "HEAD") {
          if (requestHeaders.get("accept-encoding") !== "identity") {
            return new Response(null, {
              status: 200,
              headers: {
                "content-type": "image/svg+xml",
                "content-encoding": "br",
              },
            });
          }
          return new Response(null, {
            status: 200,
            headers: {
              "content-length": String(source.byteLength),
              "content-type": "image/svg+xml",
              "accept-ranges": "bytes",
            },
          });
        }
        expect(requestHeaders.get("accept-encoding")).toBe("identity");
        const range = requestHeaders.get("range");
        const match = /^bytes=(\d+)-(\d+)$/.exec(range ?? "");
        if (!match) throw new Error("missing range");
        const start = Number(match[1]);
        const end = Number(match[2]);
        return new Response(source.slice(start, end + 1), {
          status: 206,
          headers: {
            "content-range": `bytes ${start}-${end}/${source.byteLength}`,
          },
        });
      },
    );

    const result = await downloadProjectAssetByRanges({
      signedUrl:
        "https://project.supabase.co/storage/v1/object/sign/project-assets/file?token=signed",
      expectedOrigin: "https://project.supabase.co",
      expectedHash,
      maxBytes: 1024,
      fetcher: fetcher as typeof fetch,
    });

    expect(result.type).toBe("image/svg+xml");
    expect(new Uint8Array(await result.arrayBuffer())).toEqual(source);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("accepts validated SVG artwork while preserving the content hash", async () => {
    const source = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
    );
    const expectedHash = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", source)),
      (byte) => byte.toString(16).padStart(2, "0"),
    ).join("");
    const fetcher = vi.fn(
      async (_url: URL | RequestInfo, init?: RequestInit) => {
        if (init?.method === "HEAD")
          return new Response(null, {
            status: 200,
            headers: {
              "content-length": String(source.byteLength),
              "content-type": "image/svg+xml; charset=utf-8",
              "accept-ranges": "bytes",
            },
          });
        const range = new Headers(init?.headers).get("range");
        const match = /^bytes=(\d+)-(\d+)$/.exec(range ?? "");
        if (!match) throw new Error("missing range");
        const start = Number(match[1]);
        const end = Number(match[2]);
        return new Response(source.slice(start, end + 1), {
          status: 206,
          headers: {
            "content-range": `bytes ${start}-${end}/${source.byteLength}`,
          },
        });
      },
    );

    const result = await downloadProjectAssetByRanges({
      signedUrl:
        "https://project.supabase.co/storage/v1/object/sign/project-assets/file?token=signed",
      expectedOrigin: "https://project.supabase.co",
      expectedHash,
      maxBytes: 1024,
      fetcher: fetcher as typeof fetch,
      chunkBytes: 11,
      concurrency: 2,
    });

    expect(result.type).toBe("image/svg+xml");
    expect(new Uint8Array(await result.arrayBuffer())).toEqual(source);
  });

  it("downloads validated ranges concurrently and verifies the content hash", async () => {
    const source = new Uint8Array([1, 2, 3, 4, 5, 6, 7]);
    const expectedHash = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", source)),
      (byte) => byte.toString(16).padStart(2, "0"),
    ).join("");
    const fetcher = vi.fn(
      async (_url: URL | RequestInfo, init?: RequestInit) => {
        if (init?.method === "HEAD")
          return new Response(null, {
            status: 200,
            headers: {
              "content-length": String(source.byteLength),
              "content-type": "image/png",
              "accept-ranges": "bytes",
            },
          });
        const range = new Headers(init?.headers).get("range");
        const match = /^bytes=(\d+)-(\d+)$/.exec(range ?? "");
        if (!match) throw new Error("missing range");
        const start = Number(match[1]);
        const end = Number(match[2]);
        return new Response(source.slice(start, end + 1), {
          status: 206,
          headers: { "content-range": `bytes ${start}-${end}/7` },
        });
      },
    );

    const result = await downloadProjectAssetByRanges({
      signedUrl:
        "https://project.supabase.co/storage/v1/object/sign/project-assets/file?token=signed",
      expectedOrigin: "https://project.supabase.co",
      expectedHash,
      maxBytes: 20,
      fetcher: fetcher as typeof fetch,
      chunkBytes: 3,
      concurrency: 2,
    });

    expect(result.type).toBe("image/png");
    expect([...new Uint8Array(await result.arrayBuffer())]).toEqual([
      ...source,
    ]);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("rejects a signed URL outside the configured Supabase origin", async () => {
    await expect(
      downloadProjectAssetByRanges({
        signedUrl: "https://attacker.example/file?token=signed",
        expectedOrigin: "https://project.supabase.co",
        expectedHash: "a".repeat(64),
        maxBytes: 20,
      }),
    ).rejects.toThrow("PROJECT_ASSET_SIGNED_URL_INVALID");
  });

  it("rejects incomplete or corrupted range responses", async () => {
    const fetcher = vi.fn(
      async (_url: URL | RequestInfo, init?: RequestInit) =>
        init?.method === "HEAD"
          ? new Response(null, {
              status: 200,
              headers: {
                "content-length": "3",
                "content-type": "image/png",
                "accept-ranges": "bytes",
              },
            })
          : new Response(new Uint8Array([1, 2]), {
              status: 206,
              headers: { "content-range": "bytes 0-2/3" },
            }),
    );

    await expect(
      downloadProjectAssetByRanges({
        signedUrl:
          "https://project.supabase.co/storage/v1/object/sign/project-assets/file?token=signed",
        expectedOrigin: "https://project.supabase.co",
        expectedHash: "a".repeat(64),
        maxBytes: 20,
        fetcher: fetcher as typeof fetch,
      }),
    ).rejects.toThrow("PROJECT_ASSET_RANGE_INVALID");
  });

  it("cancels a server that ignores Range without buffering the whole image", async () => {
    const fullBody = new Response(new Uint8Array([1, 2, 3]), {
      status: 200,
      headers: {
        "content-length": "3",
        "content-type": "image/png",
        "accept-ranges": "bytes",
      },
    });
    const fetcher = vi.fn(
      async (_url: URL | RequestInfo, init?: RequestInit) =>
        init?.method === "HEAD"
          ? new Response(null, {
              status: 200,
              headers: {
                "content-length": "3",
                "content-type": "image/png",
                "accept-ranges": "bytes",
              },
            })
          : fullBody,
    );

    await expect(
      downloadProjectAssetByRanges({
        signedUrl:
          "https://project.supabase.co/storage/v1/object/sign/project-assets/file?token=signed",
        expectedOrigin: "https://project.supabase.co",
        expectedHash: "a".repeat(64),
        maxBytes: 20,
        fetcher: fetcher as typeof fetch,
      }),
    ).rejects.toThrow("PROJECT_ASSET_RANGE_INVALID");
    expect(fullBody.bodyUsed).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("preserves a safe timeout code after the single range retry", async () => {
    const timeout = Object.assign(new Error("request timed out"), {
      name: "TimeoutError",
    });
    const fetcher = vi.fn(
      async (_url: URL | RequestInfo, init?: RequestInit) => {
        if (init?.method === "HEAD")
          return new Response(null, {
            status: 200,
            headers: {
              "content-length": "3",
              "content-type": "image/png",
              "accept-ranges": "bytes",
            },
          });
        throw timeout;
      },
    );

    await expect(
      downloadProjectAssetByRanges({
        signedUrl:
          "https://project.supabase.co/storage/v1/object/sign/project-assets/file?token=signed",
        expectedOrigin: "https://project.supabase.co",
        expectedHash: "a".repeat(64),
        maxBytes: 20,
        fetcher: fetcher as typeof fetch,
      }),
    ).rejects.toThrow("PROJECT_ASSET_RANGE_TIMEOUT");
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
});
