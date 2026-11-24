import type {
  MockupAsset,
  MockupMeasurement,
} from "../../../../../src/lib/projects/mockup-read-model";
import type { MockupGenerationJob } from "../../../../../src/lib/projects/mockup-generation-client";
import type { MockupPromptPlacement } from "@signflow/vertical-signage";
import type { ProposalDetailsProps } from "./proposal-details";

const positive = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

export function proposalDetailsForMockup(
  input: Readonly<{
    projectId?: string;
    signName: string;
    photo: MockupAsset;
    measurement: MockupMeasurement | null;
    artwork: MockupAsset | null;
    artworks?: readonly MockupAsset[];
    generation: MockupGenerationJob | null;
    savedAt?: string | null;
  }>,
): ProposalDetailsProps {
  const { signName, photo, artwork } = input;
  const job =
    input.generation?.status === "SUCCEEDED" ? input.generation : null;
  const spec = job?.spec;
  const measurement =
    input.measurement?.photoVersionId === photo.id &&
    positive(input.measurement.pixelsPerInch)
      ? input.measurement
      : null;
  const ppi = measurement?.pixelsPerInch;
  const aspect =
    artwork && positive(artwork.widthPixels) && positive(artwork.heightPixels)
      ? artwork.widthPixels / artwork.heightPixels
      : null;
  function dimensions(
    placement?: MockupPromptPlacement | null,
    ratio: number | null = aspect,
  ) {
    const placedWidthPixels =
      placement && positive(photo.widthPixels) && positive(placement.widthRatio)
        ? photo.widthPixels * placement.widthRatio
        : null;
    const placedHeightPixels =
      placement &&
      positive(photo.heightPixels) &&
      positive(placement.heightRatio)
        ? photo.heightPixels * placement.heightRatio
        : null;
    const widthPixels =
      placedWidthPixels ??
      (placedHeightPixels && ratio ? placedHeightPixels * ratio : null);
    const heightPixels =
      placedHeightPixels ??
      (placedWidthPixels && ratio ? placedWidthPixels / ratio : null);
    return {
      widthInches: widthPixels && ppi ? widthPixels / ppi : null,
      heightInches: heightPixels && ppi ? heightPixels / ppi : null,
    };
  }
  const textLines = job?.cardTextLines ?? spec?.composition?.textLines ?? [];
  const composition = spec?.composition;
  const assetUrl = (asset: MockupAsset | null) =>
    asset
      ? input.projectId &&
        /^[1-9]\d*$/.test(input.projectId) &&
        /^[a-f0-9]{64}$/.test(asset.hash)
        ? `/api/projects/${input.projectId}/assets/${asset.hash}?download=1`
        : asset.assetUrl
      : null;
  const inheritedSource =
    job?.cardTextArtworkVersionIds?.length === 1
      ? (input.artworks?.find(
          (asset) =>
            asset.id === job.cardTextArtworkVersionIds![0] &&
            asset.photoVersionId === photo.id,
        ) ?? null)
      : null;
  function crop(
    bounds: { x: number; y: number; width: number; height: number } | undefined,
  ) {
    if (
      !bounds ||
      !positive(bounds.width) ||
      !positive(bounds.height) ||
      bounds.x < 0 ||
      bounds.y < 0 ||
      bounds.x + bounds.width > 1.000001 ||
      bounds.y + bounds.height > 1.000001
    )
      return undefined;
    return {
      left: bounds.x,
      top: bounds.y,
      width: bounds.width,
      height: bounds.height,
    };
  }
  function frozenAspect(
    bounds: { width: number; height: number } | undefined,
    pixels:
      | { widthPixels: number | null; heightPixels: number | null }
      | undefined = composition,
  ) {
    return bounds &&
      pixels &&
      positive(bounds.width) &&
      positive(bounds.height) &&
      positive(pixels.widthPixels) &&
      positive(pixels.heightPixels)
      ? (bounds.width * pixels.widthPixels) /
          (bounds.height * pixels.heightPixels)
      : null;
  }
  const elements: NonNullable<ProposalDetailsProps["elements"]>[number][] = [
    ...textLines.map((line, index) => {
      const frozen = composition?.textLines.find((item) => item.id === line.id);
      const source = frozen ? artwork : inheritedSource;
      const bounds =
        frozen?.bounds ??
        (source
          ? job?.cardTextGeometry?.find((item) => item.id === line.id)?.bounds
          : undefined);
      const pixels = frozen
        ? composition
        : source &&
            positive(source.widthPixels) &&
            positive(source.heightPixels)
          ? {
              widthPixels: source.widthPixels,
              heightPixels: source.heightPixels,
            }
          : undefined;
      const sourceCrop = crop(bounds);
      return {
        id: `text:${line.id}`,
        label: `Line ${index + 1}: ${line.text}`,
        signType: line.signType,
        letterCount: Array.from(line.text).filter((character) =>
          /\S/u.test(character),
        ).length,
        artworkCrop: sourceCrop,
        artworkUrl: sourceCrop ? assetUrl(source) : null,
        artworkFallbackUrl: sourceCrop ? (source?.assetUrl ?? null) : null,
        textLabel: null,
        ...dimensions(line.placement, frozenAspect(bounds, pixels)),
      };
    }),
    ...(spec?.composition?.artworkElements ?? []).map((element, index) => {
      const source =
        input.artworks?.find(
          (asset) =>
            asset.id === element.artworkVersionId &&
            asset.photoVersionId === photo.id,
        ) ?? null;
      const sourceAspect =
        source && positive(source.widthPixels) && positive(source.heightPixels)
          ? source.widthPixels / source.heightPixels
          : null;
      return {
        id: `artwork:${element.artworkVersionId}`,
        label: `Artwork ${index + 1}`,
        signType: element.spec.signType,
        artworkUrl: assetUrl(source),
        artworkFallbackUrl: source?.assetUrl ?? null,
        // Composition bounds locate this asset in the combined scene; they
        // are not a crop rectangle within the standalone artwork asset.
        artworkCrop: undefined,
        ...dimensions(
          element.placement,
          frozenAspect(element.bounds) ?? sourceAspect,
        ),
      };
    }),
  ];
  if (
    textLines.length &&
    !composition &&
    job?.artworkVersionId &&
    artwork &&
    job.artworkVersionId === artwork.id &&
    !job.cardTextArtworkVersionIds?.includes(job.artworkVersionId)
  ) {
    elements.push({
      id: `artwork:${artwork.id}`,
      label: "Artwork 1",
      signType: spec?.signType,
      artworkUrl: assetUrl(artwork),
      artworkFallbackUrl: artwork.assetUrl,
      ...dimensions(job.placement),
    });
  }
  const color = (
    part:
      | { enabled: boolean; color: { source: string; srgb?: string } }
      | undefined,
  ) =>
    part?.enabled &&
    part.color.source === "CUSTOM" &&
    /^#[0-9a-f]{6}$/i.test(part.color.srgb ?? "")
      ? part.color.srgb!
      : null;
  const primaryColor = (value: string | undefined, fallback: string | null) =>
    value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  const primaryLine = textLines[0];
  return {
    signName,
    signType: spec?.signType ?? "Sign type not specified",
    ...dimensions(job?.placement),
    accuracy: measurement?.accuracy ?? "VISUAL_ONLY",
    hasReferenceScale: Boolean(ppi),
    artworkUrl: assetUrl(artwork),
    artworkFallbackUrl: artwork?.assetUrl ?? null,
    artworkAspectRatio: aspect,
    textLabel: artwork
      ? null
      : textLines.map((line) => line.text).join(" ") || null,
    faceMaterial: textLines[0]?.material ?? spec?.material ?? null,
    // Saved inputs contain Return fabrication/color, but no selected material.
    returnMaterial: null,
    returnDescription:
      primaryLine?.returnColor &&
      /^#[0-9a-f]{6}$/i.test(primaryLine.returnColor)
        ? `Configured · ${primaryLine.returnColor}`
        : spec?.return?.enabled
          ? `Enabled${color(spec.return) ? ` · ${color(spec.return)}` : " · Artwork color"}`
          : spec
            ? "Not enabled"
            : null,
    backingMaterial: spec?.backer.enabled ? spec.backer.material : null,
    frameMaterial: null,
    illumination: textLines[0]?.lighting ?? spec?.lighting ?? null,
    mounting: textLines[0]?.mount ?? spec?.mounting ?? null,
    colors: {
      face: primaryColor(primaryLine?.faceColor, color(spec?.face)),
      return: primaryColor(primaryLine?.returnColor, color(spec?.return)),
      led: primaryColor(primaryLine?.ledColor, color(spec?.led)),
    },
    elements: elements.length
      ? elements
      : [{ id: photo.id, label: "Artwork", ...dimensions(job?.placement) }],
    createdAt: photo.createdAt,
    savedAt: input.savedAt ?? null,
    generationSeconds: null,
    iteration: null,
    estimate: null,
  };
}
