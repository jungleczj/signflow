"use client";

import { useEffect, useState } from "react";

const MAX_SOURCE_SIDE = 1024;
const cache = new Map<string, Promise<string>>();

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("LOGO_IMAGE_LOAD_FAILED"));
    image.src = source;
  });
}

export function hexToRgb(hex: string): [number, number, number] | null {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return null;
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

/**
 * Recolor every visible pixel to the selected face colour while preserving
 * the alpha channel. The artwork is already background-free — it was saved
 * by the mockup editor's Remove Background flow — so no cutout work happens
 * here; this only tints the existing transparent PNG.
 */
export function colorizeLogo(
  data: Uint8ClampedArray,
  rgb: readonly [number, number, number],
): void {
  for (let offset = 0; offset < data.length; offset += 4) {
    if (data[offset + 3] === 0) continue;
    data[offset] = rgb[0];
    data[offset + 1] = rgb[1];
    data[offset + 2] = rgb[2];
  }
}

function toFaceColoredLogo(
  source: string,
  faceColor: string | null,
): Promise<string> {
  const rgb = faceColor ? hexToRgb(faceColor) : null;
  // No custom colour: use the saved transparent artwork verbatim, untouched.
  if (!rgb) return Promise.resolve(source);
  const key = `${source}::${faceColor}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const task = (async () => {
    try {
      const image = await loadImage(source);
      const longestSide = Math.max(image.naturalWidth, image.naturalHeight);
      if (!Number.isFinite(longestSide) || longestSide < 1) return source;
      const scale = Math.min(1, MAX_SOURCE_SIDE / longestSide);
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return source;
      context.drawImage(image, 0, 0, width, height);

      const pixels = context.getImageData(0, 0, width, height);
      colorizeLogo(pixels.data, rgb);
      context.putImageData(pixels, 0, 0);
      return canvas.toDataURL("image/png");
    } catch {
      // Cross-origin or unreadable images keep their original source.
      return source;
    }
  })();
  cache.set(key, task);
  return task;
}

export function useFaceColoredLogo(
  source: string | null,
  faceColor: string | null,
): string | null {
  const [resolved, setResolved] = useState<string | null>(null);
  useEffect(() => {
    if (!source) {
      setResolved(null);
      return;
    }
    let active = true;
    void toFaceColoredLogo(source, faceColor).then((value) => {
      if (active) setResolved(value);
    });
    return () => {
      active = false;
    };
  }, [source, faceColor]);
  return resolved;
}

/** Backwards-compatible transparent-only helper (no recoloring). */
export function useTransparentLogo(source: string | null): string | null {
  return useFaceColoredLogo(source, null);
}
