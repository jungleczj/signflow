import type {
  MockupColor,
  MockupPromptPlacement,
  MockupPromptSpec,
  MockupSignType,
} from "./mockup-prompt";

export type MockupTextLineInput = Readonly<{
  id: string;
  text: string;
  signType: MockupSignType;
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
  "fontFamily",
  "fontWeight",
  "outline",
  "spacing",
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
  member(line.lighting, LIGHTING);
  member(line.mount, MOUNTS);
  member(line.material, MATERIALS);
  hexColor(line.faceColor);
  hexColor(line.returnColor);
  hexColor(line.ledColor);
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

function validateArtworkSpec(value: unknown): void {
  const spec = record(value);
  keys(spec, [
    "signType",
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
  const color = (srgb: string): MockupColor => ({ source: "CUSTOM", srgb });
  const flat = FLAT_TYPES.has(line.signType);
  return {
    signType: line.signType,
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
            color: color(line.faceColor),
          }
        : { enabled: false },
  };
}
