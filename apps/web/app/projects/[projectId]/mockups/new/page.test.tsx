import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createMockupServerDependencies, readServerWorkspaceSessionContext } =
  vi.hoisted(() => ({
    createMockupServerDependencies: vi.fn(),
    readServerWorkspaceSessionContext: vi.fn(),
  }));

vi.mock("../../../../../src/lib/auth/server-workspace-access", () => ({
  readServerWorkspaceSession: async () => ({
    access: "SESSION_PENDING",
    account: null,
  }),
  readServerWorkspaceSessionContext,
}));
vi.mock("../../../../../src/lib/projects/server-project-dependencies", () => ({
  createMockupServerDependencies,
}));

import NewMockupPage from "./page";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

const photoHash = "a".repeat(64);
const dayHash = "d".repeat(64);
const artworkHash = "c".repeat(64);
const signedAssetUrl = (hash: string, width: number) =>
  `https://storage.example/storage/v1/render/image/sign/project-assets/7/${hash}?width=${width}`;

const workspace = () => ({
  projectId: "42",
  organizationId: "7",
  signs: [
    {
      id: "8",
      name: "Storefront",
      photos: [
        {
          id: "72",
          cleanupSessionId: null,
          activeCleanupVersionId: null,
          content_hash: photoHash,
          mime_type: "image/jpeg",
          width_pixels: 2400,
          height_pixels: 1600,
          created_at: "2026-11-14T00:00:00Z",
        },
      ],
      measurements: [],
      artworks: [
        {
          id: "95",
          photo_version_id: "72",
          content_hash: artworkHash,
          mime_type: "image/svg+xml",
          width_pixels: 200,
          height_pixels: 100,
          created_at: "2026-11-14T00:00:00Z",
        },
      ],
      cleanups: [],
      concepts: [],
      generatedMockups: [
        {
          photoVersionId: "72",
          activeCleanupVersionId: null,
          latestJobId: "88",
          latestStatus: "SUCCEEDED",
          latestCreatedAt: "2026-11-14T00:00:00Z",
          currentJobId: "88",
          currentCleanupVersionId: null,
          currentAt: "2026-11-14T00:00:00Z",
          dayAsset: {
            contentHash: dayHash,
            mimeType: "image/png",
            widthPixels: 2400,
            heightPixels: 1600,
            createdAt: "2026-11-14T00:00:00Z",
          },
          nightAsset: null,
        },
      ],
    },
  ],
});

const renderPage = async (signId?: string) =>
  await NewMockupPage({
    params: Promise.resolve({ projectId: "42" }),
    searchParams: Promise.resolve({ signId }),
  });

describe("initial authorized Mockup workspace", () => {
  const supabase = {};
  const verifiedActorUserId = vi.fn();
  const loadWorkspace = vi.fn();
  const findActiveMembership = vi.fn();
  const signAsset = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    loadWorkspace.mockResolvedValue(workspace());
    findActiveMembership.mockResolvedValue({
      actorUserId: "user-7",
      organizationId: "7",
      role: "owner",
    });
    signAsset.mockImplementation(
      async ({
        assetHash,
        transform,
      }: {
        assetHash: string;
        transform: { width: number };
      }) => signedAssetUrl(assetHash, transform.width),
    );
    readServerWorkspaceSessionContext.mockResolvedValue({
      session: { access: "SESSION_PENDING", account: null },
      identity: { supabase, actorUserId: "user-7" },
    });
    createMockupServerDependencies.mockResolvedValue({
      verifiedActorUserId,
      findActiveMembership,
      port: { loadWorkspace },
      createDisplayAssetUrl: signAsset,
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it("includes the authorized saved image and thumbnails in the initial HTML", async () => {
    const page = await renderPage("8");
    const html = renderToStaticMarkup(page);
    expect(html).toContain(`src="${signedAssetUrl(dayHash, 1600)}"`);
    expect(html).toContain(`src="${signedAssetUrl(photoHash, 128)}"`);
    expect(createMockupServerDependencies).toHaveBeenCalledOnce();
    expect(createMockupServerDependencies).toHaveBeenCalledWith(supabase);
    expect(verifiedActorUserId).not.toHaveBeenCalled();
    expect(findActiveMembership).toHaveBeenCalledWith("user-7");
    expect(loadWorkspace).toHaveBeenCalledWith("user-7", "42");

    // The first browser render must not depend on a persisted local-only artwork hint.
    vi.stubGlobal("window", {
      location: new URL(
        "https://signflow.test/projects/42/mockups/new?signId=8",
      ),
      localStorage: { getItem: () => '["95"]' },
    });
    expect(renderToStaticMarkup(page)).toBe(html);
  });

  it.each([undefined, "99"])(
    "preserves Sign not found for route sign %s",
    async (signId) => {
      const html = renderToStaticMarkup(await renderPage(signId));
      expect(html).toContain("Sign not found");
      expect(html).not.toContain('alt="After cleanup"');
    },
  );

  it("does not preload project data without a verified actor", async () => {
    readServerWorkspaceSessionContext.mockResolvedValueOnce({
      session: { access: "SESSION_PENDING", account: null },
      identity: null,
    });
    const html = renderToStaticMarkup(await renderPage("8"));
    expect(html).toContain("Loading project photos");
    expect(createMockupServerDependencies).not.toHaveBeenCalled();
  });

  it("leaves the editor ready to use its existing client read when preload fails", async () => {
    loadWorkspace.mockRejectedValueOnce(new Error("temporarily unavailable"));
    const html = renderToStaticMarkup(await renderPage("8"));
    expect(loadWorkspace).toHaveBeenCalledOnce();
    expect(html).toContain("Loading project photos");
    expect(signAsset).not.toHaveBeenCalled();
  });

  it("withholds workspace data when active organization and projection disagree", async () => {
    loadWorkspace.mockResolvedValueOnce({
      ...workspace(),
      organizationId: "9",
    });
    const html = renderToStaticMarkup(await renderPage("8"));
    expect(loadWorkspace).toHaveBeenCalledOnce();
    expect(html).toContain("Loading project photos");
    expect(html).not.toContain("Storefront");
    expect(signAsset).not.toHaveBeenCalled();
  });
});
