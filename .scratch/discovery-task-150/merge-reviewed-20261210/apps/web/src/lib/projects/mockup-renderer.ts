export type RenderSceneInput = Readonly<{
  photoUrl: string;
  artworkUrl: string;
  anchorX: number;
  anchorY: number;
  widthRatio: number;
  rotationDegrees: number;
  raceway: boolean;
  faceColor: string;
  brightness: number;
  shadow: number;
  bloom: number;
  widthInches: number | null;
}>;

export type RenderKind = "DAY" | "NIGHT" | "DIMENSIONS";

export type NormalizedRectangle = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;

export function cleanupMaskPixelRectangle(
  imageWidth: number,
  imageHeight: number,
  rectangle: NormalizedRectangle,
): Readonly<{ x: number; y: number; width: number; height: number }> {
  if (
    !Number.isInteger(imageWidth) ||
    !Number.isInteger(imageHeight) ||
    imageWidth <= 0 ||
    imageHeight <= 0 ||
    ![rectangle.x, rectangle.y, rectangle.width, rectangle.height].every(
      Number.isFinite,
    ) ||
    rectangle.x < 0 ||
    rectangle.y < 0 ||
    rectangle.width <= 0 ||
    rectangle.height <= 0 ||
    rectangle.x + rectangle.width > 1 ||
    rectangle.y + rectangle.height > 1
  ) {
    throw new Error("CLEANUP_MASK_RECTANGLE_INVALID");
  }
  const x = Math.round(rectangle.x * imageWidth);
  const y = Math.round(rectangle.y * imageHeight);
  return {
    x,
    y,
    width: Math.min(
      imageWidth - x,
      Math.max(1, Math.round(rectangle.width * imageWidth)),
    ),
    height: Math.min(
      imageHeight - y,
      Math.max(1, Math.round(rectangle.height * imageHeight)),
    ),
  };
}

export async function createCleanupMask(
  imageWidth: number,
  imageHeight: number,
  rectangle: NormalizedRectangle,
): Promise<Blob> {
  const pixels = cleanupMaskPixelRectangle(imageWidth, imageHeight, rectangle);
  const canvas = document.createElement("canvas");
  canvas.width = imageWidth;
  canvas.height = imageHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("CLEANUP_MASK_CONTEXT_UNAVAILABLE");
  context.fillStyle = "#000";
  context.fillRect(0, 0, imageWidth, imageHeight);
  context.fillStyle = "#fff";
  context.fillRect(pixels.x, pixels.y, pixels.width, pixels.height);
  return canvasBlob(canvas);
}

export function placementAnchorFromPointer(
  input: Readonly<{
    clientX: number;
    clientY: number;
    left: number;
    top: number;
    width: number;
    height: number;
  }>,
): Readonly<{ x: number; y: number }> {
  if (
    !Number.isFinite(input.width) ||
    !Number.isFinite(input.height) ||
    input.width <= 0 ||
    input.height <= 0
  ) {
    throw new Error("PLACEMENT_SURFACE_INVALID");
  }
  return {
    x: clamp((input.clientX - input.left) / input.width),
    y: clamp((input.clientY - input.top) / input.height),
  };
}

export function renderKindsForAccuracy(
  accuracy:
    | "VISUAL_ONLY"
    | "FIELD_CALIBRATED"
    | "CALIBRATION_REVIEW_REQUIRED"
    | "CALIBRATION_BLOCKED",
): readonly RenderKind[] {
  return accuracy === "FIELD_CALIBRATED"
    ? ["DAY", "NIGHT", "DIMENSIONS"]
    : ["DAY", "NIGHT"];
}

