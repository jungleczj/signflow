import type {
  MockupAsset,
  MockupSign,
  MockupMeasurement,
} from "../../../../../src/lib/projects/mockup-read-model";
import type {
  MockupCardElement,
  MockupGenerationJob,
} from "../../../../../src/lib/projects/mockup-generation-client";
import type { MockupPromptPlacement } from "@signflow/vertical-signage";
import type { ProposalDetailsProps } from "./proposal-details";
import { currentCoreMeasurementsForPhoto } from "../../survey-status-model";
import type { ArtworkEstimates } from "./mockup-dimensions";
import type { NormalizedArtworkAlphaBounds } from "../../../../../src/lib/projects/artwork-alpha-bounds";

function specificationFields(
  spec: MockupGenerationJob["spec"],
  line?: NonNullable<MockupGenerationJob["cardTextLines"]>[number],
) {
  const color = (
    part: { color: { source: string; srgb?: string } } | undefined,
  ) =>
    part?.color.source === "CUSTOM" &&
    /^#[0-9a-f]{6}$/i.test(part.color.srgb ?? "")
      ? part.color.srgb!
      : null;
  const lineColor = (value: string | undefined, fallback: string | null) =>
    value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  return {
    signType: line?.signType ?? spec?.signType,
    faceMaterial: line?.material ?? spec?.material ?? null,
    returnMaterial: null,
    returnDescription:
      line?.returnColor && /^#[0-9a-f]{6}$/i.test(line.returnColor)
        ? `Configured · ${line.returnColor}`
        : spec?.return?.enabled
          ? `Enabled${color(spec.return) ? ` · ${color(spec.return)}` : " · Artwork color"}`
          : spec
            ? "Not enabled"
            : null,
    backingMaterial: spec?.backer?.enabled ? spec.backer.material : null,
    frameMaterial: null,
    illumination: line?.lighting ?? spec?.lighting ?? null,
    mounting: line?.mount ?? spec?.mounting ?? null,
    colors: {
      face: lineColor(line?.faceColor, color(spec?.face)),
      return: lineColor(line?.returnColor, color(spec?.return)),
      led: lineColor(line?.ledColor, color(spec?.led)),
    },
  };
}

const positive = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

// A per-card edit stores only the edited layer in job.placement. Recover each
// axis of the group from the archived faces, including gaps and overlaps.
function archivedLayout(
  cards: readonly MockupCardElement[],
  elements: NonNullable<ProposalDetailsProps["elements"]>,
  photo: MockupAsset,
  hasSurvey: boolean,
) {
  if (cards.length < 2) return null;
  // Elements follow the card order. Those from before the archive was
  // introduced may have been measured from the same photo's reference line.
  const faces = cards.map((card, index) => ({
    size: elements[index],
    place: card.confirmedDimensions?.visiblePlacement ?? card.placement,
    exact: Boolean(card.confirmedDimensions?.visiblePlacement),
  }));
  // Only pre-archive batches can use the original aggregate placement.
  // With frozen dimensions the job rectangle may belong to the last edit.
  if (
    hasSurvey &&
    !cards.some((card) => card.confirmedDimensions) &&
    !faces.some((face) => face.place)
  )
    return null;

  function span(horizontal: boolean) {
    const pixels = horizontal ? photo.widthPixels : photo.heightPixels;
    const intervals = [];
    for (const { size, place, exact } of faces) {
      if (
        !size ||
        size.accuracy === "VISUAL_ONLY" ||
        !place ||
        place.rotationDegrees !== 0
      )
        return null;
      const center = horizontal ? place.centerX : place.centerY;
      const ratio = horizontal ? place.widthRatio : place.heightRatio;
      const inches = horizontal ? size.widthInches : size.heightInches;
      if (!positive(ratio) || !positive(inches) || !Number.isFinite(center))
        return null;
      intervals.push({ center, ratio, inches, exact });
    }
    // Prefer the measured face. Legacy rectangles rounded both edges
    // outwards, so the largest one has the least relative rounding error.
    const reference = intervals.reduce((a, b) => {
      if (a.exact !== b.exact) return a.exact ? a : b;
      if (a.ratio !== b.ratio) return a.ratio > b.ratio ? a : b;
      return a.inches <= b.inches ? a : b;
    });
    const fullSize = reference.inches / reference.ratio;
    const tolerance = positive(pixels) ? 2 / pixels : 0;
    if (
      intervals.some(
        ({ inches, ratio, exact }) =>
          Math.abs(inches / fullSize - ratio) > (exact ? 0 : tolerance) + 1e-9,
      )
    )
      return null;
    const start = Math.min(
      ...intervals.map(({ center, ratio }) => center - ratio / 2),
    );
    const end = Math.max(
      ...intervals.map(({ center, ratio }) => center + ratio / 2),
    );
    if (start < -1e-6 || end > 1 + 1e-6) return null;
    return Number(((end - start) * fullSize).toFixed(6));
  }
  const widthInches = span(true);
  const heightInches = span(false);
  // Each card can be priced on its own verified measurements even if the
  // survey changed. A shared raceway still requires a common width.
  const hasReferenceScale = elements.every(
    (element) =>
      element.hasReferenceScale &&
      positive(element.widthInches) &&
      positive(element.heightInches),
  );
  const accuracy = !hasReferenceScale
    ? "VISUAL_ONLY"
    : positive(widthInches) &&
        positive(heightInches) &&
        elements.every((element) => element.accuracy === "FIELD_CALIBRATED")
      ? "FIELD_CALIBRATED"
      : "CALIBRATION_REVIEW_REQUIRED";
  return { widthInches, heightInches, accuracy, hasReferenceScale } as const;
}

