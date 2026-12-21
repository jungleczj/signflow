export type ProposalMapPinShape =
  | "MONUMENT"
  | "WALL"
  | "PYLON"
  | "DIAMOND";

export type ProposalMapPin = Readonly<{
  id: string;
  label: string;
  color: string;
  shape: ProposalMapPinShape;
  xPercent: number;
  yPercent: number;
  border: boolean;
}>;

type SignLike = Readonly<Record<string, unknown>>;
type PlacementLike = Readonly<Record<string, unknown>>;

const asText = (value: unknown): string =>
  typeof value === "string"
    ? value
    : value === null || value === undefined
      ? ""
      : String(value);

const rowsOf = (value: unknown): readonly PlacementLike[] =>
  Array.isArray(value)
    ? value.filter(
        (row): row is PlacementLike => Boolean(row) && typeof row === "object",
      )
    : [];

const coordinate = (value: unknown): number | null => {
  const parsed =
    typeof value === "number" ? value : Number.parseFloat(asText(value));
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) return null;
  return parsed;
};

// 与原项目 projectSignShape() 保持同一套归一化规则，未知值一律回退到 WALL。
const pinShape = (value: unknown): ProposalMapPinShape => {
  const shape = asText(value).toUpperCase();
  return shape === "MONUMENT" ||
    shape === "PYLON" ||
    shape === "DIAMOND"
    ? shape
    : "WALL";
};

export function proposalMapPinsForSigns(
  signs: readonly SignLike[],
  mapId: string | null,
): readonly ProposalMapPin[] {
  if (!mapId) return [];
  return signs.flatMap((sign) => {
    const rawColor = asText(sign.color).toUpperCase();
    const color = /^#[0-9A-F]{6}$/.test(rawColor) ? rawColor : "#DC2626";
    const label =
      asText(sign.pin_label ?? sign.pinLabel ?? sign.name) || "SIGN";
    const border =
      sign.border === undefined
        ? sign.show_border !== false
        : sign.border !== false;
    return rowsOf(sign.placements).flatMap((placement, index) => {
      if (asText(placement.map_id ?? placement.mapId) !== mapId) return [];
      const x = coordinate(placement.x);
      const y = coordinate(placement.y);
      if (x === null || y === null) return [];
      return [
        {
          id: `${asText(sign.id)}:${index}`,
          label,
          color,
          shape: pinShape(sign.pin_shape ?? sign.shape),
          xPercent: Math.round(x * 1_000_000) / 10_000,
          yPercent: Math.round(y * 1_000_000) / 10_000,
          border,
        },
      ];
    });
  });
}
