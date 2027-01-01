import type {
  MockupColor,
  MockupPromptPlacement,
  MockupPromptSpec,
  MockupSignType,
} from "./mockup-prompt";
import { cabinetSpec, validCabinet, type CabinetDraft } from "./mockup-cabinet";

// Film is a flat layer centered behind the original artwork, in percent of
// the artwork bounds. Its dimensions must never distort the foreground.
export type MockupFilm = Readonly<{
  material: "opaque" | "perforated" | "frosted";
  color: string;
  width: number;
  height: number;
}>;

export function supportsFilm(type: unknown) {
  return type === "Window Graphics (Beta)" || type === "Vinyl (Beta)";
}

export function validFilm(value: unknown, type: unknown): value is MockupFilm {
  if (
    !supportsFilm(type) ||
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  )
    return false;
  const f = value as Record<string, unknown>;
  return (
    Object.keys(f).length === 4 &&
    (f.material === "opaque" ||
      f.material === "perforated" ||
      f.material === "frosted") &&
    typeof f.color === "string" &&
    /^#[0-9a-f]{6}$/i.test(f.color) &&
    [f.width, f.height].every(
      (n) =>
        typeof n === "number" && Number.isInteger(n) && n >= 10 && n <= 400,
    )
  );
}

export type MockupSupport = Readonly<{
  mount: "Raceway Mount" | "Backer Mount";
  color: string;
  width: number;
  height: number;
}>;

export function channelSupport(
  type: unknown,
  mount: unknown,
): MockupSupport | undefined {
  if (type !== "Channel Letters" && type !== "Channel Shape (Beta)") return;
  if (mount === "Raceway Mount")
    return { mount, color: "#475569", width: 100, height: 25 };
  if (mount === "Backer Mount")
    return { mount, color: "#FFFFFF", width: 110, height: 125 };
}

export function validSupport(
  value: unknown,
  type: unknown,
  mount: unknown,
): value is MockupSupport {
  if (
    !channelSupport(type, mount) ||
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  )
    return false;
  const panel = value as Record<string, unknown>;
  return (
    Object.keys(panel).length === 4 &&
    panel.mount === mount &&
    typeof panel.color === "string" &&
    /^#[0-9a-f]{6}$/i.test(panel.color) &&
    [panel.width, panel.height].every(
      (n) =>
        typeof n === "number" && Number.isInteger(n) && n >= 10 && n <= 400,
    )
  );
}

export type MockupTextLineInput = Readonly<{
  id: string;
  text: string;
  signType: MockupSignType;
  cabinet?: CabinetDraft;
  film?: MockupFilm;
  support?: MockupSupport;
  fontFamily:
    | "Inter"
    | "Arial"
    | "Georgia"
    | "Anton"
    | "Bebas Neue"
    | "Lobster"
    | "Pacifico"
    | "Alfa Slab One";
  fontWeight: 300 | 400 | 500 | 600 | 700 | 800 | 900;
  outline: number;
  spacing: number;
  /** Vertical baseline step in em. Omitted for horizontal text. */
  stackSpacing?: number;
  lighting: MockupPromptSpec["lighting"];
  mount: MockupPromptSpec["mounting"];
  material: MockupPromptSpec["material"];
  faceColor: string;
  returnColor: string;
  ledColor: string;
  placement: MockupPromptPlacement;
}>;

type CompositionBounds = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;

export type FrozenMockupTextLine = MockupTextLineInput &
  Readonly<{
    fontHash: string;
    pathHash: string;
    bounds: CompositionBounds;
  }>;

export type FrozenMockupArtworkElement = Readonly<{
  artworkVersionId: string;
  sourceHash: string;
  placement: MockupPromptPlacement;
  bounds: CompositionBounds;
  spec: Omit<MockupPromptSpec, "composition">;
}>;

export type MockupTextComposition = Readonly<{
  version: 1;
  artworkHash: string;
  widthPixels: number;
  heightPixels: number;
  textLines: readonly FrozenMockupTextLine[];
  artworkElements: readonly FrozenMockupArtworkElement[];
}>;

