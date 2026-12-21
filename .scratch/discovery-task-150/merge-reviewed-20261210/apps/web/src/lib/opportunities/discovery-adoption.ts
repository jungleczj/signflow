import type { OpportunityRecord } from "./read-model";

type FetchAdoption = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export type DiscoveryAdoptionResult = Readonly<{
  opportunityId: string;
  businessName: string;
  version: number;
  stage: OpportunityRecord["stage"];
  replayed: boolean;
  projectIntentKey: string;
}>;

export class DiscoveryAdoptionError extends Error {
  constructor(
    readonly code: string,
    readonly traceId: string | null,
    readonly status: number,
  ) {
    super(code);
  }
}

function leadKeyFor(record: OpportunityRecord): string | null {
  if (!("discovery" in record)) return null;
  const discovery = (record as { discovery?: unknown }).discovery;
  if (typeof discovery !== "object" || discovery === null) return null;
  const key = (discovery as { leadKey?: unknown }).leadKey;
  return typeof key === "string" && key.trim() ? key.trim() : null;
}

export async function adoptDiscoveryLead(
  record: OpportunityRecord,
  fetcher: FetchAdoption = fetch,
): Promise<DiscoveryAdoptionResult> {
  const leadKey = leadKeyFor(record);
  if (!leadKey) {
    throw new DiscoveryAdoptionError("DISCOVERY_LEAD_KEY_REQUIRED", null, 400);
  }
  const response = await fetcher("/api/opportunities/adopt", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ leadKey, expectedVersion: record.version }),
  });
  const body = (await response.json()) as {
    result?: {
      opportunityId?: unknown;
      businessName?: unknown;
      version?: unknown;
      stage?: unknown;
      replayed?: unknown;
      projectIntentKey?: unknown;
    };
    traceId?: unknown;
    code?: unknown;
  };
  const traceId =
    response.headers.get("x-trace-id") ??
    (typeof body.traceId === "string" ? body.traceId : null);
  const result = body.result;
  if (
    !response.ok ||
    !result ||
    typeof result.opportunityId !== "string" ||
    typeof result.businessName !== "string" ||
    !/^[1-9]\d*$/.test(result.opportunityId) ||
    ![
      "NEW",
      "REVIEW",
      "CONFIRMED",
      "REJECTED",
      "MERGED",
      "SUPPRESSED",
    ].includes(String(result.stage)) ||
    !Number.isSafeInteger(result.version) ||
    Number(result.version) < 1 ||
    typeof result.replayed !== "boolean" ||
    typeof result.projectIntentKey !== "string" ||
    !result.projectIntentKey.startsWith("project-opportunity:v3:")
  ) {
    throw new DiscoveryAdoptionError(
      typeof body.code === "string" ? body.code : "DISCOVERY_ADOPTION_FAILED",
      traceId,
      response.status,
    );
  }
  return {
    opportunityId: result.opportunityId,
    businessName: result.businessName,
    version: Number(result.version),
    stage: result.stage as OpportunityRecord["stage"],
    replayed: result.replayed,
    projectIntentKey: result.projectIntentKey,
  };
}
