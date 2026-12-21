const assert = require('node:assert/strict');
const test = require('node:test');

const {
  executeWorkflowFixture,
  createSignatureCeremony,
  signAsSeller,
  signAsClient,
  applyBillingEvents,
} = require('./portable-contracts.cjs');

for (const verticalKey of ['SIGNAGE', 'PICKLEBALL_FIXTURE']) {
  test(`${verticalKey} completes the same bilateral workflow contract`, () => {
    const result = executeWorkflowFixture(verticalKey);
    assert.deepEqual(result.stages, ['CREATED', 'SURVEYED', 'CONCEPT_ACCEPTED', 'QUOTED', 'PROPOSAL_PUBLISHED', 'SELLER_SIGNED', 'EXECUTED', 'HANDED_OFF']);
    assert.equal(result.verticalKey, verticalKey);
    assert.equal(result.signatureParties.length, 2);
    assert.equal(result.handoff.executedAgreementHash, result.executedAgreementHash);
  });
}

test('client cannot sign before seller and both signatures bind the frozen hashes', () => {
  const ceremony = createSignatureCeremony({ proposalHash: 'p1', quoteHash: 'q1', conceptHash: 'c1', termsHash: 't1' });
  assert.throws(() => signAsClient(ceremony, { name: 'Client' }), /seller must sign first/i);

  const sellerSigned = signAsSeller(ceremony, { name: 'Seller' });
  const executed = signAsClient(sellerSigned, { name: 'Client' });
  assert.equal(executed.status, 'EXECUTED');
  assert.deepEqual(executed.parties.map(party => party.role), ['SELLER', 'CLIENT']);
  assert.throws(() => signAsClient(executed, { name: 'Client' }), /already signed/i);
});

test('changing frozen content invalidates the prior ceremony', () => {
  const ceremony = createSignatureCeremony({ proposalHash: 'p1', quoteHash: 'q1', conceptHash: 'c1', termsHash: 't1' });
  const sellerSigned = signAsSeller(ceremony, { name: 'Seller' });
  assert.throws(() => signAsClient(sellerSigned, { name: 'Client', expectedHashes: { proposalHash: 'p2', quoteHash: 'q1', conceptHash: 'c1', termsHash: 't1' } }), /frozen content changed/i);
});

test('Paddle replay is idempotent and event order converges', () => {
  const events = [
    { id: 'evt-1', occurredAt: 1, status: 'TRIALING' },
    { id: 'evt-2', occurredAt: 2, status: 'ACTIVE' },
    { id: 'evt-3', occurredAt: 3, status: 'PAUSED' },
  ];
  const replayed = Array.from({ length: 100 }, () => events[1]);
  assert.deepEqual(applyBillingEvents(replayed), { status: 'ACTIVE', normalizedEventCount: 1, businessEffectCount: 1 });
  assert.deepEqual(applyBillingEvents(events), applyBillingEvents([...events].reverse()));
});
