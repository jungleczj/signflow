const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const crypto = require('node:crypto');

const evidenceRoot = path.join(__dirname, 'evidence');

test('source manifest contains at least four healthy P0 sources with 20 samples each', () => {
  const manifestPath = path.join(evidenceRoot, 'source-health-manifest.json');
  assert.ok(fs.existsSync(manifestPath), 'source health manifest is required');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const healthy = manifest.sources.filter(source => source.healthStatus === 'HEALTHY');
  assert.ok(healthy.length >= 4, `expected >=4 healthy sources, got ${healthy.length}`);

  for (const source of healthy) {
    assert.equal(source.priority, 'P0');
    assert.match(source.endpoint, /^https:\/\//);
    assert.match(source.schemaHash, /^sha256:[a-f0-9]{64}$/);
    assert.match(source.sampleHash, /^sha256:[a-f0-9]{64}$/);
    assert.match(source.observedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/);
    assert.ok(source.licenseUrl || source.termsUrl, `${source.sourceKey} needs license or terms URL`);
    assert.deepEqual(source.healthChecks, {
      accessible: true,
      pagination: true,
      deterministicOrder: true,
      sourceRecordKey: true,
      schemaCaptured: true,
      termsRecorded: true,
      piiMinimized: true,
    });

    const fixturePath = path.join(evidenceRoot, source.fixture);
    const fixtureBytes = fs.readFileSync(fixturePath);
    const fixture = JSON.parse(fixtureBytes.toString('utf8'));
    assert.equal(`sha256:${crypto.createHash('sha256').update(fixtureBytes).digest('hex')}`, source.sampleHash);
    assert.equal(fixture.length, 20, `${source.sourceKey} must freeze exactly 20 samples`);
    assert.equal(new Set(fixture.map(record => record.sourceRecordId)).size, 20, `${source.sourceKey} sample IDs must be unique`);
  }
});
