"""Offline proof of source binding and two terminal DNS checks; no retry."""
from pathlib import Path
from datetime import datetime,timedelta,timezone
import ast,json,sys
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash,_json,_instant
PREFIX=ROOT/'.scratch/discovery-task-150/jacksonville-current-20261214'
BASE=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
raw=(BASE/'registered-registry-1213.private.json').read_bytes()
assert _hash(raw)=='sha256:d7b93950f82dd04f18205aa817c45d73474234551693a2e5586e9e363418ae67'
registry=_json(raw)['rows'][0]['registry'];source=next(s for s in registry['sources'] if s['id']==21)
assert registry['projectRef']=='cqgahycxekkmjgowwldo' and source['key']=='us-fl-jacksonville-epics-search'
assert source['version']==1 and source['permission']=='REVIEW_REQUIRED'
assert any(r['sourceId']==21 and r['regionId']==19 for r in registry['routes'])
entry=_json(Path(str(PREFIX)+'.entry.json').read_bytes())
guides=_json(Path(str(PREFIX)+'.guides.json').read_bytes())
assert _instant(entry['startedAt'])<_instant(entry['endedAt'])<=_instant(guides['endedAt'])
for r in [entry,guides]:
 assert r['status']=='STOPPED' and r['reason']=='gaierror' and r['requests']==0
 assert r['http']==[] and r['cloudWrites']==0
assert entry['recordCount'] is None and entry['contactCount'] is None and not entry['window']['queried']
assert all(entry[k]=='NOT_RUN' for k in ('details','contactsTab','attachments'))
assert not entry['sourceActivated'] and not entry['watermarkAdvanced']
assert guides['facts']==[] and not guides['recordsRead'] and not guides['contactValuesRead']
private=BASE/'jacksonville-current-20261214'
assert not list(private.rglob('*.response')) and not list(private.rglob('manifest.json'))
assert all((private/f).stat().st_mode&0o777==0o700 for f in ('entry','guides'))
for suffix in ['.read.py','.guides.py']:ast.parse(Path(str(PREFIX)+suffix).read_text())
through=datetime.fromisoformat(entry['startedAt']).date()+timedelta(days=1)
safe=dict(evidence='OBSERVED',sourceId=21,sourceVersion=1,permission='REVIEW_REQUIRED',
 currentOutcome='UNAVAILABLE_DNS_BEFORE_ROBOTS',terminalChecks=2,httpRequests=0,httpResponses=0,rawSnapshots=0,
 sourceInputHash=_hash(raw),sourceConfigurationHash=source['configurationHash'],
 attemptStartedAt=entry['startedAt'],attemptEndedAt=guides['endedAt'],
 originalEntryResultHash=_hash(Path(str(PREFIX)+'.entry.json').read_bytes()),
 originalGuidesResultHash=_hash(Path(str(PREFIX)+'.guides.json').read_bytes()),
 originalPlannedWindowNotExecuted=entry['window'],correctThirtyDayWindow=dict(since=(through-timedelta(days=30)).isoformat(),
 throughExclusive=through.isoformat(),queried=False),
 recordCount=None,contactCount=None,applicationDateSemantics='NOT_VERIFIED',
 details='NOT_RUN',contactsTab='NOT_RUN',attachments='NOT_RUN',cloudWrites=0,newLeads=0,newContactValues=0,
 sourceActivated=False,watermarkAdvanced=False,newCityCoverage=False)
out=json.dumps(safe,indent=2)+'\n';Path(str(PREFIX)+'.actual.json').write_text(out);print(out,end='')
