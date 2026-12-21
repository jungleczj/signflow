"""Offline Portland evidence validation; never imports the network runner."""
import ast
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import re
import stat

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / '.scratch/discovery-task-150'
PRIVATE = ROOT / 'private/discovery-contact-review-20261205/task150-portland-20261210'
PREFIX = 'portland-source-20261210'


def digest(path):
    return 'sha256:' + sha256(path.read_bytes()).hexdigest()


def main():
    config = BASE / 'source-config-final-20261210.json'
    registry = json.loads(config.read_text())['rows'][0]['registry']
    sources = [s for s in registry['sources'] if s['id'] == 84]
    assert len(sources) == 1
    source = sources[0]
    assert (source['key'], source['version'], source['permission']) == ('OR-PORTLAND-PERMIT-REPORTS', 1, 'REVIEW_REQUIRED')
    manifest = PRIVATE / 'requests.private.json'
    attempts = json.loads(manifest.read_text())
    assert len(attempts) == 1
    attempt = attempts[0]
    assert attempt['url'] == 'https://www.portlandmaps.com/robots.txt' and attempt['method'] == 'GET'
    assert attempt['kind'] == 'ROBOTS' and attempt['outcome'] == 'UNAVAILABLE'
    assert attempt['errorType'] == 'URLError' and attempt['terminal'] is True
    assert attempt['bytes'] == 0 and attempt['httpResponseReceived'] is False
    assert all(k not in attempt for k in ('status', 'rawHash', 'rawFile'))
    moment = datetime.fromisoformat(attempt['observedAt'])
    assert moment.utcoffset().total_seconds() == 0 and moment <= datetime.now(timezone.utc)
    assert stat.S_IMODE(PRIVATE.stat().st_mode) == 0o700
    assert stat.S_IMODE(manifest.stat().st_mode) == 0o600
    assert not list(PRIVATE.glob('*.response'))
    script = BASE / (PREFIX + '.read.py')
    ast.parse(script.read_text())
    assert 'NoRedirect()' in script.read_text() and 'len(entries) >= 8' in script.read_text()
    report = {
        'evidenceLabel': 'OBSERVED; no successful current source read',
        'sourceId': 84, 'sourceKey': source['key'], 'sourceVersion': 1,
        'regionKey': 'US:OR:CITY:PORTLAND',
        'sourcePermissionUnchanged': 'REVIEW_REQUIRED', 'sourceStatusUnchanged': source['status'],
        'registeredEntry': source['url'], 'recordEndpoint': None,
        'priorAccessAudit': {
            'observed403Found': False,
            'evidence': ['.scratch/discovery-task-150/portland-fixed-source-review-20261207.json',
                'private/discovery-contact-review-20261205/task150-portland-reports/requests.json',
                'private/discovery-contact-review-20261205/task150-source-probe/robots-manifest.json'],
            'outcome': 'Earlier robots attempts UNAVAILABLE; no saved successful maps policy/report body. Existing cumulative counters are not combined into a new unique-attempt count.',
        },
        'currentAttempt': {k: attempt[k] for k in ('observedAt', 'kind', 'method', 'outcome', 'errorType', 'bytes', 'httpResponseReceived')},
        'httpStatus': None, 'rawHash': None, 'rawProofReady': False,
        'requestBudget': {'maximum': 8, 'attempted': 1, 'httpResponses': 0, 'unused': 7, 'retries': 0},
        'outcome': 'STOPPED', 'reason': 'ROBOTS_TRANSPORT_UNAVAILABLE',
        'interpretation': 'No HTTP response. Neither HTTP403, parsed robots Disallow, login nor CAPTCHA was observed. TLS/proxy/DNS failure boundary is not diagnosed from URLError alone. Do not change host, tool, cookie, method or proxy to bypass this stop.',
        'surfaces': {k: 'NOT_RUN' for k in ('TERMS', 'REPORTS_MENU', 'COMMERCIAL_RECEIVED_REPORT', 'RECORD_DETAIL', 'CONTACTS', 'ATTACHMENTS')},
        'recordCount': None, 'qualifiedStorefrontLeadCount': None,
        'originalRoles': {k: 'NOT_OBSERVED' for k in ('OWNER', 'APPLICANT', 'CONTRACTOR')},
        'originalContactFields': {'name': 'NOT_RUN', 'phone': 'NOT_RUN', 'email': 'NOT_RUN'},
        'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN', 'supplierSelection': 'UNKNOWN',
        'dateSemantics': 'UNVERIFIED_FOR_CURRENT_COMMERCIAL_REPORT',
        'pagination': {'observed': False, 'allPagesComplete': False, 'continuation': None},
        'existingDifferentSource': {
            'evidence': '.scratch/discovery-task-150/portland-intake-summary.json',
            'officialUrl': 'https://www.portland.gov/ppd/documents/daily-permit-request-list/download',
            'rows': 75, 'sourceDateLabel': 'Submittal Date',
            'scope': 'Historical daily mixed intake queue; missing commercial/residential, work/use and entity scope. Municipal preissuance staff are not merchant buyers. It does not establish PortlandMaps commercial report/contact fields.',
        },
        'nextOwner': 'parent Discovery source owner',
        'nextGate': 'Independent allowed-access recovery evidence for the exact registered origin before a newly allocated run. Then observe reports menu, visible terms and commercial received/intake report, exact date semantics, complete pagination and published original detail/contact surfaces. No guessed export/private API endpoint.',
        'verification': {'command': 'PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/portland-source-20261210.verify.py',
            'exitCode': 0, 'checks': ['Exact source84/v1', 'One request only; terminal transport stop', 'UTC', 'No response/hash fabricated', 'Private0700/0600', 'NOT_RUN descendants', 'Read runner AST']},
        'inputHashes': {'registrySnapshot': digest(config), 'currentPrivateManifest': digest(manifest),
            'readScript': digest(script), 'priorPortlandReview': digest(BASE / 'portland-fixed-source-review-20261207.json')},
        'cloudWrites': 0, 'databaseReads': 0, 'databaseWrites': 0, 'authTenantReads': 0,
        'sourceActivations': 0, 'contactsPublished': 0, 'gitOperations': 0, 'sharedSourceEdits': 0,
    }
    candidate = {
        'evidenceLabel': 'OUR DESIGN; INCOMPLETE NONEXECUTABLE CONTRACT CANDIDATE',
        'sourceId': 84, 'sourceVersion': 1, 'sourceKey': source['key'],
        'origin': 'https://www.portlandmaps.com', 'entryUrl': source['url'],
        'executionAllowed': False, 'activationAllowed': False, 'reviewRequired': True,
        'scanRecipe': None, 'primaryContactRecipe': None,
        'officialGuide': {
            'url': 'https://www.portland.gov/ppd/public-records/research-recent-permit-applications-and-land-use-intakes',
            'evidenceBasis': 'Parent supplied official-guide web verification; not a new GET or record-schema observation by this package.',
            'reportedCapabilities': ['Filter reports', 'Export', 'Case number', 'Contractor', 'Date received', 'Status'],
        },
        'requiredObservedContract': [
            'A readable current robots policy or genuine404 at the registered origin; visible terms must then be checked.',
            'A commercial received/intake report href actually published in the reports menu, separate from issued permits.',
            'Exact published export control/URL and actual column names; no invented API route or identifier.',
            'Date received meaning and source-local nominal dates; never refresh application age from issued/updated/scraped time.',
            'Stable case number, address/building/unit and explicit business renovation/new-tenant work scope.',
            'Observed pagination/complete export bounds; partial or failure is not zero records.',
            'Actually published exact-record detail link; explicit OWNER/APPLICANT/CONTRACTOR fields kept as separate source roles.',
            'Original phone/email columns, Contacts and visible public attachments checked per exact case/site/unit with UTC and original-byte hash.',
        ],
        'canonicalDateField': None, 'canonicalIdField': None, 'commercialReportUrl': None,
        'exportUrl': None, 'detailUrlPattern': None, 'roleFieldMappings': None,
        'contactConfidenceCalculated': False, 'outreachAllowed': False,
        'stopEvidence': '.scratch/discovery-task-150/portland-source-20261210.json',
    }
    for suffix, value in [('json', report), ('recipe-candidate.json', candidate)]:
        path = BASE / (PREFIX + '.' + suffix)
        if path.exists():
            assert json.loads(path.read_text()) == value, 'EXISTING_REPORT_DIFFERS_REVIEW_BEFORE_REPLACEMENT'
        else:
            path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')
        assert not re.search(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', path.read_text())
    print(json.dumps({'exitCode': 0, 'requestAttempts': 1, 'httpResponses': 0,
        'descendantsNotRun': 6, 'rawHashFabricated': False, 'privatePermissionsVerified': True,
        'recipeExecutable': False, 'networkRequestsDuringVerification': 0,
        'reportHash': digest(BASE / (PREFIX + '.json'))}))


if __name__ == '__main__':
    main()
