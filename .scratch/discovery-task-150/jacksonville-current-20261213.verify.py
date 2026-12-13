"""Verify the saved terminal DNS attempt, without retrying the failed origin."""
from pathlib import Path
from datetime import datetime,timezone
import ast,json,sys
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash,_json
PREFIX=ROOT/'.scratch/discovery-task-150/jacksonville-current-20261213'
PRIVATE=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212/jacksonville-current'
registry=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212/registry-after-catalog.private.json'
raw=Path(str(PREFIX)+'.entry.json').read_bytes();result=_json(raw)
assert result['status']=='STOPPED' and result['reason']=='gaierror'
assert result['sourceId']==21 and result['sourceVersion']==1 and result['requests']==0
assert result['http']==[] and result['recordCount'] is None and result['contactsCount'] is None
assert result['cloudWrites']==0 and all(result[k]=='NOT_RUN' for k in ('details','contactsTab','attachments'))
assert not (PRIVATE/'entry/manifest.json').exists() and not list((PRIVATE/'entry').glob('*.response'))
assert (PRIVATE/'entry').stat().st_mode&0o777==0o700
assert _hash(registry.read_bytes())=='sha256:addff695df85024913558afe98f8335edb9faf9683f9d1886802fbf1359bc12e'
reg=_json(registry.read_bytes())['rows'][0]['registry'];source=next(s for s in reg['sources'] if s['id']==21)
assert source['version']==1 and source['configurationHash']=='sha256:a2e20fb25850ebc9cd25ec3f8cfc3548259f0786f456963d9c14c8dbe5fb3489'
script=Path(str(PREFIX)+'.read.py');ast.parse(script.read_text())
summary=dict(evidence='OBSERVED',sourceId=21,sourceVersion=1,sourceStatus='VERIFIED',permission='REVIEW_REQUIRED',
 actualOutcome='UNAVAILABLE_DNS_BEFORE_ROBOTS',requests=0,httpResponses=0,rawSnapshotCount=0,
 sourceInputHash=_hash(registry.read_bytes()),resultHash=_hash(raw),readerHash=_hash(script.read_bytes()),
 resultFileModifiedUTC=datetime.fromtimestamp(Path(str(PREFIX)+'.entry.json').stat().st_mtime,timezone.utc).isoformat(),
 timestampProvenance='ORIGINAL_RESULT_FILE_MTIME_NOT_APPLICATION_TIME',
 recordCount=None,contactCount=None,applicationDateSemantics='NOT_VERIFIED',storefrontQualification='NOT_RUN',
 details='NOT_RUN',contactsTab='NOT_RUN',attachments='NOT_RUN',cloudWrites=0,sourceActivated=False,
 watermarkAdvanced=False,newCityCoverage=False)
out=json.dumps(summary,indent=2)+'\n';Path(str(PREFIX)+'.actual.json').write_text(out);print(out,end='')
