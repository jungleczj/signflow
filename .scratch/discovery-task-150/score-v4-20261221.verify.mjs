import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (error.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".")) {
        throw error;
      }
      return nextResolve(specifier + ".ts", context);
    }
  },
});

const { projectDiscoveryArchive } = await import(
  "../../apps/web/src/lib/opportunities/discovery-archive-model.ts"
);
const { calculateOpportunityScore, phase1ScorePolicy } = await import(
  "../../packages/opportunity-core/src/scoring.ts"
);

const input = JSON.parse(readFileSync(process.argv[2], "utf8"));
const asOf = process.argv[3];
assert.equal(input.rows.length, 6);

const summaries = input.rows.map(({ regionKey, snapshot }) => {
  assert.equal(regionKey, snapshot.regionKey);
  assert(snapshot.items.every(({ contacts }) => contacts.length === 0));
  const records = projectDiscoveryArchive(snapshot, {
    regionKey,
    organizationId: "public",
    asOf,
    windowDays: 30,
  });
  assert.equal(records.length, snapshot.items.length);
  const oldScores = [];
  const recalculated = [];
  for (const item of records) {
    if (item.score === null) continue;
    const parts = item.scoreBreakdown;
    assert.equal(item.scorePolicyVersion, "phase1-v4");
    assert.equal(parts.intent, 48);
    assert.equal(parts.fit, 10);
    assert.equal(parts.reachability, 0);
    assert.equal(parts.corroboration, 2);
    const { status, reportedStatus } = item.discovery.signCheck;
    const oldPenalty =
      (status === "MATCH_FOUND"
        ? 25
        : status === "NO_MATCH_IN_SCOPE"
          ? 0
          : 10) + 15;
    const staleFiling = status === "STALE" && reportedStatus === "MATCH_FOUND";
    assert.equal(parts.penalty, oldPenalty - 9 + (staleFiling ? 15 : 0));
    const oldScore =
      40 +
      parts.timing +
      parts.fit +
      parts.reachability +
      parts.corroboration -
      oldPenalty;
    assert.equal(item.score, oldScore + 17 - (staleFiling ? 15 : 0));
    oldScores.push(oldScore);
    recalculated.push(item.score);
  }
  const range = (values) =>
    values.length ? [Math.min(...values), Math.max(...values)] : null;
  return {
    regionKey,
    records: records.length,
    scored: recalculated.length,
    beforeRange: range(oldScores),
    afterRange: range(recalculated),
    atOrAbove80: recalculated.filter((score) => score >= 80).length,
  };
});

const sameApplication = {
  asOf,
  signals: [
    {
      sourceKey: "fixture:official-application",
      signalType: "TENANT_IMPROVEMENT",
      effectiveAt: new Date(Date.parse(asOf) - 4 * 86_400_000).toISOString(),
    },
  ],
  industryFit: true,
  multiLocation: false,
  inServiceRadius: false,
  hasWebsite: false,
  hasPhone: false,
  hasPublicBusinessEmail: false,
  applicantIsSignCompany: false,
  finalOrInstalled: false,
  permanentlyClosed: false,
  duplicate: false,
  signageNeed: "CONFIRMED",
  signApplicationStatus: "NO_MATCH_IN_SCOPE",
};
const score = (patch) =>
  calculateOpportunityScore({ ...sameApplication, ...patch }, phase1ScorePolicy)
    .total;
const examples = {
  signDemandAndChecked: score({}),
  signDemandUnknown: score({ signageNeed: "UNKNOWN" }),
  bothChecksMissing: score({
    signageNeed: "UNKNOWN",
    signApplicationStatus: "NOT_CHECKED",
  }),
  signApplicationFound: score({ signApplicationStatus: "MATCH_FOUND" }),
};
assert.deepEqual(examples, {
  signDemandAndChecked: 86,
  signDemandUnknown: 80,
  bothChecksMissing: 70,
  signApplicationFound: 61,
});
console.log(JSON.stringify({ asOf, examples, summaries }, null, 2));
