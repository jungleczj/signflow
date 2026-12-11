"""Pure DB-recipe dispatch of private, byte-bound original structured rows.

Caller supplies the current source and permission-reviewed real capture, not a
tenant or a live-city coverage claim. recipe idField/addressFields/unitField
bind the exact original row; raw JSON must contain it at record.rowIndex.
feedFieldsReviewed=True AND actual binding.surfaces must be complete to queue
missing-channel work. An unread/denied surface never means no original contact.
"""
from datetime import datetime, timezone
from hashlib import sha256
import json
import re
from urllib.parse import urlsplit
from austin_primary_fields import parse_austin_primary_row, SOURCE_KEY as AUSTIN
from primary_backfill import normalize
from primary_source_rows import parse_source_row, IDENTIFIERS, NYC, CHICAGO, SEATTLE, LA
from nashville_primary_fields import parse_nashville_primary_row

ADAPTERS={'AUSTIN_PLAN_REVIEW':(AUSTIN,'folderrsn'),'NYC_DOB_NOW':(NYC,IDENTIFIERS[NYC]),
    'CHICAGO_PERMIT':(CHICAGO,IDENTIFIERS[CHICAGO]),'SEATTLE_BUILDING':(SEATTLE,IDENTIFIERS[SEATTLE]),
    'LOS_ANGELES_PERMIT':(LA,IDENTIFIERS[LA]),
    'NASHVILLE_APPLICATION':('TN-NASHVILLE-APPLICATIONS','Permit__')}
SURFACES=('DETAIL','CONTACTS','ATTACHMENTS')


