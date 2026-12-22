"""Check captured boundary evidence without a network connection or database access."""
from pathlib import Path
from runpy import run_path
import json
import stat

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
M=run_path(str(HERE/'state-source-20261222.read.py'))
P=ROOT/'private/discovery-contact-review-20261205/state-source-20261222'
registry_path=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212/registered-current-1221.private.json'
registry_bytes=registry_path.read_bytes()
registry=json.loads(registry_bytes)['rows'][0]['registry']
assert registry['projectRef']==M['REF']
public={name:json.loads((HERE/f'state-source-20261222.{name}.json').read_bytes()) for name in ('de','de-replay','md','md-replay','or')}
responses=0
for target in ('de','md'):
    directory=P/target
    raw=M['_private_file'](directory,'manifest.json').read_bytes()
    entries=json.loads(raw)
    assert M['_hash'](raw)==public[target]['manifestHash']==public[target+'-replay']['manifestHash']
    assert directory.stat().st_mode & 0o077==0
    for item in entries:
        body=M['_private_file'](directory,item['rawFile']).read_bytes()
        assert len(body)==item['bytes'] and M['_hash'](body)==item['rawHash']==item['originalHash']
        assert item['exactOriginalBytes'] is True
        M['datetime'].fromisoformat(item['observedAt'])
        assert item['kind'] in ('ROBOTS','METADATA','YEAR_AGGREGATE')
        responses+=1
    assert entries[0]['kind']=='ROBOTS'
assert [(r['status'],r['kind']) for r in json.loads((P/'de/manifest.json').read_bytes())]==[(404,'ROBOTS'),(200,'METADATA'),(200,'YEAR_AGGREGATE')]
assert [(r['status'],r['kind']) for r in json.loads((P/'md/manifest.json').read_bytes())]==[(406,'ROBOTS')]
de=public['de-replay']
assert de['records']==2750 and de['first_year']=='2008' and de['last_year']=='2024'
assert not de['applicationDayPresent'] and not de['contactFieldsPresent'] and not de['earlyLeadReady']
assert de['recentApplicationCount'] is None and de['storefrontCandidates'] is None and de['requests']==0
assert public['de']['reason']=='STATE_SOURCE_DE_STATS'
assert public['md']['reason']==public['md-replay']['reason']=='STATE_SOURCE_ROBOTS_UNAVAILABLE'
assert public['or']['reason']=='gaierror' and public['or']['requests']==0 and public['or']['manifestHash'] is None
for report in public.values():
    assert report['registryHash']==M['_hash'](registry_bytes) and report['cloudWrites']==0
    assert report['recentApplicationCount'] is None and report['contacts']==report['attachments']=='NOT_RUN'
assert responses==4
print(json.dumps(dict(verifiedCapturedResponses=responses,ordinaryGetAttempts=5,networkCalls=0,
    sourceIds=[18,366,83],metadataFieldCount=len(de['fields']),delawareLatestApprovalYear='2024',
    dataOriginalHashesVerified=4,mdRecordReads=0,orHttpResponses=0,cloudWrites=0,
    earlyLeadSourcesEstablished=0),sort_keys=True))
