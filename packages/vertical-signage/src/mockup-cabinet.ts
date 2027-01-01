import type { MockupPromptSpec } from "./mockup-prompt";

// Lengths are inches, artwork transforms are percentages
// of the clear opening. These values are not a survey or a price book.
export type CabinetDraft = {
  /** Omission keeps existing saved drafts in new-cabinet mode. */
  mode?: "face-replacement";
  /** Diffuser substrate. The artwork ink retains its own color. */
  faceColor?: string;
  width: number;
  height: number;
  depth: number;
  trim: number;
  artScale: number;
  artX: number;
  artY: number;
  bodyColor: string;
  trimColor: string;
  light: "internal" | "off";
  mount: "flush" | "raceway" | "backer";
  material: "Acrylic" | "Polycarbonate";
  railWidth: number;
  railHeight: number;
  railDepth: number;
  boardWidth: number;
  boardHeight: number;
  boardDepth: number;
  mountColor: string;
  mountX: number;
  mountY: number;
};

export const DEFAULT_CABINET: CabinetDraft = {
  width: 72,
  height: 24,
  depth: 6,
  trim: 1,
  artScale: 100,
  artX: 0,
  artY: 0,
  bodyColor: "#38434F",
  trimColor: "#202A35",
  light: "internal",
  mount: "flush",
  material: "Acrylic",
  railWidth: 84,
  railHeight: 6,
  railDepth: 4,
  boardWidth: 84,
  boardHeight: 36,
  boardDepth: 1,
  mountColor: "#778491",
  mountX: 0,
  mountY: 0,
};

const positive = (n: number) =>
  Number.isFinite(n) && n > 0 && n <= Number.MAX_SAFE_INTEGER;
const validColor = (color: string) =>
  typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color);

export function cabinetError(v: CabinetDraft): string | null {
  if (v.mode !== undefined && v.mode !== "face-replacement")
    return "Choose a cabinet or a replacement face.";
  if (v.faceColor !== undefined && !validColor(v.faceColor))
    return "Use a six-digit hex color for the face.";
  const replacing = v.mode === "face-replacement";
  if (
    ![v.width, v.height].every(positive) ||
    (!replacing && !positive(v.depth))
  )
    return "Enter positive cabinet width, height and depth in inches.";
  if (!replacing && (!Number.isFinite(v.trim) || v.trim < 0))
    return "Enter a trim width of zero or more.";
  if (!replacing && v.trim * 2 >= Math.min(v.width, v.height))
    return "Reduce the trim to leave a visible opening on all four sides.";
  if (!Number.isFinite(v.artScale) || v.artScale < 10 || v.artScale > 200)
    return "Set the artwork scale between 10% and 200%.";
  if (![v.artX, v.artY].every((n) => Number.isFinite(n) && Math.abs(n) <= 50))
    return "Position the artwork center between −50% and 50% on each axis.";
  if (![v.bodyColor, v.trimColor, v.mountColor].every(validColor))
    return "Use six-digit hex colors for the cabinet, trim and mount.";
  if (v.material !== "Acrylic" && v.material !== "Polycarbonate")
    return "Choose an acrylic or polycarbonate face.";
  if (v.light !== "internal" && v.light !== "off")
    return "Choose internal lighting or switch lighting off.";
  if (replacing)
    return ["flush", "raceway", "backer"].includes(v.mount)
      ? null
      : "Choose a flush, raceway or backer mount.";
  if (v.mount !== "flush") {
    const w = v.mount === "raceway" ? v.railWidth : v.boardWidth;
    const h = v.mount === "raceway" ? v.railHeight : v.boardHeight;
    if (
      !Number.isFinite(v.mountX) ||
      !Number.isFinite(v.mountY) ||
      Math.abs(v.mountX) * 2 >= w + v.width ||
      Math.abs(v.mountY) * 2 >= h + v.height
    )
      return "Keep the support behind the cabinet. Check the X and Y offsets.";
  }
  switch (v.mount) {
    case "flush":
      return null;
    case "raceway":
      return [v.railWidth, v.railHeight, v.railDepth].every(positive)
        ? null
        : "Enter positive raceway width, height and depth in inches.";
    case "backer":
      return [v.boardWidth, v.boardHeight, v.boardDepth].every(positive)
        ? null
        : "Enter positive backer width, height and depth in inches.";
    default:
      return "Choose a flush, raceway or backer mount.";
  }
}

