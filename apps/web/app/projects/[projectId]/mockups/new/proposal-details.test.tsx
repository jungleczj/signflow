import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";

import {
  ProposalDetails,
  referencedElementDimensions,
  type ProposalDetailsProps,
} from "./proposal-details";
import { formatProposalDimension } from "./proposal-details-model";
import {
  isWhiteArtworkOnTransparent,
  readProposalArtwork,
} from "./proposal-details-diagrams";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

const props: ProposalDetailsProps = {
  signName: "Front entrance",
  signType: "Channel Letters",
  widthInches: 144,
  heightInches: 48,
  accuracy: "FIELD_CALIBRATED",
  artworkUrl: "/api/projects/12/assets/authorized-artwork",
  artworkAspectRatio: 3,
  faceMaterial: "Acrylic",
  returnMaterial: "Aluminum",
  illumination: "Front-lit",
  mounting: "Flush Mount",
  elements: [
    {
      id: "line-7",
      label: "Main lettering",
      widthInches: 144,
      heightInches: 48,
    },
  ],
  localCodes: React.createElement("section", null, "Local Sign Codes"),
};

it("renders real sign data and approved card order without fabricating prices or generation facts", () => {
  const html = renderToStaticMarkup(
    React.createElement(ProposalDetails, props),
  );
  expect(html).toContain("12 ft");
  expect(html).toContain("4 ft");
  expect(html).toContain("Illumination: Front-lit");
  expect(html).toContain("Mounting: Flush Mount");
  expect(html).toContain("Main lettering");
  expect(html).toContain("Front view of Front entrance");
  expect(html).not.toContain("SIGNFLOW");
  expect(html.indexOf("Sign Specifications")).toBeLessThan(
    html.indexOf("Price estimate"),
  );
  expect(html.indexOf("Price estimate")).toBeLessThan(
    html.indexOf("Local Sign Codes"),
  );
  expect(html.indexOf("Local Sign Codes")).toBeLessThan(
    html.indexOf(">Details<"),
  );
  expect(html).toContain("/settings?tab=pricing");
  expect(html).not.toContain("4,999");
  expect(html).not.toContain("20.0s");
});

it("keeps uncalibrated or missing dimensions VISUAL_ONLY and makes missing facts explicit", () => {
  const html = renderToStaticMarkup(
    React.createElement(ProposalDetails, {
      ...props,
      accuracy: "VISUAL_ONLY",
      widthInches: null,
      heightInches: null,
      artworkUrl: null,
    }),
  );
  expect(html).toContain("VISUAL_ONLY");
  expect(html).toContain("Dimensions not available");
  expect(html).toContain("No artwork available");
  expect(html).not.toContain("FIELD_CALIBRATED");
});

it("only exposes price detail when a supplied integer-cents breakdown is valid", () => {
  const estimate = {
    totalCents: 10000,
    materialsCents: 4000,
    laborCents: 1000,
    installationCents: 2500,
    addOnsCents: 2500,
    subtotalCents: 10000,
  };
  const valid = renderToStaticMarkup(
    React.createElement(ProposalDetails, { ...props, estimate }),
  );
  expect(valid).toContain("$100.00");
  expect(valid).toContain("Materials: $40.00");
  expect(valid).toContain("Labor: $10.00");
  expect(valid).toContain("Install: $25.00");
  expect(valid).toContain('aria-label="Edit price estimate"');
  expect(valid).toContain('aria-label="Recalculate price estimate"');
  expect(valid).toContain("Show range");
  expect(valid).toContain("View details");
  const invalid = renderToStaticMarkup(
    React.createElement(ProposalDetails, {
      ...props,
      estimate: { ...estimate, totalCents: 1.5 },
    }),
  );
  expect(invalid).toContain("Price estimate unavailable");
  expect(invalid).not.toContain("$0.02");
});

it("enables Calculate only when a real calculation action is supplied", () => {
  const unavailable = renderToStaticMarkup(
    React.createElement(ProposalDetails, props),
  );
  expect(unavailable).toMatch(/<button[^>]*disabled[^>]*>Calculate<\/button>/);
  const ready = renderToStaticMarkup(
    React.createElement(ProposalDetails, {
      ...props,
      onCalculate: async () => ({
        estimateClass: "BUDGETARY" as const,
        estimate: {
          totalCents: 100,
          subtotalCents: 100,
          materialsCents: 100,
          laborCents: 0,
          installationCents: 0,
          addOnsCents: 0,
        },
        trace: {
          pricingBookVersion: 1,
          inputs: {
            items: [{ letterCount: 1, heightInches: 1 }],
            illumination: null,
            mounting: null,
            racewayLengthInches: null,
            accuracy: "VISUAL_ONLY",
          },
          components: [],
          minimumAdjustmentCents: 0,
          assumptions: [],
          exclusions: [],
        },
      }),
    }),
  );
  expect(ready).not.toMatch(/<button[^>]*disabled[^>]*>Calculate<\/button>/);
  expect(ready).toContain("Calculate a budgetary estimate");
});

