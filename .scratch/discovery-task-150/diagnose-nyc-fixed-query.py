"""One bounded control package for a contradictory empty source read. No retry."""
from pathlib import Path
import json,sys
from urllib.parse import urlencode
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport
base=ROOT/'private/discovery-contact-review-20261205/task150-nyc-fixed-query-control-20261207'
transport=PublicReadTransport(base,request_limit=4)
endpoint='https://data.cityofnewyork.us/resource/w9ak-ipjd.json'
report={'sourceKey':'us-ny-nyc-dob-now-job-application-filings','cloudWrites':0,'retries':0,'controls':[]}
try:
 transport.prepare(endpoint)
 def read(label,params):
  url=endpoint+'?'+urlencode(params);r=transport.read(url);transport.capture({**r,'kind':label,'url':url})
  entry={'label':label,'status':r['status']};report['controls'].append(entry)
  if r['status']!=200:raise ValueError('SOURCE_CONTROL_HTTP_'+str(r['status']))
  rows=json.loads(r['body']);entry['rowCount']=len(rows)
  if not isinstance(rows,list):raise ValueError('SOURCE_CONTROL_SCHEMA')
  return rows
 rows=read('KNOWN_ANCHOR',{'$select':'job_filing_number,filing_date,general_construction_work_type_,job_type','$where':"job_filing_number='B01493325-I1'",'$limit':1})
 if len(rows)!=1:raise ValueError('SOURCE_ANCHOR_NOT_PRESENT')
 report['anchorSourceFields']={k:rows[0].get(k) for k in ('job_type','general_construction_work_type_','filing_date')}
 shop='('+' OR '.join("upper(job_description) like '%"+word+"%'" for word in ('RESTAURANT','RETAIL','STOREFRONT','COFFEE','CAFE','BAKERY','SALON','DELI'))+')'
 where="filing_date >= '2026-11-08T00:00:00' AND filing_date < '2026-12-08T00:00:00' AND "+shop+" AND general_construction_work_type_ = 'YES' AND job_filing_number like '%-I1' AND job_type in ('Alteration','Alteration CO') AND first_permit_date IS NULL"
 rows=read('SAVED_QUERY_STRUCTURE_CURRENT_WINDOW',{'$select':'job_filing_number,filing_date,job_description,filing_status,house_no,street_name,borough,work_on_floor,apt_condo_no_s,general_construction_work_type_,job_type,first_permit_date,signoff_date,sign,latitude,longitude,postcode,bin,block,lot','$where':where,'$order':'filing_date DESC,job_filing_number','$limit':100})
 report.update(outcome='CONTROL_READ',canonicalCohortRows=len(rows),cohortComplete=len(rows)<100)
except Exception as error:
 report.update(outcome='STOPPED',reason=str(error) if isinstance(error,ValueError) else type(error).__name__)
finally:
 report['requests']=transport.requests
 (ROOT/'.scratch/discovery-task-150/nyc-fixed-query-control-20261207.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
