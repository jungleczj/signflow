import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";

export type DiscoveryPoint = Readonly<{
  id: string;
  businessName: string;
  address: string;
  latitude: number;
  longitude: number;
  score: number | null;
  diameter: number;
}>;
export type DiscoveryViewport = Readonly<{
  latitude: number;
  longitude: number;
  zoom: number;
}>;
export type DiscoveryMapSize = Readonly<{ width: number; height: number }>;
export type DiscoveryCluster = Readonly<{
  key: string;
  x: number;
  y: number;
  latitude: number;
  longitude: number;
  points: readonly DiscoveryPoint[];
}>;
export type DiscoveryTile = Readonly<{
  key: string;
  url: string;
  left: number;
  top: number;
}>;

const TILE = 256;
const MAX_LATITUDE = 85.05112878;

export function buildDiscoveryMapModel(records: readonly OpportunityRecord[]): {
  points: readonly DiscoveryPoint[];
  omittedCount: number;
} {
  const points: DiscoveryPoint[] = [];
  for (const record of records) {
    const { latitude, longitude } = record;
    if (
      latitude === null ||
      longitude === null ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > MAX_LATITUDE ||
      Math.abs(longitude) > 180
    )
      continue;
    if (
      !record.evidence.some(
        (item) =>
          item.sourceKey.trim() &&
          item.recordId.trim() &&
          item.rawHash.trim() &&
          item.url.trim(),
      )
    )
      continue;
    points.push(
      Object.freeze({
        id: record.id,
        businessName: record.businessName,
        address: record.address,
        latitude,
        longitude,
        score: record.score,
        diameter:
          (record.score ?? -1) >= 75
            ? 54
            : (record.score ?? -1) >= 55
              ? 40
              : 28,
      }),
    );
  }
  return {
    points: Object.freeze(points),
    omittedCount: records.length - points.length,
  };
}

export function projectDiscoveryPoint(
  latitude: number,
  longitude: number,
  zoom: number,
): { x: number; y: number } {
  const scale = TILE * 2 ** zoom;
  const sine = Math.sin(
    (Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, latitude)) * Math.PI) / 180,
  );
  return {
    x: ((longitude + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)) * scale,
  };
}

function unproject(x: number, y: number, zoom: number): DiscoveryViewport {
  const scale = TILE * 2 ** zoom;
  const longitude = (((((x / scale) * 360) % 360) + 360) % 360) - 180;
  return {
    latitude:
      (Math.atan(
        Math.sinh(
          Math.PI * (1 - (2 * Math.max(0, Math.min(scale, y))) / scale),
        ),
      ) *
        180) /
      Math.PI,
    longitude,
    zoom,
  };
}

export function fitDiscoveryMap(
  points: readonly DiscoveryPoint[],
  size: DiscoveryMapSize,
): DiscoveryViewport | null {
  if (!points.length || size.width <= 0 || size.height <= 0) return null;
  const pixels = points.map((point) =>
    projectDiscoveryPoint(point.latitude, point.longitude, 0),
  );
  const west = Math.min(...pixels.map((point) => point.x));
  const east = Math.max(...pixels.map((point) => point.x));
  const north = Math.min(...pixels.map((point) => point.y));
  const south = Math.max(...pixels.map((point) => point.y));
  const horizontalZoom =
    east === west
      ? 16
      : Math.log2(Math.max(1, size.width - 112) / (east - west));
  const verticalZoom =
    south === north
      ? 16
      : Math.log2(Math.max(1, size.height - 112) / (south - north));
  const zoom = Math.max(
    2,
    Math.min(16, Math.floor(Math.min(horizontalZoom, verticalZoom))),
  );
  return { ...unproject((west + east) / 2, (north + south) / 2, 0), zoom };
}

export function visibleDiscoveryTiles(
  viewport: DiscoveryViewport | null,
  size: DiscoveryMapSize,
): readonly DiscoveryTile[] {
  if (!viewport || size.width <= 0 || size.height <= 0) return [];
  const center = projectDiscoveryPoint(
    viewport.latitude,
    viewport.longitude,
    viewport.zoom,
  );
  const left = center.x - size.width / 2,
    top = center.y - size.height / 2;
  const limit = 2 ** viewport.zoom;
  const tiles: DiscoveryTile[] = [];
  for (
    let x = Math.floor(left / TILE);
    x < Math.ceil((left + size.width) / TILE);
    x++
  ) {
    for (
      let y = Math.max(0, Math.floor(top / TILE));
      y < Math.min(limit, Math.ceil((top + size.height) / TILE));
      y++
    ) {
      const wrappedX = ((x % limit) + limit) % limit;
      tiles.push({
        key: `${viewport.zoom}/${x}/${y}`,
        url: `https://tile.openstreetmap.org/${viewport.zoom}/${wrappedX}/${y}.png`,
        left: x * TILE - left,
        top: y * TILE - top,
      });
    }
  }
  return tiles;
}

export function clusterDiscoveryPoints(
  points: readonly DiscoveryPoint[],
  viewport: DiscoveryViewport,
  size: DiscoveryMapSize,
  selectedId?: string,
): readonly DiscoveryCluster[] {
  const center = projectDiscoveryPoint(
    viewport.latitude,
    viewport.longitude,
    viewport.zoom,
  );
  const world = TILE * 2 ** viewport.zoom;
  const groups: Array<{ x: number; y: number; points: DiscoveryPoint[] }> = [];
  for (const point of [...points].sort((a, b) => a.id.localeCompare(b.id))) {
    const pixel = projectDiscoveryPoint(
      point.latitude,
      point.longitude,
      viewport.zoom,
    );
    const dx =
      ((((pixel.x - center.x + world / 2) % world) + world) % world) -
      world / 2;
    const x = dx + size.width / 2,
      y = pixel.y - center.y + size.height / 2;
    if (x < -64 || x > size.width + 64 || y < -64 || y > size.height + 64)
      continue;
    const group =
      viewport.zoom < 19 && point.id !== selectedId
        ? groups.find(
            (item) =>
              !item.points.some((member) => member.id === selectedId) &&
              Math.hypot(item.x - x, item.y - y) < 48,
          )
        : undefined;
    if (group) {
      group.x = (group.x * group.points.length + x) / (group.points.length + 1);
      group.y = (group.y * group.points.length + y) / (group.points.length + 1);
      group.points.push(point);
    } else groups.push({ x, y, points: [point] });
  }
  return groups.map((group) => {
    const location = unproject(
      center.x + group.x - size.width / 2,
      center.y + group.y - size.height / 2,
      viewport.zoom,
    );
    return {
      ...group,
      key: group.points.map((point) => point.id).join("|"),
      latitude: location.latitude,
      longitude: location.longitude,
    };
  });
}

export function panDiscoveryMap(
  viewport: DiscoveryViewport,
  dx: number,
  dy: number,
): DiscoveryViewport {
  const center = projectDiscoveryPoint(
    viewport.latitude,
    viewport.longitude,
    viewport.zoom,
  );
  return unproject(center.x - dx, center.y - dy, viewport.zoom);
}
