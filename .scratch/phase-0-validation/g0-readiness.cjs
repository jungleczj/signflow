function assessG0(evidence) {
  const opportunityChecks = [
    ['competitor_evidence_complete', evidence.competitorEvidence.videosObserved === evidence.competitorEvidence.videosRequired],
    ['opportunity_ui_evidence_complete', evidence.competitorEvidence.opportunityUiEvidenceCoverage === 100],
    ['source_health', evidence.sources.healthy >= evidence.sources.required && evidence.sources.samplesPerSource >= 20],
    ['source_provenance_complete', evidence.sources.provenanceCompleteness === 100],
    ['candidate_sets_ready', evidence.modelEval.candidateTasks >= 2 && evidence.modelEval.candidateSamplesPerTask >= 100 && evidence.modelEval.entityPairCandidates >= 300],
    ['no_human_label_masquerade', evidence.modelEval.humanLabelClaims === 0],
    ['scope_minimized', evidence.scope.cities === 1 && evidence.scope.signTypes === 1 && evidence.scope.unclassifiedP0 === 0],
    ['product_scope_accepted', evidence.scope.productAccepted === true],
  ];
  const requiredMargins = evidence.economics.requiredMargins;
  const deliveryChecks = [
    ['contracts_no_unresolved_p0', evidence.portability.unresolvedP0 === 0],
    ['tech_contract_accepted', evidence.portability.techAccepted === true],
    ['portability_contract', evidence.portability.coreToVerticalEdges === 0 && evidence.portability.fixturePassRate === 100],
    ['ui_automation', evidence.ui.viewportPasses >= evidence.ui.requiredViewports && evidence.ui.consoleErrors === 0 && evidence.ui.reducedMotion && evidence.ui.keyboard],
    ['unit_economics', evidence.economics.margins.every((margin, index) => margin >= evidence.economics.floor && margin >= requiredMargins[index])],
    ['deferred_experiments_routed', evidence.riskRouting.allDeferredExperimentsAssigned === true],
    ['synthetic_not_counted_as_field', evidence.riskRouting.syntheticImagesCountedAsField === 0],
  ];
  const groups = {
    OPPORTUNITY_BASELINE_READY: opportunityChecks,
    DELIVERY_BASELINE_READY: deliveryChecks,
  };
  const details = Object.fromEntries(Object.entries(groups).map(([key, checks]) => {
    const failed = checks.filter(([, passed]) => !passed).map(([name]) => name);
    return [key, { passed: failed.length === 0, failed }];
  }));
  const blockers = Object.entries(details).filter(([, value]) => !value.passed).map(([key]) => key);
  return Object.freeze({
    decision: blockers.length === 0 ? 'GO' : 'NO_GO',
    blockers,
    passedChecks: 2 - blockers.length,
    totalChecks: 2,
    details,
  });
}

module.exports = { assessG0 };
