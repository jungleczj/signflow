"""Read one registered source using a durable checkpoint's incremental plan.

Daily seven-day overlap + weekly thirty-day application reconciliation only;
no source revision field means this is not a complete change feed. No archive,
checkpoint, SQL, scheduling, contact lookup or source activation is performed.
"""
from copy import deepcopy
from datetime import date,datetime,timedelta,timezone
import argparse
import os
from pathlib import Path
import re
import sys

from discovery_archive_packet import _hash,_json,_json_bytes
from discovery_archive_sql import PROJECT_REF,SCOPE
from discovery_checkpoint import checkpoint_for_planner
from fixed_source_scan import registered_source,_recipe
from incremental_search import Scope,plan_incremental_read
from run_discovery import REVIEWERS,run_registry


def _check(ok,rule):
    if not ok:
        raise ValueError('INCREMENTAL_'+rule)


def _id(value):
    return type(value) is int and 0<value<=2**63-1


def _hash_value(value):
    return isinstance(value,str) and re.fullmatch(r'sha256:[a-f0-9]{64}',value) is not None


def _utc(value):
    try:
        moment=value if isinstance(value,datetime) else datetime.fromisoformat(value.replace('Z','+00:00'))
        if moment.tzinfo is None or moment.utcoffset()!=timedelta(0):
            raise ValueError()
        return moment.astimezone(timezone.utc)
    except (AttributeError,TypeError,ValueError):
        raise ValueError('INCREMENTAL_UTC_TIMESTAMP_REQUIRED') from None


def _unwrap(value,key):
    if isinstance(value,dict) and 'rows' in value:
        rows=value['rows']
        _check(isinstance(rows,list) and len(rows)==1 and isinstance(rows[0],dict) and key in rows[0], 'SNAPSHOT_WRAPPER')
        return rows[0][key]
    return value


def _ids(value,maximum,allow_empty):
    return (isinstance(value,list) and (allow_empty or bool(value)) and len(value)<=maximum
            and all(_id(x) for x in value) and len(set(value))==len(value))


def _checkpoint_rows(snapshot,registry,now):
    _check(isinstance(snapshot,dict) and snapshot.get('projectRef')==PROJECT_REF
           and isinstance(snapshot.get('checkpoints'),list),'CHECKPOINT_SNAPSHOT')
    captured=_utc(snapshot.get('capturedAt'))
    _check(captured<=now,'CHECKPOINT_SNAPSHOT_IN_FUTURE')
    sources={x['id']:x for x in registry['sources']}
    regions={x['id']:x for x in registry['regions']}
    seen=set();rows=[]
    for row in snapshot['checkpoints']:
        _check(isinstance(row,dict) and row.get('durable_committed') is True,'DURABLE_CHECKPOINT_REQUIRED')
        _check(_id(row.get('source_id')) and _id(row.get('region_id')) and _id(row.get('revision'))
               and row['source_id'] in sources and row['region_id'] in regions
               and row.get('stream')=='APPLICATIONS','CHECKPOINT_SCOPE')
        source=sources[row['source_id']];region=regions[row['region_id']]
        _check(source.get('kind')=='APPLICATION','CHECKPOINT_SOURCE_KIND')
        key=Scope(source['key'],source['version'],region['key'],'APPLICATIONS').key()
        _check(row.get('scope_key')==key and key not in seen,'CHECKPOINT_SCOPE_OR_DUPLICATE')
        seen.add(key)
        _check(_hash_value(row.get('command_hash')) and _hash_value(row.get('source_configuration_hash'))
               and isinstance(row.get('idempotency_key'),str)
               and re.fullmatch(r'[A-Za-z0-9_.:-]{1,180}',row['idempotency_key'])
               and isinstance(row.get('actor_key'),str)
               and re.fullmatch(r'system:[A-Za-z0-9_.:-]{1,240}',row['actor_key'])
               and row.get('organization_scope')==SCOPE,'CHECKPOINT_PROOF_METADATA')
        if source.get('configurationHash') is not None:
            _check(source['configurationHash']==row['source_configuration_hash'],'CHECKPOINT_CONFIGURATION_HASH')
        completed=_utc(row.get('completed_through'));full=_utc(row.get('last_full_scan'))
        updated=_utc(row.get('updated_at'))
        _check(full<=completed<=updated<=captured<=now,'CHECKPOINT_TIME_ORDER')
        try:
            window_from=date.fromisoformat(row['window_from']);window_through=date.fromisoformat(row['window_through'])
        except (KeyError,TypeError,ValueError):
            raise ValueError('INCREMENTAL_CHECKPOINT_WINDOW') from None
        _check(window_from<window_through and window_through<=completed.date()+timedelta(days=1),'CHECKPOINT_WINDOW')
        _check(_ids(row.get('page_record_ids'),60,False) and _ids(row.get('candidate_lead_ids'),50,True),'CHECKPOINT_IDS')
        contexts=row.get('page_context')
        _check(isinstance(contexts,list) and len(contexts)==len(row['page_record_ids']),'CHECKPOINT_CONTEXT')
        observations=[]
        for i,(context,record_id) in enumerate(zip(contexts,row['page_record_ids'])):
            _check(isinstance(context,dict) and context.get('recordId')==record_id
                   and type(context.get('pageIndex')) is int and context['pageIndex']==i+1
                   and context.get('windowFrom')==row['window_from']
                   and context.get('windowThrough')==row['window_through'],'CHECKPOINT_CONTEXT')
            observed=_utc(context.get('observedAt'))
            _check(observed<=completed,'CHECKPOINT_CONTEXT_TIME')
            observations.append(observed)
            lower,upper=context.get('sliceSince'),context.get('sliceThrough')
            _check((lower is None)==(upper is None),'CHECKPOINT_CONTEXT_SLICE')
            if lower is not None:
                try:
                    a,b=date.fromisoformat(lower),date.fromisoformat(upper)
                except (TypeError,ValueError):
                    raise ValueError('INCREMENTAL_CHECKPOINT_CONTEXT_SLICE') from None
                _check(window_from<=a<b<=window_through and b-a==timedelta(days=1),'CHECKPOINT_CONTEXT_SLICE')
        _check(max(observations)==completed,'CHECKPOINT_WATERMARK_PROOF')
        rows.append((deepcopy(row),source,region))
    return rows,captured