const SIGN_TYPES = new Set<string>([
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
const FLAT_TYPES = new Set<string>([
  "Vinyl (Beta)",
  "Vehicle Wrap (Beta)",
  "Window Graphics (Beta)",
  "Wall Mural (Beta)",
  "Banner (Beta)",
]);
export function isFlatSign(type: string | null | undefined): boolean {
  return !!type && FLAT_TYPES.has(type);
}
const FAMILIES = new Set([
  "Inter",
  "Arial",
  "Georgia",
  "Anton",
  "Bebas Neue",
  "Lobster",
  "Pacifico",
  "Alfa Slab One",
]);
const WEIGHTS = new Set([300, 400, 500, 600, 700, 800, 900]);
const MATERIALS = new Set(["Acrylic", "Polycarbonate", "Aluminum"]);
const MOUNTS = new Set(["Flush Mount", "Raceway Mount", "Backer Mount"]);
const LIGHTING = new Set([
  "Front-lit",
  "Halo",
  "Combination",
  "Non-illuminated",
]);
const INPUT_KEYS = [
  "id",
  "text",
  "signType",
  "cabinet",
  "film",
  "support",
  "fontFamily",
  "fontWeight",
  "outline",
  "spacing",
  "stackSpacing",
  "lighting",
  "mount",
  "material",
  "faceColor",
  "returnColor",
  "ledColor",
  "placement",
] as const;

function invalid(): never {
  throw new Error("MOCKUP_TEXT_COMPOSITION_INVALID");
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) invalid();
  return value as Record<string, unknown>;
}

function keys(
  value: Record<string, unknown>,
  allowed: readonly string[],
): void {
  if (Object.keys(value).some((key) => !allowed.includes(key))) invalid();
}

function string(value: unknown, maximum: number): asserts value is string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > maximum ||
    /[\u0000-\u001f\u007f]/.test(value)
  )
    invalid();
}

function member(value: unknown, options: ReadonlySet<string>): void {
  if (typeof value !== "string" || !options.has(value)) invalid();
}

function number(
  value: unknown,
  minimum: number,
  maximum: number,
  positive = false,
): asserts value is number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < minimum ||
    value > maximum ||
    (positive && value <= 0)
  )
    invalid();
}

function hash(value: unknown): void {
  if (typeof value !== "string" || !/^[\da-f]{64}$/i.test(value)) invalid();
}

