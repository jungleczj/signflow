import type { SourceFact, SourceFactInput } from "./types";

const requiredFields = [
  ["organizationId", "ORGANIZATION_ID_REQUIRED"],
  ["sourceKey", "SOURCE_KEY_REQUIRED"],
  ["sourceRecordId", "SOURCE_RECORD_ID_REQUIRED"],
  ["sourceUrl", "SOURCE_URL_REQUIRED"],
  ["rawHash", "RAW_HASH_REQUIRED"],
] as const;

export function createSourceFact(input: SourceFactInput): SourceFact {
  for (const [field, error] of requiredFields) {
    if (input[field].trim().length === 0) {
      throw new Error(error);
    }
  }

  if (!isCanonicalUtcInstant(input.observedAt)) {
    throw new Error("OBSERVED_AT_MUST_BE_UTC");
  }

  let sourceUrl: URL;
  try {
    sourceUrl = new URL(input.sourceUrl);
  } catch {
    throw new Error("SOURCE_URL_INVALID");
  }

  if (sourceUrl.protocol !== "https:" && sourceUrl.protocol !== "http:") {
    throw new Error("SOURCE_URL_INVALID");
  }

  return Object.freeze({ ...input });
}

export function sourceFactIdentity(fact: SourceFact): string {
  return [
    fact.organizationId,
    fact.sourceKey,
    fact.sourceRecordId,
    fact.rawHash,
  ].join(":");
}

function isCanonicalUtcInstant(value: string): boolean {
  if (!value.endsWith("Z")) {
    return false;
  }

  const instant = new Date(value);
  return !Number.isNaN(instant.getTime()) && instant.toISOString() === value;
}