def plan_incremental_discovery(registry_snapshot,checkpoint_snapshot,*,source_key,region_key,review=False,now=None):
    """Validate DB snapshot metadata and return a pure single-source read plan.

    Registry accepts its existing rows[0].registry export or an unwrapped object.
    Checkpoint snapshot accepts {projectRef,capturedAt,checkpoints:[snake rows]}
    or rows[0].snapshot. Each committed DB row needs durable_committed:true from
    the reviewed DB readback. This marker is not a substitute for final DML CAS.
    """
    registry=_unwrap(registry_snapshot,'registry');snapshot=_unwrap(checkpoint_snapshot,'snapshot')
    moment=_utc(now) if now is not None else datetime.now(timezone.utc)
    _check(moment<=datetime.now(timezone.utc),'NOW_IN_FUTURE')
    _check(isinstance(registry,dict) and registry.get('projectRef')==PROJECT_REF,'REGISTRY_PROJECT_REF')
    registry_captured=_utc(registry.get('capturedAt'))
    _check(registry_captured<=moment,'REGISTRY_SNAPSHOT_IN_FUTURE')
    _check(type(review) is bool,'REVIEW_MODE')
    read_mode='REVIEW' if review else 'ACTIVE'
    source=registered_source(registry,region_key=region_key,source_key=source_key)
    recipe=_recipe(source,read_mode)
    _check(source['configuration'].get('candidateRule') in REVIEWERS,'QUALIFICATION_RULE_NOT_CONFIGURED')
    max_pages=recipe.get('maxPages',5);request_limit=recipe.get('requestLimit',12)
    _check(type(max_pages) is int and 1<=max_pages<=60 and type(request_limit) is int
           and 2<=request_limit<=64,'SCAN_RUNTIME_BUDGET_INVALID')
    regions=[x for x in registry['regions'] if x['key']==region_key]
    _check(len(regions)==1 and regions[0].get('type') in ('STATE','CITY','COUNTY'),'REGISTERED_REGION')
    region=regions[0]
    rows,snapshot_captured=_checkpoint_rows(snapshot,registry,moment)
    scope=Scope(source['key'],source['version'],region['key'],'APPLICATIONS')
    selected=[row for row,s,r in rows if row['scope_key']==scope.key()]
    _check(len(selected)<=1,'CHECKPOINT_DUPLICATE')
    previous=selected[0] if selected else None
    planner=plan_incremental_read(scope,checkpoint_for_planner(previous),moment.isoformat(),
                                  updated_field=None,application_field=recipe['dateField'])
    _check(planner['mode'] in ('BASELINE','DELTA','RECONCILE'),'UNSUPPORTED_RESUME')
    since=date.fromisoformat(planner['nominal_date_from'])
    through=date.fromisoformat(planner['nominal_date_through'])+timedelta(days=1)
    reference=None
    if previous:
        reference={'scopeKey':previous['scope_key'],'revision':previous['revision'],
                   'completedThrough':previous['completed_through'],'lastFullScan':previous['last_full_scan'],
                   'commandHash':previous['command_hash'],'idempotencyKey':previous['idempotency_key'],
                   'sourceConfigurationHash':previous['source_configuration_hash'],'durableCommitted':True}
    return {'selectedSourceId':source['id'],'selectedSourceKey':source['key'],'selectedSourceVersion':source['version'],
            'selectedRegionId':region['id'],'selectedRegionKey':region['key'],'readMode':read_mode,
            'scopeKey':scope.key(),'mode':planner['mode'],'plannedAt':moment.isoformat(),
            'applicationField':recipe['dateField'],'since':since.isoformat(),'throughExclusive':through.isoformat(),
            'nominalThroughInclusive':planner['nominal_date_through'],'checkpointReference':reference,
            'ignoredOlderVersionCheckpoints':sum(s['key']==source['key'] and r['id']==region['id']
                                                 and s['version']!=source['version'] for row,s,r in rows),
            'registryHash':_hash(_json_bytes(registry)),'registryCapturedAt':registry_captured.isoformat(),
            'checkpointSnapshotHash':_hash(_json_bytes(snapshot)),'checkpointSnapshotCapturedAt':snapshot_captured.isoformat(),
            'maximumPages':max_pages,'requestLimit':request_limit,
            'configurationBinding':'IMMUTABLE_EXACT_SOURCE_ID_VERSION_SCOPE; PG hash checked when exported, final DML CAS required',
            'limitation':'No source revision field: daily seven-day overlap and weekly thirty-day application reconciliation, not a complete change feed.',
            'cloudWrites':0,'checkpointsAdvanced':0,'archiveCommitted':False,'sourcesActivated':0}


