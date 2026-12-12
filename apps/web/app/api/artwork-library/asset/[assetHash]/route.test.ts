import { beforeEach, describe, expect, it, vi } from "vitest";

const { createServerSupabaseClient } = vi.hoisted(() => ({
  createServerSupabaseClient: vi.fn(),
}));

vi.mock("../../../../../src/lib/supabase/server", () => ({
  createServerSupabaseClient,
}));
vi.mock("../../../../../src/lib/projects/project-assets", () => ({
  PROJECT_ASSET_BUCKET: "project-assets",
  projectAssetObjectPath: (organizationId: string, assetHash: string) =>
    `${organizationId}/${assetHash}`,
}));

import { GET } from "./route";

const HASH = "a".repeat(64);

function mockClient(membership: { organization_id: string | number } | null) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: membership });
  const limit = vi.fn(() => ({ maybeSingle }));
  const order = vi.fn(() => ({ limit }));
  const eqStatus = vi.fn(() => ({ order }));
  const eqUser = vi.fn(() => ({ eq: eqStatus }));
  const select = vi.fn(() => ({ eq: eqUser }));
  const from = vi.fn(() => ({ select }));
  const createSignedUrl = vi.fn().mockResolvedValue({
    data: { signedUrl: "https://storage.example/signed" },
    error: null,
  });
  createServerSupabaseClient.mockResolvedValue({
    auth: {
      getClaims: vi.fn().mockResolvedValue({
        data: { claims: { sub: "owner-user-id" } },
        error: null,
      }),
      getUser: vi.fn(),
    },
    from,
    storage: { from: vi.fn(() => ({ createSignedUrl })) },
  });
  return { from, createSignedUrl };
}

describe("artwork asset route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(new Uint8Array([1, 2, 3]), {
          status: 200,
          headers: { "content-type": "image/png" },
        }),
      ),
    );
  });

  it("serves the asset for an active member using the exposed membership view", async () => {
    const { from, createSignedUrl } = mockClient({ organization_id: 24 });

    const response = await GET(
      new Request(`https://signflow.cn/api/artwork-library/asset/${HASH}`),
      { params: Promise.resolve({ assetHash: HASH }) },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, max-age=300");
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(from).toHaveBeenCalledWith("active_memberships");
    expect(createSignedUrl).toHaveBeenCalledWith(
      `24/${HASH}`,
      300,
      undefined,
    );
  });

  it("rejects a caller without an active membership", async () => {
    const { createSignedUrl } = mockClient(null);

    const response = await GET(
      new Request(`https://signflow.cn/api/artwork-library/asset/${HASH}`),
      { params: Promise.resolve({ assetHash: HASH }) },
    );

    expect(response.status).toBe(403);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ code: "ACTIVE_MEMBERSHIP_REQUIRED" });
    expect(createSignedUrl).not.toHaveBeenCalled();
  });
});
