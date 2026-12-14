"""Explicit public-research review; no active recipe, DB, contacts or publication.

Use --review --live for bounded reads, otherwise --review --manifest-hash for
exact private replay. REVIEW_REQUIRED remains unchanged. All record values and
identifiers stay in the new 0700 directory; stdout is aggregate only.
"""
from datetime import date,datetime,timedelta,timezone
from pathlib import Path
from urllib.parse import urlencode,urlsplit
from urllib.robotparser import RobotFileParser
from collections import Counter
import argparse,json,os,re,time
from discovery_archive_packet import _hash,_json,_json_bytes,_instant,_private_file
from little_rock_application_fields import SOURCE_KEY,SOURCE_URL,FIELDS,application_day,review_cohort
from run_discovery import PublicReadTransport,ScanError

ENDPOINT=SOURCE_URL+'/query'
REGION='US:AR:CITY:LITTLE_ROCK'
AGENT='SignFlow-public-source-review'
def check(ok,reason):
 if not ok:raise ScanError('LITTLE_ROCK_REVIEW_'+reason)

def binding(raw,pin,review,now):
 check(review is True and _hash(raw)==pin,'EXPLICIT_REVIEW_AND_REGISTRY_HASH')
 reg=_json(raw)['rows'][0]['registry'];check(reg['projectRef']=='cqgahycxekkmjgowwldo','PROJECT')
 check(timedelta(0)<=now-_instant(reg['capturedAt'])<timedelta(hours=24),'REGISTRY_STALE')
 sources=[s for s in reg['sources'] if s['key']==SOURCE_KEY]
 check(bool(sources),'SOURCE_REQUIRED');s=max(sources,key=lambda s:s['version'])
 check(sum(x['version']==s['version'] for x in sources)==1 and s['url']==SOURCE_URL and s['endpoint']==ENDPOINT
   and s['kind']=='PUBLIC_SEARCH' and s['status']=='VERIFIED' and s['permission']=='REVIEW_REQUIRED'
   and s.get('earlyLeadReady') is False,'SOURCE_REVIEW_ONLY')
 regions=[r for r in reg['regions'] if r['key']==REGION]
 check(len(regions)==1 and any(r['regionId']==regions[0]['id'] and r['sourceId']==s['id']
   and r['purpose']=='DIRECTORY' for r in reg['routes']),'REGION_ROUTE')
 return s

def query(where,offset=0,latest=False):
 return ENDPOINT+'?'+urlencode(dict(f='json',where=where,
  outFields='AppDate,OBJECTID' if latest else ','.join(FIELDS),returnGeometry='false',
  orderByFields='AppDate DESC,OBJECTID DESC' if latest else 'AppDate ASC,OBJECTID ASC',
  resultOffset=offset,resultRecordCount=1 if latest else 500))

