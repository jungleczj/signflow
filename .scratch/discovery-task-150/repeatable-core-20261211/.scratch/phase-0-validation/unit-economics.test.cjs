const assert = require('node:assert/strict');
const test = require('node:test');
const { calculateFullQuotaPlans } = require('./unit-economics.cjs');

test('full-quota pressure model reproduces the approved plan economics', () => {
  const result = calculateFullQuotaPlans();
  assert.deepEqual(result.map(plan => ({ name: plan.name, cogs: plan.cogs, marginPct: plan.marginPct })), [
    { name: 'Starter', cogs: 58.97, marginPct: 76.3 },
    { name: 'Growth', cogs: 188.77, marginPct: 70.9 },
    { name: 'Scale', cogs: 526.97, marginPct: 64.8 },
  ]);
  assert.ok(result.every(plan => plan.marginPct >= 60));
});

test('accepted-image budget remains safe at the $0.24 pressure allowance', () => {
  const result = calculateFullQuotaPlans({ acceptedImageCost: 0.24 });
  assert.ok(result.every(plan => plan.marginPct >= 60));
});
