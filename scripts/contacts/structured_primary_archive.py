"""Turn an exact private structured original run into the existing reviewed SQL input.

No connection or SQL execution. The caller supplies fresh metadata-only DB
preflight and real robots/policy captures; final source/lead CAS stays in SQL.
"""
import argparse
import base64
from copy import deepcopy
from hashlib import sha256
import json
import os
from pathlib import Path

from primary_archive_sql import STRUCTURED_SOURCES, PROJECT_REF, SCOPE, render_primary_archive_sql
from primary_structured_runner import primary_row_request, run_primary_rows


def _check(ok,rule):
    if not ok:raise ValueError('STRUCTURED_ARCHIVE_'+rule)


def build_archive_manifest(run_manifest,result,*,original_body,preflight,permission_records,intent_key):
    """PRIVATE input/output; exact byte replay, name-only original roles only."""
    _check(isinstance(run_manifest,dict) and run_manifest.get('projectRef')==PROJECT_REF
           and run_manifest.get('organization')==SCOPE,'SCOPE')
    _check(isinstance(result,dict) and result.get('outcome')=='READY_TO_ARCHIVE'
           and result.get('archiveCommitted') is False and isinstance(result.get('archiveCommands'),list)
           and len(result['archiveCommands'])==1,'READY_UNCOMMITTED_RUN_REQUIRED')
    b=run_manifest['binding'];command=result['archiveCommands'][0]
    matches=[s for s in run_manifest['registry']['sources'] if s.get('id')==b.get('sourceId')
             and s.get('version')==b.get('sourceVersion')]
    _check(len(matches)==1,'SOURCE')
    source=matches[0]
    b=deepcopy(b)
    b.setdefault('url',primary_row_request(source,b))
    contract=STRUCTURED_SOURCES.get(source.get('key'))
    _check(contract is not None,'SOURCE')
    recipe=contract[2]
    _check(not any(s.get('key')==source['key'] and s.get('version',0)>source['version']
                   for s in run_manifest['registry']['sources']),'SOURCE_DRIFT')
    _check(isinstance(preflight,dict) and preflight.get('projectRef')==PROJECT_REF,'PREFLIGHT_SCOPE')
    current=preflight.get('source');lead=preflight.get('lead')
    _check(isinstance(current,dict) and isinstance(lead,dict) and current.get('latest') is True
           and current.get('primaryRecipe')==recipe,'CURRENT_RECIPE')
    keys={'id':'id','key':'key','version':'version','endpoint':'endpoint','status':'status',
          'permissionStatus':'permission','permissionUrl':'permissionUrl'}
    _check(all(current.get(a)==source.get(v) for a,v in keys.items()),'SOURCE_DRIFT')
    _check(all(lead.get(k)==value for k,value in {
        'id':b.get('leadId'),'key':b.get('leadKey'),'parentRecordId':b['parentRecord']['id'],
        'parentSourceRecordId':b['parentRecord']['recordId'],'address':b['addressNeedle'],
        'unit':b.get('unitNeedle'),'regionKey':b['regionKey']}.items()),'LEAD_DRIFT')
    _check(isinstance(original_body,bytes) and command.get('rawHash')=='sha256:'+sha256(original_body).hexdigest(),
           'ORIGINAL_BYTES')
    metadata=command['record'];capture=command['captureReceipt']
    response={k:metadata[k] for k in ('url','status','contentType','observedAt')}
    response['body']=original_body
    expected=run_primary_rows(source,b,transport=lambda *a,**k:response,capture=lambda e:capture)
    _check(expected.get('outcome')=='READY_TO_ARCHIVE'
           and expected.get('fingerprint')==result.get('fingerprint')
           and expected.get('archiveCommands')==result['archiveCommands'],'RUN_REPLAY_MISMATCH')
    _check(isinstance(permission_records,list) and sorted(r.get('kind','') for r in permission_records)
           in (['ROBOTS'],['POLICY','ROBOTS']),'PERMISSION_RECORDS')
    records=deepcopy(permission_records)
    robots=next(r for r in records if r['kind']=='ROBOTS')
    policy=next((r for r in records if r['kind']=='POLICY'),None)
    original={'kind':'ORIGINAL','recordId':b['parentRecord']['recordId'],'parentRecordId':b['parentRecord']['id'],
        'url':command['url'],'httpStatus':metadata['status'],'observedAt':metadata['observedAt'],
        'rawHash':command['rawHash'],'bodyBase64':base64.b64encode(original_body).decode(),
        'capturedSource':{'id':source['id'],'version':source['version']},'rowIndex':metadata['rowIndex'],
        'subjects':deepcopy(command['primaryExtraction']['subjects']),
        'surfaces':deepcopy(expected['surfaces'])}
    item={'projectRef':PROJECT_REF,'organization':SCOPE,'actorKey':b['actorKey'],'intentKey':intent_key,
        'sourceMode':'REUSE_CURRENT_VERSION','lead':{k:deepcopy(lead[k]) for k in
            ('id','key','parentRecordId','parentRecordHash','parentSourceRecordId','address','unit','regionId')},
        'source':{k:deepcopy(current[k]) for k in
            ('id','key','version','endpoint','status','permissionStatus','permissionUrl','configurationHash')},
        'permission':{'url':source['permissionUrl'],'basis':
            'Exact official original API role fields only; no outreach permission. Detail, Contacts and attachments remain NOT_RUN.',
            'robotsRecordId':robots['recordId']},
        'recipe':deepcopy(recipe),'records':[original,*records],'tuples':[],
        'discoveryCopy':deepcopy(preflight.get('discoveryCopy'))}
    if policy is None:
        item['permission']['catalogReference']={'sourceId':source['id'],'sourceVersion':source['version'],
            'configurationHash':current['configurationHash'],'permissionStatus':'PUBLIC_READ',
            'permissionUrl':source['permissionUrl']}
    else:item['permission']['policyRecordId']=policy['recordId']
    render_primary_archive_sql(item)  # Existing deterministic literal/provenance/CAS contract.
    return item


