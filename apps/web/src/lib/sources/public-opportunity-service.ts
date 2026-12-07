import {
  calculateOpportunityScore,
  phase1ScorePolicy,
  sha256,
} from "@signflow/opportunity-core";
import {
  type FetchPageInput,
  type SourcePage,
  type SourceRecord,
} from "@signflow/source-connectors";
import {
  mapSignageSourceRecord,
  qualifySignageLead,
  type SignageLeadQualification,
} from "@signflow/vertical-signage";

import {
  evidenceDataPageUrl,
  type OpportunityRecord,
} from "../opportunities/read-model";
import { extractOpportunityEvidenceFacts } from "../opportunities/opportunity-facts";

export const publicOpportunitySourceKeys = Object.freeze([
  "austin.sign_banner_permits",
  "austin.construction_permits.commercial",
  "austin.certificates_of_occupancy",
  "texas.sales_tax_locations.austin",
] as const);

const DEFAULT_DISCOVERY_LOOKBACK_DAYS = 30;

type PublicOpportunitySourceKey = (typeof publicOpportunitySourceKeys)[number];

type PublicCursorPayload = Readonly<{
  version: 2;
  since: string;
  pending: Readonly<Partial<Record<PublicOpportunitySourceKey, string | null>>>;
  degraded: readonly PublicOpportunitySourceKey[];
}>;

export type PublicOpportunityBatch = Readonly<{
  items: readonly OpportunityRecord[];
  sourceCount: number;
  completedSources: number;
  degradedSources: readonly PublicOpportunitySourceKey[];
  quarantined: number;
  rawRecords: number;
  qualifiedRecords: number;
  filteredRecords: number;
  nextCursor: string | null;
  traceId: string;
}>;

export type PublicOpportunityDependencies = Readonly<{
  now: () => Date;
  fetchPage: (
    sourceKey: PublicOpportunitySourceKey,
    input: FetchPageInput,
  ) => Promise<SourcePage>;
}>;

export async function loadPublicOpportunityBatch(
  command: Readonly<{
    cursor: string | null;
    limit: number;
    completeCandidates?: boolean;
    traceId: string;
    signal: AbortSignal;
  }>,
  dependencies: PublicOpportunityDependencies,
): Promise<PublicOpportunityBatch> {
  assertCommand(command);
  const cursor = command.cursor
    ? decodePublicCursor(command.cursor)
    : createInitialCursor(dependencies.now());
  const degraded = new Set(cursor.degraded);
  const pendingEntries = Object.entries(cursor.pending) as Array<
    [PublicOpportunitySourceKey, string | null]
  >;

  const pages = await Promise.all(
    pendingEntries.map(async ([sourceKey, sourceCursor]) => {
      try {
        const page = await dependencies.fetchPage(sourceKey, {
          ...(sourceCursor ? { cursor: sourceCursor } : {}),
          direction: "desc",
          since: cursor.since,
          limit: command.limit,
          signal: command.signal,
        });
        return Object.freeze({ sourceKey, page });
      } catch (error) {
        if (command.signal.aborted) throw command.signal.reason;
        return Object.freeze({ sourceKey, error });
      }
    }),
  );

  const records: SourceRecord[] = [];
  const nextPending: Partial<Record<PublicOpportunitySourceKey, string>> = {};
  let quarantined = 0;

  for (const result of pages) {
    if ("error" in result) {
      degraded.add(result.sourceKey);
      continue;
    }
    const rawCount =
      result.page.records.length + result.page.quarantined.length;
    quarantined += result.page.quarantined.length;
    records.push(...result.page.records);
    if (rawCount === command.limit) {
      if (result.page.nextCursor) {
        nextPending[result.sourceKey] = result.page.nextCursor;
      } else {
        degraded.add(result.sourceKey);
      }
    }
  }

  const degradedSources = publicOpportunitySourceKeys.filter((sourceKey) =>
    degraded.has(sourceKey),
  );
  const nextCursor = Object.keys(nextPending).length
    ? encodePublicCursor({
        version: 2,
        since: cursor.since,
        pending: nextPending,
        degraded: degradedSources,
      })
    : null;
  const asOf = dependencies.now().toISOString();
  const currentRecords = command.completeCandidates
    ? records.filter((record) => {
        try {
          const effective = Date.parse(
            mapSignageSourceRecord(record).effectiveAt ?? "",
          );
          return (
            effective >= Date.parse(cursor.since) &&
            effective <= Date.parse(asOf)
          );
        } catch {
          return false;
        }
      })
    : records;
  const qualified = buildQualifiedOpportunityRecords(currentRecords, asOf);
  quarantined += qualified.mappingFailures;

  return Object.freeze({
    items: Object.freeze(
      [...qualified.items]
        .sort(
          (left, right) =>
            (right.score ?? -1) - (left.score ?? -1) ||
            right.signalDate.localeCompare(left.signalDate),
        )
        .slice(0, command.completeCandidates ? undefined : command.limit),
    ),
    sourceCount: publicOpportunitySourceKeys.length,
    completedSources:
      publicOpportunitySourceKeys.length -
      Object.keys(nextPending).length -
      degradedSources.length,
    degradedSources: Object.freeze(degradedSources),
    quarantined,
    rawRecords: records.length,
    qualifiedRecords: qualified.qualifiedRecords,
    filteredRecords:
      qualified.filteredRecords + records.length - currentRecords.length,
    nextCursor,
    traceId: command.traceId,
  });
}

