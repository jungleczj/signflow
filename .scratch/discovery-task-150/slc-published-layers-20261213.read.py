"""Read published permit-point metadata and date maxima only."""
from pathlib import Path
from urllib.parse import urlencode
import sys,json,os,re
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport
from discovery_archive_packet import _hash,_json
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
p=d/'slc-published-services'
manifest=_json((p/'manifest.json').read_bytes())
choices=[]
for m in manifest:
 if m['kind']!='PUBLISHED_SERVICE_METADATA':continue
 body=(p/m['rawFile']).read_bytes();assert _hash(body)==m['rawHash']
 for layer in _json(body)['layers']:
  if layer['name']=='PermitFeature':
   choices.append(m['url'].split('?')[0]+'/'+str(layer['id']))
assert len(choices)==2
t=PublicReadTransport(d/'slc-published-layers',request_limit=5)
os.umask(0o077);t.prepare(choices[0])
for base in choices:
 url=base+'?f=pjson';r=t.read(url);t.capture(dict(r,url=url,kind='PUBLISHED_LAYER_METADATA'))
 if r['status']!=200:raise SystemExit('HTTP_STOP')
 data=_json(r['body'])
 if 'error' in data:raise SystemExit('METADATA_ERROR')
 fields=[dict(name=f['name'],type=f['type']) for f in data.get('fields',[])]
 dates=[f['name'] for f in fields if f['type']=='esriFieldTypeDate']
 print(json.dumps(dict(url=base,fields=fields,dateFields=dates,copyright=data.get('copyrightText'))))
 if not dates:continue
 stats=[dict(statisticType='max',onStatisticField=f,outStatisticFieldName='d'+str(i)) for i,f in enumerate(dates)]
 stats.append(dict(statisticType='count',onStatisticField=data['objectIdField'],outStatisticFieldName='records'))
 url=base+'/query?'+urlencode(dict(f='json',where='1=1',outStatistics=json.dumps(stats,separators=(',',':')),
                                  returnGeometry='false',resultRecordCount=1))
 r=t.read(url);t.capture(dict(r,url=url,kind='PUBLISHED_LAYER_DATE_MAXIMA'))
 if r['status']!=200:raise SystemExit('HTTP_STOP')
 result=_json(r['body'])
 if 'error' in result or result.get('exceededTransferLimit'):raise SystemExit('STATS_ERROR')
 print(json.dumps(dict(url=base,maximums=[x['attributes'] for x in result['features']],fields=dates)))
