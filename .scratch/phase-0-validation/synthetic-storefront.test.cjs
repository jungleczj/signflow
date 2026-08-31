const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, 'evidence/synthetic-storefront-spike');

test('same-store synthetic variants are hash-linked to one frozen master and never qualify as field capture', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.equal(manifest.status, 'SYNTHETIC_SPIKE_ONLY');
  assert.equal(manifest.qualifiesAsRealFieldCapture, false);
  assert.equal(manifest.master.fixture, 'storefront-day-front.png');
  assert.equal(manifest.variants.length, 3);
  assert.deepEqual(new Set(manifest.variants.map(item => item.transformation)), new Set(['NIGHT_RELIGHT', 'LEFT_VIEWPOINT', 'RIGHT_VIEWPOINT']));

  for (const asset of [manifest.master, ...manifest.variants]) {
    const bytes = fs.readFileSync(path.join(root, asset.fixture));
    assert.equal(`sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`, asset.sha256);
  }
  assert.ok(manifest.variants.every(item => item.parentSha256 === manifest.master.sha256));
  assert.ok(manifest.requiredInvariants.includes('door_window_count_and_relative_positions'));
  assert.ok(manifest.requiredInvariants.includes('visible_surrounding_environment'));
});

test('AGENTS hard constraint rejects structural drift for same-store generated images', () => {
  const agents = fs.readFileSync(path.join(__dirname, '../../AGENTS.md'), 'utf8');
  assert.match(agents, /同一门店的测试、演示和评测图片必须使用带内容 hash 的冻结母版派生/);
  assert.match(agents, /出现结构漂移的生成结果必须拒收/);
});

