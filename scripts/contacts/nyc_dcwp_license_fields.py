"""PRIVATE fixed NYC DCWP Issued Licenses fields, verified 2026-12-12.

No IO, confidence scoring, publication, owner attribution or tenant inference.
This source covers DCWP licensed categories only. The caller binds the original
URL/HTTP/UTC/hash/permission and checks current tenant and independent evidence.
License dates are not construction application dates or business opening dates.
"""
from datetime import date
import re

RULE_VERSION='nyc-dcwp-issued-license-fields-v1'
DATASET_ID='w7w3-xahh'


def _text(value):
    return value.strip() if isinstance(value,str) and value.strip().upper() not in ('','N/A','NA','NONE','NULL','UNKNOWN','-') else None


def _norm(value):return ' '.join(value.upper().split()) if isinstance(value,str) else ''


def _date(value):
    if isinstance(value,str) and re.fullmatch(r'\d{4}-\d{2}-\d{2}(?:T00:00:00(?:\.000)?)?',value):
        try:return date.fromisoformat(value[:10]).isoformat()
        except ValueError:pass
    return None


def parse_nyc_dcwp_license(row,*,target_building,target_street,target_borough,target_unit):
    """Preserve literal license facts; at most one unverified contact candidate."""
    if not isinstance(row,dict):raise ValueError('NYC_DCWP_ROW_INVALID')
    identity=_text(row.get('license_nbr'))
    if not identity or len(identity)>100:raise ValueError('NYC_DCWP_LICENSE_ID_REQUIRED')
    if any(not _text(v) for v in (target_building,target_street,target_borough)) or target_unit is not None and not _text(target_unit):
        raise ValueError('NYC_DCWP_TARGET_INVALID')
    fields={k:_text(row.get(k)) for k in ('business_name','dba_trade_name','business_unique_id','business_category',
        'license_type','license_status','contact_phone','address_building','address_street_name','address_street_name_2',
        'street3','address_borough','address_state','unit_type','apt_suite','address_city','address_zip')}
    site='ADDRESS_MISMATCH'
    if (all(_norm(fields[k])==_norm(v) for k,v in (('address_building',target_building),
            ('address_street_name',target_street),('address_borough',target_borough))) and _norm(fields['address_state'])=='NY'):
        unit=fields['apt_suite'];with_type=' '.join(v for v in (fields['unit_type'],unit) if v)
        if target_unit is None:site='ADDRESS_MATCH_UNIT_NOT_PROVEN'
        elif not unit:site='TARGET_UNIT_NOT_PROVEN'
        elif _norm(target_unit) in (_norm(unit),_norm(with_type)):site='ADDRESS_AND_UNIT_MATCH'
        else:site='UNIT_CONFLICT'
    unknown={'currentRenovationTenant':'UNKNOWN','buyerAuthority':'UNKNOWN','reachability':'UNKNOWN','supplierSelection':'UNKNOWN'}
    candidates=[];phone=fields['contact_phone'];business=fields['dba_trade_name'] or fields['business_name']
    valid=(phone is not None and re.fullmatch(r'\+?[0-9() .-]{7,30}',phone) is not None
           and 7<=len(re.sub(r'\D','',phone))<=15 and len(set(re.sub(r'\D','',phone)))>1)
    if valid and business and fields['license_type']=='Premises' and site in ('ADDRESS_AND_UNIT_MATCH','ADDRESS_MATCH_UNIT_NOT_PROVEN'):
        candidates.append({'role':'SOURCE_LICENSE_CONTACT','businessName':business,'channel':'PHONE','contactValue':phone,
            'fieldSelector':'$.contact_phone','verificationMethod':'EXTERNAL_MULTISOURCE',
            'publicationStatus':'CANDIDATE_NOT_VERIFIED','suppressionStatus':'UNASSESSED',
            'whatsappStatus':'NOT_RUN','linkedinStatus':'NOT_RUN',**unknown})
    return {'ruleVersion':RULE_VERSION,'datasetId':DATASET_ID,'sourceRecordId':identity,
            'legalBusinessName':fields['business_name'],'dbaTradeName':fields['dba_trade_name'],
            'sourceBusinessUniqueId':fields['business_unique_id'],'businessCategory':fields['business_category'],
            'licenseType':fields['license_type'],'licenseStatus':fields['license_status'],
            'licenseInitiallyIssuedOn':_date(row.get('license_creation_date')),
            'licenseExpiresOn':_date(row.get('lic_expir_dd')),
            'licenseCreationSourceText':row.get('license_creation_date'),'licenseExpirySourceText':row.get('lic_expir_dd'),
            'sourceAddress':{k:fields[k] for k in ('address_building','address_street_name','address_street_name_2',
                'street3','address_borough','address_state','address_city','address_zip','unit_type','apt_suite')},
            'siteMatch':site,'contactCandidates':candidates,**unknown,
            'fieldSelectors':{'licenseId':'$.license_nbr','legalBusinessName':'$.business_name','dbaTradeName':'$.dba_trade_name',
                'phone':'$.contact_phone','initialIssuance':'$.license_creation_date','expiry':'$.lic_expir_dd',
                'unit':'$.apt_suite','unitType':'$.unit_type','borough':'$.address_borough'},
            'confidenceCalculated':False,'independentContactSourcesChecked':0,
            'publicationStatus':'CANDIDATE_NOT_VERIFIED','coverage':'DCWP_LICENSED_CATEGORIES_ONLY'}
