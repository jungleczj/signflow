import { createHash } from "node:crypto";
import sharp from "sharp";
import { isFlatSign } from "@signflow/vertical-signage/mockup-text-composition";
import { artworkFace, cabinetFace } from "./mockup-cabinet-reference";
import {
  buildMockupPrompt,
  mockupTextLineSpec,
  validateMockupTextComposition,
  validateMockupTextLineInput,
  type MockupTextLineInput,
  type FrozenMockupArtworkElement,
  type MockupPromptPlacement,
  type MockupPromptSpec,
  type MockupTextComposition,
} from "@signflow/vertical-signage";
import { renderMockupTextPath } from "./mockup-text-path";
import { mockupWorkspaceFromApi } from "./mockup-read-model";
import type { ProjectAssetReadDependencies } from "./project-asset-read";
import { PROJECT_ASSET_MAX_BYTES } from "./project-assets";

export type TextArtworkInput = Omit<FrozenMockupArtworkElement, "bounds">;
export type PreparedTextComposition = Readonly<{
  svg: string;
  composition: MockupTextComposition;
  placement: MockupPromptPlacement;
  spec: MockupPromptSpec;
  linePreviews: readonly Readonly<{
    id: string;
    svg: string;
    widthPixels: number;
    heightPixels: number;
  }>[];
}>;
export type MockupTextPreparationDependencies = Pick<
  ProjectAssetReadDependencies,
  "verifiedActorUserId" | "findActiveMembership" | "loadWorkspace"
> & {
  downloadAsset: NonNullable<ProjectAssetReadDependencies["downloadAsset"]>;
};
const digest = (value: Uint8Array | string) =>
  createHash("sha256").update(value).digest("hex");
const invalid = (): never => {
  throw new Error("MOCKUP_TEXT_COMPOSITION_INVALID");
};
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : invalid();
const id = (value: unknown): value is string =>
  typeof value === "string" && /^[1-9]\d{0,18}$/.test(value);