def receipt_from_readback(manifest,result,readback,*,run_manifest):
    """Confirm a real DB readback before suppressing a later unchanged command.

    Accept only metadata from the scoped, reviewed readback query. This is not
    a public authorization endpoint; database access and final CAS remain with
    the caller. A prepared SQL file or local capture alone is never a receipt.
    """
    render_primary_archive_sql(manifest)
    _check(isinstance(result,dict) and result.get('outcome')=='READY_TO_ARCHIVE'
           and isinstance(result.get('fingerprint'),str)
           and isinstance(result.get('archiveCommands'),list) and len(result['archiveCommands'])==1,
           'READ_RESULT')
    command=result['archiveCommands'][0]
    original=next(r for r in manifest['records'] if r['kind']=='ORIGINAL')
    lead=manifest['lead'];source=manifest['source']
    binding=run_manifest['binding']
    archive_source=source
    if manifest.get('sourceMode','APPEND_REVIEWED_VERSION')=='APPEND_REVIEWED_VERSION':
        catalog=readback.get('archiveSource') if isinstance(readback,dict) else None
        _check(isinstance(catalog,dict) and type(catalog.get('id')) is int and catalog['id']>0
               and catalog['id']!=source['id'] and catalog.get('version')==source['version']+1
               and all(catalog.get(k)==source.get(k) for k in
                   ('key','endpoint','status','permissionStatus','permissionUrl'))
               and catalog.get('primaryRecipe')==manifest['recipe']
               and catalog.get('actorKey')==manifest['actorKey'] and catalog.get('latest') is True,
               'READBACK_SOURCE_VERSION')
        archive_source=catalog
    matches=[s for s in run_manifest['registry']['sources'] if s.get('id')==archive_source['id']
             and s.get('version')==archive_source['version']]
    _check(run_manifest.get('projectRef')==PROJECT_REF and run_manifest.get('organization')==SCOPE
           and len(matches)==1,'READ_RESULT')
    binding=deepcopy(binding)
    binding.setdefault('url',primary_row_request(matches[0],binding))
    metadata=command['record']
    response={k:metadata[k] for k in ('url','status','contentType','observedAt')}
    response['body']=base64.b64decode(original['bodyBase64'],validate=True)
    expected_run=run_primary_rows(matches[0],binding,transport=lambda *a,**k:response,
                                  capture=lambda e:command['captureReceipt'])
    _check(expected_run.get('outcome')=='READY_TO_ARCHIVE'
           and expected_run.get('fingerprint')==result['fingerprint']
           and expected_run.get('archiveCommands')==result['archiveCommands'],'READ_RESULT')
    _check(command.get('rawHash')==original['rawHash'] and command.get('leadKey')==lead['key']
           and command.get('parentRecordId')==lead['parentRecordId']
           and command.get('primaryExtraction',{}).get('subjects')==original['subjects'],'READ_RESULT')
    _check(isinstance(readback,dict) and readback.get('projectRef')==PROJECT_REF
           and readback.get('sourceConfigurationHash')==source['configurationHash'],'READBACK_SOURCE')
    rows=[r for r in readback.get('originals',[]) if r.get('leadId')==lead['id']]
    parents=[r for r in readback.get('parents',[]) if r.get('leadId')==lead['id']]
    _check(len(rows)==len(parents)==1,'READBACK_CARDINALITY')
    row,parent=rows[0],parents[0]
    normalized=deepcopy(manifest)
    normalized.setdefault('sourceMode','APPEND_REVIEWED_VERSION')
    normalized['sourceOffset']=0 if normalized['sourceMode']=='REUSE_CURRENT_VERSION' else 1
    canonical=json.dumps(normalized,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()
    archive_hash='sha256:'+sha256(canonical).hexdigest()
    notes_hash='sha256:'+sha256(('PRIMARY_ARCHIVE_V1:'+archive_hash).encode()).hexdigest()
    expected={'sourceId':archive_source['id'],'receiptKey':manifest['intentKey']+':PRIMARY',
        'receiptNotesHash':notes_hash,'resultCount':len(original['subjects']),
        'outcome':'FOUND' if original['subjects'] else 'NOT_FOUND',
        'actorKey':manifest['actorKey'],'rawHash':original['rawHash'],'parentRecordId':str(lead['parentRecordId']),
        'capturedSource':original['capturedSource'],'rowSelector':'$[0]',
        'subjects':len(original['subjects']),'contacts':0,
        'detailsStatus':'NOT_RUN','contactsStatus':'NOT_RUN','attachmentsStatus':'NOT_RUN'}
    _check(all(row.get(k)==v for k,v in expected.items()) and row.get('hashValid') is True
           and row.get('confidenceCalculated') is False and type(row.get('rawRecordId')) is int
           and row['rawRecordId']>0,'READBACK_ARCHIVE')
    from datetime import datetime
    _check(datetime.fromisoformat(row['observedAt'].replace('Z','+00:00'))==
           datetime.fromisoformat(original['observedAt'].replace('Z','+00:00')),'READBACK_OBSERVATION')
    _check(parent.get('parentRecordId')==lead['parentRecordId']
           and parent.get('rawHash')==lead['parentRecordHash'],'READBACK_PARENT')
    return {'archiveCommitted':True,'fingerprint':result['fingerprint']}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run-manifest',required=True,type=Path)
    parser.add_argument('--run-result',required=True,type=Path)
    parser.add_argument('--capture-directory',required=True,type=Path)
    parser.add_argument('--preflight',required=True,type=Path)
    parser.add_argument('--permission-records',required=True,type=Path)
    parser.add_argument('--intent-key',required=True)
    parser.add_argument('--output-directory',required=True,type=Path)
    args=parser.parse_args()
    read=lambda p:json.loads(p.read_bytes())
    result=read(args.run_result)
    receipt=result['archiveCommands'][0]['captureReceipt'];name=receipt['rawFile']
    _check(isinstance(name,str) and Path(name).name==name,'RAW_FILE')
    raw_path=args.capture_directory/name
    _check(not raw_path.is_symlink() and raw_path.is_file(),'RAW_FILE')
    preflight=read(args.preflight)
    if 'rows' in preflight:preflight=preflight['rows'][0]['scope']
    item=build_archive_manifest(read(args.run_manifest),result,original_body=raw_path.read_bytes(),
        preflight=preflight,permission_records=read(args.permission_records),intent_key=args.intent_key)
    sql=render_primary_archive_sql(item)
    args.output_directory.mkdir(mode=0o700,exist_ok=False)
    for name,content in [('manifest.private.json',json.dumps(item,sort_keys=True).encode()),
                         ('command.private.sql',sql.encode())]:
        with os.fdopen(os.open(args.output_directory/name,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:
            handle.write(content)
    print(json.dumps({'leadId':item['lead']['id'],'sourceId':item['source']['id'],
        'originalSubjects':len(item['records'][0]['subjects']),'contactChannels':0,
        'sqlHash':'sha256:'+sha256(sql.encode()).hexdigest(),'cloudWrites':0}))


if __name__=='__main__':main()
