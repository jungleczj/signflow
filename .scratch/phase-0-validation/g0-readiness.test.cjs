const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { assessG0 } = require('./g0-readiness.cjs');

test('Baseline 1.2 reports GO after both accountable decisions and every P0 subcheck pass', () => {
  const evidence = JSON.parse(fs.readFileSync(path.join(__dirname, 'evidence/g0-evidence.json'), 'utf8'));
  const result = assessG0(evidence);
  assert.equal(result.decision, 'GO');
  assert.equal(result.totalChecks, 2);
  assert.deepEqual(result.blockers, []);
  assert.equal(result.details.OPPORTUNITY_BASELINE_READY.passed, true);
  assert.equal(result.details.DELIVERY_BASELINE_READY.passed, true);
  assert.ok(!result.details.OPPORTUNITY_BASELINE_READY.failed.includes('image_spike'));
});

test('GO requires every P0 subcheck within both composite gates', () => {
  const complete = {
    competitorEvidence: { videosObserved: 19, videosRequired: 19, opportunityUiEvidenceCoverage: 100 },
    sources: { healthy: 4, required: 4, samplesPerSource: 20, provenanceCompleteness: 100 },
    modelEval: { candidateTasks: 2, candidateSamplesPerTask: 100, entityPairCandidates: 300, humanLabelClaims: 0 },
    ui: { viewportPasses: 5, requiredViewports: 5, consoleErrors: 0, reducedMotion: true, keyboard: true },
    economics: { margins: [76.3, 70.9, 64.8], requiredMargins: [76.3, 70.9, 64.8], floor: 60 },
    scope: { cities: 1, signTypes: 1, unclassifiedP0: 0, productAccepted: true },
    portability: { coreToVerticalEdges: 0, fixturePassRate: 100, techAccepted: true, unresolvedP0: 0 },
    riskRouting: { allDeferredExperimentsAssigned: true, syntheticImagesCountedAsField: 0 },
  };
  assert.deepEqual(assessG0(complete), {
    decision: 'GO', blockers: [], passedChecks: 2, totalChecks: 2,
    details: {
      OPPORTUNITY_BASELINE_READY: { passed: true, failed: [] },
      DELIVERY_BASELINE_READY: { passed: true, failed: [] },
    },
  });
});

test('one failed P0 subcheck fails its entire composite gate', () => {
  const evidence = {
    competitorEvidence: { videosObserved: 19, videosRequired: 19, opportunityUiEvidenceCoverage: 100 },
    sources: { healthy: 4, required: 4, samplesPerSource: 20, provenanceCompleteness: 99 },
    modelEval: { candidateTasks: 2, candidateSamplesPerTask: 100, entityPairCandidates: 300, humanLabelClaims: 0 },
    ui: { viewportPasses: 5, requiredViewports: 5, consoleErrors: 0, reducedMotion: true, keyboard: true },
    economics: { margins: [76.3, 70.9, 64.8], requiredMargins: [76.3, 70.9, 64.8], floor: 60 },
    scope: { cities: 1, signTypes: 1, unclassifiedP0: 0, productAccepted: true },
    portability: { coreToVerticalEdges: 0, fixturePassRate: 100, techAccepted: true, unresolvedP0: 0 },
    riskRouting: { allDeferredExperimentsAssigned: true, syntheticImagesCountedAsField: 0 },
  };
  const result = assessG0(evidence);
  assert.equal(result.decision, 'NO_GO');
  assert.deepEqual(result.blockers, ['OPPORTUNITY_BASELINE_READY']);
  assert.deepEqual(result.details.OPPORTUNITY_BASELINE_READY.failed, ['source_provenance_complete']);
});
