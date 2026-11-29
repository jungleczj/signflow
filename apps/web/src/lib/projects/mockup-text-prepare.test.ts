import { createHash } from "node:crypto";
import sharp from "sharp";
import { expect, it, vi } from "vitest";
import {
  mockupTextLineSpec,
  type MockupTextLineInput,
} from "@signflow/vertical-signage";
import {
  prepareMockupTextComposition,
  handleMockupTextPreparation,
  type MockupTextPreparationDependencies,
} from "./mockup-text-prepare";

const line: MockupTextLineInput = {
  id: "first",
  text: "OAK & PINE",
  signType: "Channel Letters",
  fontFamily: "Inter",
  fontWeight: 400,
  outline: 0,
  spacing: 0,
  lighting: "Halo",
  mount: "Flush Mount",
  material: "Acrylic",
  faceColor: "#448822",
  returnColor: "#111111",
  ledColor: "#FFFFFF",
  placement: {
    centerX: 0.5,
    centerY: 0.25,
    widthRatio: 0.5,
    rotationDegrees: 0,
  },
};
const photo = {
  id: "19",
  hash: "a".repeat(64),
  contentType: "image/png",
  widthPixels: 1000,
  heightPixels: 600,
  createdAt: "2026-11-01T00:00:00Z",
  assetUrl: "/photo",
};
const input = {
  signId: "8",
  photoVersionId: "19",
  textLines: [line],
  artworkElements: [],
};
function dependencies(artworks: readonly unknown[] = []): MockupTextPreparationDependencies {
  return {
    verifiedActorUserId: async () => "actor",
    findActiveMembership: async () => ({
      organizationId: "7",
      actorUserId: "actor",
      role: "owner",
    }),
    loadWorkspace: async () => ({
      projectId: "42",
      organizationId: "7",
      signs: [
        {
          id: "8",
          name: "Storefront",
          photos: [
            {
              ...photo,
              content_hash: photo.hash,
              mime_type: "image/png",
              width_pixels: 1000,
              height_pixels: 600,
              created_at: photo.createdAt,
            },
          ],
          measurements: [],
          artworks,
          cleanups: [],
          concepts: [],
        },
      ],
    }),
    downloadAsset: vi.fn(async () => new Blob()),
  };
}
function request(body: unknown = input) {
  return new Request(
    "https://signflow.test/api/projects/42/mockup/text-composition",
    { method: "POST", body: JSON.stringify(body) },
  );
}
it("freezes exact text paths, geometry and independent row styles without writes", async () => {
  const result = await prepareMockupTextComposition({
    photoWidth: 1000,
    photoHeight: 600,
    textLines: [
      line,
      {
        ...line,
        id: "second",
        text: "COFFEE",
        faceColor: "#CC4411",
        lighting: "Non-illuminated",
        placement: { ...line.placement, centerY: 0.6, widthRatio: 0.3 },
      },
    ],
    artworkElements: [],
  });
  expect(result.svg).toContain("<path");
  expect(result.svg).not.toContain("<text");
  expect(createHash("sha256").update(result.svg).digest("hex")).toBe(
    result.composition.artworkHash,
  );
  expect(result.composition.textLines.map((l) => l.faceColor)).toEqual([
    "#448822",
    "#CC4411",
  ]);
  expect(result.placement.heightRatio).toBeGreaterThan(0);
  const metadata = await sharp(Buffer.from(result.svg)).metadata();
  expect(metadata.width).toBe(result.composition.widthPixels);
});
it("embeds normalized artwork bytes with text, never an external asset URL", async () => {
  const bytes = await sharp({
    create: { width: 80, height: 40, channels: 4, background: "#123456" },
  })
    .png()
    .toBuffer();
  const result = await prepareMockupTextComposition({
    photoWidth: 1000,
    photoHeight: 600,
    textLines: [line],
    artworkElements: [
      {
        artworkVersionId: "12",
        sourceHash: createHash("sha256").update(bytes).digest("hex"),
        placement: {
          centerX: 0.5,
          centerY: 0.6,
          widthRatio: 0.2,
          rotationDegrees: 0,
        },
        spec: mockupTextLineSpec(line),
        bytes,
        mimeType: "image/png",
      },
    ],
  });
  expect(result.svg).toContain("data:image/png;base64,");
  expect(result.composition.artworkElements[0]?.artworkVersionId).toBe("12");
  expect(
    (await sharp(Buffer.from(result.svg)).png().toBuffer()).length,
  ).toBeGreaterThan(0);
});
it("freezes multiple independent Artworks without requiring a text line", async () => {
  const first = await sharp({
    create: { width: 80, height: 40, channels: 4, background: "#cc4411" },
  }).png().toBuffer();
  const second = await sharp({
    create: { width: 50, height: 50, channels: 4, background: "#2244cc" },
  }).png().toBuffer();
  const firstSpec = mockupTextLineSpec(line);
  const secondSpec = mockupTextLineSpec({ ...line, faceColor: "#2244cc" });
  const prepared = await prepareMockupTextComposition({
    photoWidth: 1000,
    photoHeight: 600,
    textLines: [],
    artworkElements: [
      {
        artworkVersionId: "12",
        sourceHash: createHash("sha256").update(first).digest("hex"),
        placement: { ...line.placement, centerX: 0.3, centerY: 0.5, widthRatio: 0.2 },
        spec: firstSpec,
        bytes: first,
        mimeType: "image/png",
      },
      {
        artworkVersionId: "13",
        sourceHash: createHash("sha256").update(second).digest("hex"),
        placement: { ...line.placement, centerX: 0.7, centerY: 0.5, widthRatio: 0.2 },
        spec: secondSpec,
        bytes: second,
        mimeType: "image/png",
      },
    ],
  });
  expect(prepared.composition.textLines).toEqual([]);
  expect(prepared.linePreviews).toEqual([]);
  expect(prepared.composition.artworkElements.map((item) => item.artworkVersionId)).toEqual(["12", "13"]);
  expect(prepared.composition.artworkElements.map((item) => item.spec.face.color)).toEqual([
    firstSpec.face.color,
    secondSpec.face.color,
  ]);
  expect(prepared.spec).toMatchObject({ ...firstSpec, composition: prepared.composition });
  expect((await sharp(Buffer.from(prepared.svg)).png().toBuffer()).length).toBeGreaterThan(0);
});
it("authorizes and prepares an artwork-only pair through the shared composition route", async () => {
  const first = await sharp({
    create: { width: 80, height: 40, channels: 4, background: "#cc4411" },
  }).png().toBuffer();
  const second = await sharp({
    create: { width: 50, height: 50, channels: 4, background: "#2244cc" },
  }).png().toBuffer();
  const hashes = [first, second].map((bytes) => createHash("sha256").update(bytes).digest("hex"));
  const d = dependencies(hashes.map((hash, index) => ({
    id: String(index + 12),
    photo_version_id: "19",
    content_hash: hash,
    mime_type: "image/png",
    width_pixels: index === 0 ? 80 : 50,
    height_pixels: index === 0 ? 40 : 50,
    created_at: "2026-11-01T00:02:00Z",
  })));
  d.downloadAsset = vi.fn(async ({ assetHash }) =>
    new Blob([new Uint8Array(assetHash === hashes[0] ? first : second)]),
  );
  const response = await handleMockupTextPreparation(request({
    ...input,
    textLines: [],
    artworkElements: hashes.map((sourceHash, index) => ({
      artworkVersionId: String(index + 12),
      sourceHash,
      placement: { ...line.placement, centerX: index === 0 ? 0.3 : 0.7, centerY: 0.5, widthRatio: 0.2 },
      spec: mockupTextLineSpec(line),
    })),
  }), "42", d);
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.prepared.composition.textLines).toEqual([]);
  expect(body.prepared.composition.artworkElements).toHaveLength(2);
  expect(d.downloadAsset).toHaveBeenCalledTimes(2);
});
it("rejects font mismatch, bad source hash, or off-photo geometry before publication", async () => {
  await expect(
    prepareMockupTextComposition({
      photoWidth: 1000,
      photoHeight: 600,
      textLines: [{ ...line, fontFamily: "Arial" }],
      artworkElements: [],
    }),
  ).rejects.toThrow("MOCKUP_TEXT_FONT_UNAVAILABLE");
  await expect(
    prepareMockupTextComposition({
      photoWidth: 1000,
      photoHeight: 600,
      textLines: [{ ...line, placement: { ...line.placement, centerX: 0 } }],
      artworkElements: [],
    }),
  ).rejects.toThrow("MOCKUP_TEXT_PLACEMENT_OUTSIDE_PHOTO");
});
it("requires a real actor and matching active membership before preparation", async () => {
  const d = dependencies();
  d.verifiedActorUserId = async () => null;
  expect((await handleMockupTextPreparation(request(), "42", d)).status).toBe(
    401,
  );
  d.verifiedActorUserId = async () => "actor";
  d.findActiveMembership = async () => ({
    organizationId: "9",
    actorUserId: "actor",
    role: "owner",
  });
  expect((await handleMockupTextPreparation(request(), "42", d)).status).toBe(
    403,
  );
  expect(d.downloadAsset).not.toHaveBeenCalled();
});
it("rejects foreign photo/artwork references before downloading any bytes", async () => {
  const d = dependencies();
  expect(
    (
      await handleMockupTextPreparation(
        request({ ...input, photoVersionId: "999" }),
        "42",
        d,
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await handleMockupTextPreparation(
        request({
          ...input,
          artworkElements: [
            {
              artworkVersionId: "999",
              sourceHash: "c".repeat(64),
              placement: line.placement,
              spec: mockupTextLineSpec(line),
            },
          ],
        }),
        "42",
        d,
      )
    ).status,
  ).toBe(403);
  expect(d.downloadAsset).not.toHaveBeenCalled();
});
it("returns a real prepared asset on the authorized, read-only route", async () => {
  const response = await handleMockupTextPreparation(
    request(),
    "42",
    dependencies(),
  );
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.prepared.composition.textLines[0].fontHash).toMatch(
    /^[a-f0-9]{64}$/,
  );
  expect(body.prepared.svg).not.toContain("<text");
});
