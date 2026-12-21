"""Local-only, metadata-safe Task150 next-batch evidence; no network/DB/Git."""
from datetime import date
from hashlib import sha256
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / '.scratch/discovery-task-150'
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from city_readiness import build_queue
from source_dispatch import discovery_plan


def read(name):
    return json.loads((BASE / name).read_text())


def digest(path):
    return 'sha256:' + sha256((ROOT / path).read_bytes()).hexdigest()


snapshot = read('source-config-final-20261210.json')
registry = snapshot['rows'][0]['registry']
queue = read('city-readiness-final-20261210.queue.json')
observations = read('city-readiness-20261210.access-evidence.json')
reproduced = build_queue(snapshot, since=date(2026, 11, 11), through=date(2026, 12, 11), observations=observations, mode='REVIEW')
assert reproduced == queue, 'FINAL_QUEUE_INPUTS_OR_IMPLEMENTATION_CHANGED'
scan_jobs = [j for j in queue['jobs'] if j['action'] == 'SCAN_APPLICATIONS']
assert {(j['sourceId'], j['sourceVersion']) for j in scan_jobs} == {(332, 2), (335, 1), (338, 4), (330, 2), (325, 3)}
by_id = {s['id']: s for s in registry['sources']}
prior = read('unified-runtime-repeat-20261207.json')
nola = read('city-readiness-20261210.nola-result.json')['reads'][0]
fargo = read('fargo-v3-repeat-20261208.json')

robots_manifest_path = 'private/discovery-contact-review-20261205/task150-source-probe/robots-manifest.json'
robots_manifest = json.loads((ROOT / robots_manifest_path).read_text())
nashville_stop = [r for r in robots_manifest if r.get('url') == 'https://services2.arcgis.com/robots.txt']
assert len(nashville_stop) == 1 and nashville_stop[0]['http_status'] == 403
stop = nashville_stop[0]
assert digest(stop['response_file']) == 'sha256:' + stop['raw_hash']

