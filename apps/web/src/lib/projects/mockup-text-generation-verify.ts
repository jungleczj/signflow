import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  validateMockupTextComposition,
  type MockupPromptSpec,
  type MockupPromptPlacement,
} from "@signflow/vertical-signage";
import {
  handleMockupTextPreparation,
  type MockupTextPreparationDependencies,
} from "./mockup-text-prepare";
import { mockupWorkspaceFromApi } from "./mockup-read-model";
/** Rebuild before queuing: a client-supplied snapshot cannot authorize assets or invent font/path hashes. */
export async function verifyMockupTextGeneration(
  input: Readonly<{
    actorUserId: string;
    projectId: string;
    signId: string;
    photoVersionId: string;
    artworkVersionId: string;
    spec: MockupPromptSpec;
    placement: MockupPromptPlacement;
  }>,
  d: MockupTextPreparationDependencies,
): Promise<void> {
  const composition = validateMockupTextComposition(input.spec.composition);
  const workspace = mockupWorkspaceFromApi(
    await d.loadWorkspace(input.actorUserId, input.projectId),
  );
  const sign = workspace.signs.find((sign) => sign.id === input.signId);
  const asset = sign?.artworks.find(
    (asset) =>
      asset.id === input.artworkVersionId &&
      asset.photoVersionId === input.photoVersionId &&
      asset.hash === composition.artworkHash,
  );
  if (!asset) throw new Error("MOCKUP_TEXT_SOURCE_NOT_CURRENT");
  const response = await handleMockupTextPreparation(
    new Request("https://local.invalid/prepare", {
      method: "POST",
      body: JSON.stringify({
        signId: input.signId,
        photoVersionId: input.photoVersionId,
        textLines: composition.textLines.map(
          ({ bounds: _bounds, fontHash: _font, pathHash: _path, ...line }) =>
            line,
        ),
        artworkElements: composition.artworkElements.map(
          ({ bounds: _bounds, ...artwork }) => artwork,
        ),
      }),
    }),
    input.projectId,
    d,
  );
  if (!response.ok) throw new Error("MOCKUP_TEXT_SOURCE_NOT_CURRENT");
  const body = await response.json();
  if (
    !isDeepStrictEqual(body.prepared.composition, composition) ||
    !isDeepStrictEqual(body.prepared.spec.cabinet, input.spec.cabinet) ||
    !isDeepStrictEqual(body.prepared.spec.film, input.spec.film) ||
    !isDeepStrictEqual(body.prepared.spec.support, input.spec.support) ||
    !isDeepStrictEqual(body.prepared.placement, input.placement)
  )
    throw new Error("MOCKUP_TEXT_COMPOSITION_ARTWORK_MISMATCH");
  const blob = await d.downloadAsset({
    organizationId: workspace.organizationId,
    assetHash: asset.hash,
  });
  if (
    createHash("sha256")
      .update(new Uint8Array(await blob.arrayBuffer()))
      .digest("hex") !== composition.artworkHash
  )
    throw new Error("MOCKUP_TEXT_COMPOSITION_ARTWORK_MISMATCH");
}
