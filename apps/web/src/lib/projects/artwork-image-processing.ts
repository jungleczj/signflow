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
