export type MockupDisplayUnit = "IN" | "FT" | "CM" | "M" | "PX";

export type ArtworkPixelBounds = Readonly<{
  widthPixels: number;
  heightPixels: number;
}>;

export type PhysicalArtworkDimensions = Readonly<{
  widthInches: number;
  heightInches: number;
  areaSquareInches: number;
}>;

export type ArtworkEstimates = ReadonlyMap<string, PhysicalArtworkDimensions>;

export type MockupDimensionLabel = Readonly<{
  dimensions: string;
  area: string;
  overall: string;
}>;

function positiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function formatAxis(
  inches: number,
  pixelsPerInch: number | null,
  unit: MockupDisplayUnit,
): string | null {
  if (!positiveFinite(inches)) return null;
  switch (unit) {
    case "IN":
      return `${inches.toFixed(1)}in`;
    case "FT":
      return `${(inches / 12).toFixed(2)}ft`;
    case "CM":
      return `${(inches * 2.54).toFixed(1)}cm`;
    case "M":
      return `${(inches * 0.0254).toFixed(2)}m`;
    case "PX":
      return pixelsPerInch && positiveFinite(pixelsPerInch)
        ? `${Math.round(inches * pixelsPerInch)}px`
        : null;
  }
}

function formatArea(
  areaSquareInches: number,
  pixelsPerInch: number | null,
  unit: MockupDisplayUnit,
  heightPixelsPerInch = pixelsPerInch,
): string | null {
  if (!positiveFinite(areaSquareInches)) return null;
  switch (unit) {
    case "IN":
      return `${areaSquareInches.toFixed(2)} sq in`;
    case "FT":
      return `${(areaSquareInches / 144).toFixed(2)} sq ft`;
    case "CM":
      return `${(areaSquareInches * 6.4516).toFixed(1)} sq cm`;
    case "M":
      return `${(areaSquareInches * 0.00064516).toFixed(2)} sq m`;
    case "PX":
      return pixelsPerInch &&
        positiveFinite(pixelsPerInch) &&
        heightPixelsPerInch &&
        positiveFinite(heightPixelsPerInch)
        ? `${Math.round(areaSquareInches * pixelsPerInch * heightPixelsPerInch)} sq px`
        : null;
  }
}

function displayAxisValue(
  inches: number,
  unit: MockupDisplayUnit,
  pixelsPerInch: number | null,
): number | null {
  switch (unit) {
    case "IN":
      return inches;
    case "FT":
      return inches / 12;
    case "CM":
      return inches * 2.54;
    case "M":
      return inches * 0.0254;
    case "PX":
      return pixelsPerInch && positiveFinite(pixelsPerInch)
        ? inches * pixelsPerInch
        : null;
  }
}

function axisInputDecimals(unit: MockupDisplayUnit): number {
  switch (unit) {
    case "IN":
    case "CM":
      return 1;
    case "FT":
    case "PX":
      return 2;
    case "M":
      return 3;
  }
}

export function formatDimensionInputs(
  dimensions: Pick<PhysicalArtworkDimensions, "widthInches" | "heightInches">,
  unit: MockupDisplayUnit,
  pixelsPerInch: number | null,
  heightPixelsPerInch = pixelsPerInch,
): Readonly<{ width: string; height: string }> {
  const decimals = axisInputDecimals(unit);
  const width = displayAxisValue(dimensions.widthInches, unit, pixelsPerInch);
  const height = displayAxisValue(
    dimensions.heightInches,
    unit,
    heightPixelsPerInch,
  );
  return {
    width: width === null ? "" : width.toFixed(decimals),
    height: height === null ? "" : height.toFixed(decimals),
  };
}

function inchesFromDisplayValue(
  value: number,
  unit: MockupDisplayUnit,
  pixelsPerInch: number | null,
): number | null {
  if (!positiveFinite(value)) return null;
  let inches: number;
  switch (unit) {
    case "IN":
      inches = value;
      break;
    case "FT":
      inches = value * 12;
      break;
    case "CM":
      inches = value / 2.54;
      break;
    case "M":
      inches = value / 0.0254;
      break;
    case "PX":
      if (!pixelsPerInch || !positiveFinite(pixelsPerInch)) return null;
      inches = value / pixelsPerInch;
      break;
  }
  return positiveFinite(inches) ? inches : null;
}

export function parseDimensionInputs(
  widthValue: string,
  heightValue: string,
  unit: MockupDisplayUnit,
  pixelsPerInch: number | null,
  heightPixelsPerInch = pixelsPerInch,
): PhysicalArtworkDimensions | null {
  const widthInches = inchesFromDisplayValue(
    Number(widthValue),
    unit,
    pixelsPerInch,
  );
  const heightInches = inchesFromDisplayValue(
    Number(heightValue),
    unit,
    heightPixelsPerInch,
  );
  if (!widthInches || !heightInches) return null;
  return {
    widthInches,
    heightInches,
    areaSquareInches: widthInches * heightInches,
  };
}

