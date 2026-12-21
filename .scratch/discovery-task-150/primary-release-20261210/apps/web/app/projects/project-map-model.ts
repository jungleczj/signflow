export type ProjectMapLocation = Readonly<{
  addressLine1: string;
  city: string;
  region: string;
  postalCode: string;
  countryCode: string;
  latitude: number | null;
  longitude: number | null;
}>;

export function retainActiveProjectMapId(
  currentId: string,
  maps: readonly Readonly<{ id: string }>[],
): string {
  return maps.some((map) => map.id === currentId)
    ? currentId
    : (maps[0]?.id ?? "satellite");
}

export function projectLocationQuery(location: ProjectMapLocation): string {
  if (hasValidCoordinates(location)) {
    return `${location.latitude},${location.longitude}`;
  }
  const address = [
    location.addressLine1,
    location.city,
    location.region,
    location.postalCode,
    location.countryCode,
  ].map((part) => part.trim());
  if (address.some((part) => !part)) {
    throw new Error("PROJECT_LOCATION_INCOMPLETE");
  }
  return address.join(", ");
}

export function buildProjectGoogleMapsEmbedUrl(
  apiKey: string | undefined,
  location: ProjectMapLocation,
): string {
  return buildGoogleMapsSatelliteEmbedUrl(
    apiKey,
    projectLocationQuery(location),
  );
}

export function buildGoogleMapsSatelliteEmbedUrl(
  apiKey: string | undefined,
  query: string,
): string {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) throw new Error("PROJECT_MAP_QUERY_REQUIRED");
  if (!apiKey) {
    const fallbackUrl = new URL("https://www.google.com/maps");
    fallbackUrl.searchParams.set("q", trimmedQuery);
    fallbackUrl.searchParams.set("z", "18");
    fallbackUrl.searchParams.set("t", "k");
    fallbackUrl.searchParams.set("output", "embed");
    return fallbackUrl.toString();
  }
  const url = new URL("https://www.google.com/maps/embed/v1/place");
  url.searchParams.set("key", apiKey);
  url.searchParams.set("q", trimmedQuery);
  url.searchParams.set("zoom", "18");
  url.searchParams.set("maptype", "satellite");
  return url.toString();
}

function hasValidCoordinates(
  location: ProjectMapLocation,
): location is ProjectMapLocation & { latitude: number; longitude: number } {
  return (
    location.latitude !== null &&
    location.longitude !== null &&
    Number.isFinite(location.latitude) &&
    Number.isFinite(location.longitude) &&
    location.latitude >= -90 &&
    location.latitude <= 90 &&
    location.longitude >= -180 &&
    location.longitude <= 180
  );
}
