export type ArtworkRgbaImage = Readonly<{
  width: number;
  height: number;
  data: Uint8ClampedArray;
}>;

export type NormalizedArtworkCrop = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;

export type ArtworkBackgroundRemovalResult = Readonly<{
  image: ArtworkRgbaImage;
  removedPixelCount: number;
}>;

function assertArtworkImage(image: ArtworkRgbaImage) {
  if (
    !Number.isInteger(image.width) ||
    !Number.isInteger(image.height) ||
    image.width < 1 ||
    image.height < 1 ||
    image.data.length !== image.width * image.height * 4
  ) {
    throw new Error("ARTWORK_IMAGE_INVALID");
  }
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function cropArtworkRgba(
  image: ArtworkRgbaImage,
  crop: NormalizedArtworkCrop,
): ArtworkRgbaImage {
  assertArtworkImage(image);
  const left = Math.min(
    image.width - 1,
    Math.floor(clamp(crop.x, 0, 1) * image.width),
  );
  const top = Math.min(
    image.height - 1,
    Math.floor(clamp(crop.y, 0, 1) * image.height),
  );
  const right = Math.max(
    left + 1,
    Math.min(
      image.width,
      Math.ceil(clamp(crop.x + crop.width, 0, 1) * image.width),
    ),
  );
  const bottom = Math.max(
    top + 1,
    Math.min(
      image.height,
      Math.ceil(clamp(crop.y + crop.height, 0, 1) * image.height),
    ),
  );
  const width = right - left;
  const height = bottom - top;
  const data = new Uint8ClampedArray(width * height * 4);

  for (let row = 0; row < height; row += 1) {
    const sourceOffset = ((top + row) * image.width + left) * 4;
    const destinationOffset = row * width * 4;
    data.set(
      image.data.subarray(sourceOffset, sourceOffset + width * 4),
      destinationOffset,
    );
  }

  return { width, height, data };
}

export function removeEdgeConnectedBackground(
  image: ArtworkRgbaImage,
  options: Readonly<{ tolerance?: number }> = {},
): ArtworkBackgroundRemovalResult {
  assertArtworkImage(image);
  const pixelCount = image.width * image.height;
  if (pixelCount > 16_000_000) throw new Error("ARTWORK_IMAGE_TOO_LARGE");
  const tolerance = clamp(options.tolerance ?? 36, 0, 255);
  const counts = new Map<number, number>();
  const sums = new Map<number, [number, number, number]>();
  const addBorderPixel = (x: number, y: number) => {
    const offset = (y * image.width + x) * 4;
    if (image.data[offset + 3] < 16) return;
    const bucket =
      ((image.data[offset] >> 3) << 10) |
      ((image.data[offset + 1] >> 3) << 5) |
      (image.data[offset + 2] >> 3);
    counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
    const sum = sums.get(bucket) ?? [0, 0, 0];
    sum[0] += image.data[offset];
    sum[1] += image.data[offset + 1];
    sum[2] += image.data[offset + 2];
    sums.set(bucket, sum);
  };

  for (let x = 0; x < image.width; x += 1) {
    addBorderPixel(x, 0);
    if (image.height > 1) addBorderPixel(x, image.height - 1);
  }
  for (let y = 1; y < image.height - 1; y += 1) {
    addBorderPixel(0, y);
    if (image.width > 1) addBorderPixel(image.width - 1, y);
  }

  let backgroundBucket: number | null = null;
  let backgroundCount = 0;
  let borderSampleCount = 0;
  for (const [bucket, count] of counts) {
    borderSampleCount += count;
    if (count > backgroundCount) {
      backgroundBucket = bucket;
      backgroundCount = count;
    }
  }
  if (
    backgroundBucket === null ||
    backgroundCount < Math.max(3, Math.ceil(borderSampleCount * 0.25))
  ) {
    return {
      image: { ...image, data: new Uint8ClampedArray(image.data) },
      removedPixelCount: 0,
    };
  }

  const backgroundSum = sums.get(backgroundBucket);
  if (!backgroundSum) throw new Error("ARTWORK_BACKGROUND_SAMPLE_INVALID");
  const backgroundColor = backgroundSum.map((channel) =>
    Math.round(channel / backgroundCount),
  ) as [number, number, number];
  // A monochrome white mark on an opaque black JPEG needs a global matte:
  // enclosed counters and JPEG antialiasing are not edge-connected. Treat the
  // gray level as coverage, then keep the white ink at that coverage.
  if (backgroundColor.every((channel) => channel <= 24)) {
    let opaque = 0;
    let bright = 0;
    let chromatic = 0;
    for (let index = 0; index < pixelCount; index += 1) {
      const offset = index * 4;
      if (image.data[offset + 3] < 240) continue;
      opaque += 1;
      const red = image.data[offset];
      const green = image.data[offset + 1];
      const blue = image.data[offset + 2];
      const high = Math.max(red, green, blue);
      if (high >= 220) bright += 1;
      if (high - Math.min(red, green, blue) > 24) chromatic += 1;
    }
    if (
      opaque >= pixelCount * 0.95 &&
      bright >= Math.max(4, pixelCount * 0.005) &&
      chromatic === 0
    ) {
      const data = new Uint8ClampedArray(image.data);
      const base =
        (backgroundColor[0] +
          backgroundColor[1] +
          backgroundColor[2]) /
        3;
      let removedPixelCount = 0;
      for (let index = 0; index < pixelCount; index += 1) {
        const offset = index * 4;
        const originalAlpha = image.data[offset + 3];
        if (originalAlpha < 16) continue;
        const brightness =
          (image.data[offset] +
            image.data[offset + 1] +
            image.data[offset + 2]) /
          3;
        const coverage =
          brightness <= base + 14
            ? 0
            : Math.round(
                ((brightness - base) / Math.max(1, 255 - base)) *
                  originalAlpha,
              );
        data[offset] = 255;
        data[offset + 1] = 255;
        data[offset + 2] = 255;
        data[offset + 3] = clamp(coverage, 0, originalAlpha);
        if (data[offset + 3] === 0) removedPixelCount += 1;
      }
      return {
        image: { width: image.width, height: image.height, data },
        removedPixelCount,
      };
    }
  }
  const toleranceSquared = tolerance * tolerance;
  const seen = new Uint8Array(pixelCount);
  const queue = new Uint32Array(pixelCount);
  let head = 0;
  let tail = 0;
  const enqueueIfBackground = (x: number, y: number) => {
    if (x < 0 || x >= image.width || y < 0 || y >= image.height) return;
    const index = y * image.width + x;
    if (seen[index]) return;
    seen[index] = 1;
    const offset = index * 4;
    if (image.data[offset + 3] < 16) return;
    const red = image.data[offset] - backgroundColor[0];
    const green = image.data[offset + 1] - backgroundColor[1];
    const blue = image.data[offset + 2] - backgroundColor[2];
    if (red * red + green * green + blue * blue > toleranceSquared) return;
    queue[tail] = index;
    tail += 1;
  };

  for (let x = 0; x < image.width; x += 1) {
    enqueueIfBackground(x, 0);
    if (image.height > 1) enqueueIfBackground(x, image.height - 1);
  }
  for (let y = 1; y < image.height - 1; y += 1) {
    enqueueIfBackground(0, y);
    if (image.width > 1) enqueueIfBackground(image.width - 1, y);
  }

  const data = new Uint8ClampedArray(image.data);
  while (head < tail) {
    const index = queue[head];
    head += 1;
    data[index * 4] = 0;
    data[index * 4 + 1] = 0;
    data[index * 4 + 2] = 0;
    data[index * 4 + 3] = 0;
    const x = index % image.width;
    const y = Math.floor(index / image.width);
    enqueueIfBackground(x - 1, y);
    enqueueIfBackground(x + 1, y);
    enqueueIfBackground(x, y - 1);
    enqueueIfBackground(x, y + 1);
  }

  return {
    image: { width: image.width, height: image.height, data },
    removedPixelCount: tail,
  };
}

/** Removes only the connected color region the user identified as background. */
export function removeSampledBackground(
  image: ArtworkRgbaImage,
  point: Readonly<{ x: number; y: number }>,
  options: Readonly<{ tolerance?: number }> = {},
): ArtworkBackgroundRemovalResult {
  assertArtworkImage(image);
  const pixelCount = image.width * image.height;
  if (pixelCount > 16_000_000) throw new Error("ARTWORK_IMAGE_TOO_LARGE");
  if (
    !Number.isInteger(point.x) ||
    !Number.isInteger(point.y) ||
    point.x < 0 ||
    point.y < 0 ||
    point.x >= image.width ||
    point.y >= image.height
  ) {
    throw new Error("ARTWORK_BACKGROUND_POINT_INVALID");
  }
  const original = image.data;
  const seed = (point.y * image.width + point.x) * 4;
  const data = new Uint8ClampedArray(original);
  if (original[seed + 3] < 16) {
    return { image: { ...image, data }, removedPixelCount: 0 };
  }
  const toleranceSquared = clamp(options.tolerance ?? 36, 0, 255) ** 2;
  const seen = new Uint8Array(pixelCount);
  const queue = new Uint32Array(pixelCount);
  let head = 0;
  let tail = 0;
  const enqueue = (x: number, y: number) => {
    if (x < 0 || x >= image.width || y < 0 || y >= image.height) return;
    const index = y * image.width + x;
    if (seen[index]) return;
    seen[index] = 1;
    const offset = index * 4;
    if (original[offset + 3] < 16) return;
    const red = original[offset] - original[seed];
    const green = original[offset + 1] - original[seed + 1];
    const blue = original[offset + 2] - original[seed + 2];
    if (red * red + green * green + blue * blue > toleranceSquared) return;
    queue[tail] = index;
    tail += 1;
  };
  enqueue(point.x, point.y);
  while (head < tail) {
    const index = queue[head];
    head += 1;
    data[index * 4] = 0;
    data[index * 4 + 1] = 0;
    data[index * 4 + 2] = 0;
    data[index * 4 + 3] = 0;
    const x = index % image.width;
    const y = Math.floor(index / image.width);
    enqueue(x - 1, y);
    enqueue(x + 1, y);
    enqueue(x, y - 1);
    enqueue(x, y + 1);
  }
  return {
    image: { width: image.width, height: image.height, data },
    removedPixelCount: tail,
  };
}

/**
 * Removes a textured/dark backdrop when no uniform border colour exists for
 * edge-connected fill (e.g. metallic lettering on a stone or wood backdrop).
 * The border samples estimate the backdrop luminance; only pixels that are
 * clearly brighter become opaque foreground, with a soft ramp for antialiased
 * edges. Returns an unchanged image when there is no usable contrast.
 */
export function extractLuminanceForeground(
  image: ArtworkRgbaImage,
): ArtworkBackgroundRemovalResult {
  assertArtworkImage(image);
  const pixelCount = image.width * image.height;
  if (pixelCount > 16_000_000) throw new Error("ARTWORK_IMAGE_TOO_LARGE");

  const luminance = new Uint8Array(pixelCount);
  const toLuminance = (offset: number) =>
    clamp(
      Math.round(
        image.data[offset] * 0.299 +
          image.data[offset + 1] * 0.587 +
          image.data[offset + 2] * 0.114,
      ),
      0,
      255,
    );
  for (let index = 0; index < pixelCount; index += 1) {
    luminance[index] = image.data[index * 4 + 3] < 16 ? 0 : toLuminance(index * 4);
  }

  const borderSamples: number[] = [];
  const addBorder = (x: number, y: number) => {
    const index = y * image.width + x;
    if (luminance[index] > 0) borderSamples.push(luminance[index]);
  };
  for (let x = 0; x < image.width; x += 1) {
    addBorder(x, 0);
    if (image.height > 1) addBorder(x, image.height - 1);
  }
  for (let y = 1; y < image.height - 1; y += 1) {
    addBorder(0, y);
    if (image.width > 1) addBorder(image.width - 1, y);
  }
  if (borderSamples.length < 8) {
    return {
      image: { ...image, data: new Uint8ClampedArray(image.data) },
      removedPixelCount: 0,
    };
  }
  borderSamples.sort((a, b) => a - b);
  const backgroundLuminance = borderSamples[Math.floor(borderSamples.length / 2)]!;

  const brightSamples: number[] = [];
  const contrastFloor = backgroundLuminance + 48;
  for (let index = 0; index < pixelCount; index += 1) {
    if (luminance[index] >= contrastFloor) brightSamples.push(luminance[index]);
  }
  if (brightSamples.length < Math.max(12, pixelCount * 0.004)) {
    return {
      image: { ...image, data: new Uint8ClampedArray(image.data) },
      removedPixelCount: 0,
    };
  }
  brightSamples.sort((a, b) => a - b);
  const foregroundLuminance = brightSamples[Math.floor(brightSamples.length / 2)]!;
  const range = foregroundLuminance - backgroundLuminance;
  if (range < 32) {
    return {
      image: { ...image, data: new Uint8ClampedArray(image.data) },
      removedPixelCount: 0,
    };
  }

  const lower = backgroundLuminance + range * 0.25;
  const upper = backgroundLuminance + range * 0.85;
  const data = new Uint8ClampedArray(image.data);
  let removedPixelCount = 0;
  for (let index = 0; index < pixelCount; index += 1) {
    const offset = index * 4;
    if (image.data[offset + 3] < 16) continue;
    const coverage = clamp(
      Math.round(((luminance[index] - lower) / (upper - lower)) * 255),
      0,
      255,
    );
    data[offset + 3] = Math.min(image.data[offset + 3], coverage);
    if (data[offset + 3] === 0) removedPixelCount += 1;
  }
  return {
    image: { width: image.width, height: image.height, data },
    removedPixelCount,
  };
}

/**
 * Extracts a single chromatic foreground (e.g. pink lettering) from a textured
 * or varied background where edge-connected background removal cannot find a
 * uniform border colour. It isolates the dominant saturated hue cluster, keeps
 * pixels near that colour, drops tiny connected specks, and writes the rest
 * transparent. Used for company-logo previews taken from sign mockups.
 */
export function extractChromaticLogoForeground(
  image: ArtworkRgbaImage,
  options: Readonly<{
    saturationThreshold?: number;
    hueTolerance?: number;
  }> = {},
): ArtworkBackgroundRemovalResult {
  assertArtworkImage(image);
  const pixelCount = image.width * image.height;
  if (pixelCount > 16_000_000) throw new Error("ARTWORK_IMAGE_TOO_LARGE");

  const saturationThreshold = clamp(options.saturationThreshold ?? 40, 0, 255);
  const hueTolerance = clamp(options.hueTolerance ?? 24, 1, 180);
  const data = image.data;
  const pixelHue = new Int16Array(pixelCount); // -1 = unsaturated / excluded
  const pixelSaturation = new Uint8Array(pixelCount);
  const hueCounts = new Uint32Array(360);

  const toHue = (red: number, green: number, blue: number): number => {
    const max = Math.max(red, green, blue);
    const min = Math.min(red, green, blue);
    if (max === min) return -1;
    const delta = max - min;
    let hue: number;
    if (max === red) hue = ((green - blue) / delta) % 6;
    else if (max === green) hue = (blue - red) / delta + 2;
    else hue = (red - green) / delta + 4;
    hue *= 60;
    return hue < 0 ? hue + 360 : hue;
  };

  for (let index = 0; index < pixelCount; index += 1) {
    const offset = index * 4;
    if (data[offset + 3] < 128) continue;
    const red = data[offset];
    const green = data[offset + 1];
    const blue = data[offset + 2];
    const max = Math.max(red, green, blue);
    const min = Math.min(red, green, blue);
    const saturation = max - min;
    if (max < 40 || saturation < saturationThreshold) continue;
    const hue = Math.round(toHue(red, green, blue));
    if (hue < 0) continue;
    pixelHue[index] = hue;
    pixelSaturation[index] = saturation;
    hueCounts[hue] += 1;
  }

  // Find the dominant hue with a circular sliding window.
  let dominantHue = -1;
  let dominantCount = 0;
  for (let hue = 0; hue < 360; hue += 1) {
    let window = 0;
    for (let offset = -hueTolerance; offset <= hueTolerance; offset += 1) {
      window += hueCounts[(hue + offset + 360) % 360];
    }
    if (window > dominantCount) {
      dominantCount = window;
      dominantHue = hue;
    }
  }
  if (dominantHue < 0 || dominantCount < Math.max(6, pixelCount * 0.0004)) {
    return {
      image: { ...image, data: new Uint8ClampedArray(data) },
      removedPixelCount: 0,
    };
  }

  const hueDistance = (a: number, b: number): number => {
    const direct = Math.abs(a - b);
    return Math.min(direct, 360 - direct);
  };
  const isForeground = (index: number): boolean => {
    if (pixelHue[index] < 0) return false;
    return hueDistance(pixelHue[index], dominantHue) <= hueTolerance;
  };

  // Keep only connected components above a minimum size to drop specks from
  // a textured background that happen to share the foreground hue.
  const seen = new Uint8Array(pixelCount);
  const keep = new Uint8Array(pixelCount);
  const queue = new Uint32Array(pixelCount);
  const minComponentPixels = Math.max(6, Math.floor(pixelCount * 0.0006));
  for (let start = 0; start < pixelCount; start += 1) {
    if (seen[start] || !isForeground(start)) continue;
    let head = 0;
    let tail = 0;
    queue[tail] = start;
    tail += 1;
    seen[start] = 1;
    const component: number[] = [];
    while (head < tail) {
      const index = queue[head];
      head += 1;
      component.push(index);
      const x = index % image.width;
      const y = Math.floor(index / image.width);
      const neighbors = [
        x > 0 ? index - 1 : -1,
        x < image.width - 1 ? index + 1 : -1,
        y > 0 ? index - image.width : -1,
        y < image.height - 1 ? index + image.width : -1,
      ];
      for (const neighbor of neighbors) {
        if (neighbor < 0 || seen[neighbor] || !isForeground(neighbor)) continue;
        seen[neighbor] = 1;
        queue[tail] = neighbor;
        tail += 1;
      }
    }
    if (component.length >= minComponentPixels) {
      for (const index of component) keep[index] = 1;
    }
  }

  let foregroundCount = 0;
  for (let index = 0; index < pixelCount; index += 1) {
    if (keep[index]) foregroundCount += 1;
  }
  if (foregroundCount < Math.max(6, pixelCount * 0.0006)) {
    return {
      image: { ...image, data: new Uint8ClampedArray(data) },
      removedPixelCount: 0,
    };
  }

  const output = new Uint8ClampedArray(pixelCount * 4);
  for (let index = 0; index < pixelCount; index += 1) {
    if (!keep[index]) continue;
    const offset = index * 4;
    output[offset] = data[offset];
    output[offset + 1] = data[offset + 1];
    output[offset + 2] = data[offset + 2];
    output[offset + 3] = clamp(
      Math.round((pixelSaturation[index] / 255) * 255 + 96),
      0,
      255,
    );
  }
  return {
    image: { width: image.width, height: image.height, data: output },
    removedPixelCount: pixelCount - foregroundCount,
  };
}
