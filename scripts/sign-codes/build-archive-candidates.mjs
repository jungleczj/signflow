import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

function digest(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function nextMonthlyReview(reviewedAt) {
  const date = new Date(`${reviewedAt}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) throw new Error("Invalid reviewedAt date");
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 10);
}

export function buildArchiveCandidates(
  references,
  municipalConditions,
  reviewedAt,
) {
  const stateRows = Object.values(references).map((reference) => {
    const payload = {
      stateCode: reference.stateCode,
      stateName: reference.stateName,
      jurisdictionText: reference.stateName,
      status: reference.reviewRequired
        ? "STATE_REVIEW_REQUIRED"
        : "STATE_REFERENCE",
      reviewedAt,
      sources: reference.sources,
      guidance: reference.guidance,
      maxArea: "Local review required",
      permit: "Local review required",
      height: "Local review required",
      summary: {
        applicability: "State reference · Local limits not established",
        maxArea: {
          value: "Local review required",
          condition: "Municipal rule not matched",
        },
        permit: {
          value: "Local review required",
          condition: "Municipal rule not matched",
        },
        height: {
          value: "Local review required",
          condition: "Municipal rule not matched",
        },
      },
      scope: "STATE_REFERENCE_ONLY",
      limitations: [
        "State outdoor-advertising guidance does not replace municipal sign, zoning, building or electrical approval.",
        "Area, height and permit conditions require the actual sign address, zoning, sign type, road and other applicable conditions.",
        "These are dated official-source references. Refreshing the sign location does not mean the source rules were re-verified live.",
      ],
    };
    return {
      jurisdictionKey: `US:${reference.stateCode}:STATE`,
      payload,
      payloadSha256: digest(payload),
      sourceSha256: null,
      reviewedAt,
      nextReviewAt: nextMonthlyReview(reviewedAt),
      reviewStatus: "CANDIDATE_REQUIRES_APPROVAL",
    };
  });
  const municipalRows = [
    ["COMMERCIAL_WALL", municipalConditions("Channel Letters")],
    ["GENERAL", municipalConditions(null)],
  ].map(([suffix, conditions]) => {
    const payload = {
      stateCode: "CA",
      stateName: "California",
      jurisdictionText: "Fontana, CA",
      ...conditions,
    };
    return {
      jurisdictionKey: `US:CA:FONTANA:${suffix}`,
      payload,
      payloadSha256: digest(payload),
      sourceSha256: null,
      reviewedAt,
      nextReviewAt: nextMonthlyReview(reviewedAt),
      reviewStatus: "CANDIDATE_REQUIRES_APPROVAL",
    };
  });
  return [...stateRows, ...municipalRows].sort((a, b) =>
    a.jurisdictionKey.localeCompare(b.jurisdictionKey),
  );
}

/** Only known, already researched jurisdictions can be selected on a runtime miss. */
export function buildArchiveCandidateForKey(
  references,
  fontanaConditions,
  reviewedAt,
  key,
) {
  return (
    buildArchiveCandidates(references, fontanaConditions, reviewedAt).find(
      (candidate) => candidate.jurisdictionKey === key,
    ) ?? null
  );
}

async function main() {
  const outIndex = process.argv.indexOf("--out");
  const out = outIndex < 0 ? null : process.argv[outIndex + 1];
  if (!out) throw new Error("Usage: build-archive-candidates.mjs --out FILE");
  const [catalog, municipal] = await Promise.all([
    import("../../apps/web/src/lib/sign-codes/catalog.ts"),
    import("../../apps/web/src/lib/sign-codes/municipal-reference-catalog.ts"),
  ]);
  const municipalConditions = (signType) => {
    const result = municipal.municipalReferenceForJurisdictionKey(
      signType
        ? "US:CA:FONTANA:COMMERCIAL_WALL"
        : "US:CA:FONTANA:GENERAL",
    );
    if (!result) return null;
    return {
      status: result.status,
      scope: result.scope,
      reviewedAt: result.reviewedAt,
      sources: result.sources,
      maxArea: result.maxArea,
      permit: result.permit,
      height: result.height,
      summary: result.summary,
      guidance: result.guidance,
      limitations: result.limitations,
    };
  };
  const candidates = buildArchiveCandidates(
    catalog.STATE_SIGN_CODE_REFERENCES,
    municipalConditions,
    catalog.SIGN_CODE_REFERENCE_REVIEWED_AT,
  );
  await writeFile(out, JSON.stringify({ candidates }, null, 2) + "\n");
  process.stdout.write(
    `${JSON.stringify({ candidateCount: candidates.length, out })}\n`,
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