it("formats dimensions deterministically without foot/inch overflow or missing-dimension defaults", () => {
  expect(formatProposalDimension(143.99)).toBe("11 ft 11.99 in");
  expect(formatProposalDimension(144)).toBe("12 ft");
  expect(formatProposalDimension(null)).toBe("Not measured");
  expect(formatProposalDimension(143.999)).toBe("12 ft");
  expect(formatProposalDimension(Number.NaN)).toBe("Not measured");
});

it("derives the missing height of a single artwork from its decoded image and the survey-calibrated width", () => {
  const element = {
    id: "artwork",
    label: "Artwork",
    widthInches: 16.85,
    heightInches: null,
  };
  const inheritedUrl = "/api/projects/11/assets/authorized-artwork";
  expect(
    referencedElementDimensions(
      element,
      inheritedUrl,
      { source: inheritedUrl, ratio: 2 },
      true,
    ),
  ).toEqual({ widthInches: 16.85, heightInches: 8.425 });
  expect(
    referencedElementDimensions(
      element,
      inheritedUrl,
      { source: inheritedUrl, ratio: 2 },
      false,
    ).heightInches,
  ).toBeNull();
  expect(
    referencedElementDimensions(
      element,
      inheritedUrl,
      { source: "/different-artwork", ratio: 2 },
      true,
    ).heightInches,
  ).toBeNull();
});

it("shows only supplied section depth and height, never a guessed thickness or sign width on the section", () => {
  const supplied = renderToStaticMarkup(
    React.createElement(ProposalDetails, { ...props, depthInches: 5 }),
  );
  expect(supplied).toContain("DEPTH: 5 in");
  expect(supplied).toContain("HEIGHT: 4 ft");
  expect(supplied).toContain("SECTION DEPTH: 5 in");
  const unknown = renderToStaticMarkup(
    React.createElement(ProposalDetails, { ...props, depthInches: null }),
  );
  expect(unknown).toContain("DEPTH: Not specified");
  expect(unknown).not.toContain("DEPTH: 12 ft");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function installArtworkDecoder() {
  const data = new Uint8ClampedArray(8 * 4 * 4);
  for (let y = 1; y < 3; y++)
    for (let x = 2; x < 6; x++) data.set([255, 255, 255, 255], (y * 8 + x) * 4);
  vi.stubGlobal("window", {
    location: { origin: "http://app.test" },
    Image: class {
      src = "";
      naturalWidth = 8;
      naturalHeight = 4;
      decode = async () => {};
    },
  });
  vi.stubGlobal("document", {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({
        drawImage: () => {},
        getImageData: () => ({ data }),
      }),
    }),
  });
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:authorized-artwork");
  return vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
}

it("uses a checkerboard only for visible white ink on a transparent artwork", () => {
  const whiteLogo = new Uint8ClampedArray(10 * 10 * 4);
  for (let y = 2; y < 8; y++)
    for (let x = 2; x < 8; x++) {
      const pixel = (y * 10 + x) * 4;
      whiteLogo.set([255, 255, 255, 255], pixel);
    }
  expect(isWhiteArtworkOnTransparent(whiteLogo, 10, 10)).toBe(true);

  const translucent = whiteLogo.slice();
  for (let i = 3; i < translucent.length; i += 4)
    if (translucent[i] === 0) translucent[i] = 1;
  expect(isWhiteArtworkOnTransparent(translucent, 10, 10)).toBe(false);

  const darkLetter = whiteLogo.slice();
  darkLetter.set([80, 80, 80, 255], (3 * 10 + 3) * 4);
  expect(isWhiteArtworkOnTransparent(darkLetter, 10, 10)).toBe(false);

  const opaqueWhite = whiteLogo.slice();
  for (let i = 0; i < opaqueWhite.length; i += 4)
    opaqueWhite.set([255, 255, 255, 255], i);
  expect(isWhiteArtworkOnTransparent(opaqueWhite, 10, 10)).toBe(false);
  expect(isWhiteArtworkOnTransparent(new Uint8ClampedArray(7), 10, 10)).toBe(
    false,
  );
});