facts = {
    330: {
        'primary': 'Application330/v2 has no primaryContactRecipe. Separate CONTACT339/v2 TDLR_TABS has a real exact-binding CLI/archive receipt proof (4 original contact rows); this proves one target, not all Austin candidates. Austin row parser exists; current scan select omits its contact fields and must not establish absence.',
        'sign': 'Separate SIGN_EXCLUSION97/v1 is REVIEW_REQUIRED. Preserve prior exact-site evidence; pending/issued, building/unit and tenant scope remain a distinct per-record job.',
        'next': 'Reuse exact archived/captured original bindings and CONTACT339/v2 receipts locally; prepare feed primary-field recipe/select/binding contract without relabeling old captures. Re-scan only for an explicitly allocated fresh window.',
        'evidence': ['unified-runtime-repeat-20261207.json', 'primary-repeatable-delivery-20261210.json'],
    },
    332: {
        'primary': 'No person/company/channel/detail-link fields in reviewed submitted-feed schema. primary_source_rows and primary_row_dispatch have an LA adapter but source332/v2 has no primaryContactRecipe. Original detail/Contacts/attachments remain NOT_RUN; a business registry is not a substitute for those originals.',
        'sign': 'Separate submitted-sign source327/v1 exists. Match exact site/building/unit/entity, include pending records and expose delay/scope; no-match never means no application or no supplier.',
        'next': 'Local source-specific contract/discovery work for an actually published original-detail path; do not invent LADBS URLs. Keep sourceUpdatedThrough=2026-11-28 visible and do not refresh recency from refresh_time.',
        'evidence': ['primary-source-fields-20261209.md', 'la-business-matching-20261209.md', 'unified-runtime-repeat-20261207.json'],
    },
    335: {
        'primary': 'Source335/v1 has no primaryContactRecipe. Two previously captured official OneStop pages for one historical target contain explicit applicant/tenant, property-owner, legal-entity and trade-name facts; business phone/email absent on those exact visible pages. Pure NOLA_PERMIT/NOLA_LICENSE parsers exist. Current DB-owned generic runner does not implement the observed ASP.NET search/Redirect/Location chain; its transport stops redirects.',
        'sign': 'aib5-en5t does not establish Sign coverage. Existing independent issued-feed exact-address no-match is scope-limited; pending-sign coverage is NOT_RUN. AdvancedSearch redirects to login and remains stopped.',
        'next': 'First local-only primary contract: replay the two byte-bound saved public pages; retain separate roles and exact application/site/unit binding. Prepare a reviewed source-version proposal for normal public search and published redirects. Reassess the furniture-only office-to-retail historical target separately: entity/use change does not establish construction or signage need. Do not re-fetch the already complete current scan just to rebuild counts.',
        'evidence': ['city-readiness-20261210.nola-result.json', 'nola-detail-chain-20261209.md', 'nola-identity-sign-20261209.md'],
    },
    338: {
        'primary': 'Current source338/v4 has FARGO_PERMIT primaryContactRecipe and exact-report-project-anchor contract. Existing public detail extraction and archive readback prove 2 direct contact channel rows with original role and exact primary proofs; neither channel is automatically a buyer. This is one target, not the report population.',
        'sign': 'No configured comprehensive sign scope. Existing address-sign attempt stopped at its budget; signStatus remains NOT_CHECKED and no new request is justified by an empty result.',
        'next': 'Shortest existing end-to-end original path after Austin: replay exact saved report/detail with its captured source version and receipt, then prepare bounded local manifest for current338/v4. v3 scan evidence must not be presented as a v4 live read.',
        'evidence': ['fargo-v3-repeat-20261208.json', 'fargo-primary-readback-20261209.json', 'fargo-sign-scope-budget-review-20261209.json'],
    },
    325: {
        'primary': 'Exact 3-target API backfill read contractorcompanyname empty and preserved published link.url; it did not read full originals. services.seattle.gov robots302 to /Portal on 2026-12-10 supplies no usable robots policy, so all 3 detail/Contacts/attachment paths are NOT_RUN. Not a robots prohibition, a CAPTCHA observation or evidence of no contacts. Source325/v3 has no primaryContactRecipe.',
        'sign': 'Separate trade/sign source320/v1 exists; same-city presence is not full site/unit/entity coverage. Source acceptance day is not initial submission day.',
        'next': 'Local API-row/queue integration may proceed; stop original-portal automated reads until an independently allowed access-policy observation exists. Do not unlock external fallback or guess Accela detail IDs from empty feed fields.',
        'evidence': ['primary-source-backfill-20261209.md', 'seattle-primary-detail-20261210.md', 'unified-runtime-repeat-20261207.json'],
    },
}

audits = []
for job in scan_jobs:
    source = by_id[job['sourceId']]
    config = source['configuration']
    observed = []
    for container, path in [(prior, 'unified-runtime-repeat-20261207.json'), (fargo, 'fargo-v3-repeat-20261208.json')]:
        for row in container.get('reads', []):
            if row['sourceKey'] == source['key']:
                observed.append({'evidence': str(Path('.scratch/discovery-task-150') / path),
                    'sourceVersionAtRead': row['sourceVersion'],
                    'window': {k: container[k] for k in ('since', 'throughExclusive') if k in container},
                    **{k: row[k] for k in ('outcome', 'recordCount', 'candidateCount', 'allPagesComplete', 'requests') if k in row},
                    'provesCurrentWindowRead': False})
    if source['id'] == 335:
        observed.append({'evidence': '.scratch/discovery-task-150/city-readiness-20261210.nola-result.json',
            'sourceVersionAtRead': 1, 'window': queue['window'], 'provesCurrentWindowRead': True,
            **{k: nola[k] for k in ('outcome', 'recordCount', 'candidateCount', 'allPagesComplete', 'requests')}})
    audits.append({'evidenceLabel': 'OBSERVED', 'regionKey': job['regionKey'], 'sourceId': source['id'],
        'sourceKey': source['key'], 'sourceVersion': source['version'], 'jobKey': job['jobKey'],
        'endpoint': source['endpoint'], 'permission': source['permission'], 'status': source['status'],
        'mode': 'REVIEW', 'sourceDateSemantics': config.get('sourceDateSemantics', config.get('dateSemantics')),
        'publicationStage': source['publicationStage'], 'scanRecipe': config['scanRecipe'],
        'candidateRule': config['candidateRule'], 'primaryContactRecipe': config.get('primaryContactRecipe'),
        'sourceUpdatedThrough': config.get('sourceUpdatedThrough'), 'knownLiveEvidence': observed,
        'primaryContactGap': facts[source['id']]['primary'], 'signGap': facts[source['id']]['sign'],
        'nextAction': facts[source['id']]['next'],
        'evidence': ['.scratch/discovery-task-150/' + p for p in facts[source['id']]['evidence']]})

