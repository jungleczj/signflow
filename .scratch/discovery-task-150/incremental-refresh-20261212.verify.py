"""Check the private source snapshots, executed commands, independent readbacks and in-place replays."""
from pathlib import Path
from hashlib import sha256
import sys,json
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts/contacts'))
from discovery_archive_sql import render_discovery_archive_sql
from discovery_checkpoint import render_checkpoint_sql
from structured_primary_archive import receipt_from_readback
from primary_archive_sql import render_primary_archive_sql
d=root/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
def load(name):return json.loads((d/(name+'.private.json')).read_bytes())
def result(name):return load(name)['rows'][0]
def digest(body):return 'sha256:'+sha256(body).hexdigest()
def executed(name,sql):
    body=sql.replace("set local timezone='UTC';","set local timezone='UTC';\nset local role service_role;").encode()
    assert (d/(name+'.private.sql')).read_bytes()==body
    return digest(body)
def receipts(name,delta):
    first,replay=[result('runs/'+name+'-'+k)['receipt'] for k in ('first','repeat')]
    assert all(first[k]==v for k,v in delta.items())
    assert replay=={**first,**dict.fromkeys(delta,0)}
    return first
runs=load('run-safe-summary')['results']
assert len(runs)==6 and all(t['exitCode']==0 and t['allPagesComplete'] and t['outcome']=='COMPLETE' for t in runs)
assert [sum(t[k] for t in runs) for k in ('requests','recordCount','candidateCount')]==[16,694,34]
summary={'evidence':'OBSERVED','organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
         'scans':runs,'packets':load('packet-safe-summary'),'archives':[]}
db=result('new-readback')['result']
assert (db['leadCount'],db['contactCount'],db['cohortContacts'])==(42,12,0)
assert [l['id'] for l in db['leads']]==list(range(43,51))
scopes={s['source']['id']:s for s in result('archive-preflight')['scopes']}
actor='system:task150-refresh-20261212'
for sid,n in ((332,7),(345,1),(335,0)):
    prefix='runs/'+str(sid)
    data=(d/(prefix+'-packet.private.json')).read_bytes()
    assert digest(data)==next(r['packetHash'] for r in summary['packets'] if r['sourceId']==sid)
    if n:
        key='task150:refresh:20261212:source'+str(sid)
        receipt=receipts(str(sid)+'-archive-v2',dict(recordDelta=n,leadDelta=n))
        assert receipt['contactsWritten']==0 and receipt['itemCount']==n and receipt['packetHash']==digest(data)
        sql=render_discovery_archive_sql(data,expected_packet_hash=digest(data),preflight=scopes[sid],
                                          actor_key=actor,idempotency_key=key)
        sql_hash=executed(prefix+'-archive-v2',sql)
        ids=[]
        for item in receipt['items']:
            lead,=[l for l in db['leads'] if l['id']==item['leadId']]
            assert lead['proven'] and lead['source_id']==sid and lead['parent_id']==item['recordId']
            assert lead['applied_on']==item['appliedOn'] and lead['raw_hash']==item['rawHash']
            assert lead['sign_check_status']=='NOT_CHECKED' and lead['identity_status']==lead['supplier_selection']=='UNKNOWN'
            ids.append(lead['id'])
        summary['archives'].append(dict(sourceId=sid,leadIds=ids,sqlHash=sql_hash,replayLeadDelta=0,replayRecordDelta=0))
    else:
        cp=db['checkpoint']
        receipt=receipts('335-checkpoint',dict(checkpointDelta=1,rawDelta=1))
        assert cp['durable_committed'] and cp['revision']==receipt['revision']==3 and not cp['candidate_lead_ids']
        assert cp['page_record_ids']==receipt['rawIds'] and cp['last_full_scan']==scopes[sid]['previousCheckpoint']['last_full_scan']
        summary['checkpoint']=dict(sourceId=sid,revision=3,lastFullScan=cp['last_full_scan'],pageIds=receipt['rawIds'],
            replayCheckpointDelta=0,replayRawDelta=0,sqlHash=executed(prefix+'-checkpoint-command',render_checkpoint_sql(
            data,expected_packet_hash=digest(data),preflight=load(prefix+'-checkpoint-preflight'),actor_key=actor,
            idempotency_key='task150:refresh-cp:20261212:source335',mode='DELTA')))
before,first,repeat=[result('50-primary-'+k)['scope'] for k in ('preflight','first','repeat')]
assert first==repeat and first['rowCounts']=={**before['rowCounts'],'raw':before['rowCounts']['raw']+2,'receipts':before['rowCounts']['receipts']+1}
m=load('50-primary')
committed=receipt_from_readback(m,load('50-run/result'),first,run_manifest=load('50-manifest'))
assert committed['archiveCommitted'] and first['rowCounts']['newCandidates']==0
row,=first['originals']
assert row['subjects']==3 and row['contacts']==0 and row['confidenceCalculated'] is False
assert set(row['roles'])=={'APPLICANT','FILING_REPRESENTATIVE','PROPERTY_OWNER'}
summary.update(researchLeads=db['leadCount'],newContacts=0,primary={k:row[k] for k in
    ('sourceId','leadId','rawRecordId','roles','subjects','contacts','detailsStatus','contactsStatus','attachmentsStatus','confidenceCalculated')},
    primarySQLHash=executed('50-primary',render_primary_archive_sql(m)),primaryReplayEqual=True,
    limitations=['Pending sign checks and tenant identity','No verified new sales channels','No full registered-city coverage'])
print(json.dumps(summary,indent=2))
