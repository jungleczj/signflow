"""One exact official NYC/Chicago/Seattle original-row read through safe IO adapters.

Inputs and results are PRIVATE. This module never opens a connection, executes
SQL, logs original values, follows links, or claims to inspect original detail,
Contacts or attachment surfaces. The transport owns robots/access controls;
capture must confirm the exact immutable response bytes before any command.
"""
from datetime import datetime, timezone
from hashlib import sha256
import json
import re
from urllib.parse import urlencode

from primary_archive_sql import NYC_ENDPOINT, NYC_POLICY, NYC_RECIPE, STRUCTURED_SOURCES
from primary_backfill import normalize
from primary_row_dispatch import dispatch_primary_row
from primary_source_rows import NYC, CHICAGO, SEATTLE

RULE='primary-structured-runner-v1'
FIELDS=('job_filing_number','house_no','street_name','borough','bin','block','lot','work_on_floor','apt_condo_no_s',
        'applicant_business_name','applicant_first_name','applicant_last_name','applicant_license',
        'applicant_professional_title','applicants_middle_initial','filing_representative_business_name',
        'filing_representative_first_name','filing_representative_last_name','filing_representative_middle_initial',
        'owner_first_name','owner_last_name','owner_s_business_name','owner_type')
CHICAGO_FIELDS=('permit_','street_number','street_direction','street_name','application_start_date','issue_date',
    *(field for i in range(1,16) for field in ('contact_'+str(i)+'_type','contact_'+str(i)+'_name')))
SEATTLE_FIELDS=('permitnum','originaladdress1','contractorcompanyname')
SURFACES={s:'NOT_RUN' for s in ('DETAIL','CONTACTS','ATTACHMENTS')}


def _hash(value):
    return 'sha256:'+sha256(json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()).hexdigest()


def _text(value):
    return isinstance(value,str) and 0<len(value.strip())<=1000 and not re.search(r'[\x00-\x1f\x7f]',value)


def _id(value):return type(value) is int and value>0


def primary_row_request(source,binding):
    """Return the fixed exact-record public URL; binding.url may be unset here."""
    if not isinstance(source,dict) or not isinstance(binding,dict):raise ValueError('PRIMARY_STRUCTURED_INPUT_INVALID')
    recipe=source.get('configuration',{}).get('primaryContactRecipe') if isinstance(source.get('configuration'),dict) else None
    contract=STRUCTURED_SOURCES.get(source.get('key'))
    if (contract is None or source.get('endpoint')!=contract[0] or source.get('permissionUrl')!=contract[1]
            or recipe!=contract[2] or recipe.get('noConfidenceCalculation') is not True
            or recipe.get('feedFieldsReviewed') is not True or not _id(source.get('id')) or not _id(source.get('version'))):
        raise ValueError('PRIMARY_STRUCTURED_SOURCE_RECIPE_INVALID')
    parent=binding.get('parentRecord')
    if (not isinstance(parent,dict) or not _id(parent.get('id'))
            or parent['id']!=binding.get('renovationRecordId') or not _id(binding.get('renovationRecordId'))
            or not _id(binding.get('leadId')) or not _id(binding.get('sourceId')) or not _id(binding.get('sourceVersion'))
            or binding['sourceId']!=source['id'] or binding['sourceVersion']!=source['version']
            or not isinstance(parent.get('recordId'),str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,64}',parent['recordId'])
            or binding.get('recordNeedle')!=parent['recordId']
            or any(not _text(binding.get(k)) for k in ('leadKey','regionKey','addressNeedle','actorKey'))
            or not binding['actorKey'].startswith('system:')):
        raise ValueError('PRIMARY_STRUCTURED_BINDING_INVALID')
    address=binding.get('structuredAddress',binding['addressNeedle'])
    unit=binding.get('structuredUnit',binding.get('unitNeedle'))
    if not _text(address) or unit is not None and not _text(unit):raise ValueError('PRIMARY_STRUCTURED_SITE_INVALID')
    if binding.get('unitNeedle') is not None and not _text(binding['unitNeedle']):raise ValueError('PRIMARY_STRUCTURED_SITE_INVALID')
    if (not normalize(address) or normalize(address)!=normalize(binding['addressNeedle'])
            or binding.get('unitNeedle') is not None and (unit is None or normalize(unit)!=normalize(binding['unitNeedle']))):
        raise ValueError('PRIMARY_STRUCTURED_SITE_BINDING_MISMATCH')
    if source['key']==CHICAGO and not parent['recordId'].isdigit():raise ValueError('PRIMARY_STRUCTURED_BINDING_INVALID')
    fields={NYC:FIELDS,CHICAGO:CHICAGO_FIELDS,SEATTLE:SEATTLE_FIELDS}[source['key']]
    idfield=recipe['idField']
    return contract[0]+'?'+urlencode({'$select':','.join(fields),'$where':idfield+" = '"+parent['recordId']+"'",
                                      '$order':idfield+' ASC','$limit':2})