function hexColor(value: unknown): void {
  if (typeof value !== "string" || !/^#[\da-f]{6}$/i.test(value)) invalid();
}

function validatePlacement(value: unknown): void {
  const placement = record(value);
  keys(placement, [
    "centerX",
    "centerY",
    "widthRatio",
    "heightRatio",
    "rotationDegrees",
  ]);
  number(placement.centerX, 0, 1);
  number(placement.centerY, 0, 1);
  number(placement.widthRatio, 0, 1, true);
  if (placement.heightRatio !== undefined)
    number(placement.heightRatio, 0, 1, true);
  number(placement.rotationDegrees, -180, 180);
}

function validateBounds(value: unknown): void {
  const bounds = record(value);
  keys(bounds, ["x", "y", "width", "height"]);
  number(bounds.x, 0, 1);
  number(bounds.y, 0, 1);
  number(bounds.width, 0, 1, true);
  number(bounds.height, 0, 1, true);
  if (bounds.x + bounds.width > 1 || bounds.y + bounds.height > 1) invalid();
}

function validateLine(value: unknown, frozen: boolean): void {
  const line = record(value);
  // The shared spec converter also accepts the already-frozen line shape.
  keys(line, [...INPUT_KEYS, "fontHash", "pathHash", "bounds"]);
  string(line.id, 80);
  string(line.text, 200);
  member(line.signType, SIGN_TYPES);
  member(line.fontFamily, FAMILIES);
  if (typeof line.fontWeight !== "number" || !WEIGHTS.has(line.fontWeight))
    invalid();
  number(line.outline, 0, 10);
  number(line.spacing, -0.05, 0.15);
  if (line.stackSpacing !== undefined) number(line.stackSpacing, 0.8, 2.5);
  member(line.lighting, LIGHTING);
  member(line.mount, MOUNTS);
  member(line.material, MATERIALS);
  hexColor(line.faceColor);
  hexColor(line.returnColor);
  hexColor(line.ledColor);
  if (
    line.support !== undefined &&
    !validSupport(line.support, line.signType, line.mount)
  )
    invalid();
  if (
    line.film !== undefined &&
    (!validFilm(line.film, line.signType) || line.mount !== "Flush Mount")
  )
    invalid();
  if (line.cabinet !== undefined) {
    if (!validCabinet(line.cabinet)) invalid();
    const expected = cabinetSpec(line.cabinet);
    if (frozen) validateFrozenReplacement(line.cabinet, expected.cabinet);
    if (
      line.signType !== expected.signType ||
      line.lighting !== expected.lighting ||
      line.mount !== expected.mounting ||
      line.material !== expected.material ||
      line.returnColor !== line.cabinet.bodyColor ||
      line.ledColor !== "#FFFFFF"
    )
      invalid();
  }
  validatePlacement(line.placement);
  const placement = line.placement as MockupPromptPlacement;
  number(placement.widthRatio, 0.01, 0.9);
  if (placement.heightRatio !== undefined)
    number(placement.heightRatio, 0.01, 0.9);
  if (placement.rotationDegrees !== 0) {
    throw new Error("MOCKUP_TEXT_COMPOSITION_ROTATION_UNSUPPORTED");
  }
  if (
    FLAT_TYPES.has(line.signType as string) &&
    line.lighting !== "Non-illuminated"
  ) {
    throw new Error("UNSUPPORTED_FLAT_SIGN_LIGHTING");
  }
  if (frozen) {
    hash(line.fontHash);
    hash(line.pathHash);
    validateBounds(line.bounds);
  }
}

function validateColor(value: unknown): void {
  const color = record(value);
  if (color.source === "ARTWORK") {
    keys(color, ["source"]);
  } else if (color.source === "CUSTOM") {
    keys(color, ["source", "srgb"]);
    hexColor(color.srgb);
  } else invalid();
}

function validatePart(value: unknown): Record<string, unknown> {
  const part = record(value);
  keys(part, ["enabled", "color"]);
  if (typeof part.enabled !== "boolean") invalid();
  validateColor(part.color);
  return part;
}

function sameColor(a: MockupColor, b: MockupColor): boolean {
  return a.source === "ARTWORK"
    ? b.source === "ARTWORK"
    : b.source === "CUSTOM" && a.srgb === b.srgb;
}

function validateFrozenReplacement(
  draft: CabinetDraft,
  expected: CabinetDraft | undefined,
): void {
  if (draft.mode !== "face-replacement") return;
  for (const key of Object.keys(draft) as (keyof CabinetDraft)[]) {
    if (draft[key] !== expected?.[key]) invalid();
  }
}

/** A saved JSON object may have reordered keys. Compare the actual selections. */
function validateCabinetParts(spec: MockupPromptSpec): void {
  if (!validCabinet(spec.cabinet)) invalid();
  const expected = cabinetSpec(spec.cabinet);
  validateFrozenReplacement(spec.cabinet, expected.cabinet);
  if (
    spec.signType !== expected.signType ||
    spec.fabrication !== expected.fabrication ||
    spec.material !== expected.material ||
    spec.mounting !== expected.mounting ||
    spec.lighting !== expected.lighting ||
    spec.backer.enabled !== expected.backer.enabled ||
    (spec.backer.enabled &&
      expected.backer.enabled &&
      (spec.backer.material !== expected.backer.material ||
        !sameColor(spec.backer.color, expected.backer.color)))
  )
    invalid();
  for (const key of ["face", "return", "led", "trim"] as const) {
    const supplied = spec[key],
      canonical = expected[key];
    if (
      supplied?.enabled !== canonical?.enabled ||
      (supplied && canonical && !sameColor(supplied.color, canonical.color))
    )
      invalid();
  }
}

export function validateArtworkSpec(value: unknown): void {
  const spec = record(value);
  keys(spec, [
    "signType",
    "cabinet",
    "film",
    "support",
    "fabrication",
    "material",
    "mounting",
    "lighting",
    "face",
    "return",
    "led",
    "trim",
    "backer",
  ]);
  member(spec.signType, SIGN_TYPES);
  string(spec.fabrication, 240);
  member(spec.material, MATERIALS);
  member(spec.mounting, MOUNTS);
  member(spec.lighting, LIGHTING);
  validatePart(spec.face);
  const side = validatePart(spec.return);
  const led = validatePart(spec.led);
  const trim = spec.trim === undefined ? undefined : validatePart(spec.trim);
  const backer = record(spec.backer);
  if (backer.enabled === false) {
    keys(backer, ["enabled"]);
  } else if (backer.enabled === true) {
    keys(backer, ["enabled", "material", "color"]);
    string(backer.material, 240);
    validateColor(backer.color);
  } else invalid();
  if (spec.mounting === "Backer Mount" && !backer.enabled) invalid();
  if (spec.support !== undefined) {
    if (!validSupport(spec.support, spec.signType, spec.mounting)) invalid();
    if (spec.mounting === "Raceway Mount" && backer.enabled) invalid();
    if (spec.mounting === "Backer Mount") {
      const color = record(backer.color);
      if (color.source !== "CUSTOM" || color.srgb !== spec.support.color)
        invalid();
    }
  }
  if (
    spec.film !== undefined &&
    (!validFilm(spec.film, spec.signType) ||
      spec.mounting !== "Flush Mount" ||
      spec.lighting !== "Non-illuminated" ||
      backer.enabled)
  )
    invalid();
  if (spec.cabinet !== undefined)
    validateCabinetParts(spec as unknown as MockupPromptSpec);
  if (
    FLAT_TYPES.has(spec.signType as string) &&
    (side.enabled || trim?.enabled || led.enabled)
  )
    invalid();
}

/** Validate a complete frozen composition without repairing or discarding user selections. */
export function validateMockupTextLineInput(
  value: unknown,
): MockupTextLineInput {
  const line = record(value);
  keys(line, INPUT_KEYS);
  validateLine(line, false);
  return value as MockupTextLineInput;
}

/** Validate a complete frozen composition without repairing or discarding user selections. */
export function validateMockupTextComposition(
  value: unknown,
): MockupTextComposition {
  const composition = record(value);
  keys(composition, [
    "version",
    "artworkHash",
    "widthPixels",
    "heightPixels",
    "textLines",
    "artworkElements",
  ]);
  if (composition.version !== 1) invalid();
  hash(composition.artworkHash);
  for (const dimension of [composition.widthPixels, composition.heightPixels]) {
    if (
      typeof dimension !== "number" ||
      !Number.isSafeInteger(dimension) ||
      dimension <= 0
    )
      invalid();
  }
  if (
    !Array.isArray(composition.textLines) ||
    !Array.isArray(composition.artworkElements) ||
    composition.textLines.length > 20 ||
    composition.artworkElements.length > 20 ||
    composition.textLines.length + composition.artworkElements.length === 0
  )
    invalid();
  const textIds = new Set<string>();
  for (const value of composition.textLines) {
    validateLine(value, true);
    const line = value as FrozenMockupTextLine;
    if (textIds.has(line.id)) invalid();
    textIds.add(line.id);
  }
  const artworkIds = new Set<string>();
  for (const value of composition.artworkElements) {
    const artwork = record(value);
    keys(artwork, [
      "artworkVersionId",
      "sourceHash",
      "placement",
      "bounds",
      "spec",
    ]);
    string(artwork.artworkVersionId, 80);
    if (artworkIds.has(artwork.artworkVersionId)) invalid();
    artworkIds.add(artwork.artworkVersionId);
    hash(artwork.sourceHash);
    validatePlacement(artwork.placement);
    validateBounds(artwork.bounds);
    validateArtworkSpec(artwork.spec);
  }
  return value as MockupTextComposition;
}

/** One conversion shared by the editor, composition freezing and the render worker. */
export function mockupTextLineSpec(
  line: MockupTextLineInput,
): Omit<MockupPromptSpec, "composition"> {
  validateLine(line, false);
  // Ink is already part of the frozen face. A text color must never recolor
  // the entire diffuser, retainer or mounting panel.
  if (line.cabinet) return cabinetSpec(line.cabinet);
  const color = (srgb: string): MockupColor => ({ source: "CUSTOM", srgb });
  const flat = isFlatSign(line.signType);
  return {
    signType: line.signType,
    ...(line.support ? { support: line.support } : {}),
    ...(line.film ? { film: line.film } : {}),
    fabrication: "individual text line construction",
    material: line.material,
    mounting: line.mount,
    lighting: line.lighting,
    face: { enabled: true, color: color(line.faceColor) },
    return: { enabled: !flat, color: color(line.returnColor) },
    led: {
      enabled: !flat && line.lighting !== "Non-illuminated",
      color: color(line.ledColor),
    },
    backer:
      line.mount === "Backer Mount"
        ? {
            enabled: true,
            material: line.material,
            color: color(line.support?.color ?? line.faceColor),
          }
        : { enabled: false },
  };
}