def run_incremental_discovery(registry_snapshot,checkpoint_snapshot,*,source_key,region_key,
                              raw_directory,review=False,now=None):
    """Run the validated plan with the unchanged normal public read transport."""
    plan=plan_incremental_discovery(registry_snapshot,checkpoint_snapshot,source_key=source_key,
                                    region_key=region_key,review=review,now=now)
    registry=_unwrap(registry_snapshot,'registry')
    view=deepcopy(registry)
    source_ids={s['id'] for s in registry['sources'] if s['key']==source_key}
    view['routes']=[r for r in registry['routes'] if r.get('sourceId') in source_ids
                    and r.get('regionId')==plan['selectedRegionId'] and r.get('purpose')=='DISCOVER']
    directory=Path(raw_directory)
    _check(not directory.exists(),'EXISTING_RUN_DIRECTORY_NOT_OVERWRITTEN')
    directory.mkdir(mode=0o700,parents=True,exist_ok=False)
    result=run_registry(view,raw_directory=directory,since=date.fromisoformat(plan['since']),
                        through=date.fromisoformat(plan['throughExclusive']),region_key=region_key,
                        mode=plan['readMode'],concurrency=1)
    reads=result['reads']
    _check(len(reads)==1 and reads[0]['sourceKey']==source_key
           and reads[0]['sourceVersion']==plan['selectedSourceVersion']
           and reads[0]['regionKey']==region_key,'SELECTED_SOURCE_DISPATCH')
    read=reads[0]
    report={**plan,'outcome':read['outcome'],'reads':reads,'requests':sum(x.get('requests',0) for x in reads),
            'allPagesComplete':read.get('allPagesComplete',False),
            'rawDirectory':str(directory),'cloudWrites':0,'checkpointsAdvanced':0,'archiveCommitted':False,
            'sourcesActivated':0,'checkpointCommitState':'NOT_RUN; captures require separate reviewed archive/receipt/CAS'}
    return report


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--registry',required=True,type=Path)
    parser.add_argument('--checkpoint-snapshot',required=True,type=Path)
    parser.add_argument('--source-key',required=True)
    parser.add_argument('--region',required=True)
    parser.add_argument('--raw-directory',required=True,type=Path)
    parser.add_argument('--report',required=True,type=Path)
    parser.add_argument('--review',action='store_true')
    parser.add_argument('--now',help='Explicit aware UTC planning instant; defaults to actual UTC now')
    args=parser.parse_args()
    if args.report.exists():raise SystemExit('INCREMENTAL_EXISTING_REPORT_NOT_OVERWRITTEN')
    if not args.report.parent.is_dir():raise SystemExit('INCREMENTAL_REPORT_PARENT_REQUIRED')
    try:
        result=run_incremental_discovery(_json(args.registry.read_bytes()),_json(args.checkpoint_snapshot.read_bytes()),
            source_key=args.source_key,region_key=args.region,raw_directory=args.raw_directory,review=args.review,now=args.now)
        code=0 if result['outcome']=='COMPLETE' else 2
    except ValueError as error:
        result={'outcome':'STOPPED','reason':str(error),'cloudWrites':0,'checkpointsAdvanced':0,
                'archiveCommitted':False,'sourcesActivated':0}
        code=2
    result['registrySnapshotFileHash']=_hash(args.registry.read_bytes())
    result['checkpointSnapshotFileHash']=_hash(args.checkpoint_snapshot.read_bytes())
    with os.fdopen(os.open(args.report,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as handle:
        import json
        json.dump(result,handle,indent=2);handle.write('\n')
    import json
    print(json.dumps({k:v for k,v in result.items() if k in ('selectedSourceId','selectedSourceKey','selectedSourceVersion',
        'selectedRegionKey','mode','since','throughExclusive','checkpointReference','outcome','reason','requests',
        'reads','allPagesComplete','cloudWrites','checkpointsAdvanced','archiveCommitted')}))
    raise SystemExit(code)


if __name__=='__main__':main()