export function preserveUnchangedDimensionAxes(
  parsed: PhysicalArtworkDimensions,
  original: PhysicalArtworkDimensions,
  unchanged: Readonly<{ width: boolean; height: boolean }>,
): PhysicalArtworkDimensions {
  const widthInches = unchanged.width
    ? original.widthInches
    : parsed.widthInches;
  const heightInches = unchanged.height
    ? original.heightInches
    : parsed.heightInches;
  return {
    widthInches,
    heightInches,
    areaSquareInches: widthInches * heightInches,
  };
}

export function keepArtworkAspectRatio(
  parsed: PhysicalArtworkDimensions,
  original: PhysicalArtworkDimensions,
  changed: Readonly<{ width: boolean; height: boolean }>,
  aspectHeightToWidth: number,
  preferredAxis: "width" | "height" = "width",
): PhysicalArtworkDimensions {
  if (
    (!changed.width && !changed.height) ||
    !positiveFinite(aspectHeightToWidth)
  )
    return original;
  const axis =
    changed.width && !changed.height
      ? "width"
      : changed.height && !changed.width
        ? "height"
        : preferredAxis;
  const widthInches =
    axis === "width"
      ? parsed.widthInches
      : parsed.heightInches / aspectHeightToWidth;
  const heightInches = widthInches * aspectHeightToWidth;
  return {
    widthInches,
    heightInches,
    areaSquareInches: widthInches * heightInches,
  };
}

export function estimateArtworkBounds(
  input: Readonly<{
    photoWidthPixels: number;
    placementWidthRatio: number;
    artworkWidthPixels: number;
    artworkHeightPixels: number;
  }>,
): ArtworkPixelBounds | null {
  const {
    photoWidthPixels,
    placementWidthRatio,
    artworkWidthPixels,
    artworkHeightPixels,
  } = input;
  if (
    !positiveFinite(photoWidthPixels) ||
    !positiveFinite(placementWidthRatio) ||
    placementWidthRatio > 1 ||
    !positiveFinite(artworkWidthPixels) ||
    !positiveFinite(artworkHeightPixels)
  ) {
    return null;
  }
  const widthPixels = photoWidthPixels * placementWidthRatio;
  const heightPixels = widthPixels * (artworkHeightPixels / artworkWidthPixels);
  return positiveFinite(widthPixels) && positiveFinite(heightPixels)
    ? { widthPixels, heightPixels }
    : null;
}

export function estimatePhysicalArtworkDimensions(
  bounds: ArtworkPixelBounds | null,
  calibration: Readonly<{
    pixelsPerInch: number;
    heightPixelsPerInch?: number;
  }> | null,
): PhysicalArtworkDimensions | null {
  const heightScale =
    calibration?.heightPixelsPerInch ?? calibration?.pixelsPerInch;
  if (
    !bounds ||
    !positiveFinite(bounds.widthPixels) ||
    !positiveFinite(bounds.heightPixels) ||
    !calibration ||
    !positiveFinite(calibration.pixelsPerInch) ||
    !heightScale ||
    !positiveFinite(heightScale)
  ) {
    return null;
  }
  const widthInches = bounds.widthPixels / calibration.pixelsPerInch;
  const heightInches = bounds.heightPixels / heightScale;
  return {
    widthInches,
    heightInches,
    areaSquareInches: widthInches * heightInches,
  };
}

export function formatMockupDimensionLabel(
  dimensions: PhysicalArtworkDimensions | null,
  unit: MockupDisplayUnit,
  pixelsPerInch: number | null,
  heightPixelsPerInch = pixelsPerInch,
): MockupDimensionLabel | null {
  if (
    !dimensions ||
    !positiveFinite(dimensions.widthInches) ||
    !positiveFinite(dimensions.heightInches) ||
    !positiveFinite(dimensions.areaSquareInches)
  ) {
    return null;
  }
  const width = formatAxis(dimensions.widthInches, pixelsPerInch, unit);
  const height = formatAxis(dimensions.heightInches, heightPixelsPerInch, unit);
  const area = formatArea(
    dimensions.areaSquareInches,
    pixelsPerInch,
    unit,
    heightPixelsPerInch,
  );
  if (!width || !height || !area) return null;
  const value = `${width} × ${height}`;
  return {
    dimensions: value,
    area,
    overall: `Overall: ${value}`,
  };
}
