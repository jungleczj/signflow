"""Current source policy and non-identifying date/type statistics, private raw captures."""
from pathlib import Path
from urllib.parse import urlencode
import sys,json,os,re,time
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
out=d/'slc-current-statistics-html';os.umask(0o077)
base='https://maps.slc.gov/server/rest/services/Accela/Accela_Permits_v2/MapServer/1'
transport=PublicReadTransport(out,request_limit=4)
try:
 transport.prepare(base)
 policy='https://maps.slc.gov/mws/data.htm'
 response=transport.read_html(policy);transport.capture(dict(response,url=policy,kind='PUBLIC_DATA_POLICY'))
 if response['status']!=200:raise ScanError('POLICY_HTTP')
 text=re.sub('<[^>]+>',' ',response['body'].decode(errors='replace'))
 text=' '.join(text.split())
 if not all(s in text for s in ('open repository','search, preview, and filter','provided as is')):
  raise ScanError('POLICY_REVIEW')
 print(json.dumps(dict(policyURL=policy,policyHash=_hash(response['body']),policyTermsObserved=True)))
 stats=[dict(statisticType='count',onStatisticField='OBJECTID',outStatisticFieldName='records'),
        dict(statisticType='max',onStatisticField='AppliedDate',outStatisticFieldName='latest_applied'),
        dict(statisticType='max',onStatisticField='PermitIssuance',outStatisticFieldName='latest_issued')]
 params=dict(f='json',where="AppliedDate >= TIMESTAMP '2026-11-14 00:00:00' AND AppliedDate < TIMESTAMP '2026-12-14 00:00:00'",
   groupByFieldsForStatistics='ApplicationType,ApplicationSubType,TypeOfWork',
   outStatistics=json.dumps(stats,separators=(',',':')),returnGeometry='false',
   orderByFields='ApplicationType,ApplicationSubType,TypeOfWork',resultRecordCount=500)
 url=base+'/query?'+urlencode(params)
 response=transport.read(url);transport.capture(dict(response,url=url,kind='RECENT_APPLICATION_TYPE_COUNTS'))
 if response['status']!=200:raise ScanError('STATISTICS_HTTP')
 data=_json(response['body'])
 if 'error' in data or data.get('exceededTransferLimit') or not isinstance(data.get('features'),list):
  raise ScanError('STATISTICS_INVALID')
 rows=[r['attributes'] for r in data['features']]
 if len(rows)>=500:raise ScanError('STATISTICS_TRUNCATED')
 print(json.dumps(dict(groups=rows,complete=True)))
 url=base+'/query?'+urlencode(dict(f='json',where='1=1',
  outStatistics=json.dumps(stats,separators=(',',':')),returnGeometry='false',resultRecordCount=1))
 response=transport.read(url);transport.capture(dict(response,url=url,kind='SOURCE_FRESHNESS'))
 if response['status']!=200:raise ScanError('FRESHNESS_HTTP')
 data=_json(response['body'])
 if 'error' in data or data.get('exceededTransferLimit'):raise ScanError('FRESHNESS_INVALID')
 print(json.dumps(dict(freshness=[r['attributes'] for r in data['features']],requests=transport.requests)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=transport.requests)))
 raise SystemExit(1) from None
