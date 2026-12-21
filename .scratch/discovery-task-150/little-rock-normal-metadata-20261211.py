"""Normal same-origin curl robots -> metadata, bounded; no source data rows."""
from pathlib import Path
from datetime import datetime,timezone
from hashlib import sha256
import json,os,subprocess,time
from urllib.robotparser import RobotFileParser
base=Path('private/discovery-contact-review-20261205/little-rock-normal-metadata-20261211')
base.mkdir(mode=0o700,exist_ok=False)
report={'evidenceLabel':'OBSERVED','sourceId':9,'sourceVersion':1,'requests':[],'dataRowsRead':0,'cloudWrites':0,'sourceActivated':False}
origin='https://maps.littlerock.gov';endpoint=origin+'/server/rest/services/Permits/MapServer/0?f=pjson'
def get(name,url,kind):
 out=base/(name+'.response');headers=base/(name+'.headers.private.txt');err=base/(name+'.private.log')
 for p in (out,headers,err):p.touch(mode=0o600,exist_ok=False)
 at=datetime.now(timezone.utc).isoformat()
 with err.open('wb') as f:
  result=subprocess.run(['curl','--silent','--show-error','--max-time','15','--max-filesize','500000','--proto','=https','--user-agent','SignFlow-public-source-review/1.0','--dump-header',str(headers),'--output',str(out),'--write-out','%{http_code}',url],stderr=f,stdout=subprocess.PIPE)
 raw=out.read_bytes();code=int(result.stdout.decode().strip() or 0)
 item={'kind':kind,'url':url,'method':'GET','observedAt':at,'curlExitCode':result.returncode,'httpStatus':code or None,'bytes':len(raw),'rawHash':'sha256:'+sha256(raw).hexdigest() if raw else None,'rawFile':out.name}
 report['requests'].append(item)
 if result.returncode or code not in (200,404) or code==404 and kind!='ROBOTS':raise ValueError('NO_ALLOWED_COMPLETE_RESPONSE')
 return item,raw
try:
 entry,raw=get('robots',origin+'/robots.txt','ROBOTS')
 if entry['httpStatus']==200 and raw.lstrip().startswith(b'<'):raise ValueError('ROBOTS_HTML_NOT_POLICY')
 robot=RobotFileParser();robot.parse(raw.decode().splitlines() if entry['httpStatus']==200 else ['User-agent: *','Disallow:'])
 if not robot.can_fetch('SignFlow-public-source-review',endpoint):raise ValueError('ROBOTS_DISALLOWED')
 delay=robot.crawl_delay('SignFlow-public-source-review') or 1
 if delay>30:raise ValueError('CRAWL_DELAY_REQUIRES_LATER_REVIEW')
 time.sleep(delay)
 entry,raw=get('metadata',endpoint,'METADATA')
 data=json.loads(raw)
 if 'error' in data:raise ValueError('API_METADATA_ERROR')
 fields=[f['name'] for f in data.get('fields',[])]
 report.update(outcome='METADATA_READ',fields=fields,dateFields=[f for f in fields if 'date' in f.lower()],phoneEmailFields=[f for f in fields if 'phone' in f.lower() or 'email' in f.lower()],hasAttachments=data.get('hasAttachments'),copyright=data.get('copyrightText'),supportsPagination=data.get('advancedQueryCapabilities',{}).get('supportsPagination'),sourcePermission='REVIEW_REQUIRED; no source rows read')
except (OSError,ValueError) as error:report.update(outcome='STOPPED',reason=str(error))
summary=Path('.scratch/discovery-task-150/little-rock-normal-metadata-20261211.json')
summary.write_text(json.dumps(report,indent=2)+chr(10))
print(json.dumps(report));raise SystemExit(0 if report['outcome']=='METADATA_READ' else 2)
