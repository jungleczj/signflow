export type MockupCardTextGeometry = Readonly<{
  id: string;
  bounds: Readonly<{ x: number; y: number; width: number; height: number }>;
}>;

const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/** Project optional frozen geometry without exposing card layers or private storage metadata. */
export function readMockupCardTextGeometry(
  value: unknown,
): readonly MockupCardTextGeometry[] | undefined {
  if (!Array.isArray(value) || value.length > 20) return undefined;
  const ids = new Set<string>();
  const result: MockupCardTextGeometry[] = [];
  for (const entry of value) {
    const { id, bounds } = object(entry);
    const { x, y, width, height } = object(bounds);
    if (
      typeof id !== "string" ||
      !/^[A-Za-z0-9._:-]{1,100}$/.test(id) ||
      ids.has(id) ||
      typeof x !== "number" ||
      !Number.isFinite(x) ||
      x < 0 ||
      typeof y !== "number" ||
      !Number.isFinite(y) ||
      y < 0 ||
      typeof width !== "number" ||
      !Number.isFinite(width) ||
      width <= 0 ||
      typeof height !== "number" ||
      !Number.isFinite(height) ||
      height <= 0 ||
      x + width > 1.000001 ||
      y + height > 1.000001
    )
      return undefined;
    ids.add(id);
    result.push({ id, bounds: { x, y, width, height } });
  }
  return result;
}
