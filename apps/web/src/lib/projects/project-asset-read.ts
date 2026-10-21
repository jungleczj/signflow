import type { ActiveProjectMembership } from "./project-http";
import { mockupWorkspaceFromApi } from "./mockup-read-model";

export interface ProjectAssetReadDependencies {
  verifiedActorUserId: () => Promise<string | null>;
  findActiveMembership: (actorUserId: string) => Promise<ActiveProjectMembership | null>;
  loadWorkspace: (actorUserId: string, projectId: string) => Promise<unknown>;
  isSurveyPhotoAssetReadable?: (projectId: string, assetHash: string) => Promise<boolean>;
  createSignedUrl: (input: Readonly<{ organizationId: string; assetHash: string; expiresIn: number }>) => Promise<string>;
}

export async function handleProjectAssetRead(
  _request: Request,
  projectId: string,
  assetHash: string,
  dependencies: ProjectAssetReadDependencies,
): Promise<Response> {
  const headers = { "cache-control": "private, no-store" };
  if (!/^[1-9]\d*$/.test(projectId) || !/^[0-9a-f]{64}$/.test(assetHash)) {
    return Response.json({ code: "PROJECT_ASSET_INVALID" }, { status: 400, headers });
  }
  const actorUserId = await dependencies.verifiedActorUserId();
  if (!actorUserId) return Response.json({ code: "AUTHENTICATION_REQUIRED" }, { status: 401, headers });
  const membership = await dependencies.findActiveMembership(actorUserId);
  if (!membership || membership.actorUserId !== actorUserId) {
    return Response.json({ code: "PROJECT_ACCESS_DENIED" }, { status: 403, headers });
  }
  try {
    const workspace = mockupWorkspaceFromApi(await dependencies.loadWorkspace(actorUserId, projectId));
    if (workspace.organizationId !== membership.organizationId) {
      return Response.json({ code: "PROJECT_ASSET_NOT_FOUND" }, { status: 404, headers });
    }
    const readable = ownsHash(workspace, assetHash) ||
      (await dependencies.isSurveyPhotoAssetReadable?.(projectId, assetHash)) === true;
    if (!readable) {
      return Response.json({ code: "PROJECT_ASSET_NOT_FOUND" }, { status: 404, headers });
    }
    const signedUrl = await dependencies.createSignedUrl({
      organizationId: membership.organizationId,
      assetHash,
      expiresIn: 60,
    });
    return Response.redirect(signedUrl, 307);
  } catch {
    return Response.json({ code: "PROJECT_ASSET_READ_FAILED" }, { status: 500, headers });
  }
}

function ownsHash(
  workspace: ReturnType<typeof mockupWorkspaceFromApi>,
  hash: string,
): boolean {
  return workspace.signs.some((sign) =>
    sign.photos.some((asset) => asset.hash === hash) ||
    sign.artworks.some((asset) => asset.hash === hash) ||
    sign.cleanups.some((cleanup) => cleanup.cleanPlateHash === hash) ||
    sign.concepts.some((concept) =>
      concept.renderJobs.some((job) => job.assets.some((asset) => asset.hash === hash)),
    ),
  );
}
