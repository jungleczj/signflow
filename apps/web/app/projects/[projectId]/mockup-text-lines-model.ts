import {
  validFilm,
  validSupport,
  type MockupSupport,
  type MockupFilm,
} from "@signflow/vertical-signage/mockup-text-composition";
export type TextLine = {
  id: string;
  text: string;
  signType: string | null;
  film?: MockupFilm;
  support?: MockupSupport;
  fontFamily: string;
  fontWeight: number;
  outline: number;
  spacing: number;
  stackSpacing?: number;
  lighting: string;
  mount: string;
  material: string;
  faceColor: string;
  returnColor: string;
  ledColor: string;
};

export const TEXT_DISPLAY_FONT_FAMILIES = [
  "Anton",
  "Bebas Neue",
  "Lobster",
  "Pacifico",
  "Alfa Slab One",
] as const;

export const TEXT_FONT_FAMILIES = [
  "Inter",
  "Arial",
  "Georgia",
  ...TEXT_DISPLAY_FONT_FAMILIES,
] as const;

export const TEXT_FONT_WEIGHTS = [
  { label: "Lt", value: 300 },
  { label: "Reg", value: 400 },
  { label: "Med", value: 500 },
  { label: "Semi", value: 600 },
  { label: "Bold", value: 700 },
  { label: "Ext", value: 800 },
  { label: "Blk", value: 900 },
] as const;

const SIGN_TYPES = new Set([
  "Channel Letters",
  "Channel Shape (Beta)",
  "Cabinet/Lightbox Sign",
  "Dimensional Letters",
  "Vinyl (Beta)",
  "Monument Sign (Beta)",
  "Pylon Sign (Beta)",
  "Vehicle Wrap (Beta)",
  "Window Graphics (Beta)",
  "Wall Mural (Beta)",
  "Banner (Beta)",
  "Blade Sign (Beta)",
]);
const LIGHTING_OPTIONS = new Set([
  "Front-lit",
  "Halo",
  "Combination",
  "Non-illuminated",
]);
const MOUNT_OPTIONS = new Set(["Flush Mount", "Raceway Mount", "Backer Mount"]);
const MATERIAL_OPTIONS = new Set(["Acrylic", "Polycarbonate", "Aluminum"]);
const FONT_FAMILIES: ReadonlySet<string> = new Set(TEXT_FONT_FAMILIES);
const FONT_WEIGHTS: ReadonlySet<number> = new Set(
  TEXT_FONT_WEIGHTS.map((weight) => weight.value),
);

export function createTextLine(id: string): TextLine {
  return {
    id,
    text: "",
    signType: null,
    fontFamily: "Inter",
    fontWeight: 400,
    outline: 0,
    spacing: 0,
    lighting: "Halo",
    mount: "Flush Mount",
    material: "Acrylic",
    faceColor: "#F4F0E6",
    returnColor: "#000000",
    ledColor: "#FFFFFF",
  };
}

export function textLinesStorageKey(
  projectId: string,
  signId: string,
  photoVersionId: string,
): string {
  return `signflow:mockup-text-lines:${encodeURIComponent(projectId)}:${encodeURIComponent(signId)}:${encodeURIComponent(photoVersionId)}`;
}

function isNumberInRange(
  value: unknown,
  minimum: number,
  maximum: number,
): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= minimum &&
    value <= maximum
  );
}

function isColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

export function parseTextLine(value: unknown): TextLine | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const line = value as Record<string, unknown>;
  if (
    typeof line.id !== "string" ||
    !line.id.trim() ||
    line.id.length > 100 ||
    typeof line.text !== "string" ||
    line.text.length > 200 ||
    !(
      line.signType === null ||
      (typeof line.signType === "string" && SIGN_TYPES.has(line.signType))
    ) ||
    (line.support !== undefined &&
      !validSupport(line.support, line.signType, line.mount)) ||
    (line.film !== undefined && !validFilm(line.film, line.signType)) ||
    typeof line.fontFamily !== "string" ||
    !FONT_FAMILIES.has(line.fontFamily) ||
    typeof line.fontWeight !== "number" ||
    !FONT_WEIGHTS.has(line.fontWeight) ||
    !isNumberInRange(line.outline, 0, 10) ||
    !isNumberInRange(line.spacing, -0.05, 0.15) ||
    (line.stackSpacing !== undefined &&
      !isNumberInRange(line.stackSpacing, 0.8, 2.5)) ||
    typeof line.lighting !== "string" ||
    !LIGHTING_OPTIONS.has(line.lighting) ||
    typeof line.mount !== "string" ||
    !MOUNT_OPTIONS.has(line.mount) ||
    typeof line.material !== "string" ||
    !MATERIAL_OPTIONS.has(line.material) ||
    !isColor(line.faceColor) ||
    !isColor(line.returnColor) ||
    !isColor(line.ledColor)
  ) {
    return null;
  }
  // Rebuild the known shape so cached properties cannot become CSS or UI props.
  return {
    id: line.id,
    text: line.text,
    signType: line.signType,
    ...(line.support ? { support: line.support } : {}),
    ...(line.film ? { film: line.film } : {}),
    fontFamily: line.fontFamily,
    fontWeight: line.fontWeight,
    outline: line.outline,
    spacing: line.spacing,
    ...(line.stackSpacing === undefined
      ? {}
      : { stackSpacing: line.stackSpacing }),
    lighting: line.lighting,
    mount: line.mount,
    material: line.material,
    faceColor: line.faceColor,
    returnColor: line.returnColor,
    ledColor: line.ledColor,
  };
}

export function readTextLines(
  storage: Pick<Storage, "getItem"> | null,
  key: string,
): TextLine[] {
  try {
    const value: unknown = JSON.parse(storage?.getItem(key) ?? "null");
    if (!Array.isArray(value)) return [];
    const lines: TextLine[] = [];
    const ids = new Set<string>();
    for (const entry of value) {
      const line = parseTextLine(entry);
      if (!line || ids.has(line.id)) continue;
      lines.push(line);
      ids.add(line.id);
      if (lines.length === 20) break;
    }
    return lines;
  } catch {
    return [];
  }
}

export function moveTextLine(
  lines: readonly TextLine[],
  id: string,
  toIndex: number,
): TextLine[] {
  const ordered = [...lines];
  const fromIndex = ordered.findIndex((line) => line.id === id);
  if (fromIndex === -1 || !Number.isInteger(toIndex)) return ordered;
  const target = Math.max(0, Math.min(ordered.length - 1, toIndex));
  const [line] = ordered.splice(fromIndex, 1);
  ordered.splice(target, 0, line);
  return ordered;
}