def collect(read,since,through):
 check(type(since) is date and type(through) is date and timedelta(0)<through-since<=timedelta(days=31),'WINDOW')
 def get(url,kind):
  r=read(url,kind);check(r['status']==200 and type(r['body']) is bytes and len(r['body'])<=8000000,'HTTP_OR_SIZE')
  _instant(r['observedAt']);data=_json(r['body']);check(isinstance(data,dict) and 'error' not in data,'RESPONSE_SCHEMA');return data
 metadata=get(SOURCE_URL+'?f=pjson','METADATA')
 fields={f['name']:f['type'] for f in metadata.get('fields',[])};advanced=metadata.get('advancedQueryCapabilities',{})
 check(metadata.get('name')=='Open Permits' and metadata.get('type')=='Feature Layer'
   and 'Query' in metadata.get('capabilities','').split(',') and advanced.get('supportsPagination') is True
   and advanced.get('supportsOrderBy') is True and metadata.get('maxRecordCount',0)>=500
   and fields.get('AppDate')=='esriFieldTypeString' and fields.get('PermitNumber')=='esriFieldTypeString'
   and fields.get('OBJECTID')=='esriFieldTypeOID' and set(FIELDS)<=fields.keys(),'METADATA_CONTRACT')
 latest=get(query('AppDate IS NOT NULL',latest=True),'LATEST_APPLICATION')
 check(isinstance(latest.get('features'),list) and len(latest['features'])<=1,'LATEST_SCHEMA')
 latest_day=application_day(latest['features'][0]['attributes'].get('AppDate')) if latest['features'] else None
 check(not latest['features'] or latest_day is not None,'LATEST_APPLICATION_DATE')
 check(latest_day is None or latest_day<through,'FUTURE_SOURCE_DATE')
 where="AppDate >= '"+since.isoformat()+"T00:00:00' AND AppDate < '"+through.isoformat()+"T00:00:00'"
 rows=[];seen=set();previous=None
 for page in range(6):
  payload=get(query(where,page*500),'APPLICATIONS');features=payload.get('features');limited=payload.get('exceededTransferLimit',False)
  check(isinstance(features,list) and len(features)<=500 and type(limited) is bool,'PAGE_SCHEMA')
  check(not limited or bool(features),'EMPTY_TRUNCATED_PAGE')
  for feature in features:
   r=feature.get('attributes');check(isinstance(r,dict) and set(r)==set(FIELDS),'ORIGINAL_FIELDS')
   moment=application_day(r.get('AppDate'));oid=r.get('OBJECTID')
   check(moment is not None and since<=moment<through and type(oid) is int and oid>0,'PAGE_ID_DATE')
   cursor=(datetime.fromisoformat(r['AppDate']),oid)
   check(oid not in seen and (previous is None or cursor>previous),'PAGE_ORDER_OR_DUPLICATE')
   check(latest_day is not None and moment<=latest_day,'SOURCE_CHANGED_DURING_REVIEW')
   seen.add(oid);previous=cursor;rows.append(r)
  if len(features)<500 and not limited:break
 else:raise ScanError('LITTLE_ROCK_REVIEW_PAGE_BUDGET_INCOMPLETE')
 reviews=review_cohort(rows,since,through)
 return dict(rawRows=rows,reviews=reviews,sourceLatestAppliedDate=latest_day.isoformat() if latest_day else None,
   sourceLagDays=(through-timedelta(days=1)-latest_day).days if latest_day else None,pages=page+1,allPagesComplete=True)

def replay(directory,pin):
 raw=_private_file(directory,'manifest.json').read_bytes();check(_hash(raw)==pin,'MANIFEST_HASH');items=_json(raw)
 check(isinstance(items,list) and 4<=len(items)<=9,'CAPTURE_SCOPE');values=[];previous=None
 for i in items:
  check(re.fullmatch('[a-f0-9]{64}[.]response',i['rawFile']) and urlsplit(i['url']).netloc=='maps.littlerock.gov'
    and urlsplit(i['url']).scheme=='https' and i.get('method','GET')=='GET','CAPTURE_PATH')
  body=_private_file(directory,i['rawFile']).read_bytes();moment=_instant(i['observedAt'])
  check(_hash(body)==i['rawHash'] and len(body)==i['bytes']<=8000000 and (previous is None or previous<=moment),'CAPTURE_HASH_TIME')
  previous=moment;values.append(dict(i,body=body))
 robot=values[0];check(robot['kind']=='ROBOTS' and robot['url']=='https://maps.littlerock.gov/robots.txt'
   and robot['status'] in (200,404),'ROBOTS')
 parser=RobotFileParser();parser.parse(robot['body'].decode().splitlines() if robot['status']==200 else ['User-agent: *','Disallow:'])
 check(robot['status']==404 or re.search(rb'user-agent\s*:',robot['body'],re.I),'ROBOTS_BODY')
 delay=parser.crawl_delay(AGENT) or 0;check(delay<=60 and not parser.request_rate(AGENT),'POLICY_RATE')
 for before,current in zip(values,values[1:]):
  check(parser.can_fetch(AGENT,current['url']) and (_instant(current['observedAt'])-_instant(before['observedAt'])).total_seconds()>=delay,'ROBOTS_DELAY')
 index=1
 def read(url,kind):
  nonlocal index
  check(index<len(values) and values[index]['url']==url and values[index]['kind']==kind,'REPLAY_QUERY_SCOPE')
  item=values[index];index+=1;return item
 def complete():check(index==len(values),'REPLAY_UNUSED_RESPONSES')
 return read,complete