export function calculateArtworkFrame(
  input: Readonly<{
    canvasWidth: number;
    canvasHeight: number;
    artworkWidth: number;
    artworkHeight: number;
    anchorX: number;
    anchorY: number;
    widthRatio: number;
  }>,
) {
  if (
    [
      input.canvasWidth,
      input.canvasHeight,
      input.artworkWidth,
      input.artworkHeight,
      input.widthRatio,
    ].some((value) => !Number.isFinite(value) || value <= 0) ||
    input.anchorX < 0 ||
    input.anchorX > 1 ||
    input.anchorY < 0 ||
    input.anchorY > 1
  )
    throw new Error("RENDER_GEOMETRY_INVALID");
  const width = input.canvasWidth * input.widthRatio;
  const height = (width * input.artworkHeight) / input.artworkWidth;
  return {
    x: input.canvasWidth * input.anchorX - width / 2,
    y: input.canvasHeight * input.anchorY - height / 2,
    width,
    height,
  };
}

export async function renderMockup(
  input: RenderSceneInput,
  kind: RenderKind,
): Promise<Blob> {
  if (kind === "DIMENSIONS" && input.widthInches === null) {
    throw new Error("RENDER_DIMENSION_REQUIRED");
  }
  const [photo, artwork] = await Promise.all([
    loadImage(input.photoUrl),
    loadImage(input.artworkUrl),
  ]);
  const maxWidth = 1600;
  const scale = Math.min(1, maxWidth / photo.naturalWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(photo.naturalWidth * scale);
  canvas.height = Math.round(photo.naturalHeight * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("RENDER_CONTEXT_UNAVAILABLE");
  context.drawImage(photo, 0, 0, canvas.width, canvas.height);
  if (kind === "NIGHT") {
    context.fillStyle = "rgba(4, 8, 18, 0.58)";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  const frame = calculateArtworkFrame({
    canvasWidth: canvas.width,
    canvasHeight: canvas.height,
    artworkWidth: artwork.naturalWidth,
    artworkHeight: artwork.naturalHeight,
    anchorX: input.anchorX,
    anchorY: input.anchorY,
    widthRatio: input.widthRatio,
  });
  context.save();
  context.translate(frame.x + frame.width / 2, frame.y + frame.height / 2);
  context.rotate((input.rotationDegrees * Math.PI) / 180);
  if (input.raceway) {
    context.fillStyle = "rgba(45, 45, 45, 0.85)";
    context.fillRect(
      -frame.width * 0.54,
      -frame.height * 0.18,
      frame.width * 1.08,
      frame.height * 0.36,
    );
  }
  context.globalAlpha = Math.min(1, input.brightness);
  context.shadowColor = kind === "NIGHT" ? input.faceColor : "rgba(0,0,0,0.55)";
  context.shadowBlur = kind === "NIGHT" ? 30 * input.bloom : 12 * input.shadow;
  context.shadowOffsetY = kind === "NIGHT" ? 0 : 6 * input.shadow;
  context.drawImage(
    artwork,
    -frame.width / 2,
    -frame.height / 2,
    frame.width,
    frame.height,
  );
  context.restore();
  if (kind === "DIMENSIONS")
    drawDimensions(context, frame, input.widthInches as number);
  return await canvasBlob(canvas);
}

function drawDimensions(
  context: CanvasRenderingContext2D,
  frame: ReturnType<typeof calculateArtworkFrame>,
  widthInches: number,
) {
  const y = Math.min(context.canvas.height - 28, frame.y + frame.height + 34);
  context.save();
  context.strokeStyle = "#E8752B";
  context.fillStyle = "#171717";
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(frame.x, y);
  context.lineTo(frame.x + frame.width, y);
  context.moveTo(frame.x, y - 8);
  context.lineTo(frame.x, y + 8);
  context.moveTo(frame.x + frame.width, y - 8);
  context.lineTo(frame.x + frame.width, y + 8);
  context.stroke();
  context.font = "600 18px system-ui";
  context.textAlign = "center";
  context.fillText(
    `${widthInches.toFixed(1)} in`,
    frame.x + frame.width / 2,
    y - 8,
  );
  context.restore();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("RENDER_ASSET_LOAD_FAILED"));
    image.src = src;
  });
}
function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("RENDER_ENCODING_FAILED")),
      "image/png",
    ),
  );
}
function clamp(value: number) {
  return Math.max(0, Math.min(1, value));
}