def dispatch_primary_row(source,record,row,*,binding):
    base={'outcome':'NOT_CONFIGURED','pendingSurfaces':list(SURFACES),
        'missingFields':[],'needsExternalLookup':False,'aiFallbackAllowed':False}
    if not all(isinstance(v,dict) for v in (source,record,row,binding)):raise ValueError('PRIMARY_ROW_INPUT_INVALID')
    config=source.get('configuration',{});recipe=config.get('primaryContactRecipe') if isinstance(config,dict) else None
    if not isinstance(recipe,dict) or recipe.get('kind') not in ADAPTERS:return base
    key,idfield=ADAPTERS[recipe['kind']]
    receipt=record.get('captureReceipt')
    transient=('id' in record and record['id'] is None
        and type(record.get('parentRecordId')) is int and record['parentRecordId']>0
        and type(binding.get('parentRecordId')) is int
        and record['parentRecordId']==binding.get('parentRecordId')
        and isinstance(receipt,dict)
        and set(receipt)=={'captureCommitted','rawHash','rawFile','metadataFile'}
        and receipt.get('captureCommitted') is True
        and isinstance(record.get('rawHash'),str) and receipt.get('rawHash')==record['rawHash']
        and receipt.get('rawFile')==record['rawHash'][7:]+'.response'
        and isinstance(receipt.get('metadataFile'),str)
        and (receipt['metadataFile']=='manifest.json' or
             re.fullmatch(r'capture-[1-9][0-9]*\.json',receipt['metadataFile']) is not None))
    archived=(type(record.get('id')) is int and record['id']>0
        and 'captureReceipt' not in record and 'parentRecordId' not in record)
    if (source.get('key')!=key or any(type(v) is not int or v<1 for v in
            (source.get('id'),source.get('version'),binding.get('leadId')))
            or not (transient or archived)
            or record.get('sourceKey')!=key or record.get('sourceId')!=source['id']
            or type(record.get('sourceId')) is not int or type(record.get('sourceVersion')) is not int
            or record['sourceVersion']!=source['version']):raise ValueError('PRIMARY_ROW_SOURCE_BINDING_MISMATCH')
    if source.get('permission') not in ('PUBLIC_READ','APPROVED') or source.get('status') not in ('VERIFIED','ACTIVE'):
        return {**base,'outcome':'NOT_ALLOWED','reason':'SOURCE_PERMISSION_OR_STATUS'}
    if recipe.get('idField')!=idfield:raise ValueError('PRIMARY_ROW_ID_FIELD_MISMATCH')
    identity=row.get(idfield)
    if (not isinstance(identity,str) or not identity.strip() or identity!=record.get('recordId')
            or identity!=binding.get('applicationRecordId')):raise ValueError('PRIMARY_ROW_RECORD_BINDING_MISMATCH')
    body=record.get('body');index=record.get('rowIndex')
    if (not isinstance(body,bytes) or len(body)>8_000_000 or record.get('rawHash')!='sha256:'+sha256(body).hexdigest()
            or type(index) is not int or index<0 or type(record.get('status')) is not int or record['status']!=200):
        raise ValueError('PRIMARY_ROW_CAPTURE_INVALID')
    try:
        rows=json.loads(body)
        if recipe['kind']=='NASHVILLE_APPLICATION':
            if not isinstance(rows,dict) or 'error' in rows or not isinstance(rows.get('features'),list):raise ValueError()
            rows=[feature['attributes'] for feature in rows['features']]
        if not isinstance(rows,list) or index>=len(rows) or rows[index]!=row:raise ValueError()
    except (ValueError,UnicodeError,KeyError,TypeError):raise ValueError('PRIMARY_ROW_CAPTURE_MISMATCH') from None
    try:
        observed=datetime.fromisoformat(record['observedAt'].replace('Z','+00:00'))
        if observed.tzinfo is None or observed.utcoffset().total_seconds()!=0 or observed>datetime.now(timezone.utc):raise ValueError()
        endpoint=urlsplit(source['endpoint']);url=urlsplit(record['url']);permission=urlsplit(source['permissionUrl'])
        if (any(p.scheme!='https' or not p.hostname or p.username or p.password or p.port not in (None,443) or p.fragment
                for p in (endpoint,url,permission)) or (url.netloc,url.path)!=(endpoint.netloc,endpoint.path)):raise ValueError()
    except (KeyError,AttributeError,TypeError,ValueError):raise ValueError('PRIMARY_ROW_PROVENANCE_INVALID') from None
    fields=recipe.get('addressFields')
    site_addresses=set()
    if (isinstance(fields,list) and fields and
            all(isinstance(field,str) and isinstance(row.get(field),str) for field in fields)):
        street=' '.join(row[field] for field in fields)
        site_addresses.add(normalize(street))
        # New NYC archive entries use the published street + borough. Legacy
        # entries store only the street. Both require exact original components.
        if key==NYC and fields==['house_no','street_name'] and row.get('borough') in (
                'Manhattan','Bronx','Brooklyn','Queens','Staten Island'):
            site_addresses.add(normalize(street+', '+row['borough']))
    if (not isinstance(fields,list) or not 1<=len(fields)<=8 or any(not isinstance(f,str)
            or not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]{0,100}',f) or not isinstance(row.get(f),str) for f in fields)
            or not isinstance(binding.get('address'),str) or not normalize(binding['address'])
            or normalize(binding['address']) not in site_addresses):
        raise ValueError('PRIMARY_ROW_ADDRESS_BINDING_MISMATCH')
    if binding.get('unit') is not None:
        field=recipe.get('unitField')
        if (not isinstance(field,str) or not isinstance(row.get(field),str) or not isinstance(binding['unit'],str)
                or not normalize(binding['unit']) or normalize(row[field])!=normalize(binding['unit'])):
            raise ValueError('PRIMARY_ROW_UNIT_BINDING_REQUIRED')
    actual=binding.get('surfaces',{})
    if (not isinstance(actual,dict) or set(actual)-set(SURFACES) or any(s not in
            ('READ','NO_VISIBLE_LINKS','NOT_RUN','UNAVAILABLE','NOT_ALLOWED') for s in actual.values())):
        raise ValueError('PRIMARY_ROW_SURFACES_INVALID')
    surfaces={s:actual.get(s,'NOT_RUN') for s in SURFACES}
    if key==AUSTIN:parsed=parse_austin_primary_row(row)
    elif recipe['kind']=='NASHVILLE_APPLICATION':parsed=parse_nashville_primary_row(row)
    else:parsed=parse_source_row(key,row)
    contacts=[{'subjectIndex':i,'role':s['role'],'name':s.get('name'),'channel':channel,'contactValue':s[field],
        'fieldSelector':s['fieldSelectors'][field],'verificationMethod':'PRIMARY_APPLICATION_RECORD',
        'buyerAuthority':'UNKNOWN','reachability':'UNKNOWN',
        **({'fieldSpan':s['fieldSpans'][field]} if field in s.get('fieldSpans',{}) else {})} for i,s in enumerate(parsed['subjects'])
        for field,channel in (('phone','PHONE'),('email','EMAIL')) if s.get(field)]
    pending=[s for s in SURFACES if surfaces[s] not in ('READ','NO_VISIBLE_LINKS')]
    missing=[f for f,c in (('phone','PHONE'),('email','EMAIL')) if not any(v['channel']==c for v in contacts)] if recipe.get('feedFieldsReviewed') is True and not pending else []
    provenance={'recordId':record['id'],'sourceKey':key,'sourceId':source['id'],'sourceVersion':source['version'],
        'sourceRecordId':identity,'url':record['url'],'observedAt':record['observedAt'],'rawHash':record['rawHash'],
        'rowSelector':('$.features['+str(index)+'].attributes' if recipe['kind']=='NASHVILLE_APPLICATION' else '$['+str(index)+']'),
        'permissionStatus':source['permission'],'permissionUrl':source['permissionUrl']}
    if transient:
        provenance.update(parentRecordId=record['parentRecordId'],captureReceipt=dict(receipt))
    return {**base,'outcome':'EXTRACTED','pendingSurfaces':pending,'surfaces':surfaces,
        'missingFields':missing,'needsExternalLookup':bool(missing),'primaryExtraction':{**parsed,'contacts':contacts,
            'leadId':binding['leadId'],'applicationRecordId':identity,'provenance':provenance,
            'missingFields':missing,'needsExternalLookup':bool(missing),
            'detailsStatus':surfaces['DETAIL'],'contactsStatus':surfaces['CONTACTS'],'attachmentsStatus':surfaces['ATTACHMENTS']}}