function rectangle(
  placement: MockupPromptPlacement,
  ratio: number,
  photoWidth: number,
  photoHeight: number,
  flat: boolean,
) {
  if (placement.rotationDegrees !== 0)
    throw new Error("MOCKUP_TEXT_COMPOSITION_ROTATION_UNSUPPORTED");
  const width = placement.widthRatio * photoWidth;
  const stretch = flat && placement.heightRatio !== undefined;
  const height = stretch ? placement.heightRatio * photoHeight : width * ratio;
  const left = placement.centerX * photoWidth - width / 2,
    top = placement.centerY * photoHeight - height / 2;
  if (
    ![width, height, left, top].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    left < -1e-6 ||
    top < -1e-6 ||
    left + width > photoWidth + 1e-6 ||
    top + height > photoHeight + 1e-6
  )
    throw new Error("MOCKUP_TEXT_PLACEMENT_OUTSIDE_PHOTO");
  if (
    placement.heightRatio !== undefined &&
    Math.abs(placement.heightRatio - height / photoHeight) > 0.002
  )
    throw new Error("MOCKUP_TEXT_PLACEMENT_ASPECT_MISMATCH");
  return { left, top, width, height, stretch };
}
function safeSourceSvg(bytes: Uint8Array) {
  const svg = new TextDecoder()
    .decode(bytes)
    .replace(/\b(?:href|src)\s*=\s*["']#[\w:.-]+["']/gi, "")
    .replace(/url\(\s*#[\w:.-]+\s*\)/gi, "");
  if (
    /<!DOCTYPE|<!ENTITY|<script\b|<foreignObject\b|\bon\w+\s*=|(?:href|src)\s*=|url\s*\(|@import/i.test(
      svg,
    )
  )
    throw new Error("MOCKUP_TEXT_SOURCE_UNSAFE");
}
export async function prepareMockupTextComposition(
  input: Readonly<{
    photoWidth: number;
    photoHeight: number;
    textLines: readonly MockupTextLineInput[];
    artworkElements: readonly (TextArtworkInput & {
      bytes: Uint8Array;
      mimeType: string;
    })[];
  }>,
): Promise<PreparedTextComposition> {
  if (
    !Number.isSafeInteger(input.photoWidth) ||
    !Number.isSafeInteger(input.photoHeight) ||
    input.photoWidth < 1 ||
    input.photoHeight < 1 ||
    input.photoWidth > 30000 ||
    input.photoHeight > 30000 ||
    input.textLines.length > 20 ||
    input.artworkElements.length > 20 ||
    input.textLines.length + input.artworkElements.length < 1
  )
    invalid();
  const linePreviews = [];
  const texts = [];
  for (const raw of input.textLines) {
    const line = validateMockupTextLineInput(raw);
    const rendered = await renderMockupTextPath(line);
    const rect = rectangle(
      line.placement,
      line.cabinet
        ? line.cabinet.height / line.cabinet.width
        : rendered.heightPixels / rendered.widthPixels,
      input.photoWidth,
      input.photoHeight,
      isFlatSign(line.signType),
    );
    texts.push({ line, rendered, rect });
    linePreviews.push({ id: line.id, ...rendered });
  }
  const artworks = [];
  for (const element of input.artworkElements) {
    if (digest(element.bytes) !== element.sourceHash)
      throw new Error("MOCKUP_TEXT_SOURCE_HASH_MISMATCH");
    if (element.bytes.length > PROJECT_ASSET_MAX_BYTES)
      throw new Error("MOCKUP_TEXT_COMPOSITION_TOO_LARGE");
    if (element.mimeType === "image/svg+xml") safeSourceSvg(element.bytes);
    const image = await sharp(element.bytes, { limitInputPixels: 40_000_000 })
      .rotate()
      .png()
      .toBuffer({ resolveWithObject: true });
    const rect = rectangle(
      element.placement,
      element.spec.cabinet
        ? element.spec.cabinet.height / element.spec.cabinet.width
        : image.info.height / image.info.width,
      input.photoWidth,
      input.photoHeight,
      isFlatSign(element.spec.signType),
    );
    artworks.push({ element, png: image.data, rect });
  }
  const rects = [...artworks.map((a) => a.rect), ...texts.map((t) => t.rect)];
  const left = Math.min(...rects.map((r) => r.left)),
    top = Math.min(...rects.map((r) => r.top));
  const width = Math.max(...rects.map((r) => r.left + r.width)) - left,
    height = Math.max(...rects.map((r) => r.top + r.height)) - top;
  const scale = Math.min(1, 4096 / Math.max(width, height));
  const widthPixels = Math.max(1, Math.ceil(width * scale)),
    heightPixels = Math.max(1, Math.ceil(height * scale));
  const bounds = (rect: (typeof rects)[number]) => ({
    x: ((rect.left - left) * scale) / widthPixels,
    y: ((rect.top - top) * scale) / heightPixels,
    width: Math.min(
      (rect.width * scale) / widthPixels,
      1 - ((rect.left - left) * scale) / widthPixels,
    ),
    height: Math.min(
      (rect.height * scale) / heightPixels,
      1 - ((rect.top - top) * scale) / heightPixels,
    ),
  });
  const shape = (rect: (typeof rects)[number]) =>
    `x="${(rect.left - left) * scale}" y="${(rect.top - top) * scale}" width="${rect.width * scale}" height="${rect.height * scale}"${rect.stretch ? ' preserveAspectRatio="none"' : ""}`;
  const artworkFaces = artworks
    .map(({ element, png, rect }) =>
      artworkFace(element.spec.cabinet, shape(rect), png),
    )
    .join("");
  const textFaces = texts
    .map(({ line, rendered, rect }) =>
      cabinetFace(line.cabinet, shape(rect), (viewport) =>
        rendered.svg.replace(
          /^<svg\b[^>]*>/,
          `<svg ${viewport} viewBox="0 0 ${rendered.widthPixels} ${rendered.heightPixels}">`,
        ),
      ),
    )
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${widthPixels}" height="${heightPixels}" viewBox="0 0 ${widthPixels} ${heightPixels}">${artworkFaces}${textFaces}</svg>`;
  if (Buffer.byteLength(svg) > PROJECT_ASSET_MAX_BYTES)
    throw new Error("MOCKUP_TEXT_COMPOSITION_TOO_LARGE");
  const composition = validateMockupTextComposition({
    version: 1,
    artworkHash: digest(svg),
    widthPixels,
    heightPixels,
    textLines: texts.map(({ line, rendered, rect }) => ({
      ...line,
      fontHash: rendered.fontHash,
      pathHash: rendered.pathHash,
      bounds: bounds(rect),
    })),
    artworkElements: artworks.map(
      ({ element: { bytes: _bytes, mimeType: _mime, ...element }, rect }) => ({
        ...element,
        bounds: bounds(rect),
      }),
    ),
  });
  // Ceil padding belongs to the union footprint so raster pixels and photo aspect agree.
  const placement = {
    centerX: (left + widthPixels / scale / 2) / input.photoWidth,
    centerY: (top + heightPixels / scale / 2) / input.photoHeight,
    widthRatio: widthPixels / scale / input.photoWidth,
    heightRatio: heightPixels / scale / input.photoHeight,
    rotationDegrees: 0,
  };
  const primarySpec = input.textLines.length
    ? mockupTextLineSpec(input.textLines[0]!)
    : input.artworkElements[0]!.spec;
  const spec = { ...primarySpec, composition };
  buildMockupPrompt(spec, placement, "DAY");
  buildMockupPrompt(spec, placement, "NIGHT");
  return { svg, composition, placement, spec, linePreviews };
}
export async function handleMockupTextPreparation(
  request: Request,
  projectId: string,
  d: MockupTextPreparationDependencies,
): Promise<Response> {
  const headers = { "cache-control": "private, no-store" };
  const fail = (code: string, status: number) =>
    Response.json({ code }, { status, headers });
  try {
    if (!id(projectId)) return fail("MOCKUP_TEXT_COMPOSITION_INVALID", 400);
    const actor = await d.verifiedActorUserId();
    if (!actor) return fail("AUTHENTICATION_REQUIRED", 401);
    const member = await d.findActiveMembership(actor);
    if (
      !member ||
      member.actorUserId !== actor ||
      ![
        "owner",
        "admin",
        "sales",
        "estimator",
        "designer",
        "surveyor",
      ].includes(member.role)
    )
      return fail("PROJECT_ACCESS_DENIED", 403);
    const raw = await request.text();
    if (raw.length > 100_000)
      return fail("MOCKUP_TEXT_COMPOSITION_TOO_LARGE", 413);
    const body = object(JSON.parse(raw));
    if (
      !id(body.signId) ||
      !id(body.photoVersionId) ||
      !Array.isArray(body.textLines) ||
      !Array.isArray(body.artworkElements) ||
      body.textLines.length > 20 ||
      body.artworkElements.length > 20 ||
      body.textLines.length + body.artworkElements.length < 1
    )
      invalid();
    const lines = (body.textLines as unknown[]).map(
      validateMockupTextLineInput,
    );
    const workspace = mockupWorkspaceFromApi(
      await d.loadWorkspace(actor, projectId),
    );
    const sign = workspace.signs.find((sign) => sign.id === body.signId);
    const photo = sign?.photos.find(
      (photo) => photo.id === body.photoVersionId,
    );
    if (
      workspace.projectId !== projectId ||
      workspace.organizationId !== member.organizationId ||
      !sign ||
      !photo
    )
      return fail("PROJECT_ACCESS_DENIED", 403);
    const references = (body.artworkElements as unknown[]).map((value) =>
      object(value),
    );
    const sources = references.map((value) => {
      if (!id(value.artworkVersionId) || typeof value.sourceHash !== "string")
        invalid();
      const asset = sign.artworks.find(
        (asset) =>
          asset.id === value.artworkVersionId &&
          asset.photoVersionId === photo.id &&
          asset.hash === value.sourceHash,
      );
      if (!asset) throw new Error("PROJECT_ACCESS_DENIED");
      // Validate nested specs/geometry before fetching any source bytes.
      validateMockupTextComposition({
        version: 1,
        artworkHash: "0".repeat(64),
        widthPixels: 1,
        heightPixels: 1,
        textLines: [],
        artworkElements: [
          { ...value, bounds: { x: 0, y: 0, width: 1, height: 1 } },
        ],
      });
      return { asset, reference: value as unknown as TextArtworkInput };
    });
    // Reject unavailable font/glyph choices before asset downloads or writes.
    for (const line of lines) await renderMockupTextPath(line);
    const artworkElements = [];
    for (const { asset, reference } of sources) {
      const blob = await d.downloadAsset({
        organizationId: workspace.organizationId,
        assetHash: asset.hash,
      });
      artworkElements.push({
        ...reference,
        bytes: new Uint8Array(await blob.arrayBuffer()),
        mimeType: asset.contentType,
      });
    }
    const prepared = await prepareMockupTextComposition({
      photoWidth: photo.widthPixels ?? 0,
      photoHeight: photo.heightPixels ?? 0,
      textLines: lines,
      artworkElements,
    });
    return Response.json({ prepared }, { headers });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    return fail(
      /^(MOCKUP_TEXT_[A-Z_]+|MOCKUP_PROMPT_TOO_LONG|UNSUPPORTED_FLAT_SIGN_LIGHTING)$/.test(
        code,
      )
        ? code
        : code === "PROJECT_ACCESS_DENIED"
          ? code
          : "MOCKUP_TEXT_COMPOSITION_INVALID",
      code === "PROJECT_ACCESS_DENIED" ? 403 : 400,
    );
  }
}