function artworkUrl(asset: MockupAsset | null, projectId?: string) {
  if (!asset) return null;
  return projectId &&
    /^[1-9]\d*$/.test(projectId) &&
    /^[a-f0-9]{64}$/.test(asset.hash)
    ? `/api/projects/${projectId}/assets/${asset.hash}?download=1`
    : asset.assetUrl;
}

// Width-only jobs predate the frozen per-card dimensions. Their placement is
// the canvas, not the sign face. Never remeasure an archived or composite job.
export function legacyArtworkSource(
  job: MockupGenerationJob | null | undefined,
  artwork: MockupAsset | null | undefined,
  photoId: string | undefined,
  projectId?: string,
) {
  return job?.placement?.rotationDegrees === 0 &&
    job.placement.heightRatio === undefined &&
    !job.cardElements?.length &&
    !job.spec?.composition &&
    !job.cardTextLines?.length &&
    artwork &&
    artwork.id === job.artworkVersionId &&
    artwork.photoVersionId === photoId &&
    photoId &&
    (job.status === "SUCCEEDED" || job.status === "MANUAL_REVIEW")
    ? artworkUrl(artwork, projectId)
    : null;
}

/** Editor draft estimates stay separate from the persisted generation inputs. */
export function withArtworkPreviews(
  details: ProposalDetailsProps,
  drafts: readonly MockupAsset[],
  estimates: ArtworkEstimates | null,
  hasSavedMockup: boolean,
  projectId: string,
): ProposalDetailsProps {
  if (!drafts.length) return details;
  // A layer re-added after a card edit can still be present in the frozen
  // composition. Its active draft must have just one card and row.
  const draftIds = new Set(drafts.map((asset) => `artwork:${asset.id}`));
  const saved = hasSavedMockup
    ? (details.elements ?? []).filter((item) => !draftIds.has(item.id))
    : [];
  const count = saved.filter((item) => !item.id.startsWith("text:")).length;
  const additions = drafts.map((asset, index) => {
    const size = details.hasReferenceScale ? estimates?.get(asset.id) : null;
    return {
      id: `artwork:${asset.id}`,
      label:
        !count && drafts.length === 1
          ? "Artwork"
          : `Artwork ${count + index + 1}`,
      draftArtwork: true,
      artworkUrl: artworkUrl(asset, projectId),
      artworkFallbackUrl: asset.assetUrl,
      widthInches: size?.widthInches ?? null,
      heightInches: size?.heightInches ?? null,
    };
  });
  return { ...details, elements: [...saved, ...additions] };
}

/** Legacy photos may have a single reference without separate X/Y axes. */
export function proposalMeasurementsForPhoto(
  sign: MockupSign,
  photoId: string,
) {
  const { width, height } = currentCoreMeasurementsForPhoto(sign, photoId);
  const core = [width, height].filter(
    (item): item is MockupMeasurement => item !== null,
  );
  if (core.length) return core;
  const samePhoto = sign.measurements.filter(
    (item) => item.photoVersionId === photoId,
  );
  if (samePhoto.some((item) => item.dimensionKind !== null)) return [];
  return samePhoto.slice(0, 1);
}