function createInitialCursor(now: Date): PublicCursorPayload {
  const since = new Date(now);
  since.setUTCDate(since.getUTCDate() - DEFAULT_DISCOVERY_LOOKBACK_DAYS);
  return Object.freeze({
    version: 2,
    since: since.toISOString(),
    pending: Object.freeze(
      Object.fromEntries(
        publicOpportunitySourceKeys.map((sourceKey) => [sourceKey, null]),
      ),
    ),
    degraded: Object.freeze([]),
  });
}

type MappedRecord = Readonly<{
  record: SourceRecord;
  signal: ReturnType<typeof mapSignageSourceRecord>;
  qualification: SignageLeadQualification;
  intentKey: string;
}>;

export function buildQualifiedOpportunityRecords(
  records: readonly SourceRecord[],
  asOf: string,
): Readonly<{
  items: readonly OpportunityRecord[];
  qualifiedRecords: number;
  filteredRecords: number;
  mappingFailures: number;
}> {
  const primaries = new Map<string, MappedRecord[]>();
  const corroborators = new Map<string, MappedRecord[]>();
  let filteredRecords = 0;
  let mappingFailures = 0;

  for (const record of records) {
    const qualification = qualifySignageLead(record);
    if (qualification.role === "EXCLUDED") {
      filteredRecords += 1;
      continue;
    }
    try {
      const signal = mapSignageSourceRecord(record);
      const siteKey = normalizedSiteKey(signal, record.data);
      if (!siteKey && qualification.role === "CORROBORATING") {
        filteredRecords += 1;
        continue;
      }
      const intentKey = intentGroupKey(record, siteKey);
      const target =
        qualification.role === "PRIMARY" ? primaries : corroborators;
      const group = target.get(intentKey) ?? [];
      group.push(Object.freeze({ record, signal, qualification, intentKey }));
      target.set(intentKey, group);
    } catch {
      mappingFailures += 1;
    }
  }

  const items: OpportunityRecord[] = [];
  let qualifiedRecords = 0;
  for (const [intentKey, primaryRecords] of primaries) {
    const group = [...primaryRecords, ...(corroborators.get(intentKey) ?? [])];
    qualifiedRecords += group.length;
    items.push(toOpportunityRecord(intentKey, group, asOf));
  }
  for (const [intentKey, corroboratingRecords] of corroborators) {
    if (!primaries.has(intentKey)) {
      filteredRecords += corroboratingRecords.length;
    }
  }

  return Object.freeze({
    items: Object.freeze(items),
    qualifiedRecords,
    filteredRecords,
    mappingFailures,
  });
}