it("decodes an authorized CORS-readable image response through a Blob before reading alpha pixels", async () => {
  const revoked = installArtworkDecoder();
  const fetcher = vi.fn(
    async () =>
      new Response(new Blob(["image"], { type: "image/png" }), { status: 200 }),
  );
  vi.stubGlobal("fetch", fetcher);
  const result = await readProposalArtwork(
    "/api/projects/12/assets/logo",
    null,
    new AbortController().signal,
  );
  expect(result).toMatchObject({
    url: "blob:authorized-artwork",
    ratio: 2,
    whiteOnTransparent: true,
    ink: { left: 0.25, top: 0.25, width: 0.5, height: 0.5 },
  });
  expect(fetcher).toHaveBeenCalledWith(
    "/api/projects/12/assets/logo",
    expect.objectContaining({ credentials: "same-origin", mode: "cors" }),
  );
  expect(revoked).not.toHaveBeenCalled();
  result.dispose();
  expect(revoked).toHaveBeenCalledWith("blob:authorized-artwork");
});

it("uses the authorized display fallback after an inaccessible primary without inventing full-image bounds", async () => {
  installArtworkDecoder();
  const fetcher = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("CORS blocked"))
    .mockResolvedValueOnce(
      new Response(new Blob(["image"], { type: "image/png" })),
    );
  vi.stubGlobal("fetch", fetcher);
  const result = await readProposalArtwork(
    "https://storage.test/storage/v1/object/sign/primary",
    "/api/projects/12/assets/logo?variant=display",
    new AbortController().signal,
  );
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
    "https://storage.test/storage/v1/object/sign/primary",
    "/api/projects/12/assets/logo?variant=display",
  ]);
  expect(result.ink.width).toBe(0.5);
  result.dispose();
});

it("rejects expired or unreadable artwork instead of drawing a false red frame", async () => {
  installArtworkDecoder();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("denied", { status: 403 })),
  );
  await expect(
    readProposalArtwork(
      "/api/projects/12/assets/logo",
      null,
      new AbortController().signal,
    ),
  ).rejects.toThrow("ARTWORK_DIMENSIONS_UNAVAILABLE");
});

it("keeps a separate card per saved logo when another 2D layer is added", () => {
  const html = renderToStaticMarkup(
    React.createElement(ProposalDetails, {
      ...props,
      hasReferenceScale: true,
      elements: [1, 2, 3].map((number) => ({
        id: `artwork:${number}`,
        label: `Artwork ${number}`,
        widthInches: number * 6,
        heightInches: number * 3,
        draftArtwork: number === 3,
      })),
    }),
  );
  expect(html.match(/aria-label="Sign Specifications/g)).toHaveLength(3);
  expect(html.match(/2D estimate/g)).toHaveLength(1);
  expect(html.match(/FIELD_CALIBRATED/g)).toHaveLength(2);
  expect(html.match(/<td>Artwork /g)).toHaveLength(3);
});

it("renders separate sign measurements and front views for every composition element", () => {
  const html = renderToStaticMarkup(
    React.createElement(ProposalDetails, {
      ...props,
      widthInches: 300,
      heightInches: 100,
      elements: [
        {
          id: "art",
          label: "eTravel",
          signType: "Channel Letters",
          widthInches: 144,
          heightInches: 48,
          artworkCrop: { left: 0, top: 0, width: 0.5, height: 0.5 },
        },
        {
          id: "text",
          label: "test",
          signType: "Dimensional Letters",
          widthInches: 36,
          heightInches: 12,
          artworkCrop: { left: 0.5, top: 0.5, width: 0.5, height: 0.5 },
        },
      ],
    }),
  );
  expect(html.match(/aria-label="Sign Specifications/g)).toHaveLength(2);
  expect(html.match(/Cross-section detail/g)).toHaveLength(2);
  expect(html).not.toContain("25 ft W × 8 ft 4 in H");
  expect(html).toContain("Front view of eTravel");
  expect(html).toContain("Front view of test");
  expect(html).toContain("12 ft W × 4 ft H");
  expect(html).toContain("3 ft W × 1 ft H");
  expect(html).toContain("HEIGHT: 4 ft");
  expect(html).not.toContain("HEIGHT: 8 ft 4 in");
  expect(html).toContain("HEIGHT: 1 ft");
  expect(html).not.toContain("Construction details for eTravel");
});

it("offers scoped fabrication fields without claiming a browser draft is already saved", () => {
  const html = renderToStaticMarkup(
    React.createElement(ProposalDetails, {
      ...props,
      fabricationDraftKey: "signflow:proposal-fabrication:7:42:8:72:88",
      returnMaterial: null,
      returnDescription: "Enabled · #000000",
    }),
  );
  expect(html).toContain("Depth (in)");
  expect(html).toContain("Return material");
  expect(html).toContain("Return configuration");
  expect(html).toContain("Enabled · #000000");
  expect(html).not.toContain("Saved in this browser");
});

it("crops each element before measuring visible alpha and rejects invalid crop coordinates", async () => {
  installArtworkDecoder();
  const pixels = new Uint8ClampedArray(4 * 2 * 4);
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
  const drawImage = vi.fn();
  vi.stubGlobal("document", {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({ drawImage, getImageData: () => ({ data: pixels }) }),
    }),
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(new Blob(["image"], { type: "image/png" }))),
  );
  const crop = { left: 0.25, top: 0.25, width: 0.5, height: 0.5 };
  const result = await readProposalArtwork(
    "/composite",
    null,
    new AbortController().signal,
    crop,
  );
  expect(drawImage).toHaveBeenCalledWith(
    expect.anything(),
    2,
    1,
    4,
    2,
    0,
    0,
    4,
    2,
  );
  expect(result.ink).toEqual(crop);
  result.dispose();
  await expect(
    readProposalArtwork("/composite", null, new AbortController().signal, {
      ...crop,
      left: 0.8,
    }),
  ).rejects.toThrow("ARTWORK_CROP_INVALID");
});

it("does not replace an unavailable single element with a global composite image", () => {
  const html = renderToStaticMarkup(
    React.createElement(ProposalDetails, {
      ...props,
      elements: [
        {
          id: "unmapped",
          label: "Unknown element",
          widthInches: null,
          heightInches: null,
          artworkUrl: null,
          artworkFallbackUrl: null,
          textLabel: null,
        },
      ],
    }),
  );
  expect(html).toContain("No artwork available");
  expect(html).not.toContain("Loading artwork…");
});

it("enables CAD for a reference-measured pending 2D card with its own dimensions", () => {
  const html = renderToStaticMarkup(
    React.createElement(ProposalDetails, {
      ...props,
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
        },
      ],
    }),
  );
  expect(html).toMatch(
    /<button(?![^>]*disabled)[^>]*title="Download a DXF outline of this sign"/,
  );
});