def main(argv=None):
 parser=argparse.ArgumentParser(description=__doc__)
 for name in ('registry','directory'):parser.add_argument('--'+name,type=Path,required=True)
 parser.add_argument('--registry-hash',required=True);parser.add_argument('--manifest-hash')
 parser.add_argument('--review',action='store_true');parser.add_argument('--live',action='store_true')
 parser.add_argument('--since',type=date.fromisoformat);parser.add_argument('--through-exclusive',type=date.fromisoformat)
 args=parser.parse_args(argv);now=datetime.now(timezone.utc)
 check(args.live != bool(args.manifest_hash),'LIVE_OR_REPLAY_REQUIRED')
 source=binding(args.registry.read_bytes(),args.registry_hash,args.review,now)
 through=args.through_exclusive or now.date()+timedelta(days=1);since=args.since or through-timedelta(days=30)
 check((args.since is None)==(args.through_exclusive is None),'EXPLICIT_WINDOW_PAIR')
 check(timedelta(0)<through-since<=timedelta(days=31),'WINDOW')
 os.umask(0o077);requests=0
 if args.live:
  transport=PublicReadTransport(args.directory,request_limit=9);transport.prepare(ENDPOINT)
  robot=transport.manifest[0];raw=(args.directory/robot['rawFile']).read_bytes()
  check(robot['status']==404 or re.search(rb'user-agent\s*:',raw,re.I),'ROBOTS_BODY')
  delay=transport.robots.crawl_delay(AGENT) or 0;check(delay<=60 and not transport.robots.request_rate(AGENT),'POLICY_RATE')
  def read(url,kind):
   if delay:time.sleep(delay)
   r=transport.read(url);transport.capture(dict(r,url=url,kind=kind,sourceId=source['id'],sourceVersion=source['version']));return r
  complete=lambda:None
 else:
  check(args.directory.is_dir() and args.directory.stat().st_mode&0o077==0,'PRIVATE_DIRECTORY')
  read,complete=replay(args.directory,args.manifest_hash)
 result=collect(read,since,through);complete()
 if args.live:requests=transport.requests
 summary=dict(outcome='RESEARCH_REVIEW_ONLY',sourceKey=SOURCE_KEY,sourceId=source['id'],sourceVersion=source['version'],
   since=since.isoformat(),throughExclusive=through.isoformat(),rawRows=len(result['rawRows']),uniquePermits=len(result['reviews']),
   states=dict(Counter(r['status'] for r in result['reviews'])),sourceLatestAppliedDate=result['sourceLatestAppliedDate'],
   originalSubjects=sum(len(r['originalSubjects']) for r in result['reviews']),
   sourceLagDays=result['sourceLagDays'],pages=result['pages'],allPagesComplete=True,requestsIssued=requests,
   manifestHash=_hash((args.directory/'manifest.json').read_bytes()),cloudWrites=0,contactsExtracted=0,
   sourceActivated=False,activeScanRecipeConnected=False,cityOpportunityCount=None)
 content=_json_bytes(dict(summary=summary,review=result))
 path=args.directory/('review-'+_hash(content)[7:]+'.private.json')
 if path.exists():check(path.read_bytes()==content,'OUTPUT_DRIFT')
 else:
  with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:handle.write(content)
 print(json.dumps(summary));return summary

if __name__=='__main__':
 try:main()
 except (OSError,ValueError,TypeError,KeyError,IndexError,ScanError) as error:
  reason=str(error) if isinstance(error,ScanError) and re.fullmatch('[A-Z_]+',str(error)) else type(error).__name__
  print(json.dumps(dict(outcome='UNAVAILABLE_NOT_ZERO',reason=reason,cityOpportunityCount=None,cloudWrites=0)))
  raise SystemExit(2) from None
