"""Offline official primary-source field/link audit; never output raw values."""
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlencode
import json
import os
import re

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / 'private/discovery-contact-review-20261205'
OUT = BASE / 'task150-primary-source-fields-20261209'
REPORT = ROOT / '.scratch/discovery-task-150/primary-source-fields-20261209.json'


def digest(raw):
    return 'sha256:' + sha256(raw).hexdigest()


def metadata(key, path, capture):
    source = ROOT / path
    raw = source.read_bytes()
    assert digest(raw) == capture['rawHash'] and capture['status'] == 200
    value = json.loads(raw)
    target = OUT / (key + '.metadata.response')
    with os.fdopen(os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as handle:
        handle.write(raw)
    fields = [{'field': c['fieldName'], 'label': c.get('name'), 'type': c.get('dataTypeName')}
              for c in value['columns'] if not c['fieldName'].startswith(':')]
    return {'key': key, 'datasetId': value['id'], 'fieldCount': len(fields),
            'declaredLicenseId': value.get('licenseId'), 'fields': fields,
            'metadataEvidence': {**capture, 'originalPrivateFile': path,
                                 'auditPrivateFile': str(target.relative_to(ROOT)), 'bytes': len(raw)}}


def group(key, role, names=(), organization=(), role_field=None, licenses=(), phones=(), emails=()):
    return {'groupKey': key, 'sourceRole': role, 'sourceRoleField': role_field,
            'nameFields': list(names), 'organizationFields': list(organization),
            'licenseFields': list(licenses), 'phoneFields': list(phones), 'emailFields': list(emails),
            'archivePolicy': 'DIRECT_ORIGINAL_RECORD_NO_CONFIDENCE_SCORE',
            'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN', 'supplierSelection': 'UNKNOWN',
            'doNotInferTenantOrBuyer': True}


def main():
    if REPORT.exists() or OUT.exists():
        raise SystemExit('EXISTING_AUDIT_EVIDENCE_NOT_OVERWRITTEN')
    OUT.mkdir(mode=0o700)
    old = json.loads((BASE / 'task150-source-probe/metadata-manifest.json').read_text())
    specs = [
        ('NYC', 'us-ny-nyc-dob-now-job-application-filings', 'task150-source-probe/us-ny-nyc-dob-now-job-application-filings-metadata.response'),
        ('SEATTLE', 'WA-SEATTLE-BUILDING-PERMITS', 'task150-source-probe/WA-SEATTLE-BUILDING-PERMITS-metadata.response'),
        ('CHICAGO', 'us-il-chicago-issued-permits', 'task150-source-probe/us-il-chicago-issued-permits-metadata.response'),
        ('LA_ISSUED_SECONDARY', 'us-ca-los-angeles-issued-building', 'task150-source-probe/us-ca-los-angeles-issued-building-metadata.response'),
    ]
    sources = {}
    for city, key, path in specs:
        m = old[key]
        sources[city] = metadata(key, 'private/discovery-contact-review-20261205/' + path,
                                 {'url': m['url'], 'status': m['http_status'], 'observedAt': m['observed_at'],
                                  'rawHash': 'sha256:' + m['raw_hash']})
    la = next(row for row in json.loads((BASE / 'task150-additional-city-review-20261207/la/requests.json').read_text())
              if row['name'] == 'source-metadata')
    sources['LA'] = metadata('us-ca-los-angeles-submitted-building', la['rawPath'],
                              {key: la[key] for key in ('url', 'status', 'observedAt', 'rawHash')})
    for label, name in [('NYC_SIGN_SECONDARY', 'sign-filings-metadata'), ('NYC_BIS_SECONDARY', 'legacy-job-filings-metadata')]:
        item = next(row for row in json.loads((BASE / 'task150-nyc-source-review-v2/requests.json').read_text()) if row['name'] == name)
        sources[label] = metadata(label.lower(), item['path'],
                                  {key: item[key] for key in ('url', 'status', 'observedAt', 'rawHash')})

    sources['NYC'].update(
        endpoint='https://data.cityofnewyork.us/resource/w9ak-ipjd.json', recordIdField='job_filing_number',
        applicationDateField='filing_date', siteFields=['house_no', 'street_name', 'borough', 'bin', 'block', 'lot'],
        unitFields=['work_on_floor', 'apt_condo_no_s'],
        groups=[group('applicant', 'APPLICANT', ['applicant_first_name', 'applicants_middle_initial', 'applicant_last_name'],
                      ['applicant_business_name'], 'applicant_professional_title', ['applicant_license']),
                group('filing_representative', 'FILING_REPRESENTATIVE',
                      ['filing_representative_first_name', 'filing_representative_middle_initial', 'filing_representative_last_name'],
                      ['filing_representative_business_name']),
                group('property_owner', 'PROPERTY_OWNER', ['owner_first_name', 'owner_last_name'],
                      ['owner_s_business_name'], 'owner_type')],
        addressFieldCaution='city/state/zip are APPLICANT contact-address fields, not project site fields; retain borough/postcode/site address separately',
        originalDetail={'status': 'NOT_RUN', 'publishedEntryUrl': 'http://www.nyc.gov/dobnow',
                        'entryEvidenceFile': 'private/discovery-contact-review-20261205/task150-nyc-policy/dob-official-dataset-directory.response',
                        'entryEvidenceHash': 'sha256:cf99ef73866ff9b5aa7b88ebb0b3c18902bc1034af0aa8fce8179950d9f67714',
                        'perRecordLinkField': None, 'contactsTabStatus': 'NOT_RUN', 'attachmentsStatus': 'NOT_RUN',
                        'reason': 'Saved official directory supplies entry only; no exact filing detail/Contacts/attachment response established here'},
        targetFieldReadStatus='NOT_RUN', historicalTargetCount=2)
    sources['SEATTLE'].update(
        endpoint='https://data.seattle.gov/resource/76t5-zqzr.json', recordIdField='permitnum', applicationDateField='applieddate',
        siteFields=['originaladdress1', 'originalcity', 'originalstate', 'originalzip'], unitFields=[],
        groups=[group('contractor_company', 'CONTRACTOR', organization=['contractorcompanyname'])],
        originalDetail={'status': 'NOT_RUN', 'publishedRecordLinkField': 'link.url',
                        'linkSemantics': 'Metadata: full details and current status on SDCI website',
                        'observedUrlPattern': 'https://services.seattle.gov/portal/customize/LinkToRecord.aspx?altId={permitnum}',
                        'patternProvenBySavedRows': True, 'contactsTabStatus': 'NOT_RUN', 'attachmentsStatus': 'NOT_RUN',
                        'followPolicy': 'Use the exact original row link.url; do not construct or replay authenticated state'},
        targetFieldReadStatus='NOT_RUN', historicalTargetCount=3)
    sources['CHICAGO'].update(
        endpoint='https://data.cityofchicago.org/resource/ydr8-5enu.json', recordIdField='permit_', applicationDateField='application_start_date',
        siteFields=['street_number', 'street_direction', 'street_name', 'pin_list'], unitFields=[],
        groups=[group('contact_' + str(i), 'SOURCE_RECORDED_PERMIT_CONTACT', ['contact_' + str(i) + '_name'],
                      role_field='contact_' + str(i) + '_type') for i in range(1, 16)],
        rolePolicy='Preserve exact contact_N_type with each paired contact_N_name; PROPERTY_OWNER/CONTRACTOR/APPLICANT only if explicit in that source role. Missing or unfamiliar role stays SOURCE_RECORDED_PERMIT_CONTACT; never buyer.',
        originalDetail={'status': 'NOT_RUN', 'publishedEntryUrl': 'http://www.chicago.gov/permit',
                        'entryEvidenceJsonPath': '$.description', 'perRecordLinkField': None,
                        'contactsTabStatus': 'NOT_RUN', 'attachmentsStatus': 'NOT_RUN',
                        'reason': 'Official metadata links general permit entry, not an exact record or document'},
        targetFieldReadStatus='NOT_RUN', historicalTargetCount=1)
    sources['LA'].update(
        endpoint='https://data.lacity.org/resource/gwh9-jnip.json', recordIdField='permit_nbr', applicationDateField='submitted_date',
        siteFields=['primary_address', 'zip_code', 'pin_nbr', 'apn'], unitFields=['primary_address'],
        unitParser='los_angeles_storefront.permit_address; preserve explicit/trailing known suffix suite', groups=[],
        nonContactFields=['business_unit'],
        originalDetail={'status': 'NOT_RUN', 'perRecordLinkField': None,
                        'contactsTabStatus': 'NOT_RUN', 'attachmentsStatus': 'NOT_RUN',
                        'reason': 'Submitted dataset has no published detail URL or Contacts/attachment fields; do not invent LADBS document paths'},
        targetFieldReadStatus='SCHEMA_HAS_NO_DEDICATED_CONTACT_FIELDS', historicalTargetCount=17,
        noContactsConclusionAllowed=False)
    sources['NYC_SIGN_SECONDARY'].update(
        endpoint='https://data.cityofnewyork.us/resource/nyis-y4yr.json', recordIdField=['job__', 'doc__'],
        groups=[group('property_owner', 'PROPERTY_OWNER', ['owner_s_first_name', 'owner_s_last_name'],
                      role_field='owner_type', phones=['owner_s__phone__']),
                group('applicant', 'APPLICANT', ['applicant_s_first_name', 'applicant_s_last_name'],
                      role_field='applicant_professional_title', licenses=['applicant_license__'])],
        relationPolicy='Secondary sign record only. Match its real record/address/floor/suite/permit relation before attaching to an application; BIN/building-only relation is insufficient for tenant/buyer ownership.',
        targetFieldReadStatus='NOT_RUN', originalDetail={'contactsTabStatus': 'NOT_RUN', 'attachmentsStatus': 'NOT_RUN'})
    sources['NYC_BIS_SECONDARY'].update(
        endpoint='https://data.cityofnewyork.us/resource/ic3t-wcy2.json', recordIdField=['job__', 'doc__'],
        groups=[group('applicant', 'APPLICANT', ['applicant_s_first_name', 'applicant_s_last_name'],
                      role_field='applicant_professional_title', licenses=['applicant_license__']),
                group('property_owner', 'PROPERTY_OWNER', ['owner_s_first_name', 'owner_s_last_name'],
                      ['owner_s_business_name'], 'owner_type')],
        targetFieldReadStatus='NOT_RUN',
        relationPolicy='Legacy BIS job table is not the DOB NOW application table; no name/site-only cross-system merge',
        originalDetail={'contactsTabStatus': 'NOT_RUN', 'attachmentsStatus': 'NOT_RUN'})
    sources['LA_ISSUED_SECONDARY'].update(groups=[], nonContactFields=['business_unit'],
        relationPolicy='Issued companion also has no dedicated contact/link fields; never substitute issue day for original submitted day',
        targetFieldReadStatus='SCHEMA_HAS_NO_DEDICATED_CONTACT_FIELDS')

    # Verify every proposed mapping against exact stored official field names.
    mapping_count = 0
    for item in sources.values():
        available = {field['field'] for field in item['fields']}
        item['dedicatedPhoneFields'] = sorted(field for field in available if re.search('phone|telephone|mobile', field, re.I))
        item['dedicatedEmailFields'] = sorted(field for field in available if re.search('email|e_mail', field, re.I))
        item['attachmentOrContactLinkFields'] = sorted(field for field in available if re.search('attach|document|url|link', field, re.I))
        for contact in item['groups']:
            mapped = contact['nameFields'] + contact['organizationFields'] + contact['licenseFields'] + contact['phoneFields'] + contact['emailFields']
            if contact['sourceRoleField']: mapped.append(contact['sourceRoleField'])
            assert set(mapped) <= available, 'MAPPING_FIELD_MISSING'
            mapping_count += len(mapped)
        item['metadataJsonPathTemplate'] = '$.columns[?(@.fieldName=="{sourceField}")]'
        item['fieldEvidencePathTemplate'] = '$[{exactRowIndex}].{sourceField}'
        item['prioritizedFields'] = sorted({field for contact in item['groups']
                                            for part in ('nameFields', 'organizationFields', 'phoneFields', 'emailFields', 'licenseFields')
                                            for field in contact[part]} |
                                           {contact['sourceRoleField'] for contact in item['groups'] if contact['sourceRoleField']})
        item['ignoreMetadataCachedContents'] = True
        item['sourcePermissionMustBeCheckedAtRead'] = True
    seattle_dir = BASE / 'task150-seattle-repeatable-db-20261207'
    captures = json.loads((seattle_dir / 'requests.json').read_text())
    assert isinstance(captures, list)
    seattle_raw = next(path for path in seattle_dir.glob('*.response')
                       if path.name.startswith('816271f3'))
    raw = seattle_raw.read_bytes(); rows = json.loads(raw)
    row_capture = next(item for item in captures if item.get('rawHash') == digest(raw))
    assert row_capture['status'] == 200
    seattle_links = []
    for index, row in enumerate(rows):
        if row.get('permitnum') in ('7163828-CN', '7167951-CN', '7170560-CN'):
            url = row.get('link', {}).get('url')
            assert isinstance(url, str) and url == 'https://services.seattle.gov/portal/customize/LinkToRecord.aspx?altId=' + row['permitnum']
            seattle_links.append({'recordId': row['permitnum'], 'url': url, 'jsonArrayIndex': index,
                                  'sourceField': 'link.url', 'rawHash': digest(raw),
                                  'observedAt': row_capture['observedAt'], 'sourceRequestUrl': row_capture['url'],
                                  'rawPath': str(seattle_raw.relative_to(ROOT)), 'detailReadStatus': 'NOT_RUN'})
    assert len(seattle_links) == 3
    sources['SEATTLE']['originalDetail']['exactSavedRecordLinks'] = seattle_links
    prior_selects = [
        ('NYC', BASE / 'task150-nyc-source-review-v2/exact-B01493325-I1.response'),
        ('NYC', BASE / 'task150-nyc-source-review-v2/initial-gc-cohort-rows.response'),
        ('SEATTLE', seattle_raw),
    ]
    selection_gaps = []
    for city, path in prior_selects:
        raw = path.read_bytes(); rows = json.loads(raw)
        observed_fields = {key for row in rows for key in row}
        direct = {field for group in sources[city]['groups'] for key in ('nameFields', 'organizationFields', 'phoneFields', 'emailFields') for field in group[key]}
        selection_gaps.append({'city': city, 'rawPath': str(path.relative_to(ROOT)), 'rawHash': digest(raw),
                               'rowCount': len(rows), 'contactFieldsActuallyPresent': sorted(direct & observed_fields),
                               'metadataContactFieldsNotSelected': sorted(direct - observed_fields),
                               'absenceIsSelectionGapNotNoContactClaim': True})
    private_index = {'sourceEvidence': [item['metadataEvidence'] for item in sources.values()],
                     'publishedSeattleLinks': seattle_links, 'priorSelectionGaps': selection_gaps,
                     'rawValuesExtracted': False, 'httpRequests': 0, 'cloudWrites': 0}
    with os.fdopen(os.open(OUT / 'evidence-index.private.json', os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as handle:
        json.dump(private_index, handle, indent=2)
    report = {'status': 'IN_REVIEW', 'label': 'OBSERVED_SAVED_METADATA_AND_LINKS',
              'verifiedAt': datetime.now(timezone.utc).isoformat(),
              'goalContract': 'Original application/Contacts/public attachment records directly archived without confidence score; no buyer/reachability claim',
              'scope': 'NYC_SEATTLE_CHICAGO_LA_PRIMARY_SOURCE_FIELDS',
              'historicalFourCityTargetCount': 23, 'historicalSharedLeadCountReference': 28,
              'historicalCountIsNotCurrentDatabaseReadback': True,
              'metadataSourcesVerified': len(sources), 'mappedSourceFieldsVerified': mapping_count,
              'sources': sources, 'priorSelectionGaps': selection_gaps,
              'directPrimaryContactsReadOrArchived': 0, 'httpRequests': 0, 'cloudReads': 0, 'cloudWrites': 0,
              'noPeopleNamesPhoneEmailValuesInPublicOutputs': True,
              'noSchemaCodeLedgerChanges': True,
              'verification': {'command': 'PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/primary-source-fields-20261209.py',
                               'exitCode': 0, 'metadataHashChecks': len(sources),
                               'fixedMappingsAllExistInSavedMetadata': True, 'exactSeattleDetailLinksObserved': 3,
                               'metadataCacheContentsNotUsedAsPermitValues': True},
              'remaining': ['Exact target contact field reads NOT_RUN; no successful current read claimed',
                            'Original detail Contacts/attachments NOT_RUN for these four cities; no global no-contacts conclusion',
                            'No 403/robots/tenant controls bypassed or re-probed',
                            'Preserve original role separately from buyer/current-tenant identity; external fallback runs only after actual missing-field result',
                            'Source metadata schema snapshots date from previous captures; runner must fail closed on drift']}
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps({'status': report['status'], 'metadataSourcesVerified': len(sources),
                      'mappedSourceFieldsVerified': mapping_count, 'savedSeattleDetailLinks': len(seattle_links),
                      'httpRequests': 0, 'cloudWrites': 0, 'rawPeopleOrContactValuesOutput': 0}))


if __name__ == '__main__':
    main()