def run_primary_rows(source,binding,*,transport,capture,receipt=None):
    """Read at most one exact original array through safe IO and return commands.

    A committed receipt comes from the caller's actual archive, never from this
    read. The batch fingerprint excludes observation time and local filenames.
    """
    url=primary_row_request(source,binding)
    if binding.get('url')!=url:raise ValueError('PRIMARY_STRUCTURED_URL_MISMATCH')
    base={'archiveCommands':[],'archiveCommitted':False,'needsExternalLookup':False,'missingFields':[],
          'aiFallbackAllowed':False,'surfaces':dict(SURFACES),'surfaceStatus':'INCOMPLETE',
          'attempts':[],'requests':0,'capturedBytes':0,'originalSubjectCount':0,'originalContactCount':0,
          'actorKey':binding['actorKey'],'organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'}
    if source.get('permission')!='PUBLIC_READ' or source.get('status') not in ('VERIFIED','ACTIVE'):
        return {**base,'outcome':'NOT_ALLOWED','reason':'SOURCE_PERMISSION_OR_STATUS'}
    if not callable(transport) or not callable(capture):raise ValueError('PRIMARY_STRUCTURED_ADAPTERS_REQUIRED')
    attempt={'url':url,'outcome':'NOT_RUN'}
    base.update(attempts=[attempt],requests=1)
    def pending(reason,outcome='PRIMARY_REVIEW_PENDING'):
        attempt.update(outcome=outcome,reason=reason)
        return {**base,'outcome':outcome,'reason':reason}
    try:
        response=transport(url,timeout_seconds=15,max_bytes=1_000_000,follow_redirects=False)
    except (OSError,TimeoutError):return pending('TRANSPORT_UNAVAILABLE','UNAVAILABLE')
    if not isinstance(response,dict):return pending('PRIMARY_RESPONSE_INVALID')
    if response.get('outcome') in ('NOT_ALLOWED','NOT_RUN','UNAVAILABLE'):
        return pending('TRANSPORT_ACCESS_STATUS',response['outcome'])
    body,status,observed=response.get('body'),response.get('status'),response.get('observedAt')
    if (not isinstance(body,bytes) or len(body)>1_000_000 or type(status) is not int or not 100<=status<=599
            or response.get('url')!=url or response.get('truncated') is True or response.get('complete') is False):
        return pending('PRIMARY_RESPONSE_INVALID_OR_LIMIT')
    try:
        moment=datetime.fromisoformat(observed.replace('Z','+00:00'))
        if moment.tzinfo is None or moment.utcoffset().total_seconds()!=0 or moment>datetime.now(timezone.utc):raise ValueError()
    except (AttributeError,TypeError,ValueError):return pending('PRIMARY_RESPONSE_UTC_REQUIRED')
    digest='sha256:'+sha256(body).hexdigest();base['capturedBytes']=len(body)
    content_type=response.get('contentType','')
    envelope={'sourceKey':source['key'],'sourceId':source['id'],'sourceVersion':source['version'],
              'leadKey':binding['leadKey'],'leadId':binding['leadId'],'regionKey':binding['regionKey'],
              'parentRecordId':binding['parentRecord']['id'],'applicationRecordId':binding['parentRecord']['recordId'],
              'recordId':None,'rowIndex':0,'url':url,'status':status,'body':body,'rawHash':digest,'observedAt':observed,
              'contentType':content_type,'permissionStatus':source['permission'],'permissionUrl':source['permissionUrl'],
              'actorKey':binding['actorKey'],'organization':base['organization'],
              'idempotencyKey':_hash([source['key'],source['id'],source['version'],url,status,digest])}
    captured=capture(envelope)
    if not isinstance(captured,dict) or captured.get('captureCommitted') is not True or captured.get('rawHash')!=digest:
        raise ValueError('PRIMARY_CAPTURE_UNCONFIRMED')
    attempt.update(status=status,rawHash=digest,observedAt=observed,contentType=content_type)
    if status!=200:return pending('HTTP_'+str(status),'NOT_ALLOWED' if status in (401,403,429) else 'UNAVAILABLE')
    if not isinstance(content_type,str) or content_type.split(';')[0].strip().lower() not in ('application/json','text/json'):
        return pending('UNSUPPORTED_ORIGINAL_RESPONSE')
    try:rows=json.loads(body)
    except (ValueError,UnicodeError):return pending('PRIMARY_ORIGINAL_JSON_INVALID')
    if not isinstance(rows,list) or len(rows)>1 or any(not isinstance(row,dict) for row in rows):
        return pending('PRIMARY_ORIGINAL_CARDINALITY_OR_SCHEMA')
    if not rows:return pending('EXACT_RECORD_NOT_RETURNED','NOT_FOUND_ORIGINAL_FIELDS')
    parent=binding['parentRecord']
    record={'id':None,'parentRecordId':parent['id'],'captureReceipt':captured,
            'sourceId':source['id'],'sourceVersion':source['version'],'sourceKey':source['key'],
            'recordId':parent['recordId'],'body':body,'status':status,'rawHash':digest,'observedAt':observed,
            'url':url,'rowIndex':0}
    site={'leadId':binding['leadId'],'parentRecordId':parent['id'],'applicationRecordId':parent['recordId'],
          'address':binding.get('structuredAddress',binding['addressNeedle']),
          'unit':binding.get('structuredUnit',binding.get('unitNeedle')),'surfaces':dict(SURFACES)}
    try:parsed=dispatch_primary_row(source,record,rows[0],binding=site)
    except ValueError as error:return pending(str(error))
    if parsed.get('outcome')!='EXTRACTED':return pending('PRIMARY_ORIGINAL_NOT_EXTRACTED')
    # A successful exact byte/record/site dispatch is distinct from an empty
    # API response, unsupported structure, denied detail or a binding failure.
    attempt['boundRowRead']={'leadId':binding['leadId'],'parentRecordId':parent['id'],
        'applicationRecordId':parent['recordId'],'sourceId':source['id'],'sourceVersion':source['version'],
        'rowIndex':0,'captureCommitted':True}
    primary=parsed['primaryExtraction']
    if not primary['subjects']:return pending('NO_LITERAL_ORIGINAL_SUBJECT_FIELDS','NOT_FOUND_ORIGINAL_FIELDS')
    # The dispatcher now proves the committed local capture with recordId=None;
    # the existing parent ID is preserved only as a separate relationship.
    primary={**primary,'leadKey':binding['leadKey'],'parentRecordId':parent['id']}
    stable_binding={k:binding.get(k) for k in ('leadId','leadKey','regionKey','sourceId','sourceVersion','actorKey',
        'renovationRecordId','parentRecord','recordNeedle','addressNeedle','unitNeedle','structuredAddress','structuredUnit')}
    stable_binding['parentRecord']={'id':parent['id'],'recordId':parent['recordId']}
    fingerprint=_hash({'runnerRule':RULE,'source':[source['id'],source['key'],source['version'],STRUCTURED_SOURCES[source['key']][2],
        source['permission'],source['permissionUrl'],source['status']],'binding':stable_binding,
        'url':url,'status':status,'rawHash':digest,'rowIndex':0,'surfaces':SURFACES})
    committed=isinstance(receipt,dict) and receipt.get('archiveCommitted') is True and receipt.get('fingerprint')==fingerprint
    attempt['outcome']='READ'
    command={'sourceKey':source['key'],'sourceVersion':source['version'],'leadKey':binding['leadKey'],
             'parentRecordId':parent['id'],'url':url,'rawHash':digest,'observedAt':observed,
             'record':{k:v for k,v in envelope.items() if k!='body'},'actorKey':binding['actorKey'],
             'organization':base['organization'],'idempotencyKey':fingerprint,'documentFingerprint':fingerprint,
             'captureReceipt':captured,'primaryExtraction':primary}
    return {**base,'outcome':'UNCHANGED_ARCHIVED' if committed else 'READY_TO_ARCHIVE',
            'fingerprint':fingerprint,'idempotencyKey':fingerprint,'archiveCommitted':committed,
            'archiveCommands':[] if committed else [command], 'originalSubjectCount':len(primary['subjects']),
            'originalContactCount':len(primary['contacts'])}
