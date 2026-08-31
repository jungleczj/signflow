const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '../..');

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

test('baseline does not describe single-party proposal approval as execution', () => {
  const files = [
    'docs/vuely-benchmark-mvp-prd.md',
    'docs/technical/complete-technical-specification.md',
    'docs/superpowers/specs/2026-08-30-ui-design-system-and-interaction-design.md',
    'prototypes/signflow-landing-page/index.html',
  ];
  const forbidden = [
    /Qualified opportunities that reach an approved proposal/i,
    /Proposal viewed\/selected\/approved/i,
    /Quotes awaiting approval/i,
    /latest approved Proposal\/Handoff/i,
    /data-demo-step="approval"/i,
    /✓ APPROVED/i,
  ];

  for (const file of files) {
    const content = read(file);
    for (const pattern of forbidden) {
      assert.doesNotMatch(content, pattern, `${file} contains stale single-party approval language`);
    }
  }
});

test('portable and billing invariants remain explicit in the baseline', () => {
  const combined = [
    read('AGENTS.md'),
    read('docs/vuely-benchmark-mvp-prd.md'),
    read('docs/technical/complete-technical-specification.md'),
  ].join('\n');
  assert.match(combined, /Paddle/);
  assert.match(combined, /Seller/);
  assert.match(combined, /Client/);
  assert.match(combined, /PICKLEBALL_FIXTURE|匹克球/);
  assert.match(combined, /origin_opportunity_id.*可空|originOpportunityId.*可空/);
});

test('every phase treats Vuely UI evidence as a stage-gate input', () => {
  const plan = read('docs/superpowers/plans/2026-08-30-signflow-mvp-phase-delivery-plan.md');
  const ledger = read('docs/project-management/product-delivery-master-plan.md');
  assert.match(plan, /每个阶段涉及的 UI/i);
  assert.match(plan, /Vuely.*视频.*关键帧.*路由/i);
  assert.match(plan, /UI Evidence Map/i);
  assert.match(ledger, /UI Evidence Map/i);
});

test('all authoritative baselines use the Opportunity-first Phase 1 sequence', () => {
  const prd = read('docs/vuely-benchmark-mvp-prd.md');
  const technical = read('docs/technical/complete-technical-specification.md');
  const plan = read('docs/superpowers/plans/2026-08-30-signflow-mvp-phase-delivery-plan.md');
  const ledger = read('docs/project-management/product-delivery-master-plan.md');
  const change = read('docs/project-management/change-requests/CR-003-opportunity-first-delivery-sequence.md');

  for (const [file, content] of Object.entries({ prd, technical, plan, ledger })) {
    assert.match(content, /Phase 1[^\n]*(Opportunity|机会发现)/i, `${file} does not make Phase 1 Opportunity-first`);
  }
  assert.doesNotMatch(prd, /Phase 1[^\n]*Foundation \+ Project 双入口/i);
  assert.doesNotMatch(technical, /Phase 1：Supabase\/monorepo、Auth\/RLS、Storage、Queue\/outbox、AI\/cost ledger/);
  assert.match(change, /Status: APPROVED/);
});

test('Phase 1 has a concrete Vuely UI evidence map without pretending Opportunity was observed in Vuely', () => {
  const evidence = read('docs/ui-evidence/phase-1-opportunity-discovery.md');
  for (const route of ['/sign-in', '/opportunities?view=map', '/opportunities?view=list', '/opportunities/:opportunityId']) {
    assert.match(evidence, new RegExp(route.replace(/[?]/g, '\\?')), `${route} missing from Phase 1 UI evidence`);
  }
  assert.match(evidence, /视频 #1/);
  assert.match(evidence, /视频 #2/);
  assert.match(evidence, /视频 #3/);
  assert.match(evidence, /Opportunity.*OUR DESIGN|OUR DESIGN.*Opportunity/i);
  assert.doesNotMatch(evidence, /Opportunity[^\n]*\| `OBSERVED`/i);
  assert.match(evidence, /产品负责人.*PENDING/i);
});
