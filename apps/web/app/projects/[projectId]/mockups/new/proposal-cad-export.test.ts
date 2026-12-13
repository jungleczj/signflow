import { describe, expect, it } from "vitest";

import {
  buildProposalDxf,
  canExportProposalDxf,
  proposalDxfFilename,
  proposalCadInput,
} from "./proposal-cad-export";
import { formatProposalDimension } from "./proposal-details-model";
import type { ProposalDetailsProps } from "./proposal-details";

const baseProps: ProposalDetailsProps = {
  signName: "Main / Storefront",
  signType: "Channel Letters",
  widthInches: 60,
  heightInches: 40,
  depthInches: 5,
  accuracy: "VISUAL_ONLY",
};

describe("Proposal DXF export", () => {
  it("requires at least one valid front dimension", () => {
    expect(canExportProposalDxf(baseProps)).toBe(true);
    expect(
      canExportProposalDxf({
        ...baseProps,
        widthInches: null,
        heightInches: null,
      }),
    ).toBe(false);
  });

  it("emits a valid DXF outline with front, section and notes", () => {
    const dxf = buildProposalDxf(baseProps);
    expect(dxf.startsWith("0\nSECTION\n")).toBe(true);
    expect(dxf.endsWith("0\nEOF\n")).toBe(true);
    expect(dxf).toContain("FRONT");
    expect(dxf).toContain("SECTION");
    expect(dxf).toContain("NOTES");
    expect(dxf).toContain(`DEPTH ${formatProposalDimension(5)}`);
    expect(dxf).toContain("NOT FOR FABRICATION");
    expect(dxf).not.toMatch(/NaN|undefined|Infinity/);
  });

  it("writes traced artwork segments onto the ARTWORK layer", () => {
    const dxf = buildProposalDxf(baseProps, [
      { x1: 0, y1: 0, x2: 10, y2: 0 },
      { x1: 0, y1: 1, x2: 8, y2: 1 },
    ]);
    expect(dxf).toContain("ARTWORK");
    expect(dxf).toContain("10.0000");
    expect(dxf).toContain("8.0000");
    expect(dxf).not.toMatch(/NaN|undefined|Infinity/);
  });

  it("uses a safe download filename", () => {
    expect(proposalDxfFilename(baseProps)).toBe(
      "main-storefront-specification.dxf",
    );
  });
});

it("exports a measured single card using its own dimensions, even when the outer size is absent", () => {
  const input = proposalCadInput({
    ...baseProps,
    widthInches: null,
    heightInches: null,
    hasReferenceScale: true,
    elements: [
      {
        id: "artwork:7",
        label: "Artwork",
        draftArtwork: true,
        widthInches: 36,
        heightInches: 12,
        artworkUrl: "/artwork-7",
      },
    ],
  });
  expect(canExportProposalDxf(input)).toBe(true);
  expect(buildProposalDxf(input)).toContain("36.0000");
  expect(buildProposalDxf(input)).toContain("12.0000");
});

it("does not substitute an outer size for an unmeasured card or export unreferenced 2D estimates", () => {
  expect(
    canExportProposalDxf(
      proposalCadInput({
        ...baseProps,
        elements: [
          {
            id: "artwork:7",
            label: "Artwork",
            widthInches: null,
            heightInches: null,
          },
        ],
      }),
    ),
  ).toBe(false);
  expect(
    canExportProposalDxf(
      proposalCadInput({
        ...baseProps,
        hasReferenceScale: false,
        elements: [
          {
            id: "artwork:7",
            label: "Artwork",
            draftArtwork: true,
            widthInches: 36,
            heightInches: 12,
          },
        ],
      }),
    ),
  ).toBe(false);
});

it("retains each measured card and writes artwork segments only once", () => {
  const input = proposalCadInput({
    ...baseProps,
    hasReferenceScale: true,
    elements: [
      {
        id: "artwork:7",
        label: "Artwork 1",
        widthInches: 36,
        heightInches: 12,
      },
      {
        id: "text:8",
        label: "Line 1: CAFE",
        draftArtwork: true,
        widthInches: 24,
        heightInches: 8,
      },
      {
        id: "artwork:9",
        label: "Unknown",
        draftArtwork: true,
        widthInches: null,
        heightInches: null,
      },
    ],
  });
  const dxf = buildProposalDxf(input, [{ x1: 0, y1: 0, x2: 3.1415, y2: 0 }]);
  expect(input.elements).toHaveLength(2);
  expect(dxf).toContain("36.0000");
  expect(dxf).toContain("CAFE");
  expect(dxf.match(/11\n3.1415\n/g)).toHaveLength(1);
});
