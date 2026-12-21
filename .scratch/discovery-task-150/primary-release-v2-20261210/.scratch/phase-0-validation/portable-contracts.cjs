const crypto = require('node:crypto');

const verticalFixtures = Object.freeze({
  SIGNAGE: Object.freeze({ evidenceSchema: 'storefront-v1', conceptSchema: 'channel-letter-v1' }),
  PICKLEBALL_FIXTURE: Object.freeze({ evidenceSchema: 'court-site-v1', conceptSchema: 'court-layout-v1' }),
});

function digest(value) {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function createSignatureCeremony(hashes) {
  return Object.freeze({
    hashes: Object.freeze({ ...hashes }),
    status: 'AWAITING_SELLER',
    parties: Object.freeze([]),
  });
}

function assertHashes(ceremony, expectedHashes) {
  if (expectedHashes && JSON.stringify(ceremony.hashes) !== JSON.stringify(expectedHashes)) {
    throw new Error('Frozen content changed; create a new ceremony');
  }
}

function signAsSeller(ceremony, signer) {
  if (ceremony.parties.some(party => party.role === 'SELLER')) throw new Error('Seller already signed');
  if (ceremony.status !== 'AWAITING_SELLER') throw new Error('Ceremony is not awaiting seller');
  return Object.freeze({
    ...ceremony,
    status: 'AWAITING_CLIENT',
    parties: Object.freeze([...ceremony.parties, Object.freeze({ role: 'SELLER', name: signer.name, hashes: ceremony.hashes })]),
  });
}

function signAsClient(ceremony, signer) {
  if (ceremony.parties.some(party => party.role === 'CLIENT')) throw new Error('Client already signed');
  if (!ceremony.parties.some(party => party.role === 'SELLER')) throw new Error('Seller must sign first');
  assertHashes(ceremony, signer.expectedHashes);
  return Object.freeze({
    ...ceremony,
    status: 'EXECUTED',
    parties: Object.freeze([...ceremony.parties, Object.freeze({ role: 'CLIENT', name: signer.name, hashes: ceremony.hashes })]),
    executedAgreementHash: digest({ hashes: ceremony.hashes, seller: ceremony.parties[0].name, client: signer.name }),
  });
}

function executeWorkflowFixture(verticalKey) {
  const adapter = verticalFixtures[verticalKey];
  if (!adapter) throw new Error(`Unregistered vertical: ${verticalKey}`);

  const stages = ['CREATED', 'SURVEYED', 'CONCEPT_ACCEPTED', 'QUOTED', 'PROPOSAL_PUBLISHED'];
  const hashes = {
    proposalHash: digest({ verticalKey, stage: 'proposal' }),
    quoteHash: digest({ verticalKey, stage: 'quote' }),
    conceptHash: digest({ verticalKey, schema: adapter.conceptSchema }),
    termsHash: digest({ version: 'terms-v1' }),
  };
  const sellerSigned = signAsSeller(createSignatureCeremony(hashes), { name: 'Fixture Seller' });
  stages.push('SELLER_SIGNED');
  const executed = signAsClient(sellerSigned, { name: 'Fixture Client' });
  stages.push('EXECUTED');
  const handoff = Object.freeze({ executedAgreementHash: executed.executedAgreementHash, evidenceSchema: adapter.evidenceSchema });
  stages.push('HANDED_OFF');

  return Object.freeze({
    verticalKey,
    stages: Object.freeze(stages),
    signatureParties: executed.parties,
    executedAgreementHash: executed.executedAgreementHash,
    handoff,
  });
}

function applyBillingEvents(events) {
  const unique = new Map();
  for (const event of events) unique.set(event.id, event);
  const ordered = [...unique.values()].sort((a, b) => a.occurredAt - b.occurredAt);
  return Object.freeze({
    status: ordered.at(-1)?.status ?? 'UNKNOWN',
    normalizedEventCount: ordered.length,
    businessEffectCount: ordered.length,
  });
}

module.exports = {
  executeWorkflowFixture,
  createSignatureCeremony,
  signAsSeller,
  signAsClient,
  applyBillingEvents,
};
