type SourceHealthRow = Readonly<{
  source_key: string;
  status: string;
}>;

const requiredSourceKeys = new Set([
  "austin.sign_banner_permits",
  "austin.construction_permits.commercial",
  "austin.certificates_of_occupancy",
  "texas.sales_tax_locations.austin",
]);

type OpportunityRow = Readonly<{
  id: string | number;
  organization_id: string | number;
  business_name: string;
  stage: string;
  version: number;
}>;

type EvidenceRow = Readonly<{
  organization_id: string | number;
  opportunity_id: string | number;
  signal_id: string | number;
  source_key: string;
  source_provider: string;
  source_record_id: string;
  source_url: string;
  observed_at: string;
  raw_hash: string;
  license_decision: string;
  license_url: string | null;
}>;

export function verifyG1CloudProjection(
  input: Readonly<{
    organizationId: string;
    enabledSourceKeys: readonly string[];
    sourceHealth: readonly SourceHealthRow[];
    opportunities: readonly OpportunityRow[];
    evidence: readonly EvidenceRow[];
  }>,
) {
  const enabledSourceKeys = new Set(input.enabledSourceKeys);
  const healthySourceKeys = new Set(
    input.sourceHealth
      .filter(({ status }) => status === "HEALTHY")
      .map(({ source_key }) => source_key),
  );
  if (
    enabledSourceKeys.size !== 4 ||
    requiredSourceKeys.size !== enabledSourceKeys.size ||
    [...requiredSourceKeys].some(
      (sourceKey) => !enabledSourceKeys.has(sourceKey),
    ) ||
    healthySourceKeys.size !== enabledSourceKeys.size ||
    [...enabledSourceKeys].some(
      (sourceKey) => !healthySourceKeys.has(sourceKey),
    )
  ) {
    throw new Error("G1_REAL_SOURCE_HEALTH_SET_MISMATCH");
  }

  if (input.opportunities.length < 500) {
    throw new Error("G1_REAL_OPPORTUNITY_COUNT_BELOW_GATE");
  }
  if (
    input.opportunities.some(
      ({ organization_id }) => String(organization_id) !== input.organizationId,
    )
  ) {
    throw new Error("G1_REAL_OPPORTUNITY_TENANT_MISMATCH");
  }

  const opportunityIds = new Set(
    input.opportunities.map(({ id }) => String(id)),
  );
  if (input.evidence.length < 500) {
    throw new Error("G1_REAL_EVIDENCE_COUNT_BELOW_GATE");
  }
  if (
    input.evidence.some(
      (row) =>
        String(row.organization_id) !== input.organizationId ||
        !opportunityIds.has(String(row.opportunity_id)),
    )
  ) {
    throw new Error("G1_REAL_EVIDENCE_TENANT_OR_LINK_MISMATCH");
  }
  if (
    input.evidence.some(
      (row) =>
        !String(row.signal_id).trim() ||
        !enabledSourceKeys.has(row.source_key) ||
        !row.source_provider.trim() ||
        !row.source_record_id.trim() ||
        !isHttpsUrl(row.source_url) ||
        !/^sha256:[a-f0-9]{64}$/.test(row.raw_hash) ||
        !Number.isFinite(Date.parse(row.observed_at)) ||
        !["PUBLIC_DOMAIN", "APPROVED"].includes(row.license_decision) ||
        (row.license_url !== null && !isHttpsUrl(row.license_url)),
    )
  ) {
    throw new Error("G1_REAL_EVIDENCE_PROVENANCE_INVALID");
  }

  return Object.freeze({
    opportunityCount: input.opportunities.length,
    evidenceCount: input.evidence.length,
    isolationCandidates: Object.freeze(
      input.opportunities
        .filter(({ stage }) => stage === "NEW" || stage === "REVIEW")
        .slice(0, 5)
        .map(({ id, business_name, stage, version }) =>
          Object.freeze({
            id: String(id),
            businessName: business_name,
            stage,
            version,
          }),
        ),
    ),
  });
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}
