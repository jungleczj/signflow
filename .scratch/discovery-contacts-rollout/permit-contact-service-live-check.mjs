import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { lookupPermitContacts } from '../../apps/web/src/lib/opportunities/permit-contact-service.ts';

const startedAt = new Date().toISOString();
const defaultPage = process.argv.includes('--default-page');
const resultPath = new URL(defaultPage ? './permit-contact-default-page-result.json' : './permit-contact-service-live-result.json', import.meta.url);
const requestStatuses = [];
try {
  const response = await fetch('http://localhost:3000/api/public-opportunities?scope=catalog', { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error('PUBLIC_CATALOG_UNAVAILABLE');
  const catalog = await response.json();
  if (!Array.isArray(catalog.items)) throw new Error('PUBLIC_CATALOG_INVALID');
  const items = (defaultPage ? catalog.items : catalog.items.filter(item => item.evidence?.some(e => e.sourceKey === 'austin.construction_permits.commercial'))).slice(0, 20);
  const opportunities = items.map(item => ({
    id: item.id,
    organizationId: item.organizationId,
    businessName: item.businessName,
    address: item.address,
    evidence: item.evidence.filter(e => ['austin.sign_banner_permits', 'austin.construction_permits.commercial'].includes(e.sourceKey)).map(e => ({ sourceKey: e.sourceKey, recordId: e.recordId })),
  }));
  const lookup = await lookupPermitContacts({ opportunities, signal: AbortSignal.timeout(30000) }, {
    now: () => new Date(),
    request: async (url, signal) => {
      const parsed = new URL(url);
      if (parsed.origin !== 'https://data.austintexas.gov' || !['/resource/8wgz-z8nv.json', '/resource/3syk-w9eu.json'].includes(parsed.pathname)) throw new Error('UNAPPROVED_SOURCE');
      const sourceResponse = await fetch(url, { signal, cache: 'no-store', redirect: 'error' });
      let body;
      try { body = await sourceResponse.json(); } catch { body = null; }
      requestStatuses.push({
        dataset: parsed.pathname.split('/').at(-1).replace('.json', ''),
        status: sourceResponse.status,
        responseIsArray: Array.isArray(body),
        sourceErrorCode: !Array.isArray(body) && typeof body?.code === 'string' && /^[A-Za-z0-9_.-]{1,80}$/.test(body.code) ? body.code : null,
      });
      return { status: sourceResponse.status, body };
    },
  });
  const contacts = lookup.results.flatMap(result => result.contacts);
  const byRole = { applicant: 0, contractor: 0, associatedOrganization: 0 };
  for (const contact of contacts) {
    if (contact.role?.startsWith('Permit applicant')) byRole.applicant++;
    else if (contact.role?.startsWith('Permit contractor')) byRole.contractor++;
    else if (contact.role === 'Associated organization (relationship unverified)') byRole.associatedOrganization++;
  }
  const states = {};
  for (const result of lookup.results) states[result.state] = (states[result.state] ?? 0) + 1;
  const safe = {
    startedAt, finishedAt: new Date().toISOString(),
    command: 'HTTPS_PROXY=http://127.0.0.1:7897 HTTP_PROXY=http://127.0.0.1:7897 NODE_USE_ENV_PROXY=1 NO_PROXY=localhost,127.0.0.1,::1 node .scratch/discovery-contacts-rollout/permit-contact-service-live-check.mjs',
    catalogStatus: response.status, catalogCount: catalog.items.length, scope: defaultPage ? 'default-first-page' : 'construction-first-page',
    selectedOpportunityCount: opportunities.length,
    contactCount: contacts.length,
    contactsWithPhone: contacts.filter(contact => contact.phone !== null).length,
    contactsWithEmail: contacts.filter(contact => contact.email !== null).length,
    byRole, states, requestCount: requestStatuses.length, requestStatuses,
    hashesValid: contacts.every(contact => /^sha256:[a-f0-9]{64}$/.test(contact.provenance.rawHash)),
    sourceIdsLinked: contacts.every(contact => opportunities.find(item => item.id === contact.opportunityId)?.evidence.some(e => e.sourceKey === contact.provenance.sourceKey && e.recordId === contact.provenance.recordId)),
    inputsHash: createHash('sha256').update(opportunities.map(item => item.evidence.map(e => `${e.sourceKey}:${e.recordId}`).sort().join('|')).sort().join('\n')).digest('hex'),
    rawResponsesSaved: false, personalContactFieldsPrinted: false, cloudWrites: 0,
  };
  await writeFile(resultPath, JSON.stringify(safe, null, 2) + '\n');
  process.stdout.write(JSON.stringify(safe) + '\n');
} catch (error) {
  const safe = { startedAt, finishedAt: new Date().toISOString(), failed: true, errorType: error instanceof Error ? error.name : 'UnknownError', errorCode: error instanceof Error && /^[A-Z_]{1,80}$/.test(error.message) ? error.message : null, requestCount: requestStatuses.length, requestStatuses, rawResponsesSaved: false, personalContactFieldsPrinted: false, cloudWrites: 0 };
  await writeFile(resultPath, JSON.stringify(safe, null, 2) + '\n');
  process.stdout.write(JSON.stringify(safe) + '\n');
  process.exitCode = 1;
}