review_gaps = []
for job in queue['jobs']:
    if job['action'] != 'REVIEW_NEW_SOURCE_VERSION':
        continue
    source = by_id[job['sourceId']]
    row = {k: job[k] for k in ('regionKey', 'sourceId', 'sourceKey', 'sourceVersion', 'reasons')}
    row.update(status=source['status'], permission=source['permission'], endpointPresent=bool(source.get('endpoint')), platform=source.get('platform'))
    if source['id'] == 299:
        row.update(classification='COMMON_CONNECTOR_ADAPTATION_PLUS_ACCESS_GATE',
            nextAction='FeatureServer scanner already exists; add reviewed Date_Entered/Permit__ cursor mappings and connect existing Nashville classifier to RULES/REVIEWERS in a future version. First resolve PAUSED and the saved services2 robots403; do not execute current299/v2.',
            dateSemantics='SOURCE_ENTRY_DAY_NOT_INVENTED_SUBMISSION_DAY')
    elif source['id'] == 321:
        row.update(classification='CONNECTOR_ADAPTATION_PLUS_PERMISSION_AND_TRANSPORT_GATES',
            nextAction='AppliedDate schema alone is insufficient. Source is PAUSED/REVIEW_REQUIRED; saved robots TLS failure has no HTTP response. Generic ARCGIS recipe currently only accepts FeatureServer query paths, not MapServer. Establish allowed readable source, semantics and bounded current records before enabling a reviewed MapServer adapter.')
    elif source['id'] in (14, 29, 41):
        row.update(classification='REUSABLE_ACCELA_ADAPTER_WITH_UNVERIFIED_SOURCE_CONTRACT',
            nextAction='Reuse accela_public_fields/search logic only after observing this source ordinary public form, exact type/date labels, permissions and pagination. Omaha recipe does not establish this source contract; do not copy its options or assume source-wide denial from a generic login nav.')
    else:
        row.update(classification='SOURCE_CONTRACT_AND_PERMISSION_RESEARCH_REQUIRED',
            nextAction='No reviewed runnable recipe. Establish actual allowed record path, original date meaning, current cohort, storefront classifier and primary surfaces; missing recipe alone does not prove an access barrier or mean only configuration work remains.')
    review_gaps.append(row)

sources_to_hash = [
    '.scratch/discovery-task-150/source-config-final-20261210.json',
    '.scratch/discovery-task-150/city-readiness-final-20261210.queue.json',
    '.scratch/discovery-task-150/city-readiness-20261210.access-evidence.json',
    '.scratch/discovery-task-150/city-readiness-20261210.nola-result.json',
    '.scratch/discovery-task-150/seattle-primary-detail-20261210.verification.json',
    '.scratch/discovery-task-150/omaha-accela-20261210.result.json',
    'scripts/contacts/city_readiness.py', 'scripts/contacts/source_dispatch.py',
    'scripts/contacts/fixed_source_scan.py', 'scripts/contacts/run_discovery.py',
    'scripts/contacts/primary_document_runner.py', 'scripts/contacts/primary_row_dispatch.py',
    'scripts/contacts/primary_application_fields.py', 'scripts/contacts/nashville_storefront.py',
    robots_manifest_path,
]