it("gives every text and artwork its own full section, materials and fabrication draft", () => {
  const html = renderToStaticMarkup(
    React.createElement(ProposalDetails, {
      ...props,
      hasReferenceScale: true,
      fabricationDraftKey: "signflow:proposal-fabrication:7:42:8:72:88",
      elements: [
        {
          id: "text:one",
          label: "Line 1: CAFE",
          widthInches: 36,
          heightInches: 12,
          signType: "Channel Letters",
          faceMaterial: "Polycarbonate",
          depthInches: 5,
          returnMaterial: "Aluminum",
          illumination: "Halo",
          mounting: "Raceway Mount",
        },
        {
          id: "artwork:two",
          label: "Artwork 2",
          widthInches: 20,
          heightInches: 8,
          signType: "Dimensional Letters",
          faceMaterial: "Stainless Steel",
          depthInches: 2,
          returnMaterial: "Steel",
          illumination: "Non-illuminated",
          mounting: "Stud Mount",
        },
      ],
    }),
  );
  const sections = html.match(
    /<section[^>]*aria-label="Sign Specifications[^>]*>[\s\S]*?<\/section>/g,
  )!;
  expect(sections).toHaveLength(2);
  for (const section of sections) {
    expect(section).toContain("Front view");
    expect(section).toContain("Cross-section detail");
    expect(section).toContain("Fabrication draft");
  }
  expect(sections[0]).toContain("Polycarbonate");
  expect(sections[0]).toContain("DEPTH: 5 in");
  expect(sections[0]).not.toContain("Stainless Steel");
  expect(sections[1]).toContain("Stainless Steel");
  expect(sections[1]).toContain("DEPTH: 2 in");
  expect(sections[1]).toContain("HEIGHT: 8 in");
  expect(sections[1]).not.toContain("Polycarbonate");
  expect(html.match(/aria-label="Price estimate"/g)).toHaveLength(1);
  expect(html.match(/<tbody>/g)).toHaveLength(1);
});

it("keeps explicitly frozen missing dimensions missing after decoding a sibling or the source", () => {
  expect(
    referencedElementDimensions(
      {
        id: "artwork:missing",
        label: "Artwork",
        widthInches: 20,
        heightInches: null,
        dimensionsFrozen: true,
        artworkUrl: "/own-artwork",
      },
      "/global-artwork",
      { source: "/own-artwork", ratio: 2 },
      true,
    ),
  ).toEqual({
    widthInches: 20,
    heightInches: null,
  });
});
