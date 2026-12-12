import type { OpportunityContactCandidate } from "./contact-read-model";

export type OpportunityScoreBucket =
  | "HOT"
  | "REVIEW"
  | "NURTURE"
  | "ARCHIVE"
  | "UNSCORED";

export type OpportunityScoreBreakdown = Readonly<{
  intent: number;
  timing: number;
  fit: number;
  reachability: number;
  corroboration: number;
  penalty: number;
}>;

export type ActiveMembershipRow = Readonly<{
  organization_id: number | string;
  organization_name: string;
  organization_slug: string;
  user_id: string;
  role: string;
  status: "active";
}>;

export type OpportunityApiRow = Readonly<{
  id: number | string;
  organization_id: number | string;
  business_name: string;
  stage: string;
  assignee_user_id: string | null;
  next_action: string | null;
  next_action_due_at: string | null;
  merged_into_opportunity_id: number | string | null;
  version: number;
  created_at: string;
  updated_at: string;
  total_score: number | null;
  score_bucket: Exclude<OpportunityScoreBucket, "UNSCORED"> | null;
  score_policy_version: string | null;
  score_calculated_at: string | null;
  score_breakdown: OpportunityScoreBreakdown | null;
  primary_signal_type: string | null;
  address_line_1: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  evidence_count: number;
  source_count: number;
}>;

export type OpportunityEvidenceApiRow = Readonly<{
  organization_id: number | string;
  opportunity_id: number | string;
  signal_id: number | string;
  signal_type: string;
  business_name: string | null;
  source_key: string;
  source_provider: string;
  source_record_id: string;
  source_url: string;
  observed_at: string;
  effective_at: string | null;
  raw_hash: string;
  license_decision: "PUBLIC_DOMAIN" | "APPROVED";
  license_url: string | null;
  address_line_1: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  evidence: Readonly<Record<string, unknown>>;
  linked_at: string;
}>;

export type SourceHealthApiRow = Readonly<{
  id: number | string;
  organization_id: number | string;
  source_definition_id: number | string;
  source_key: string;
  provider: string;
  source_status: "enabled" | "disabled" | "quarantined";
  license_decision: "PUBLIC_DOMAIN" | "APPROVED" | "DISABLED";
  status: "NEVER_RUN" | "HEALTHY" | "DEGRADED" | "QUARANTINED";
  last_attempt_at: string | null;
  last_success_at: string | null;
  last_trace_id: string | null;
  consecutive_failures: number;
  last_error_code: string | null;
  updated_at: string;
}>;

export type OpportunityRecord = Readonly<{
  contacts?: readonly OpportunityContactCandidate[];
  /** Display-only manual leads, never input to scoring, project prefill or outreach. */
  phoneReferences?: readonly OpportunityContactCandidate[];
  contactEvidence?: readonly OpportunityContactCandidate["provenance"][];
  id: string;
  organizationId: string;
  businessName: string;
  address: string;
  signal: string;
  signalDate: string;
  distance: number | null;
  score: number | null;
  bucket: OpportunityScoreBucket;
  scorePolicyVersion: string | null;
  scoreBreakdown: OpportunityScoreBreakdown | null;
  sourceCount: number;
  assigneeUserId: string | null;
  nextAction: string | null;
  nextActionDueAt: string | null;
  stage: string;
  version: number;
  latitude: number | null;
  longitude: number | null;
  evidence: readonly Readonly<{
    signalId: string;
    source: string;
    sourceKey: string;
    recordId: string;
    observedAt: string;
    publishedAt?: string | null;
    applicationDecision?: string;
    recordStatus?: string;
    permitNumber?: string | null;
    url: string;
    apiUrl?: string;
    rawHash: string;
    license: "PUBLIC_DOMAIN" | "APPROVED";
    licenseUrl: string | null;
  }>[];
}>;

export type OpportunityWorkspaceReadModel = Readonly<{
  organization: Readonly<{
    id: string;
    name: string;
    slug: string;
    actorUserId: string;
    role: string;
  }>;
  opportunities: readonly OpportunityRecord[];
  sourceHealth: readonly SourceHealthApiRow[];
}>;

