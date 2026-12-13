"""Verify current Salt Lake GIS metadata and aggregate freshness captures offline.

Field presence is independent from source recency and contact/business
qualification. Current record values are never extracted by this reviewer.
"""
from datetime import datetime,timezone
from pathlib import Path
from urllib.parse import parse_qs,urlsplit
import re

from discovery_archive_packet import _hash,_json,_instant,_private_file
from run_discovery import ScanError

BASE='https://maps.slc.gov/server/rest/services/Accela/Accela_Permits_v2/MapServer/1'
FIELDS={'AppliedDate':'esriFieldTypeDate','PermitNumber':'esriFieldTypeString','WorkDescription':'esriFieldTypeString',
 'ApplicationStatus':'esriFieldTypeString','FULL_':'esriFieldTypeString','UNIT':'esriFieldTypeString',
 'Applicant':'esriFieldTypeString','ApplicantPhone':'esriFieldTypeString','ApplicantEmail':'esriFieldTypeString'}
RULE='slc-original-date-freshness-v1'

def check(ok,reason):
 if not ok:raise ScanError('SLC_SOURCE_'+reason)

def load_pages(directory,pin):
 raw=_private_file(directory,'manifest.json').read_bytes()
 check(_hash(raw)==pin,'MANIFEST')
 pages=[];previous=None
 for item in _json(raw):
  check(re.fullmatch('[a-f0-9]{64}[.]response',item['rawFile']),'FILENAME')
  body=_private_file(directory,item['rawFile']).read_bytes()
  moment=_instant(item['observedAt'])
  check(_hash(body)==item['rawHash'] and len(body)==item['bytes']<=8000000 and
     item['rawFile']==item['rawHash'][7:]+'.response' and item['status'] in (200,404)
     and (previous is None or previous<=moment),'CAPTURE')
  previous=moment;pages.append(dict(item,body=body))
 check(pages and pages[0]['kind']=='ROBOTS' and pages[0]['url']=='https://maps.slc.gov/robots.txt','ROBOTS_CAPTURE')
 from urllib.robotparser import RobotFileParser
 parser=RobotFileParser()
 parser.parse(pages[0]['body'].decode().splitlines() if pages[0]['status']==200 else ['User-agent: *','Disallow:'])
 check(all(i['status']==200 and i['url'].startswith('https://maps.slc.gov/') and parser.can_fetch(
   'SignFlow-public-source-review',i['url']) for i in pages[1:]),'READ_SCOPE')
 return pages

def evaluate(metadata,groups,freshness,since,through):
 check(metadata.get('name')=='Active Building Permits' and metadata.get('type')=='Feature Layer'
    and 'Query' in metadata.get('capabilities','').split(','),'LAYER')
 fields={f['name']:f['type'] for f in metadata.get('fields',[])}
 check(all(fields.get(k)==v for k,v in FIELDS.items()),'FIELDS')
 check(isinstance(groups,dict) and 'error' not in groups and isinstance(groups.get('features'),list)
    and not groups.get('exceededTransferLimit') and len(groups['features'])<500,'GROUPS')
 check(isinstance(freshness,dict) and 'error' not in freshness and not freshness.get('exceededTransferLimit')
    and isinstance(freshness.get('features'),list) and len(freshness['features'])==1,'FRESHNESS')
 stats=freshness['features'][0]['attributes']
 check(type(stats.get('records')) is int and stats['records']>=0
    and type(stats.get('latest_applied')) is int,'STATISTICS')
 latest=datetime.fromtimestamp(stats['latest_applied']/1000,timezone.utc).date()
 check(latest<through,'FUTURE_APPLICATION')
 check(all(type(g['attributes'].get('records')) is int and g['attributes']['records']>=0
   for g in groups['features']),'GROUP_COUNTS')
 current=sum(g['attributes']['records'] for g in groups['features'])
 check(current<=stats['records'],'GROUP_SCOPE')
 return dict(rule=RULE,metadataFields=len(fields),originalRoleFields=['Applicant','Owner'],
   originalChannelFields=['ApplicantPhone','ApplicantEmail'],records=stats['records'],
   latestPublishedAppliedDate=latest.isoformat(),since=since.isoformat(),throughExclusive=through.isoformat(),
   matchedPublishedWindow=current,status='STALE' if latest<since else 'NEEDS_APPLICATION_REVIEW',
   cityOpportunityCount=None,earlyLeadReady=False,sourceActivated=False,contactFieldsRead=False,
   details='NOT_RUN',contactsTab='NOT_RUN',attachments='NOT_RUN',
   dateSemantics='APPLIEDDATE_ALIAS_ONLY_ORIGINAL_SUBMISSION_SEMANTICS_NOT_YET_VERIFIED')

def review(root,pins):
 from datetime import date
 source=load_pages(root/'slc-current-source',pins['slc-current-source'])
 stats=load_pages(root/'slc-current-statistics-html',pins['slc-current-statistics-html'])
 check([r['kind'] for r in source]==['ROBOTS','SOURCE_METADATA'] and source[1]['url']==BASE+'?f=pjson','METADATA')
 check([r['kind'] for r in stats]==['ROBOTS','PUBLIC_DATA_POLICY','RECENT_APPLICATION_TYPE_COUNTS','SOURCE_FRESHNESS'],
       'STATISTICS_SCOPE')
 where="AppliedDate >= TIMESTAMP '2026-11-14 00:00:00' AND AppliedDate < TIMESTAMP '2026-12-14 00:00:00'"
 expected_stats='[{"statisticType":"count","onStatisticField":"OBJECTID","outStatisticFieldName":"records"},'\
  '{"statisticType":"max","onStatisticField":"AppliedDate","outStatisticFieldName":"latest_applied"},'\
  '{"statisticType":"max","onStatisticField":"PermitIssuance","outStatisticFieldName":"latest_issued"}]'
 for entry,condition in [(stats[2],where),(stats[3],'1=1')]:
  url=urlsplit(entry['url']);params=parse_qs(url.query)
  check(url.scheme+'://'+url.netloc+url.path==BASE+'/query' and params['f']==['json']
    and params['where']==[condition] and params['outStatistics']==[expected_stats]
    and params['returnGeometry']==['false'] and 'outFields' not in params,'AGGREGATE_QUERY')
 text=re.sub('<[^>]+>',' ',stats[1]['body'].decode(errors='replace'))
 check(stats[1]['url']=='https://maps.slc.gov/mws/data.htm' and
       all(s in ' '.join(text.split()) for s in ('open repository','search, preview, and filter','provided as is')),'POLICY')
 result=evaluate(_json(source[1]['body']),_json(stats[2]['body']),_json(stats[3]['body']),
                 date(2026,11,14),date(2026,12,14))
 result.update(policyUrl=stats[1]['url'],policyHash=stats[1]['rawHash'],metadataHash=source[1]['rawHash'],
    observedAt=stats[-1]['observedAt'],cloudWrites=0)
 return result
