const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const evidenceRoot = path.join(__dirname, 'evidence');

function readJson(name) {
  const bytes = fs.readFileSync(path.join(evidenceRoot, name));
  return { bytes, value: JSON.parse(bytes.toString('utf8')) };
}

test('public-data model candidate sets are frozen and never masquerade as human labels', () => {
  const { value: manifest } = readJson('model-eval-candidate-manifest.json');
  assert.equal(manifest.status, 'CANDIDATE_ONLY');

  for (const taskKey of ['lead.normalize_description', 'lead.classify_signal']) {
    const dataset = manifest.datasets.find(item => item.taskKey === taskKey);
    assert.ok(dataset, `${taskKey} candidate dataset missing`);
    const { bytes, value } = readJson(dataset.fixture);
    assert.ok(value.length >= 100, `${taskKey} needs >=100 candidates`);
    assert.equal(`sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`, dataset.sha256);
    assert.ok(value.every(sample => sample.labelStatus === 'REQUIRES_HUMAN_CONFIRMATION'));
    assert.ok(value.every(sample => sample.source.url.startsWith('https://data.austintexas.gov/')));
  }
});

test('entity matching review queue contains exactly 300 balanced candidate pairs', () => {
  const { value: manifest } = readJson('model-eval-candidate-manifest.json');
  const dataset = manifest.datasets.find(item => item.taskKey === 'entity.review_candidate');
  const { bytes, value: pairs } = readJson(dataset.fixture);
  assert.equal(pairs.length, 300);
  assert.equal(pairs.filter(pair => pair.proposedLabel === 'MATCH').length, 150);
  assert.equal(pairs.filter(pair => pair.proposedLabel === 'NO_MATCH').length, 150);
  assert.ok(pairs.every(pair => pair.labelStatus === 'REQUIRES_HUMAN_CONFIRMATION'));
  assert.equal(`sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`, dataset.sha256);
});