function toOpportunityRecord(
  intentKey: string,
  group: readonly MappedRecord[],
  asOf: string,
): OpportunityRecord {
  const uniqueGroup = deduplicateMirroredEvidence(group);
  const primary = [...uniqueGroup]
    .filter((item) => item.qualification.role === "PRIMARY")
    .sort(
      (left, right) =>
        signalPriority(right.signal.signalType) -
        signalPriority(left.signal.signalType),
    )[0]!;
  const status = uniqueGroup
    .map(({ record }) => readString(record.data, "status"))
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase("en-US");
  const score = calculateOpportunityScore(
    {
      asOf,
      signals: uniqueGroup.map(({ record, signal }) => ({
        sourceKey: record.sourceKey,
        signalType: signal.signalType,
        ...(signal.effectiveAt ? { effectiveAt: signal.effectiveAt } : {}),
      })),
      industryFit: uniqueGroup.some(
        ({ qualification }) =>
          qualification.reason === "TARGET_CONSUMER_NAICS" ||
          qualification.reason === "SIGNAGE_RELEVANT_CONSTRUCTION",
      ),
      multiLocation: false,
      // The public feed has no organization service-area contract. Awarding
      // these points would fabricate a fact and flatten every score.
      inServiceRadius: false,
      hasWebsite: false,
      hasPhone: false,
      hasPublicBusinessEmail: false,
      applicantIsSignCompany: false,
      finalOrInstalled: /final|installed/.test(status),
      permanentlyClosed: false,
      duplicate: false,
    },
    phase1ScorePolicy,
  );
  const addressSource =
    uniqueGroup.find(({ signal }) =>
      [signal.latitude, signal.longitude].every(
        (value) => typeof value === "number",
      ),
    ) ?? primary;
  const signalDate = [...uniqueGroup]
    .map(({ record, signal }) => signal.effectiveAt ?? record.observedAt)
    .sort()
    .at(-1)!;
  const evidence = uniqueGroup.map(({ record, signal }) => {
    const sourceKey = record.sourceKey as PublicOpportunitySourceKey;
    return Object.freeze({
      signalId: `public:${record.sourceKey}:${record.sourceRecordId}:signal`,
      source: sourceProvider(sourceKey),
      sourceKey: record.sourceKey,
      recordId: record.sourceRecordId,
      observedAt: record.observedAt,
      ...extractOpportunityEvidenceFacts({
        sourceKey: record.sourceKey,
        evidence: record.data,
        effectiveAt: signal.effectiveAt,
      }),
      url: evidenceDataPageUrl(
        record.sourceKey,
        record.sourceRecordId,
        record.sourceUrl,
      ),
      apiUrl: record.sourceUrl,
      rawHash: record.rawHash,
      license: record.licenseDecision,
      licenseUrl: datasetPage(sourceKey),
    });
  });

  return Object.freeze({
    id: `public-site:${sha256(intentKey).slice("sha256:".length, 30)}`,
    organizationId: "public",
    businessName: bestBusinessName(uniqueGroup, primary),
    address: compactAddress(primary.signal),
    signal: signalLabel(primary.signal.signalType),
    signalDate,
    distance: null,
    score: score.total,
    bucket: score.bucket,
    scorePolicyVersion: score.policyVersion,
    scoreBreakdown: Object.freeze({
      intent: score.intent,
      timing: score.timing,
      fit: score.fit,
      reachability: score.reachability,
      corroboration: score.corroboration,
      penalty: score.penalties,
    }),
    sourceCount: new Set(uniqueGroup.map(({ record }) => record.sourceKey))
      .size,
    assigneeUserId: null,
    nextAction: null,
    nextActionDueAt: null,
    stage: "NEW",
    version: 1,
    latitude: addressSource.signal.latitude ?? null,
    longitude: addressSource.signal.longitude ?? null,
    evidence: Object.freeze(evidence),
  });
}

function deduplicateMirroredEvidence(
  group: readonly MappedRecord[],
): readonly MappedRecord[] {
  const unique = new Map<string, MappedRecord>();
  for (const item of group) {
    const key = `${item.record.sourceRecordId}:${item.record.rawHash}`;
    const existing = unique.get(key);
    if (!existing || item.qualification.role === "PRIMARY") {
      unique.set(key, item);
    }
  }
  return [...unique.values()];
}

function normalizedSiteKey(
  signal: ReturnType<typeof mapSignageSourceRecord>,
  data: Readonly<Record<string, unknown>>,
): string | null {
  if (!signal.addressLine1) return null;
  const normalizedAddress = normalizeSiteText(signal.addressLine1);
  const addressUnit = extractTrailingUnit(normalizedAddress);
  const explicitUnit = normalizeIdentifier(
    readFirstString(data, ["suite", "suiteNumber", "unit", "unitNumber"]),
  );
  const unit = explicitUnit ?? addressUnit?.unit ?? "NONE";
  const address = addressUnit?.address ?? normalizedAddress;
  return [
    address,
    signal.city ?? "",
    signal.state ?? "",
    signal.postalCode,
    `UNIT:${unit}`,
  ]
    .join("|")
    .toLocaleUpperCase("en-US");
}

