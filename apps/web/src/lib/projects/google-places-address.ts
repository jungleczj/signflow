export type ProjectAddressSuggestion = Readonly<{
  placeId: string;
  label: string;
  primaryText: string;
  secondaryText: string;
}>;

export type ResolvedProjectAddress = Readonly<{
  placeId: string;
  formattedAddress: string;
  addressLine1: string;
  city: string;
  region: string;
  postalCode: string;
  countryCode: "US";
  latitude: number;
  longitude: number;
}>;

export type ProjectAddressAutocompleteInput = Readonly<{
  input: string;
  sessionToken: string;
  countryCode: "US";
}>;

export type ProjectAddressResolveInput = Readonly<{
  placeId: string;
  sessionToken: string;
}>;

export type GooglePlacesAddressProvider = Readonly<{
  autocomplete(input: ProjectAddressAutocompleteInput): Promise<readonly ProjectAddressSuggestion[]>;
  resolve(input: ProjectAddressResolveInput): Promise<ResolvedProjectAddress | null>;
}>;

export class GooglePlacesAddressError extends Error {
  constructor(readonly status: number) {
    super("Google Places address request failed.");
    this.name = "GooglePlacesAddressError";
  }
}

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export function createGooglePlacesAddressProvider(input: Readonly<{
  apiKey: string;
  fetchImpl?: FetchLike;
}>): GooglePlacesAddressProvider {
  const fetchImpl = input.fetchImpl ?? fetch;
  const headers = (fieldMask: string): HeadersInit => ({
    "content-type": "application/json",
    "x-goog-api-key": input.apiKey,
    "x-goog-fieldmask": fieldMask,
  });

  return {
    async autocomplete(query) {
      const response = await fetchImpl(
        "https://places.googleapis.com/v1/places:autocomplete",
        {
          method: "POST",
          headers: headers(
            "suggestions.placePrediction.placeId,suggestions.placePrediction.text,suggestions.placePrediction.structuredFormat,suggestions.placePrediction.types",
          ),
          body: JSON.stringify({
            input: query.input,
            includedRegionCodes: [query.countryCode.toLowerCase()],
            languageCode: "en",
            regionCode: query.countryCode.toLowerCase(),
            sessionToken: query.sessionToken,
          }),
          cache: "no-store",
          signal: AbortSignal.timeout(8_000),
        },
      );
      if (!response.ok) throw new GooglePlacesAddressError(response.status);
      return parseGoogleAddressSuggestions(await response.json());
    },
    async resolve(query) {
      const url = new URL(
        `https://places.googleapis.com/v1/places/${encodeURIComponent(query.placeId)}`,
      );
      url.searchParams.set("languageCode", "en");
      url.searchParams.set("regionCode", "us");
      url.searchParams.set("sessionToken", query.sessionToken);
      const response = await fetchImpl(url, {
        method: "GET",
        headers: headers("id,formattedAddress,addressComponents,location"),
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) throw new GooglePlacesAddressError(response.status);
      return parseGoogleResolvedAddress(await response.json());
    },
  };
}

export function parseGoogleAddressSuggestions(value: unknown): readonly ProjectAddressSuggestion[] {
  const root = record(value);
  const suggestions = Array.isArray(root?.suggestions) ? root.suggestions : [];
  return suggestions.flatMap((candidate) => {
    const prediction = record(record(candidate)?.placePrediction);
    const placeId = text(prediction?.placeId);
    const label = text(record(prediction?.text)?.text);
    if (!placeId || !label) return [];
    const types = Array.isArray(prediction?.types)
      ? prediction.types.filter((type): type is string => typeof type === "string")
      : [];
    if (types.length && types.every(isNonAddressPlaceType)) return [];
    const format = record(prediction?.structuredFormat);
    return [{
      placeId,
      label,
      primaryText: text(record(format?.mainText)?.text) || label,
      secondaryText: text(record(format?.secondaryText)?.text),
    }];
  }).slice(0, 5);
}

function isNonAddressPlaceType(type: string): boolean {
  return /^(?:administrative_area_level_\d+|sublocality(?:_level_\d+)?|locality|postal_town|postal_code(?:_prefix|_suffix)?|political|country|continent|colloquial_area|archipelago|neighborhood|route|intersection|geocode|natural_feature|plus_code)$/.test(type);
}

export function parseGoogleResolvedAddress(value: unknown): ResolvedProjectAddress | null {
  const root = record(value);
  const placeId = text(root?.id);
  const location = record(root?.location);
  const latitude = finiteNumber(location?.latitude);
  const longitude = finiteNumber(location?.longitude);
  const components = Array.isArray(root?.addressComponents)
    ? root.addressComponents.flatMap((candidate) => {
        const component = record(candidate);
        if (!component || !Array.isArray(component.types)) return [];
        return [{
          longText: text(component.longText),
          shortText: text(component.shortText),
          types: component.types.filter((type): type is string => typeof type === "string"),
        }];
      })
    : [];
  const component = (type: string, short = false) => {
    const match = components.find((candidate) => candidate.types.includes(type));
    return match ? (short ? match.shortText : match.longText) : "";
  };
  const streetNumber = component("street_number");
  const route = component("route");
  const subpremise = component("subpremise");
  const addressLine1 = [streetNumber, route].filter(Boolean).join(" ") +
    (subpremise ? `, ${subpremise}` : "");
  const city = component("locality") || component("postal_town") || component("sublocality");
  const region = component("administrative_area_level_1", true);
  const postalCode = component("postal_code");
  const countryCode = component("country", true);
  if (
    !placeId || !addressLine1 || !city || !/^[A-Z]{2}$/.test(region) ||
    !/^\d{5}(?:-\d{4})?$/.test(postalCode) || countryCode !== "US" ||
    latitude === null || longitude === null ||
    latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180
  ) return null;

  return {
    placeId,
    formattedAddress: `${addressLine1}, ${city}, ${region} ${postalCode}`,
    addressLine1,
    city,
    region,
    postalCode,
    countryCode: "US",
    latitude,
    longitude,
  };
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
