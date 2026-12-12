"""PRIVATE historical license identity supplement; no IO, score or publication.

CONTACT NAME is a license-recorded label, not a permit applicant, owner or
current buyer. This fixed CSV contains no phone/email columns. Raw captures
remain private; sensitive demographic fields never enter the projection.
"""
from collections import Counter
import csv
from datetime import datetime,timedelta,timezone
from hashlib import sha256
import io
import re

RULE_VERSION='little-rock-business-license-fields-v1'
SOURCE_KEY='us-ar-little-rock-business-licenses-csv'
CSV_URL='https://littlerock.gov/wp-content/uploads/Business_Licenses_20260430.csv'
FIELDS=('LICENSE TYPE','LICENSE CLASSIFICATION','LICENSE CATEGORY','LICENSE NUMBER','BUSINESS NAME',
        'STREET ADDRESS','CITY','STATE','ZIP CODE','CONTACT NAME','GENDER','ETHNICITY','ACCOUNT START DATE','LOCATION')
_PROJECTED={'licenseType':'LICENSE TYPE','licenseClassification':'LICENSE CLASSIFICATION',
            'licenseCategory':'LICENSE CATEGORY','licenseNumber':'LICENSE NUMBER','businessSubject':'BUSINESS NAME',
            'address':'STREET ADDRESS','city':'CITY','stateCode':'STATE','postalCode':'ZIP CODE',
            'recordedContactName':'CONTACT NAME','businessStartSourceText':'ACCOUNT START DATE'}


def _text(value):
    return value.strip() if value.strip().upper() not in ('','-','NA','N/A','UNKNOWN','NULL','NONE') else None


def _norm(value):return ' '.join(re.findall(r'[A-Z0-9]+',value.upper()))


def _started(value):
    if value is None:return None
    for fmt in ('%m/%d/%Y','%m/%d/%Y %H:%M:%S','%m/%d/%Y %I:%M:%S %p','%Y-%m-%d'):
        try:return datetime.strptime(value,fmt).date().isoformat()
        except ValueError:pass
    return None


def parse_license_csv(body,capture):
    if (not isinstance(body,bytes) or not 0<len(body)<=16_000_000 or not isinstance(capture,dict)
            or capture.get('url')!=CSV_URL or type(capture.get('httpStatus')) is not int
            or capture['httpStatus']!=200 or capture.get('complete') is not True
            or capture.get('rawHash')!='sha256:'+sha256(body).hexdigest()):
        raise ValueError('LITTLE_ROCK_LICENSE_COMPLETE_CAPTURE_REQUIRED')
    try:
        moment=datetime.fromisoformat(capture['observedAt'].replace('Z','+00:00'))
        if moment.tzinfo is None or moment.utcoffset()!=timedelta(0) or moment>datetime.now(timezone.utc):raise ValueError()
    except (KeyError,TypeError,AttributeError,ValueError):
        raise ValueError('LITTLE_ROCK_LICENSE_UTC_REQUIRED') from None
    try:
        reader=csv.DictReader(io.StringIO(body.decode('utf-8-sig')),strict=True)
        if tuple(reader.fieldnames or ())!=FIELDS:raise ValueError('LITTLE_ROCK_LICENSE_SCHEMA_DRIFT')
        records=[]
        for index,row in enumerate(reader):
            if index>=100_000 or None in row or any(not isinstance(v,str) for v in row.values()):
                raise ValueError('LITTLE_ROCK_LICENSE_ROW_SHAPE_OR_LIMIT')
            if not _text(row['LICENSE NUMBER']):raise ValueError('LITTLE_ROCK_LICENSE_ID_REQUIRED')
            record={key:_text(row[field]) for key,field in _PROJECTED.items()}
            record.update(rowIndex=index,captureRecordKey='sha256:'+sha256(
                (SOURCE_KEY+'|'+capture['rawHash']+'|'+str(index)).encode()).hexdigest(),
                businessStartedOn=_started(record['businessStartSourceText']),
                fieldSelectors={key:'$csv.rows['+str(index)+']['+'"'+field+'"]' for key,field in _PROJECTED.items()},
                recordedContactRole='SOURCE_LICENSE_CONTACT_NAME_ONLY',verificationMethod='EXTERNAL_MULTISOURCE',
                publicationStatus='CANDIDATE_NOT_VERIFIED',currentRenovationTenant='UNKNOWN',
                buyerAuthority='UNKNOWN',reachability='UNKNOWN',supplierSelection='UNKNOWN',
                suppressionStatus='UNASSESSED',contactCandidates=[])
            records.append(record)
    except (UnicodeError,csv.Error):raise ValueError('LITTLE_ROCK_LICENSE_CSV_INVALID') from None
    counts=Counter(r['licenseNumber'] for r in records)
    return {'ruleVersion':RULE_VERSION,'sourceKey':SOURCE_KEY,'url':CSV_URL,'rawHash':capture['rawHash'],
            'observedAt':capture['observedAt'],'rowCount':len(records),'distinctLicenseNumbers':len(counts),
            'repeatedLicenseNumberCount':sum(n>1 for n in counts.values()),
            'licenseNumberUnique':not any(n>1 for n in counts.values()),'records':records,
            'automaticPublication':False,'noBusinessHistory30DayCutoff':True,'sourceSnapshotComplete':True}


def _address(value):
    match=re.search(r'(?:^|\s)(?:UNIT|SUITE|STE|#)\s*([A-Z0-9-]+)\s*$',value.upper())
    return (_norm(value[:match.start()]),_norm(match[1])) if match else (_norm(value),None)


def lookup_license_csv(body,capture,*,target_address,target_unit=None):
    if not isinstance(target_address,str) or not _norm(target_address) or target_unit is not None and (
            not isinstance(target_unit,str) or not _norm(target_unit)):
        raise ValueError('LITTLE_ROCK_LICENSE_TARGET_INVALID')
    street,embedded_unit=_address(target_address)
    unit=_norm(target_unit) if target_unit is not None else embedded_unit
    if embedded_unit and unit!=embedded_unit:raise ValueError('LITTLE_ROCK_LICENSE_TARGET_UNIT_CONFLICT')
    parsed=parse_license_csv(body,capture);matches=[]
    for row in parsed['records']:
        if not row['address'] or _norm(row['city'] or '')!='LITTLE ROCK' or row['stateCode']!='AR':continue
        source_street,source_unit=_address(row['address'])
        if source_street!=street or unit and source_unit and unit!=source_unit:continue
        matches.append({**row,'siteMatch':'ADDRESS_AND_UNIT_MATCH' if unit and source_unit else 'ADDRESS_MATCH_UNIT_NOT_PROVEN'})
    return {**{k:v for k,v in parsed.items() if k!='records'},'matches':matches}
