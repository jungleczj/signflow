import { describe, expect, it } from "vitest";

import {
  buildProposalMapSurface,
  proposalMapAssetUrl,
  proposalMapHasAsset,
  selectProposalMap,
  type ProposalMapRecord,
} from "./proposal-map-model";

const hashA = "a".repeat(64);
const hashB = "b".repeat(64);

const satellite: ProposalMapRecord = {
  id: "1",
  label: "Satellite",
  type: "SATELLITE",
  assetHash: null,
};
const floorPlan: ProposalMapRecord = {
  id: "2",
  label: "Ground floor plan",
  type: "FLOOR_PLAN",
  assetHash: hashA,
};
const interior: ProposalMapRecord = {
  id: "3",
  label: "Interior",
  type: "INTERIOR",
  assetHash: hashB,
};

describe("Proposal map model", () => {
  it("detects only valid sha256 asset hashes", () => {
    expect(proposalMapHasAsset(floorPlan)).toBe(true);
    expect(proposalMapHasAsset(satellite)).toBe(false);
    expect(proposalMapHasAsset({ ...floorPlan, assetHash: "not-a-hash" })).toBe(
      false,
    );
  });

  it("selects a saved map asset instead of the empty satellite placeholder", () => {
    expect(
      selectProposalMap([satellite, floorPlan], "No linked map label"),
    ).toBe(floorPlan);
    expect(
      selectProposalMap([satellite, floorPlan], "No linked map label")?.id,
    ).toBe("2");
  });

  it("honors an explicit saved map label", () => {
    expect(
      selectProposalMap([satellite, floorPlan, interior], "Interior")?.id,
    ).toBe("3");
  });

  it("skips a failed map asset and uses the next saved map", () => {
    expect(
      selectProposalMap([satellite, floorPlan, interior], "Interior", ["3"]),
    ).toBe(floorPlan);
  });

  it("builds the authenticated map asset URL", () => {
    expect(proposalMapAssetUrl("42", floorPlan)).toBe(
      "/api/projects/42/maps/2/asset",
    );
    expect(proposalMapAssetUrl("42", satellite)).toBeNull();
  });

  it("builds an image surface from a saved map asset", () => {
    expect(
      buildProposalMapSurface(
        "42",
        [satellite, floorPlan],
        "No linked map label",
      ),
    ).toEqual({
      kind: "IMAGE",
      src: "/api/projects/42/maps/2/asset",
      map: floorPlan,
    });
  });

  it("falls back to an address-driven map when no saved asset is usable", () => {
    expect(
      buildProposalMapSurface(
        "42",
        [satellite],
        "No linked map label",
        [],
        "https://www.google.com/maps?q=test&output=embed",
      ),
    ).toEqual({
      kind: "GOOGLE",
      src: "https://www.google.com/maps?q=test&output=embed",
      map: satellite,
    });
  });

  it("returns an empty surface only when no saved asset or address map is usable", () => {
    expect(
      buildProposalMapSurface("42", [satellite], "No linked map label"),
    ).toEqual({ kind: "EMPTY", src: null, map: satellite });
    expect(buildProposalMapSurface("42", [], "No linked map label")).toEqual({
      kind: "EMPTY",
      src: null,
      map: null,
    });
  });
});
