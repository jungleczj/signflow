export interface ArtworkItem {
  id: string;
  name: string;
  tags: string[];
  contentHash: string;
  mimeType: string;
  width: number | null;
  height: number | null;
  sizePresets: SizePreset[];
  projectId: string | null;
  backgroundRemoved: boolean;
  createdAt: string;
}

export interface SizePreset {
  id: string;
  label: string;
  width: string;
  height: string;
}

export function assetUrl(contentHash: string): string {
  return `/api/artwork-library/asset/${contentHash}`;
}

export function isSvg(item: ArtworkItem): boolean {
  return item.mimeType === "image/svg+xml";
}

export function fileExtension(item: ArtworkItem): string {
  const map: Record<string, string> = {
    "image/png": "PNG",
    "image/jpeg": "JPG",
    "image/webp": "WEBP",
    "image/svg+xml": "SVG",
    "application/pdf": "PDF",
    "application/postscript": "EPS",
    "application/illustrator": "AI",
  };
  return map[item.mimeType] ?? "FILE";
}

export function formatBytes(bytes: number | null): string {
  if (bytes === null) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    month: "numeric",
    day: "numeric",
    year: "numeric",
  });
}

export function parseArtworkResponse(body: unknown): ArtworkItem[] {
  if (typeof body !== "object" || body === null) return [];
  const items = (body as { items?: unknown }).items;
  if (!Array.isArray(items)) return [];
  return items
    .filter((item): item is Record<string, unknown> =>
      typeof item === "object" && item !== null,
    )
    .map((item) => ({
      id: String(item.id ?? ""),
      name: typeof item.name === "string" ? item.name : "Untitled",
      tags: Array.isArray(item.tags)
        ? item.tags.filter((tag): tag is string => typeof tag === "string")
        : [],
      contentHash: typeof item.contentHash === "string" ? item.contentHash : "",
      mimeType: typeof item.mimeType === "string" ? item.mimeType : "image/png",
      width: typeof item.width === "number" ? item.width : null,
      height: typeof item.height === "number" ? item.height : null,
      sizePresets: Array.isArray(item.sizePresets)
        ? (item.sizePresets as Record<string, unknown>[])
            .filter((preset) => preset && typeof preset === "object")
            .map((preset) => ({
              id: String(preset.id ?? ""),
              label: typeof preset.label === "string" ? preset.label : "",
              width: String(preset.width ?? ""),
              height: String(preset.height ?? ""),
            }))
        : [],
      projectId: typeof item.projectId === "string" ? item.projectId : null,
      backgroundRemoved: item.backgroundRemoved === true,
      createdAt: typeof item.createdAt === "string" ? item.createdAt : "",
    }))
    .filter((item) => item.contentHash);
}

/** Apply the project's existing edge-connected background removal to an
 * uploaded raster image, returning a transparent PNG File. Reuses the same
 * processing routine as the mockup artwork crop dialog. */
export async function removeBackgroundFromFile(
  file: File,
): Promise<{ file: File; removedPixelCount: number }> {
  const { removeEdgeConnectedBackground } = await import(
    "../../src/lib/projects/artwork-image-processing"
  );
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("IMAGE_LOAD_FAILED"));
      img.src = objectUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("CANVAS_UNAVAILABLE");
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const processed = removeEdgeConnectedBackground({
      width: canvas.width,
      height: canvas.height,
      data: pixels.data,
    });
    const output = context.createImageData(
      processed.image.width,
      processed.image.height,
    );
    output.data.set(processed.image.data);
    canvas.width = processed.image.width;
    canvas.height = processed.image.height;
    context.putImageData(output, 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result);
        else reject(new Error("IMAGE_EXPORT_FAILED"));
      }, "image/png");
    });
    const baseName = file.name.replace(/\.[^.]+$/, "");
    return {
      file: new File([blob], `${baseName}-transparent.png`, { type: "image/png" }),
      removedPixelCount: processed.removedPixelCount,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