export function proposalDetailsForMockup(
  input: Readonly<{
    projectId?: string;
    signName: string;
    photo: MockupAsset;
    measurement: MockupMeasurement | null;
    measurements?: readonly MockupMeasurement[];
    artwork: MockupAsset | null;
    legacyArtworkInk?: NormalizedArtworkAlphaBounds | null;
    artworks?: readonly MockupAsset[];
    photoArtworks?: readonly MockupAsset[];
    generation: MockupGenerationJob | null;
    /** Read frozen inputs for display. This never grants QA approval. */
    includeCandidateInputs?: boolean;
    savedAt?: string | null;
  }>,
): ProposalDetailsProps {
  const { signName, photo, artwork } = input;
  const candidateInputs =
    input.includeCandidateInputs === true &&
    input.generation &&
    (input.generation.status === "RUNNING" ||
      input.generation.status === "QUEUED" ||
      (input.generation.status === "MANUAL_REVIEW" &&
        [
          "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED",
          "MOCKUP_REFINEMENT_UNCHANGED",
        ].includes(input.generation.errorCode ?? "")));
  const job =
    input.generation?.status === "SUCCEEDED" || candidateInputs
      ? input.generation
      : null;
  const spec = job?.spec;
  const measurementCandidates = (
    input.measurements ?? [input.measurement]
  ).filter(
    (measurement): measurement is MockupMeasurement =>
      measurement?.photoVersionId === photo.id &&
      positive(measurement.pixelsPerInch) &&
      positive(measurement.realLengthInches) &&
      (measurement.accuracy === "FIELD_CALIBRATED" ||
        measurement.accuracy === "CALIBRATION_REVIEW_REQUIRED"),
  );
  const widthMeasurement = measurementCandidates.find(
    (measurement) => measurement.dimensionKind === "WIDTH",
  );
  const heightMeasurement = measurementCandidates.find(
    (measurement) => measurement.dimensionKind === "HEIGHT",
  );
  const sharedMeasurement = measurementCandidates.find(
    (measurement) => measurement.dimensionKind === null,
  );
  const widthPpi =
    widthMeasurement?.pixelsPerInch ??
    sharedMeasurement?.pixelsPerInch ??
    heightMeasurement?.pixelsPerInch ??
    null;
  const heightPpi =
    heightMeasurement?.pixelsPerInch ??
    sharedMeasurement?.pixelsPerInch ??
    widthMeasurement?.pixelsPerInch ??
    null;
  const measurement =
    measurementCandidates.find(
      (candidate) => candidate.accuracy === "CALIBRATION_REVIEW_REQUIRED",
    ) ??
    widthMeasurement ??
    heightMeasurement ??
    sharedMeasurement ??
    null;
  const aspect =
    artwork && positive(artwork.widthPixels) && positive(artwork.heightPixels)
      ? artwork.widthPixels / artwork.heightPixels
      : null;
  const legacyInk = legacyArtworkSource(job, artwork, photo.id, input.projectId)
    ? (input.legacyArtworkInk ?? null)
    : undefined;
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
    // Wait for authenticated pixels instead of flashing the full canvas
    // width or calculating a budget for the transparent padding.
    if (legacyInk === null) return { widthInches: null, heightInches: null };
    return {
      widthInches:
        widthPixels && widthPpi
          ? (widthPixels * (legacyInk?.width ?? 1)) / widthPpi
          : null,
      heightInches:
        heightPixels && heightPpi
          ? (heightPixels * (legacyInk?.height ?? 1)) / heightPpi
          : null,
    };
  }
  const textLines = job?.cardTextLines ?? spec?.composition?.textLines ?? [];
  const composition = spec?.composition;
  const assetUrl = (asset: MockupAsset | null) =>
    artworkUrl(asset, input.projectId);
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
      const source = frozen
        ? artwork?.hash === composition?.artworkHash
          ? artwork
          : null
        : inheritedSource;
      const bounds =
        frozen?.bounds ??
        (source
          ? job?.cardTextGeometry?.find((item) => item.id === line.id)?.bounds
          : undefined);
      const sourceCrop =
        source && (frozen || source.id === job?.artworkVersionId)
          ? crop(bounds)
          : undefined;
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
      return {
        id: `text:${line.id}`,
        label: `Line ${index + 1}: ${line.text}`,
        ...specificationFields(spec, line),
        letterCount: Array.from(line.text).filter((character) =>
          /\S/u.test(character),
        ).length,
        // Frozen text bounds are normalized inside the hash-matched combined
        // composition asset, so each row must show only its own line.
        artworkCrop: sourceCrop,
        artworkUrl: assetUrl(source),
        artworkFallbackUrl: source?.assetUrl ?? null,
        textLabel: frozen && !source ? line.text : null,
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
        ...specificationFields(element.spec),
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
  if (!elements.length && (input.photoArtworks?.length ?? 0) > 1) {
    elements.push(
      ...input.photoArtworks!.map((asset, index) => ({
        id: `artwork:${asset.id}`,
        label: `Artwork ${index + 1}`,
        artworkUrl: assetUrl(asset),
        artworkFallbackUrl: asset.assetUrl,
        ...(job?.artworkVersionId === asset.id
          ? dimensions(job.placement)
          : { widthInches: null, heightInches: null }),
      })),
    );
  }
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
  // Per-card metadata is the frozen source for generated elements. A present
  // but unmeasured card must never borrow the overall/Primary dimensions.
  if (job?.cardElements?.length) {
    const frozen = job.cardElements.map((card, index) => {
      const id = `${card.kind}:${card.id}`;
      const previous = elements.find((element) => element.id === id);
      const source =
        input.artworks?.find(
          (asset) =>
            asset.id === card.artworkVersionId &&
            asset.photoVersionId === photo.id,
        ) ?? (artwork?.id === card.artworkVersionId ? artwork : null);
      const line =
        card.kind === "text"
          ? textLines.find((item) => item.id === card.id)
          : undefined;
      const sourceAspect =
        source && positive(source.widthPixels) && positive(source.heightPixels)
          ? source.widthPixels / source.heightPixels
          : null;
      const size =
        card.confirmedDimensions !== undefined
          ? {
              widthInches:
                card.confirmedDimensions.accuracy !== "VISUAL_ONLY" &&
                positive(card.confirmedDimensions.widthInches)
                  ? card.confirmedDimensions.widthInches
                  : null,
              heightInches:
                card.confirmedDimensions.accuracy !== "VISUAL_ONLY" &&
                positive(card.confirmedDimensions.heightInches)
                  ? card.confirmedDimensions.heightInches
                  : null,
            }
          : card.placement
            ? dimensions(card.placement, sourceAspect)
            : {
                widthInches: previous?.widthInches ?? null,
                heightInches: previous?.heightInches ?? null,
              };
      return {
        ...previous,
        id,
        label:
          previous?.label ??
          (card.kind === "text"
            ? `Line ${index + 1}: ${line?.text ?? card.id}`
            : `Artwork ${index + 1}`),
        ...(card.spec
          ? specificationFields(card.spec)
          : previous
            ? {}
            : specificationFields(spec, line)),
        ...size,
        dimensionsFrozen: card.confirmedDimensions !== undefined,
        accuracy:
          card.confirmedDimensions?.accuracy ??
          measurement?.accuracy ??
          "VISUAL_ONLY",
        hasReferenceScale: card.confirmedDimensions
          ? card.confirmedDimensions.accuracy !== "VISUAL_ONLY"
          : Boolean(widthPpi || heightPpi),
        artworkUrl: card.kind === "text" && !previous?.artworkCrop
          ? null : previous?.artworkUrl ?? assetUrl(source),
        artworkFallbackUrl: card.kind === "text" && !previous?.artworkCrop
          ? null : previous?.artworkFallbackUrl ?? source?.assetUrl ?? null,
        ...(card.kind === "text" && !previous?.artworkCrop
          ? { textLabel: line?.text ?? null }
          : {}),
      };
    });
    elements.splice(0, elements.length, ...frozen);
  }
  const color = (
    part:
      | { enabled?: boolean; color: { source: string; srgb?: string } }
      | undefined,
  ) =>
    part?.color.source === "CUSTOM" &&
    /^#[0-9a-f]{6}$/i.test(part.color.srgb ?? "")
      ? part.color.srgb!
      : null;
  const primaryColor = (value: string | undefined, fallback: string | null) =>
    value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  const primaryLine = textLines[0];
  // A later survey must not resize a confirmed card, including an explicitly
  // unmeasured one. A multi-card layout has separate overall geometry.
  const single =
    elements.length === 1 && elements[0]?.dimensionsFrozen ? elements[0] : null;
  const layout = archivedLayout(
    job?.cardElements ?? [],
    elements,
    photo,
    Boolean(measurement),
  );
  return {
    signName,
    signType: single?.signType ?? spec?.signType ?? "Sign type not specified",
    ...(single
      ? { widthInches: single.widthInches, heightInches: single.heightInches }
      : layout ?? dimensions(job?.placement)),
    accuracy:
      single?.accuracy ?? layout?.accuracy ?? measurement?.accuracy ?? "VISUAL_ONLY",
    hasReferenceScale:
      single?.hasReferenceScale ??
      layout?.hasReferenceScale ??
      Boolean(widthPpi || heightPpi),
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
    illumination:
      single?.illumination ?? textLines[0]?.lighting ?? spec?.lighting ?? null,
    mounting: single?.mounting ?? textLines[0]?.mount ?? spec?.mounting ?? null,
    colors: {
      face: primaryColor(primaryLine?.faceColor, color(spec?.face)),
      return: primaryColor(primaryLine?.returnColor, color(spec?.return)),
      led: primaryColor(primaryLine?.ledColor, color(spec?.led)),
    },
    elements: elements.length
      ? elements
      : [
          {
            id: photo.id,
            label: "Artwork",
            artworkUrl: assetUrl(artwork),
            artworkFallbackUrl: artwork?.assetUrl ?? null,
            ...dimensions(job?.placement),
          },
        ],
    createdAt: photo.createdAt,
    savedAt: job?.status === "SUCCEEDED" ? (input.savedAt ?? null) : null,
    generationSeconds: null,
    iteration: null,
    estimate: null,
  };
}