function intentGroupKey(record: SourceRecord, siteKey: string | null): string {
  if (!siteKey) {
    return `NO_SITE|RECORD:${record.sourceKey}:${normalizeIdentifier(record.sourceRecordId)}`;
  }
  const site = siteKey;
  const projectRelation = readProjectRelation(record.data);
  if (projectRelation) return `${site}|PROJECT:${projectRelation}`;

  if (
    record.sourceKey === "austin.sign_banner_permits" ||
    record.sourceKey === "texas.sales_tax_locations.austin"
  ) {
    const businessIdentity = readStrongBusinessIdentity(record);
    if (businessIdentity) return `${site}|BUSINESS:${businessIdentity}`;
  }

  return `${site}|RECORD:${record.sourceKey}:${normalizeIdentifier(record.sourceRecordId)}`;
}

function readProjectRelation(
  data: Readonly<Record<string, unknown>>,
): string | null {
  const masterPermitNumber = normalizeIdentifier(
    readFirstString(data, ["masterPermitNumber", "masterpermitnum"]),
  );
  if (masterPermitNumber) return masterPermitNumber;
  return normalizeIdentifier(
    readFirstString(data, ["projectId", "project_id"]),
  );
}

function readStrongBusinessIdentity(record: SourceRecord): string | null {
  const explicitName = readFirstString(record.data, [
    "name",
    "businessName",
    "tenantName",
    "tradeName",
    "dbaName",
  ]);
  if (explicitName) return normalizeBusinessIdentity(explicitName);
  if (record.sourceKey !== "austin.sign_banner_permits") return null;
  const description = readString(record.data, "description");
  if (
    !description ||
    /\b(?:install|replace|repair|permit|sign|banner|channel\s+letters?)\b/i.test(
      description,
    )
  ) {
    return null;
  }
  return normalizeBusinessIdentity(description);
}

function normalizeBusinessIdentity(value: string | undefined): string | null {
  if (!value) return null;
  const normalized = value
    .toLocaleUpperCase("en-US")
    .replace(/&/g, " AND ")
    .replace(/\b(?:LLC|INC|CORP(?:ORATION)?|LTD)\b\.?/g, " ")
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return normalized.length >= 4 ? normalized : null;
}

function normalizeIdentifier(value: string | undefined): string | null {
  if (!value) return null;
  const normalized = value
    .toLocaleUpperCase("en-US")
    .replace(/[^A-Z0-9]+/g, "")
    .trim();
  return normalized || null;
}

