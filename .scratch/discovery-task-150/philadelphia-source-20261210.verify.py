"""Offline Philadelphia Carto schema/role audit; no network, DB or Git."""
import ast
from datetime import datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import stat
import sys
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / '.scratch/discovery-task-150'
PRIVATE = ROOT / 'private/discovery-contact-review-20261205/task150-philadelphia-20261210'
PREFIX = 'philadelphia-source-20261210'
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from primary_application_fields import Document


def digest(path):
    return 'sha256:' + sha256(path.read_bytes()).hexdigest()


def write_or_compare(path, value, private=False):
    if path.exists():
        assert json.loads(path.read_text()) == value, 'AUDIT_CHANGED_REVIEW_REQUIRED:' + path.name
    elif private:
        with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as handle:
            json.dump(value, handle, ensure_ascii=False, indent=2)
            handle.write('\n')
    else:
        path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')


def main():
    manifest_path = PRIVATE / 'requests.private.json'
    manifest = json.loads(manifest_path.read_text())
    assert len(manifest) == 9 and sum(x['httpResponseReceived'] for x in manifest) == 9
    assert all(x['method'] == 'GET' for x in manifest)
    assert all(x['status'] == 200 for x in manifest if x['sequence'] <= 6)
    assert manifest[6]['status'] == 404 and manifest[7]['status'] == 200
    assert manifest[8]['status'] == 403 and manifest[8]['terminal'] is True
    assert manifest[8]['url'] == 'https://data.phila.gov/robots.txt'
    assert stat.S_IMODE(PRIVATE.stat().st_mode) == 0o700
    assert stat.S_IMODE(manifest_path.stat().st_mode) == 0o600
    by_name = {x['name']: x for x in manifest}
    for item in manifest:
        assert urlsplit(item['url']).hostname not in ('eclipse.phila.gov', 'services.arcgis.com')
        body = (PRIVATE / item['rawFile']).read_bytes()
        assert digest(PRIVATE / item['rawFile']) == item['rawHash'] and len(body) == item['bytes']
        assert stat.S_IMODE((PRIVATE / item['rawFile']).stat().st_mode) == 0o600
        moment = datetime.fromisoformat(item['observedAt'])
        assert moment.utcoffset().total_seconds() == 0 and moment <= datetime.now(timezone.utc)

    def payload(name):
        return json.loads((PRIVATE / by_name[name]['rawFile']).read_text())

    catalog = Document((PRIVATE / by_name['catalog']['rawFile']).read_bytes()).root
    public_links = [{'label': n.text(), 'url': n.attrs.get('href', '')}
        for n in catalog.walk() if n.tag == 'a']
    export = next(x for x in public_links if x['label'] == 'L&I Building & Zoning Permits - 2025 to 2027 (CSV)')
    assert urlsplit(export['url']).netloc == 'phl.carto.com'
    assert urlsplit(export['url']).path == '/api/v2/sql'
    published_sql = parse_qs(urlsplit(export['url']).query)['q'][0]
    assert 'FROM permits' in published_sql and 'permitissuedate' in published_sql
    assert 'TERMS OF USE' in catalog.text() and 'City of Philadelphia License' in catalog.text()
    metadata = payload('carto-schema')
    fields = metadata['fields']
    assert len(fields) == 48 and metadata['rows'] == [] and metadata['total_rows'] == 0
    assert not any(re.search(r'applic.*date|date.*applic|received|submitt|phone|email', name, re.I) for name in fields)
    assert all(name in fields for name in ('permitissuedate', 'applicanttype', 'contractorname', 'opa_owner', 'address', 'unit_num', 'permitnumber', 'cartodb_id'))
    sample = payload('carto-sample')
    rows = sample['rows']
    assert len(rows) == 3 and sample['total_rows'] == 3
    assert all(x['status'] == 'Issued' and x['commercialorresidential'] == 'Commercial' for x in rows)
    assert all('2026-11-11' <= x['permitissuedate'][:10] < '2026-12-11' for x in rows)
    assert sum(bool(x['contractorname']) for x in rows) == 2
    assert sum(bool(x['opa_owner']) for x in rows) == 3
    aggregate = payload('carto-aggregate')['rows']
    assert len(aggregate) == 1 and aggregate[0]['records'] == 1040
    assert aggregate[0]['contractor_rows'] == 904 and aggregate[0]['property_owner_rows'] == 958
    sample_sql = parse_qs(urlsplit(by_name['carto-sample']['url']).query)['q'][0]
    aggregate_sql = parse_qs(urlsplit(by_name['carto-aggregate']['url']).query)['q'][0]
    assert all('FROM permits' in x and 'permitissuedate' in x and 'applicationdate' not in x for x in (sample_sql, aggregate_sql))
    assert sample_sql.endswith('LIMIT 3')

    # Actual names remain private. These are name-only source observations, not
    # verified people, tenant matches, contact channels or procurement authority.
    subjects = []
    for index, row in enumerate(rows):
        for field, role in [('contractorname', 'CONTRACTOR'), ('opa_owner', 'OPA_PROPERTY_OWNER')]:
            if row.get(field):
                subjects.append({'sourceRecordId': row['permitnumber'], 'posseJobId': row['posse_jobid'],
                    'address': row['address'], 'unitType': row['unit_type'], 'unit': row['unit_num'],
                    'sourceRole': role, 'sourceField': field, 'nameOrBusiness': row[field],
                    'fieldSelector': '$.rows[' + str(index) + '].' + field,
                    'sourceUrl': by_name['carto-sample']['url'], 'observedAt': by_name['carto-sample']['observedAt'],
                    'rawHash': by_name['carto-sample']['rawHash'], 'permission': 'PUBLIC_READ_RESEARCH_ONLY_REVIEW_REQUIRED_FOR_REUSE',
                    'phone': None, 'email': None, 'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN',
                    'supplierSelection': 'UNKNOWN', 'leadBinding': 'NOT_ESTABLISHED',
                    'lineageLimit': 'opa_owner is an OPA-labelled property-owner field, not proof of the original permit applicant or current tenant.' if field == 'opa_owner' else 'Source-recorded contractor only, not current tenant or procurement authority.'})
    assert len(subjects) == 5
    write_or_compare(PRIVATE / 'source-role-observations.private.json', {'subjects': subjects,
        'originalContactChannels': 0, 'confidenceCalculated': False,
        'sourceDetailStatus': 'NOT_RUN', 'contactsStatus': 'NOT_RUN', 'attachmentsStatus': 'NOT_RUN'}, private=True)

    snapshot = BASE / 'source-config-final-20261210.json'
    registry = json.loads(snapshot.read_text())['rows'][0]['registry']
    versions = sorted([s for s in registry['sources'] if s['key'] == 'PA-PHILADELPHIA-ECLIPSE'], key=lambda x: x['version'])
    assert [(s['id'], s['version']) for s in versions] == [(86, 1), (286, 2)]
    script = BASE / (PREFIX + '.read.py')
    ast.parse(script.read_text())
    raw_names = ('carto-schema', 'carto-sample', 'carto-aggregate')
    report = {
        'schemaVersion': 1, 'evidenceLabel': 'OBSERVED current raw HTTP and schema; OUR DESIGN source candidate',
        'scope': 'Task150 Philadelphia independent public distribution audit; not a second ledger or complete city integration',
        'registeredRegion': {'id': 77, 'key': 'US:PA:CITY:PHILADELPHIA'},
        'existingSourceVersions': [{'id': s['id'], 'version': s['version'], 'key': s['key'], 'status': s['status'], 'permission': s['permission']} for s in versions],
        'currentLatestSourceId': 286, 'currentLatestSourceVersion': 2,
        'newDistribution': {'keyProposal': 'us-pa-philadelphia-issued-permits-carto',
            'publisher': 'City of Philadelphia, Department of Licenses and Inspections',
            'catalogUrl': by_name['catalog']['url'], 'catalogRawHash': by_name['catalog']['rawHash'],
            'publishedExport': export, 'publishedSql': published_sql,
            'endpoint': 'https://phl.carto.com/api/v2/sql', 'table': 'permits',
            'retrieval': 'Official raw catalog href -> same published Carto SQL endpoint/table -> bounded SELECT GET',
            'independentOriginFromEclipse': True, 'mirrorCountsAsIndependentCorroboration': False},
        'decision': {'outcome': 'ROLE_SUPPLEMENT_CANDIDATE_NOT_EARLY_APPLICATION_SOURCE',
            'earlyApplicationDiscoveryEligible': False,
            'reason': 'The complete current 48-field table schema has no application/received/submission date. permitissuedate is the observed date used by the official export; it cannot establish application recency. Denial/completion dates do not solve that gap.',
            'candidateStatus': 'DISCOVERED', 'permissionForProduction': 'REVIEW_REQUIRED',
            'activationAllowed': False, 'reusableForExactRecordRoleResearch': True,
            'doesNotProvePendingApplicationCoverage': True, 'sourceSourceRolesNotBuyers': True},
        'schema': {'fieldCount': len(fields), 'fields': fields,
            'applicationDateFields': [], 'dateFields': [k for k, v in fields.items() if v['type'] == 'date'],
            'applicant': {'typeField': 'applicanttype', 'nameField': None, 'phoneField': None, 'emailField': None},
            'contractor': {'nameField': 'contractorname', 'addressFields': [k for k in fields if k.startswith('contractor') and k != 'contractorname'], 'phoneField': None, 'emailField': None},
            'owner': {'nameField': 'opa_owner', 'role': 'OPA_PROPERTY_OWNER', 'phoneField': None, 'emailField': None,
                'limit': 'OPA-labelled property-owner context; not automatically the original applicant/current tenant.'}},
        'frozenIssueDateWindow': {'sinceInclusive': '2026-11-11', 'throughExclusive': '2026-12-11',
            'dateField': 'permitissuedate', 'dateType': fields['permitissuedate'],
            'applicationDateSemantics': 'NOT_AVAILABLE',
            'timeInterpretation': 'Raw UTC timestamps preserved; no claim that UTC calendar date equals the source local application day.'},
        'sample': {'recordCount': 3, 'rowLimit': 3, 'statuses': {'Issued': 3},
            'recordsWithContractorName': 2, 'recordsWithOpaOwner': 3, 'recordsWithApplicantType': 3,
            'nameOnlyRoleObservations': 5, 'phoneEmailChannelObservations': 0,
            'allPagesComplete': False, 'samplingIsWholeCityCoverage': False,
            'privateRoleObservations': str((PRIVATE / 'source-role-observations.private.json').relative_to(ROOT))},
        'aggregate': aggregate[0],
        'primarySurfaces': {'EXPORTED_RECORD': 'READ', 'FULL_APPLICATION_DETAIL': 'NOT_RUN', 'CONTACTS': 'NOT_RUN', 'PUBLIC_ATTACHMENTS': 'NOT_RUN',
            'channelAbsenceScope': 'No dedicated phone/email columns in this export, not proof that original detail/attachments contain no contacts.'},
        'permission': {'robots': 'Observed current policies allow the declared SignFlow UA for catalog/Carto API. Carto API disallows listed crawler UAs; no UA rotation occurred.',
            'catalogTermsObservedInRaw': True, 'declaredLicenseLabel': 'City of Philadelphia License',
            'basis': 'Official catalog explicitly publishes SQL API and download links, states retained City rights, as-is/no-warranty terms and user responsibility. No CC0/public-domain or outreach-consent claim.',
            'fullDynamicLicenseArticle': 'NOT_READ_DYNAMIC_CATALOG_SHELL_ONLY',
            'productionPermissionReviewRequired': True},
        'otherOriginResults': {'metadata.phila.gov': {'robots': 404, 'landing': 200, 'completeNarrativeMetadata': 'NOT_READ_DYNAMIC_KNACK_APP'},
            'data.phila.gov': {'robots': 403, 'originStopped': True, 'visualization': 'NOT_RUN',
                'preventedPostStopRead': 'Reader terminal guard raised ORIGIN_STOPPED_NO_RETRY before making any request.'},
            'services.arcgis.com': {'newRequests': 0, 'reason': 'Prior Raleigh robots403 preserved; permit-contractor API not read.'},
            'eclipse.phila.gov': {'newRequests': 0, 'reason': 'Existing ambiguous robots/JS shell not retried.'}},
        'budget': {'maximumNetworkOperations': 12, 'ordinaryGetAttempts': 9, 'httpResponses': 9,
            'priorWebDocumentationToolCalls': 2, 'conservativeCombinedOperations': 11, 'unused': 1,
            'retries': 0, 'preventedBeforeNetwork': 1,
            'priorAutomaticApprovalReviewFailure': '2026-12-10 usage-limit review could not complete; no process/network request was executed. Resumed only after parent instructed recovery.'},
        'requests': [{k: x[k] for k in ('sequence', 'kind', 'url', 'observedAt', 'status', 'bytes', 'rawHash', 'outcome', 'terminal')} for x in manifest],
        'rawFieldQueryProofs': [{'purpose': x, 'url': by_name[x]['url'], 'rawHash': by_name[x]['rawHash']} for x in raw_names],
        'nextOwner': 'parent Discovery source/catalog owner',
        'nextGate': 'Review candidate/source permission and exact-record role enrichment contract. Seek a separately allowed actual application stream if early discovery is required; never substitute issue date. Do not retry restricted visualization/ArcGIS/eCLIPSE paths. Original detail, Contacts and attachments remain separate work.',
        'verification': {'command': 'PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/philadelphia-source-20261210.verify.py',
            'exitCode': 0, 'rawHashesVerified': 9, 'metadataFieldsVerified': 48, 'privateModeChecks': '0700/0600',
            'assertions': ['Official catalog href binds exact API/table', 'Full schema and selected fields', 'Three-row private sample', 'Aggregate count/date scope', 'No role promotion/confidence', '403 terminal stop and no follow-up HTTP', 'Current286/v2 distinct from86/v1']},
        'inputHashes': {'snapshot': digest(snapshot), 'privateManifest': digest(manifest_path), 'reader': digest(script)},
        'databaseReads': 0, 'databaseWrites': 0, 'gitOperations': 0, 'branchCreates': 0,
        'sharedSourceEdits': 0, 'ledgerEdits': 0, 'sourcesActivated': 0, 'contactsPublished': 0, 'outreach': 0,
    }
    candidate = {
        'schemaVersion': 1, 'evidenceLabel': 'OUR DESIGN; unpublished source candidate only',
        'key': 'us-pa-philadelphia-issued-permits-carto', 'versionProposal': 1, 'statusProposal': 'DISCOVERED',
        'permissionProposal': 'REVIEW_REQUIRED', 'regionKey': 'US:PA:CITY:PHILADELPHIA',
        'publisher': 'City of Philadelphia, Department of Licenses and Inspections',
        'catalogUrl': by_name['catalog']['url'], 'endpoint': 'https://phl.carto.com/api/v2/sql',
        'publishedExportUrl': export['url'], 'platform': 'CARTO_SQL_API',
        'scope': 'Permit record role supplement; not an early application source',
        'earlyLeadReady': False, 'autoRefresh': False, 'activationAllowed': False,
        'normalGetRecipe': {'version': 1, 'table': 'permits', 'method': 'GET',
            'schemaQuery': parse_qs(urlsplit(by_name['carto-schema']['url']).query)['q'][0],
            'boundedSampleQuery': sample_sql, 'aggregateQuery': aggregate_sql,
            'publicationDateField': 'permitissuedate', 'applicationDateField': None,
            'idField': 'cartodb_id', 'recordIdField': 'permitnumber',
            'siteFields': ['addressobjectid', 'parcel_id_num', 'opa_account_num', 'address', 'unit_type', 'unit_num'],
            'roleFields': {'contractorname': 'CONTRACTOR', 'opa_owner': 'OPA_PROPERTY_OWNER'},
            'applicantTypeField': 'applicanttype', 'applicantNameField': None,
            'phoneFields': [], 'emailFields': [], 'fullOriginalSurfaces': 'NOT_RUN',
            'maxSampleRows': 3, 'sourceRoleValuesPrivateOnly': True, 'noConfidenceCalculation': True,
            'notApplicationScanRecipe': True},
        'connectorGap': 'Existing fixed_source_scan supports SOCRATA/ARCGIS/HTML_TABLE, not CARTO_SQL_API. This isolated normal-GET evidence proves no installed shared connector or worker. Do not add an application scanRecipe without an application date source.',
        'dedup': {'sourceIdentity': 'phl.carto.com + permits', 'originalPublisher': 'City of Philadelphia L&I',
            'catalogOrArcgisMirrorIsIndependentEvidence': False},
        'rolesAndLimits': report['schema'], 'permissionReview': report['permission'],
        'rawEvidence': '.scratch/discovery-task-150/philadelphia-source-20261210.json',
        'originalAuthorityReachabilitySupplier': 'UNKNOWN', 'outreachAllowed': False,
    }
    for suffix, value in [('json', report), ('recipe-candidate.json', candidate)]:
        path = BASE / (PREFIX + '.' + suffix)
        write_or_compare(path, value)
        assert not re.search(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', path.read_text())
    print(json.dumps({'exitCode': 0, 'rawHashesVerified': 9, 'fieldCount': 48,
        'applicationDateFields': 0, 'sampleRows': 3, 'issueWindowRecords': 1040,
        'nameOnlyRoleObservations': 5, 'earlyApplicationSource': False,
        'privatePermissionsVerified': True, 'networkOperationsDuringVerification': 0,
        'reportHash': digest(BASE / (PREFIX + '.json'))}))


if __name__ == '__main__':
    main()
