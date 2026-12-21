"""Offline Atlanta source-path audit; no network, DB, Git or source edits."""
import ast
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
from pathlib import Path
import stat
import sys
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / '.scratch/discovery-task-150'
PRIVATE = ROOT / 'private/discovery-contact-review-20261205/task150-next-city-20261211'
PREFIX = 'next-city-20261211'
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from primary_application_fields import Document


def digest(path):
    return 'sha256:' + sha256(path.read_bytes()).hexdigest()


def save(path, value):
    if path.exists():
        assert json.loads(path.read_text()) == value, 'AUDIT_CHANGED_REVIEW_REQUIRED:' + path.name
    else:
        path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')


def main():
    manifest_path = PRIVATE / 'requests.private.json'
    manifest = json.loads(manifest_path.read_text())
    assert len(manifest) == 10 and [x['status'] for x in manifest] == [404, 200, 200, 404, 406, 200, 200, 200, 200, 403]
    assert all(x['method'] == 'GET' and x['httpResponseReceived'] for x in manifest)
    assert stat.S_IMODE(PRIVATE.stat().st_mode) == 0o700
    assert stat.S_IMODE(manifest_path.stat().st_mode) == 0o600
    by_name = {x['name']: x for x in manifest}
    for entry in manifest:
        path = PRIVATE / entry['rawFile']
        assert digest(path) == entry['rawHash'] and path.stat().st_size == entry['bytes']
        assert stat.S_IMODE(path.stat().st_mode) == 0o600
        observed = datetime.fromisoformat(entry['observedAt'])
        assert observed.utcoffset().total_seconds() == 0 and observed <= datetime.now(timezone.utc)
        assert urlsplit(entry['url']).hostname in ('gis.atlantaga.gov', 'services5.arcgis.com')
    stop = manifest[-1]
    assert stop['url'] == 'https://services5.arcgis.com/robots.txt' and stop['terminal'] is True
    assert stop['bytes'] == 11 and stop['rawHash'] == 'sha256:82e45382e7d625da9fd553fe7ffad1cc3723573f619e00b822f856bfa7919749'
    assert sum(urlsplit(x['url']).hostname == 'services5.arcgis.com' for x in manifest) == 1
    html = (PRIVATE / by_name['atlanta-official']['rawFile']).read_bytes()
    document = Document(html).root
    assert any(n.tag == 'base' and n.attrs.get('href') == './cdn/33/' for n in document.walk())
    mime_body = Document((PRIVATE / by_name['atlanta-app-base']['rawFile']).read_bytes()).root.text()
    assert 'does not accept the MIME type' in mime_body
    assert by_name['atlanta-app-mime']['mimeCorrectionOfSequence'] == 5
    assert by_name['atlanta-app-mime']['url'] == by_name['atlanta-app-base']['url']
    layers = json.loads((PRIVATE / by_name['atlanta-open-layers']['rawFile']).read_text())
    assert len(layers['layers']) == 35
    special = next(x for x in layers['layers'] if x['id'] == 24)
    fields = {x['name']: x for x in special['fields']}
    assert special['name'] == 'ZoningSpecialUsePermits'
    assert fields['DATE_APP']['alias'] == 'Date of Approval'
    assert not any('building_permit' in x['name'].lower() for x in layers['layers'])
    snapshot = BASE / 'source-config-20261211.json'
    registry = json.loads(snapshot.read_text())['rows'][0]['registry']
    source = next(s for s in registry['sources'] if s['id'] == 23)
    assert (source['key'], source['version'], source['kind'], source['permission']) == ('us-ga-atlanta-permit-tracker', 1, 'PUBLIC_SEARCH', 'REVIEW_REQUIRED')
    assert any(x['id'] == 21 and x['key'] == 'US:GA:CITY:ATLANTA' for x in registry['regions'])
    through = datetime.fromisoformat(stop['observedAt']).date() + timedelta(days=1)
    since = through - timedelta(days=30)
    script = BASE / (PREFIX + '.read.py')
    ast.parse(script.read_text())
    result = {
        'schemaVersion': 1, 'evidenceLabel': 'OBSERVED raw HTTP/metadata; official web-only discovery separated; OUR DESIGN next-version candidate',
        'scope': 'Task150 one registered city; this evidence is not another status ledger or a completed city integration',
        'selectedCity': {'regionId': 21, 'regionKey': 'US:GA:CITY:ATLANTA', 'sourceId': 23,
            'sourceKey': source['key'], 'sourceVersion': 1, 'currentKind': 'PUBLIC_SEARCH', 'currentPermission': 'REVIEW_REQUIRED'},
        'selectionBasis': 'Official registered GIS documentation describes an exportable tracker including submitted/in-review/issued states; prior gis.atlantaga.gov robots404 and no403. Providence Viewpoint old403 not retried. Portland/Albuquerque repeated transport failures and known services/services1/services2 origins avoided.',
        'requestedApplicationWindow': {'sinceInclusive': since.isoformat(), 'throughExclusive': through.isoformat(), 'days': 30, 'actualRecordQueryExecuted': False},
        'outcome': 'STOPPED_BEFORE_APPLICATION_RECORDS',
        'stop': {'origin': 'https://services5.arcgis.com', 'url': stop['url'], 'status': 403,
            'observedAt': stop['observedAt'], 'rawHash': stop['rawHash'], 'bytes': 11,
            'reason': 'Current robots HTTP403; policy unavailable, not parsed Disallow. No FeatureServer metadata/query or post-denial alternative request occurred.'},
        'actualRawEvidence': {'gisOriginRobots': 404, 'officialShell': 200,
            'openDataService': {'url': by_name['atlanta-open-layers']['url'], 'layers': 35, 'metadataCompleteForThisService': True,
                'isBuildingApplicationTracker': False, 'containsGeometryPlanningSpecialUseNotConstructionIntake': True,
                'dangerousDateField': {'layerId': 24, 'layerName': special['name'], 'field': 'DATE_APP', 'alias': 'Date of Approval', 'rejectedAsApplicationDate': True},
                'auditDatesNotApplicationDates': ['CREATED_DATE', 'LAST_EDITED_DATE']},
            'publicClientPath': {'htmlBaseHref': './cdn/33/',
                'wrongBaseAsset404': 'Initial parser missed HTMLbase, requested /jimu-core/init.js once; path never retried. An overbroad origin guard prevented /index.js before HTTP. Reader was corrected to distinguish asset404 from access403 and enforce no URL replay.',
                'mime406': 'Same actually published /cdn/33/index.js returned406 explicitly because client did not accept MIME. One Accept-only correction added JavaScript and returned200; no URL/host/auth/cookie/proxy change.',
                'rootConfig': 'Public/config.json200 is a legacy WebAppBuilder config without permit endpoint links. It is not accepted as active tracker configuration or current permit evidence.'}},
        'discoveredPermitService': {'url': 'https://services5.arcgis.com/5RxyIIJ9boPdptdo/ArcGIS/rest/services/Building_Permit_latest/FeatureServer',
            'evidence': 'Official ArcGIS item/service search result only; no raw body from service in this package',
            'itemUrl': 'https://www.arcgis.com/home/item.html?id=05f2290a1fb1409288963bb880b2f222',
            'officialRelationship': 'Item description identifies official building permit data for the tracker at gis.atlantaga.gov; current raw lineage/configuration binding not established.',
            'webReportedItemUpdated': '2026-01-29', 'webTimestampIsApplicationFreshnessProof': False,
            'rawMetadataStatus': 'NOT_RUN_ACCESS_STOP', 'rawRecordStatus': 'NOT_RUN_ACCESS_STOP'},
        'recordCount': None, 'recentApplicationCount': None, 'qualifiedStorefrontCandidates': None,
        'applicationDateSemantics': 'NOT_VERIFIED', 'descriptionScope': 'NOT_READ_FROM_APPLICATION_RECORDS',
        'originalContactFields': {'applicant': 'NOT_RUN', 'contractor': 'NOT_RUN', 'owner': 'NOT_RUN', 'phone': 'NOT_RUN', 'email': 'NOT_RUN'},
        'primarySurfaces': {'DETAIL': 'NOT_RUN', 'CONTACTS': 'NOT_RUN', 'ATTACHMENTS': 'NOT_RUN'},
        'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN', 'supplierSelection': 'UNKNOWN',
        'permission': {'source23Unchanged': 'REVIEW_REQUIRED', 'datasetReuseLicense': 'NOT_ESTABLISHED',
            'officialItemWebNoSpecialRestrictionsNotApproval': True, 'noOutreachConsent': True},
        'budget': {'ordinaryHttpLimit': 12, 'ordinaryGetAttempts': 10, 'httpResponses': 10, 'unused': 2,
            'sameUrlAcceptCorrectionRequests': 1, 'asset404Retries': 0, 'requestsAfterServices5Denial': 0,
            'preventedByLocalGuardBeforeNetwork': 1, 'webDocumentationToolCallsSeparatelyAllowed': 5,
            'webSearchQueries': 8, 'webOpenOperations': 1},
        'requestProofs': [{k: e[k] for k in ('sequence', 'kind', 'url', 'observedAt', 'status', 'bytes', 'rawHash', 'outcome')} for e in manifest],
        'nextOwner': 'parent Discovery source owner',
        'nextGate': 'No further request to the denied origin in this task. An independently allowed source/access recovery plus verified actual application date, complete current commercial renovation scope, record/site/unit and original-role/contact evidence is required. Do not spend the remaining budget on alternate hosts or report zero opportunities.',
        'verification': {'command': 'PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/next-city-20261211.verify.py',
            'exitCode': 0, 'rawHashesVerified': 10, 'sourceVersionVerified': True, 'privatePermissions': '0700/0600',
            'assertions': ['12request bound', 'services5 denial is final request', 'all downstream NOT_RUN', 'DATE_APP actual alias rejected', 'no record counts fabricated', 'MIME and HTMLbase failures preserved']},
        'inputHashes': {'snapshot': digest(snapshot), 'privateManifest': digest(manifest_path), 'reader': digest(script)},
        'databaseReads': 0, 'databaseWrites': 0, 'gitOperations': 0, 'branchCreates': 0,
        'sharedSourceEdits': 0, 'ledgerEdits': 0, 'sourcesActivated': 0, 'contactsPublished': 0, 'outreach': 0,
    }
    proposal = {'schemaVersion': 1, 'evidenceLabel': 'OUR DESIGN; nonexecutable version-review candidate',
        'existingSourceId': 23, 'existingSourceKey': source['key'], 'existingVersion': 1, 'versionProposal': 2,
        'sourceKind': 'PUBLIC_SEARCH', 'statusProposal': 'PAUSED', 'permissionProposal': 'REVIEW_REQUIRED',
        'regionId': 21, 'regionKey': 'US:GA:CITY:ATLANTA', 'existingSourceChanged': False,
        'observedOfficialOrigin': 'https://gis.atlantaga.gov',
        'candidateDatasetEndpoint': result['discoveredPermitService']['url'],
        'endpointBindingEvidenceStatus': 'WEB_ONLY_NOT_RAW_APP_BOUND',
        'originAccessGate': result['stop'], 'scanRecipe': None, 'candidateRule': None, 'primaryContactRecipe': None,
        'applicationDateField': None, 'idField': None, 'contactFieldMappings': None,
        'autoRefresh': False, 'earlyLeadReady': False, 'activationAllowed': False, 'executionAllowed': False,
        'rejectedNearbyLayer': result['actualRawEvidence']['openDataService']['dangerousDateField'],
        'commonConnectorReuse': 'Potential ArcGIS FeatureServer support exists, but schema/date/permissions/current records are unverified; this is not an installed source or accepted application recipe.',
        'nextGate': result['nextGate'], 'evidence': '.scratch/discovery-task-150/next-city-20261211.json'}
    save(BASE / (PREFIX + '.json'), result)
    save(BASE / (PREFIX + '.source-proposal.json'), proposal)
    print(json.dumps({'exitCode': 0, 'rawHashesVerified': 10, 'httpAttempts': 10, 'limit': 12,
        'planningLayersAudited': 35, 'actualApplicationRecords': 'NOT_RUN_ACCESS_STOP',
        'services5Terminal403': True, 'requestsAfterDenial': 0, 'networkDuringVerification': 0,
        'reportHash': digest(BASE / (PREFIX + '.json'))}))


if __name__ == '__main__':
    main()