function normalizeSiteText(value: string): string {
  return value
    .toLocaleUpperCase("en-US")
    .replace(/\b(STREET|ST)\b\.?/g, "ST")
    .replace(/\b(ROAD|RD)\b\.?/g, "RD")
    .replace(/\b(BOULEVARD|BLVD)\b\.?/g, "BLVD")
    .replace(/[^A-Z0-9#]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTrailingUnit(
  address: string,
): Readonly<{ address: string; unit: string }> | null {
  const match = /^(.*?)(?:\s+(?:SUITE|STE|UNIT|#)\s*([A-Z0-9-]+))$/.exec(
    address,
  );
  if (!match?.[1] || !match[2]) return null;
  return Object.freeze({
    address: match[1].trim(),
    unit: normalizeIdentifier(match[2])!,
  });
}

function bestBusinessName(
  group: readonly MappedRecord[],
  primary: MappedRecord,
): string {
  const named = group.find(
    ({ signal }) =>
      signal.businessName &&
      !/^(Sign opportunity|Commercial project|Occupancy opportunity) at /i.test(
        signal.businessName,
      ),
  )?.signal.businessName;
  if (named) return named;
  const description = group
    .map(({ record }) => readString(record.data, "description"))
    .find(
      (value) =>
        value &&
        value.length <= 80 &&
        !/\b(install|replace|repair|permit|remodel|renovat|construction|signage?)\b/i.test(
          value,
        ),
    );
  return description ?? primary.signal.businessName ?? "Business opportunity";
}

function signalPriority(signalType: string): number {
  return phase1ScorePolicy.intent[signalType] ?? 0;
}

function compactAddress(signal: ReturnType<typeof mapSignageSourceRecord>) {
  return [
    signal.addressLine1,
    signal.city,
    [signal.state, signal.postalCode].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(", ");
}

function signalLabel(signalType: string): string {
  const labels: Readonly<Record<string, string>> = {
    SIGN_PERMIT: "Sign permit",
    TENANT_IMPROVEMENT: "Tenant improvement",
    CERTIFICATE_OF_OCCUPANCY: "Certificate of occupancy",
    NEW_BUSINESS_REGISTRATION: "New business registration",
  };
  return labels[signalType] ?? "Public business signal";
}

function sourceProvider(sourceKey: PublicOpportunitySourceKey): string {
  return sourceKey === "texas.sales_tax_locations.austin"
    ? "Texas Comptroller"
    : "City of Austin";
}

function datasetPage(sourceKey: PublicOpportunitySourceKey): string {
  const pages: Readonly<Record<PublicOpportunitySourceKey, string>> = {
    "austin.sign_banner_permits": "https://data.austintexas.gov/d/8wgz-z8nv",
    "austin.construction_permits.commercial":
      "https://data.austintexas.gov/d/3syk-w9eu",
    "austin.certificates_of_occupancy":
      "https://data.austintexas.gov/d/f9mz-m6dy",
    "texas.sales_tax_locations.austin": "https://data.texas.gov/d/3kx8-uryv",
  };
  return pages[sourceKey];
}

function readString(record: Readonly<Record<string, unknown>>, key: string) {
  const value = record[key];
  return typeof value === "string" ? value : undefined;
}

function readFirstString(
  record: Readonly<Record<string, unknown>>,
  keys: readonly string[],
): string | undefined {
  for (const key of keys) {
    const value = readString(record, key);
    if (value?.trim()) return value.trim();
  }
  return undefined;
}

function encodePublicCursor(payload: PublicCursorPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function decodePublicCursor(value: string): PublicCursorPayload {
  try {
    if (!value || value.length > 8192) throw new Error();
    const parsed = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    ) as Partial<PublicCursorPayload>;
    if (
      parsed.version !== 2 ||
      typeof parsed.since !== "string" ||
      Number.isNaN(Date.parse(parsed.since)) ||
      !isRecord(parsed.pending) ||
      !Array.isArray(parsed.degraded)
    ) {
      throw new Error();
    }
    const pending: Partial<Record<PublicOpportunitySourceKey, string | null>> =
      {};
    for (const [sourceKey, cursor] of Object.entries(parsed.pending)) {
      if (
        !isSourceKey(sourceKey) ||
        (cursor !== null && (typeof cursor !== "string" || !cursor))
      ) {
        throw new Error();
      }
      pending[sourceKey] = cursor;
    }
    const degraded = parsed.degraded.filter(isSourceKey);
    if (
      degraded.length !== parsed.degraded.length ||
      new Set(degraded).size !== degraded.length ||
      degraded.some((sourceKey) => sourceKey in pending)
    ) {
      throw new Error();
    }
    return Object.freeze({
      version: 2,
      since: parsed.since,
      pending: Object.freeze(pending),
      degraded: Object.freeze(degraded),
    });
  } catch {
    throw new Error("PUBLIC_OPPORTUNITY_CURSOR_INVALID");
  }
}

function assertCommand(command: {
  limit: number;
  traceId: string;
  signal: AbortSignal;
}) {
  if (
    !Number.isSafeInteger(command.limit) ||
    command.limit < 1 ||
    command.limit > 500
  ) {
    throw new Error("PUBLIC_OPPORTUNITY_LIMIT_INVALID");
  }
  if (!command.traceId.trim()) {
    throw new Error("PUBLIC_OPPORTUNITY_TRACE_REQUIRED");
  }
  if (command.signal.aborted) throw command.signal.reason;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSourceKey(value: unknown): value is PublicOpportunitySourceKey {
  return (
    typeof value === "string" &&
    publicOpportunitySourceKeys.includes(value as PublicOpportunitySourceKey)
  );
}
