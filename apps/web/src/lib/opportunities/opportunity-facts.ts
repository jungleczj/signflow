export type OpportunityEvidenceFacts = Readonly<{
  publishedAt: string | null;
  applicationDecision: string;
  recordStatus: string;
  permitNumber: string | null;
}>;

export function extractOpportunityEvidenceFacts(input: Readonly<{
  sourceKey: string;
  evidence: Readonly<Record<string, unknown>>;
  effectiveAt?: string | null;
}>): OpportunityEvidenceFacts {
  const status = readFirstString(input.evidence, [
    "status",
    "permitStatus",
    "applicationStatus",
  ]);
  const publishedAt =
    input.effectiveAt ??
    readFirstString(input.evidence, [
      "inDate",
      "issueDate",
      "firstSaleDate",
      "publishedAt",
    ]) ??
    null;
  const permitNumber =
    readFirstString(input.evidence, [
      "permitNumber",
      "applicationNumber",
      "licenseNumber",
    ]) ?? null;

  return Object.freeze({
    publishedAt,
    applicationDecision: applicationDecision(
      input.sourceKey,
      status,
      input.evidence,
    ),
    recordStatus: status ?? issuedFallback(input.sourceKey, input.evidence),
    permitNumber,
  });
}

function applicationDecision(
  sourceKey: string,
  status: string | undefined,
  evidence: Readonly<Record<string, unknown>>,
): string {
  if (status) {
    if (/\b(?:pending|submitted|received|review)\b/i.test(status)) {
      return "Pending review";
    }
    if (/\b(?:approved|issued|final|complete|installed)\b/i.test(status)) {
      return "Approved / issued";
    }
    if (/\b(?:denied|rejected|cancelled|canceled|expired|withdrawn|void)\b/i.test(status)) {
      return "Not approved / closed";
    }
  }
  if (
    (sourceKey === "austin.construction_permits.commercial" ||
      sourceKey === "austin.certificates_of_occupancy") &&
    readFirstString(evidence, ["issueDate"])
  ) {
    return "Issued";
  }
  if (sourceKey === "texas.sales_tax_locations.austin") {
    return "Not applicable";
  }
  return "Source data did not provide";
}

function issuedFallback(
  sourceKey: string,
  evidence: Readonly<Record<string, unknown>>,
): string {
  if (
    (sourceKey === "austin.construction_permits.commercial" ||
      sourceKey === "austin.certificates_of_occupancy") &&
    readFirstString(evidence, ["issueDate"])
  ) {
    return "Issued";
  }
  return "Source data did not provide";
}

function readFirstString(
  record: Readonly<Record<string, unknown>>,
  keys: readonly string[],
): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return undefined;
}
