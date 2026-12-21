import { describe, expect, it } from "vitest";

import {
  buildProposalDxf,
  canExportProposalDxf,
  proposalDxfFilename,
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
