import { buildQualifiedOpportunityRecords } from "../sources/public-opportunity-service";
import {
  mapSignageSourceRecord,
  qualifySignageLead,
} from "@signflow/vertical-signage";
import type { SourceRecord } from "@signflow/source-connectors";
import {
  OpportunityAccessDeniedError,
  OpportunityProjectionIntegrityError,
  type OpportunityQueryPort,
  type OpportunityWorkspaceCursor,
} from "./query-service";
import type {
  OpportunityApiRow,
  OpportunityEvidenceApiRow,
  OpportunityRecord,
  SourceHealthApiRow,
} from "./read-model";

export async function loadDiscoveryWorkspace(
  port: OpportunityQueryPort,
  actorUserId: string,
  now: () => Date = () => new Date(),
) {
  const membership = await port.findActiveMembership(actorUserId);
  if (
    !membership ||
    membership.user_id !== actorUserId ||
    membership.status !== "active"
  )
    throw new OpportunityAccessDeniedError();
  if (!port.loadWorkspace || !port.loadDiscoveryEvidence)
    throw new Error("DISCOVERY_QUERY_UNAVAILABLE");
  const asOf = now().toISOString(),
    since = Date.parse(asOf) - 30 * 86400000;
  const rows: OpportunityApiRow[] = [];
  let cursor: OpportunityWorkspaceCursor | null = null;
  const seen = new Set<string>();
  let organization:
    | Awaited<
        ReturnType<NonNullable<OpportunityQueryPort["loadWorkspace"]>>
      >["organization"]
    | undefined;
  let sourceHealth: readonly SourceHealthApiRow[] = [];
  for (let page = 0; page < 20; page++) {
    const result = await port.loadWorkspace(actorUserId, 500, cursor);
    if (
      result.organization.user_id !== actorUserId ||
      result.organization.status !== "active"
    )
      throw new OpportunityAccessDeniedError();
    if (
      String(membership.organization_id) !==
      String(result.organization.organization_id)
    )
      throw new OpportunityProjectionIntegrityError(
        "membership",
        String(membership.organization_id),
      );
    if (
      organization &&
      String(organization.organization_id) !==
        String(result.organization.organization_id)
    )
      throw new OpportunityProjectionIntegrityError(
        "membership",
        String(organization.organization_id),
      );
    organization = result.organization;
    sourceHealth = result.sourceHealth;
    const org = String(organization.organization_id);
    if (
      result.opportunities.some((row) => String(row.organization_id) !== org) ||
      sourceHealth.some((row) => String(row.organization_id) !== org)
    )
      throw new OpportunityProjectionIntegrityError("discovery", org);
    for (const row of result.opportunities) {
      if (seen.has(String(row.id)))
        throw new Error("DISCOVERY_PAGE_DID_NOT_ADVANCE");
      seen.add(String(row.id));
      rows.push(row);
    }
    if (!result.nextCursor) {
      cursor = null;
      break;
    }
    cursor = result.nextCursor;
  }
  if (!organization || cursor)
    throw new Error("DISCOVERY_CATALOG_LIMIT_EXCEEDED");
  const org = String(organization.organization_id);
  // Evidence was previously fetched in 50-ID sequential batches: ~48 round
  // trips for a typical workspace. Fetch wider batches concurrently, then
  // restore the deterministic observed_at order before projection.
  const evidenceBatches: Promise<readonly OpportunityEvidenceApiRow[]>[] = [];
  for (let i = 0; i < rows.length; i += 500) {
    const batch = rows.slice(i, i + 500),
      ids = batch.map((row) => String(row.id));
    evidenceBatches.push(
      port.loadDiscoveryEvidence(org, ids).then((records) => {
        const idSet = new Set(ids);
        if (
          records.some(
            (item) =>
              String(item.organization_id) !== org ||
              !idSet.has(String(item.opportunity_id)),
          )
        )
          throw new OpportunityProjectionIntegrityError("discovery_evidence", org);
        for (const row of batch) {
          const linkedCount = records.filter(
            (item) => String(item.opportunity_id) === String(row.id),
          ).length;
          if (linkedCount !== row.evidence_count)
            throw new Error("DISCOVERY_EVIDENCE_INCOMPLETE");
        }
        return records;
      }),
    );
  }
  const evidence: OpportunityEvidenceApiRow[] = (
    await Promise.all(evidenceBatches)
  )
    .flat()
    .sort(
      (left, right) => Date.parse(left.observed_at) - Date.parse(right.observed_at),
    );
  const currentVersions = new Map<string, OpportunityEvidenceApiRow>();
  const evidenceByOpportunity = new Map<string, OpportunityEvidenceApiRow[]>();
  for (const item of evidence) {
    const key = `${item.source_key}:${item.source_record_id}`;
    const previous = currentVersions.get(key);
    if (
      !previous ||
      Date.parse(item.observed_at) > Date.parse(previous.observed_at)
    )
      currentVersions.set(key, item);

    const opportunityId = String(item.opportunity_id);
    const linked = evidenceByOpportunity.get(opportunityId) ?? [];
    linked.push(item);
    evidenceByOpportunity.set(opportunityId, linked);
  }
  const items: OpportunityRecord[] = [];
  const fingerprints = new Set<string>();
  for (const parent of rows) {
    if (
      !["NEW", "REVIEW", "CONFIRMED"].includes(parent.stage) ||
      parent.merged_into_opportunity_id !== null
    )
      continue;
    // O(1) opportunity lookup replaces a full evidence scan per parent.
    const linked = evidenceByOpportunity.get(String(parent.id)) ?? [];
    const linkedByKey = new Map<string, OpportunityEvidenceApiRow>();
    for (const item of linked) {
      const key = `${item.source_key}:${item.source_record_id}:${item.raw_hash}`;
      if (!linkedByKey.has(key)) linkedByKey.set(key, item);
    }
    const latest = new Map<string, OpportunityEvidenceApiRow>();
    for (const item of linked) {
      const key = `${item.source_key}:${item.source_record_id}`;
      const prior = latest.get(key);
      if (
        !prior ||
        Date.parse(item.observed_at) > Date.parse(prior.observed_at)
      )
        latest.set(key, item);
    }
    const records: SourceRecord[] = [];
    for (const item of latest.values()) {
      const current = currentVersions.get(
        `${item.source_key}:${item.source_record_id}`,
      );
      if (current && current.raw_hash !== item.raw_hash) continue;
      const raw: SourceRecord = {
        sourceKey: item.source_key,
        sourceRecordId: item.source_record_id,
        sourceUrl: item.source_url,
        observedAt: item.observed_at,
        rawHash: item.raw_hash,
        licenseDecision: item.license_decision,
        rawEnvelope: {},
        responseHeaders: {},
        data: item.evidence ?? {},
      };
      try {
        const signal = mapSignageSourceRecord(raw);
        const date = Date.parse(signal.effectiveAt ?? "");
        if (date >= since && date <= Date.parse(asOf)) records.push(raw);
      } catch {
        continue;
      }
    }
    if (
      !records.some((record) => qualifySignageLead(record).role === "PRIMARY")
    )
      continue;
    // Keep durable aggregate IDs intact: never merge distinct tenant aggregates
    // into a synthetic public ID which Project conversion could not resolve.
    const candidates = buildQualifiedOpportunityRecords(records, asOf).items;
    const candidate = [...candidates].sort(
      (a, b) => (b.score ?? 0) - (a.score ?? 0),
    )[0];
    if (!candidate) continue;
    const key = candidate.evidence
      .map((item) => `${item.sourceKey}:${item.recordId}:${item.rawHash}`)
      .sort()
      .join("|");
    if (fingerprints.has(key)) continue;
    fingerprints.add(key);
    items.push({
      ...candidate,
      id: String(parent.id),
      organizationId: org,
      stage: parent.stage,
      version: parent.version,
      assigneeUserId: parent.assignee_user_id,
      nextAction: parent.next_action,
      nextActionDueAt: parent.next_action_due_at,
      evidence: candidate.evidence.map((item) => ({
        ...item,
        signalId: String(
          linkedByKey.get(
            `${item.sourceKey}:${item.recordId}:${item.rawHash}`,
          )?.signal_id ?? "",
        ),
      })),
    });
  }
  items.sort(
    (a, b) =>
      (b.score ?? -1) - (a.score ?? -1) ||
      b.signalDate.localeCompare(a.signalDate) ||
      a.id.localeCompare(b.id),
  );
  const stale =
    sourceHealth.length === 0 ||
    sourceHealth.some(
      (health) =>
        health.source_status === "enabled" &&
        (!health.last_success_at ||
          Date.parse(asOf) - Date.parse(health.last_success_at) > 86400000 ||
          health.status !== "HEALTHY"),
    );
  return {
    state: stale
      ? ("SOURCE_DEGRADED" as const)
      : items.length
        ? ("READY" as const)
        : ("EMPTY" as const),
    workspace: {
      organization: {
        id: org,
        name: organization.organization_name,
        slug: organization.organization_slug,
        actorUserId,
        role: organization.role,
      },
      opportunities: items,
      sourceHealth,
    },
    snapshotAt: asOf,
    nextCursor: null,
    scope: "discovery" as const,
  };
}
