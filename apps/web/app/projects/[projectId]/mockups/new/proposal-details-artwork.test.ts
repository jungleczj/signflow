import { expect, it } from "vitest";
import type { MockupGenerationJob } from "../../../../../src/lib/projects/mockup-generation-client";
import type { MockupAsset } from "../../../../../src/lib/projects/mockup-read-model";
import {
  draftArtworksForPhoto,
  proposalArtworkForSign,
} from "./proposal-details-artwork";

const own: MockupAsset = {
  id: "4",
  hash: "a".repeat(64),
  contentType: "image/png",
  widthPixels: 646,
  heightPixels: 147,
  createdAt: "2026-11-25T00:00:00Z",
  assetUrl: "/own-artwork",
};
const saved: MockupGenerationJob = {
  id: "5",
  status: "SUCCEEDED",
  cleanupVersionId: null,
  dayUrl: "/day",
  nightUrl: null,
  artworkVersionId: "1",
  errorCode: null,
};

it("shows the current Sign's sole artwork when a legacy saved job points outside it", () => {
  expect(proposalArtworkForSign(saved, [own], [own])).toEqual({
    generation: null,
    artwork: own,
  });
});

it("keeps the saved dimensions only when the job references this Sign's artwork", () => {
  expect(
    proposalArtworkForSign({ ...saved, artworkVersionId: "4" }, [own], [own]),
  ).toEqual({ generation: { ...saved, artworkVersionId: "4" }, artwork: own });
});

it("only overlays current drafts beyond the published layer inventory", () => {
  const first = { ...own, id: "1", photoVersionId: "20" };
  const second = { ...own, id: "2", photoVersionId: "20" };
  const third = { ...own, id: "3", photoVersionId: "20" };
  const all = [first, second, third, own];
  expect(draftArtworksForPhoto(saved, all)).toEqual([second, third]);
  expect(
    draftArtworksForPhoto(
      { ...saved, renderedArtworkVersionIds: ["1", "2"] },
      all,
    ),
  ).toEqual([third]);
  expect(
    draftArtworksForPhoto({ ...saved, renderedArtworkVersionIds: [] }, all),
  ).toEqual([first, second, third]);
  expect(
    draftArtworksForPhoto({ ...saved, artworkVersionId: undefined }, all),
  ).toEqual([]);
});

it("does not guess among multiple current artworks", () => {
  expect(
    proposalArtworkForSign(
      saved,
      [own, { ...own, id: "6" }],
      [own, { ...own, id: "6" }],
    ),
  ).toEqual({ generation: null, artwork: null });
});

it("does not reuse an artwork from a different photo when it shares the Sign", () => {
  const oldPhotoArtwork = { ...own, photoVersionId: "20" };
  const currentPhotoArtwork = { ...own, id: "6", photoVersionId: "21" };
  expect(
    proposalArtworkForSign(
      { ...saved, artworkVersionId: own.id },
      [oldPhotoArtwork, currentPhotoArtwork],
      [currentPhotoArtwork],
      "21",
    ),
  ).toEqual({ generation: null, artwork: currentPhotoArtwork });
});