export function assembleOpportunityWorkspace(
  input: Readonly<{
    organization: ActiveMembershipRow;
    opportunities: readonly OpportunityApiRow[];
    evidence: readonly OpportunityEvidenceApiRow[];
    sourceHealth: readonly SourceHealthApiRow[];
  }>,
): OpportunityWorkspaceReadModel {
  const evidenceByOpportunity = new Map<string, OpportunityEvidenceApiRow[]>();
  for (const item of input.evidence) {
    const id = String(item.opportunity_id);
    const group = evidenceByOpportunity.get(id) ?? [];
    group.push(item);
    evidenceByOpportunity.set(id, group);
  }

  return Object.freeze({
    organization: Object.freeze({
      id: String(input.organization.organization_id),
      name: input.organization.organization_name,
      slug: input.organization.organization_slug,
      actorUserId: input.organization.user_id,
      role: input.organization.role,
    }),
    opportunities: input.opportunities.map((row) => {
      const evidenceRows = evidenceByOpportunity.get(String(row.id)) ?? [];
      return Object.freeze({
        id: String(row.id),
        organizationId: String(row.organization_id),
        businessName: row.business_name,
        address: compactAddress(row),
        signal: humanizeSignal(row.primary_signal_type),
        signalDate:
          evidenceRows
            .map((item) => {
              const facts = extractOpportunityEvidenceFacts({
                sourceKey: item.source_key,
                evidence: isRecord(item.evidence) ? item.evidence : {},
                effectiveAt: item.effective_at,
              });
              const date = facts.publishedAt
                ? new Date(facts.publishedAt)
                : null;
              return date && Number.isFinite(date.getTime())
                ? date.toISOString()
                : "";
            })
            .filter(Boolean)
            .sort()
            .at(-1) ?? "",
        distance: null,
        score: row.total_score,
        bucket: row.score_bucket ?? "UNSCORED",
        scorePolicyVersion: row.score_policy_version,
        scoreBreakdown: row.score_breakdown,
        sourceCount: new Set(evidenceRows.map((item) => item.source_key)).size,
        assigneeUserId: row.assignee_user_id,
        nextAction: row.next_action,
        nextActionDueAt: row.next_action_due_at,
        stage: row.stage,
        version: row.version,
        latitude: numberOrNull(row.latitude),
        longitude: numberOrNull(row.longitude),
        evidence: evidenceRows.map((item) => {
          const facts = extractOpportunityEvidenceFacts({
            sourceKey: item.source_key,
            evidence: isRecord(item.evidence) ? item.evidence : {},
            effectiveAt:
              typeof item.effective_at === "string" ||
              item.effective_at === null
                ? item.effective_at
                : null,
          });
          return Object.freeze({
            signalId: String(item.signal_id),
            source: item.source_provider,
            sourceKey: item.source_key,
            recordId: item.source_record_id,
            observedAt: item.observed_at,
            ...facts,
            url: evidenceDataPageUrl(
              item.source_key,
              item.source_record_id,
              item.source_url,
            ),
            apiUrl: item.source_url,
            rawHash: item.raw_hash,
            license: item.license_decision,
            licenseUrl: item.license_url,
          });
        }),
      });
    }),
    sourceHealth: Object.freeze([...input.sourceHealth]),
  });
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function evidenceDataPageUrl(
  sourceKey: string,
  recordId: string,
  storedUrl: string,
): string {
  const dataPages: Readonly<Record<string, string>> = {
    "austin.sign_banner_permits":
      "https://data.austintexas.gov/City-Infrastructure/Issued-Sign-Banner-Permits/8wgz-z8nv/data_preview",
    "austin.construction_permits.commercial":
      "https://data.austintexas.gov/Building-and-Development/Issued-Construction-Permits/3syk-w9eu/data_preview",
    "austin.certificates_of_occupancy":
      "https://data.austintexas.gov/Building-and-Development/Certificates-Of-Occupancy/f9mz-m6dy/data_preview",
    "texas.sales_tax_locations.austin":
      "https://data.texas.gov/dataset/All-Permitted-Sales-Tax-Locations-and-Local-Sales-/3kx8-uryv/data_preview",
  };
  const dataPage = dataPages[sourceKey];
  if (!dataPage) return storedUrl;

  const url = new URL(dataPage);
  url.searchParams.set("q", recordId);
  return url.toString();
}

function compactAddress(row: OpportunityApiRow): string {
  return [
    row.address_line_1,
    row.city,
    [row.state, row.postal_code].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(", ");
}

function humanizeSignal(signal: string | null): string {
  if (!signal) return "Signal pending";
  return signal
    .toLocaleLowerCase("en-US")
    .split("_")
    .map((part, index) =>
      index === 0 ? `${part.charAt(0).toUpperCase()}${part.slice(1)}` : part,
    )
    .join(" ");
}

function numberOrNull(value: number | string | null): number | null {
  if (value === null) return null;
  const parsed = typeof value === "number" ? value : Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}
import { extractOpportunityEvidenceFacts } from "./opportunity-facts";
