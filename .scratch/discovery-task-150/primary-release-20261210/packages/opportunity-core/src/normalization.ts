export type RawEvidenceRecord = Readonly<{
  sourceKey: string;
  sourceRecordId: string;
  sourceUrl: string;
  observedAt: string;
  rawHash: string;
  rawEnvelope: Readonly<Record<string, unknown>>;
  responseHeaders: Readonly<Record<string, string>>;
  licenseDecision: "PUBLIC_DOMAIN" | "APPROVED";
  data: Readonly<Record<string, unknown>>;
}>;

export type QuarantinedEvidenceRecord = Readonly<{
  sourceKey: string;
  sourceRecordId?: string;
  sourceUrl: string;
  observedAt: string;
  rawHash: string;
  rawEnvelope: unknown;
  responseHeaders: Readonly<Record<string, string>>;
  licenseDecision: "PUBLIC_DOMAIN" | "APPROVED";
  reason: string;
}>;

export type NormalizedSignal = Readonly<{
  signalType: string;
  effectiveAt?: string;
  businessName?: string;
  addressLine1?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  latitude?: number;
  longitude?: number;
  evidence: Readonly<Record<string, unknown>>;
}>;

export type SignalMapper = (record: RawEvidenceRecord) => NormalizedSignal;

export function normalizeWhitespace(value: string): string {
  return value.trim().replaceAll(/\s+/g, " ");
}

export function normalizeEffectiveAt(value: string): string {
  // Floating source timestamps use a deterministic nominal UTC encoding; the
  // raw value is retained as evidence. Never inherit the worker's local timezone.
  const encoded = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(value)
    ? `${value}Z`
    : value;
  const timestamp = new Date(encoded);
  if (Number.isNaN(timestamp.valueOf())) {
    throw new Error("EFFECTIVE_AT_INVALID");
  }
  return timestamp.toISOString();
}

export function assertCoordinatePair(
  latitude: unknown,
  longitude: unknown,
): asserts latitude is number {
  const bothMissing = latitude === undefined && longitude === undefined;
  const bothValid =
    typeof latitude === "number" &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    typeof longitude === "number" &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180;
  if (!bothMissing && !bothValid) {
    throw new Error("COORDINATE_PAIR_INVALID");
  }
}