report = {
    'schemaVersion': 1, 'evidenceLabel': 'OBSERVED existing evidence; OUR DESIGN proposed actions',
    'scope': 'Task150 local next-batch audit, evidence only; not a task ledger or coverage completion claim',
    'authorization': 'LOCAL_ONLY_NO_NETWORK_DB_OR_GIT',
    'preflight': {'ownedFiles': '.scratch/discovery-task-150/city-next-batch-20261210.*',
        'corePath': 'source-specific dates/recipes -> original surfaces -> role-preserving extraction -> reviewed archive boundary',
        'sharedFiles': 'READ_ONLY; parent owns shared parsers, source config, SQL, ledger and Git',
        'parallelism': 'Existing parent packages own independent implementation; this package audits only and creates no new agents',
        'mergeGate': 'Parent integrates source versions, pure replay checks and archive binding before live execution'},
    'snapshot': {'capturedAt': registry['capturedAt'], 'projectRef': registry['projectRef'],
        'sourceVersions': len(registry['sources']), 'routes': len(registry['routes']), 'fieldMappings': len(registry['fieldMappings']),
        'regionTypeCounts': queue['regionTypeCounts'], 'jobs': len(queue['jobs']), 'actionCounts': queue['actionCounts'],
        'executableApplicationJobs': len(scan_jobs), 'dispatchReadyTargets': discovery_plan(registry, mode='REVIEW')['readyTargets'],
        'window': queue['window'], 'registryHash': queue['registryHash'], 'queueExactlyReproduced': True,
        'allRegionsRunnable': False},
    'scanJobs': audits,
    'reviewGaps': review_gaps,
    'queueRecordedStops': [{k: j[k] for k in ('regionKey', 'sourceId', 'sourceKey', 'sourceVersion', 'action', 'reasons')}
        for j in queue['jobs'] if j['action'] in ('WAIT_ACCESS_CLEARANCE', 'WAIT_SOURCE_RECOVERY', 'FIND_CURRENT_APPLICATION_SOURCE')],
    'supplementalStopsMissingFromFinalQueueSidecar': [
        {'sourceId': 299, 'sourceVersion': 2, 'origin': 'https://services2.arcgis.com', 'scope': 'ROBOTS',
         'status': 403, 'observedAt': stop['observed_at'], 'rawHash': 'sha256:' + stop['raw_hash'],
         'evidence': robots_manifest_path + '#$[79]', 'rawHashVerified': True,
         'interpretation': 'Access rules unavailable, not a parsed Disallow. Later metadata/record200 does not establish permitted automation. Source remains PAUSED.'},
        {'sourceId': 62, 'sourceVersion': 1, 'scope': 'OMAHA_EXACT_RETURNED_DETAIL', 'status': 403,
         'evidence': '.scratch/discovery-task-150/omaha-accela-20261210.result.json',
         'interpretation': 'Anonymous ordinary search is readable; detail403 terminates this path. 10/45 partial rows, generic Date unconfirmed, redacted snapshots not original-byte proof. No replay or endpoint/cookie workaround.'},
        {'sourceId': 325, 'sourceVersion': 3, 'origin': 'https://services.seattle.gov', 'scope': 'ORIGINAL_PORTAL_ROBOTS',
         'status': 302, 'evidence': '.scratch/discovery-task-150/seattle-primary-detail-20261210.verification.json',
         'interpretation': 'Application API remains runnable. Portal robots redirects to HTML /Portal; permission policy UNAVAILABLE, descendants NOT_RUN. Do not equate with source403, denial, CAPTCHA or absent contacts.'},
    ],
    'selectedNextLocalBatch': [
        {'priority': 1, 'owner': 'parent primary integration', 'source': {'id': 335, 'version': 1},
         'action': 'Replay saved two-page NOLA original chain with current pure NOLA_PERMIT/NOLA_LICENSE parsers, preserving original subject roles and raw/site/record binding; prepare versioned primary recipe proposal only.',
         'acceptance': 'No synthetic current source or live claim; zero phone/email invented, unrun targets remain NOT_RUN, furniture-only qualification issue retained. No DB write.',
         'evidence': '.scratch/discovery-task-150/nola-detail-chain-20261209.md'},
        {'priority': 2, 'owner': 'parent primary integration', 'source': {'id': 338, 'version': 4},
         'action': 'Assemble bounded Fargo manifest/replay from actual published project anchors and real receipt with capture version preserved. Reuse existing parser/runner, do not add another HTML framework.',
         'acceptance': 'Exact application/address/unit, surfaces and receipt fingerprint; partial/NOT_RUN retained. Historical v3 report is never described as a v4 live scan; no contact-to-buyer promotion.'},
        {'priority': 3, 'owner': 'parent source contract', 'source': {'id': 299, 'version': 2},
         'action': 'Prepare offline Nashville Date_Entered/Permit__ ArcGIS recipe + existing-classifier dispatch contract; retain PAUSED/robots403 in the plan.',
         'acceptance': 'No runtime selection until allowed-access evidence and reviewed new source version/mappings exist. SOURCE_ENTRY_DAY stays distinct from submitted date.'},
    ],
    'futureFreshScanBatch': {'evidenceLabel': 'OUR DESIGN; NOT_EXECUTED; outside current local-only authorization',
        'selectedSourceIdsInOrder': [330, 338], 'maximumTotalRequests': 8, 'mode': 'REVIEW',
        'reason': 'Existing independent-origin Socrata and HTML contracts; shorter than researching another portal. Historical reads fit 3+2 requests but current volume can exhaust budget and must remain PARTIAL_BUDGET.',
        'remainingEligibleSourceIds': [332, 325, 335],
        'skipRedundantRead': 'NOLA335/v1 already has current-window 56/3 complete result; preserve it before any fresh read.',
        'queueRuntimeLimit': 'city_readiness.py serializes aggregate counts and raw captures, not candidate facts. run_discovery.py saves candidate-facts privately. Neither CLI persists a durable incremental checkpoint or writes the archive.',
        'executionTemplate': ['python3', 'scripts/contacts/city_readiness.py', '--registry', '.scratch/discovery-task-150/source-config-final-20261210.json', '--observations', '.scratch/discovery-task-150/city-readiness-20261210.access-evidence.json', '--queue', '.scratch/discovery-task-150/city-readiness-final-20261210.queue.json', '--since', '2026-11-11', '--through', '2026-12-11', '--mode', 'REVIEW', '--execute', '--max-sources', '1', '--max-requests', '8', '--only-job', '<exact scanJobs[].jobKey>', '--raw-directory', '<new private mode0700 directory>', '--report', '<new safe aggregate report>']},
    'invariants': ['Original subjects have no confidence score; reachability/buyer/supplier remain UNKNOWN.',
        'No phone/email absence conclusion from missing feed columns or NOT_RUN surfaces.',
        'No AI fallback while allowed fixed primary paths remain NOT_RUN; no AI bypass of terminal restrictions.',
        'Original contact backfill has no renovation 30-day cutoff; application recency uses only the versioned source date.',
        '101 regions are 51 states/DC + 49 cities + 1 county, not all US municipalities.',
        'No durable checkpoint, source activation, contact publication, automatic Project or outreach is claimed.'],
    'inputHashes': {p: digest(p) for p in sources_to_hash},
    'validation': {'command': 'PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/city-next-batch-20261210.audit.py',
        'exitCode': 0, 'checks': ['Final queue reproduced exactly', 'Five exact source IDs/versions and current REVIEW recipes checked',
            'Nashville omitted robots403 raw bytes verified', 'Only metadata/counts/configuration emitted', 'Report serialized deterministically']},
    'performedSideEffects': {'networkRequests': 0, 'databaseReads': 0, 'databaseWrites': 0, 'gitOperations': 0,
        'sharedSourceEdits': 0, 'ledgerEdits': 0, 'sourcesActivated': 0, 'contactsPublished': 0, 'checkpointsAdvanced': 0},
}
payload = json.dumps(report, ensure_ascii=False, indent=2) + '\n'
assert all(value not in payload for value in ['contactValue', 'Authorization:', 'Bearer ', 'set-cookie', 'BEGIN PRIVATE KEY'])
target = BASE / 'city-next-batch-20261210.json'
if target.exists():
    assert json.loads(target.read_text()) == report, 'EXISTING_AUDIT_DIFFERS_REVIEW_BEFORE_REPLACING'
else:
    target.write_text(payload)
assert json.loads(target.read_text()) == report
print(json.dumps({'queueExactlyReproduced': True, 'scanJobsAudited': len(audits), 'reviewGapsAudited': len(review_gaps),
    'omittedNashvilleRobots403Verified': True, 'reportSha256': digest(str(target.relative_to(ROOT))),
    'networkRequests': 0, 'databaseOperations': 0, 'gitOperations': 0}))