export function cabinetQuantities(v: CabinetDraft) {
  const error = cabinetError(v);
  if (error) throw new Error(error);
  if (v.mode === "face-replacement") {
    const faceSqFt = (v.width * v.height) / 144;
    return {
      openingWidth: v.width,
      openingHeight: v.height,
      faceSqFt,
      openingSqFt: faceSqFt,
      railFt: 0,
      boardSqFt: 0,
      projection: 0,
    };
  }
  const openingWidth = v.width - v.trim * 2;
  const openingHeight = v.height - v.trim * 2;
  const mountDepth =
    v.mount === "raceway"
      ? v.railDepth
      : v.mount === "backer"
        ? v.boardDepth
        : 0;
  return {
    openingWidth,
    openingHeight,
    faceSqFt: (v.width * v.height) / 144,
    openingSqFt: (openingWidth * openingHeight) / 144,
    railFt: v.mount === "raceway" ? v.railWidth / 12 : 0,
    boardSqFt: v.mount === "backer" ? (v.boardWidth * v.boardHeight) / 144 : 0,
    projection: v.depth + mountDepth,
  };
}

const fields = Object.keys(DEFAULT_CABINET) as (keyof CabinetDraft)[];

export function validCabinet(value: unknown): value is CabinetDraft {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const draft = value as CabinetDraft;
  return (
    Object.keys(draft).every(
      (key) =>
        key === "mode" ||
        key === "faceColor" ||
        Object.hasOwn(DEFAULT_CABINET, key),
    ) &&
    fields.every(
      (key) =>
        Object.hasOwn(draft, key) &&
        typeof draft[key] === typeof DEFAULT_CABINET[key] &&
        (typeof draft[key] !== "number" || Number.isFinite(draft[key])),
    ) &&
    cabinetError(draft) === null
  );
}

/** Retain inactive settings in the editor only. Switching back to direct mounting
 * must not carry a previous support into the render or change its request hash. */
export function cabinetSpec(
  draft: CabinetDraft,
): Omit<MockupPromptSpec, "composition"> {
  if (cabinetError(draft)) throw new Error("MOCKUP_CABINET_INVALID");
  const cabinet = { ...draft };
  const replacing = draft.mode === "face-replacement";
  if (replacing) {
    // Only the visible opening is editable. Do not retain the price or
    // construction inputs from a previous full-cabinet configuration.
    cabinet.trim = 0;
    cabinet.depth = DEFAULT_CABINET.depth;
    cabinet.bodyColor = DEFAULT_CABINET.bodyColor;
    cabinet.trimColor = DEFAULT_CABINET.trimColor;
    cabinet.mount = "flush";
  }
  if (cabinet.mount !== "raceway") {
    cabinet.railWidth = DEFAULT_CABINET.railWidth;
    cabinet.railHeight = DEFAULT_CABINET.railHeight;
    cabinet.railDepth = DEFAULT_CABINET.railDepth;
  }
  if (cabinet.mount !== "backer") {
    cabinet.boardWidth = DEFAULT_CABINET.boardWidth;
    cabinet.boardHeight = DEFAULT_CABINET.boardHeight;
    cabinet.boardDepth = DEFAULT_CABINET.boardDepth;
  }
  if (cabinet.mount === "flush") {
    cabinet.mountColor = DEFAULT_CABINET.mountColor;
    cabinet.mountX = cabinet.mountY = 0;
  }
  if (!validCabinet(cabinet)) throw new Error("MOCKUP_CABINET_INVALID");
  const custom = (srgb: string) => ({ source: "CUSTOM", srgb }) as const;
  const lit = cabinet.light === "internal";
  return {
    cabinet,
    signType: "Cabinet/Lightbox Sign",
    fabrication: replacing
      ? "Face replacement in existing cabinet"
      : "Rectangular cabinet with fitted face artwork",
    material: cabinet.material,
    mounting:
      cabinet.mount === "raceway"
        ? "Raceway Mount"
        : cabinet.mount === "backer"
          ? "Backer Mount"
          : "Flush Mount",
    lighting: lit ? "Front-lit" : "Non-illuminated",
    face: { enabled: true, color: { source: "ARTWORK" } },
    return: { enabled: !replacing, color: custom(cabinet.bodyColor) },
    led: { enabled: lit, color: custom("#FFFFFF") },
    trim: { enabled: cabinet.trim > 0, color: custom(cabinet.trimColor) },
    backer:
      cabinet.mount === "backer"
        ? {
            enabled: true,
            material: "Aluminum",
            color: custom(cabinet.mountColor),
          }
        : { enabled: false },
  };
}
