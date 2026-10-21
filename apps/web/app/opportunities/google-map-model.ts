import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";

export type GoogleOpportunityMarker = Readonly<{
  id: string;
  businessName: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  score: number | null;
  bucket: OpportunityRecord["bucket"];
}>;

export type GoogleOpportunityMapModel = Readonly<{
  markers: readonly GoogleOpportunityMarker[];
  center: Readonly<{ latitude: number; longitude: number }> | null;
  omittedCount: number;
}>;

export function buildGoogleMapModel(
  records: readonly OpportunityRecord[],
): GoogleOpportunityMapModel {
  const markers = records.flatMap((record) => {
    if (!hasValidCoordinates(record) && !record.address.trim()) return [];
    return [
      Object.freeze({
        id: record.id,
        businessName: record.businessName,
        address: record.address,
        latitude: record.latitude,
        longitude: record.longitude,
        score: record.score,
        bucket: record.bucket,
      }),
    ];
  });

  const coordinateMarkers = markers.filter(hasValidMarkerCoordinates);
  const center = coordinateMarkers.length
    ? Object.freeze({
        latitude:
          coordinateMarkers.reduce((sum, marker) => sum + marker.latitude, 0) /
          coordinateMarkers.length,
        longitude:
          coordinateMarkers.reduce((sum, marker) => sum + marker.longitude, 0) /
          coordinateMarkers.length,
      })
    : null;

  return Object.freeze({
    markers: Object.freeze(markers),
    center,
    omittedCount: records.length - markers.length,
  });
}

export function buildGoogleMapsEmbedUrl(
  apiKey: string | undefined,
  marker: GoogleOpportunityMarker,
): string {
  const query = hasValidMarkerCoordinates(marker)
    ? `${marker.latitude},${marker.longitude}`
    : marker.address;
  if (!apiKey) {
    const fallbackUrl = new URL("https://www.google.com/maps");
    fallbackUrl.searchParams.set("q", query);
    fallbackUrl.searchParams.set("z", "15");
    fallbackUrl.searchParams.set("output", "embed");
    return fallbackUrl.toString();
  }
  const url = new URL("https://www.google.com/maps/embed/v1/place");
  url.searchParams.set("key", apiKey);
  url.searchParams.set("q", query);
  url.searchParams.set("zoom", "15");
  url.searchParams.set("maptype", "roadmap");
  return url.toString();
}

function hasValidMarkerCoordinates(
  marker: GoogleOpportunityMarker,
): marker is GoogleOpportunityMarker & { latitude: number; longitude: number } {
  return (
    marker.latitude !== null &&
    marker.longitude !== null &&
    Number.isFinite(marker.latitude) &&
    Number.isFinite(marker.longitude) &&
    marker.latitude >= -90 &&
    marker.latitude <= 90 &&
    marker.longitude >= -180 &&
    marker.longitude <= 180
  );
}

function hasValidCoordinates(
  record: OpportunityRecord,
): record is OpportunityRecord & { latitude: number; longitude: number } {
  const { latitude, longitude } = record;
  return (
    latitude !== null &&
    longitude !== null &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}
