"""Inspect official LA application-stage aggregates; no contact fields."""
from pathlib import Path
import json
import runpy
import sys
from urllib.parse import urlencode
ROOT=Path(__file__).resolve().parents[2]
sys.argv=[sys.argv[0],'la']
reader=runpy.run_path(str(ROOT/'.scratch/discovery-task-150/review-additional-city-sources.py'))
fetch=reader['fetch']
base='https://data.lacity.org/resource/gwh9-jnip.json'
window="submitted_date >= '2026-11-08T00:00:00' AND submitted_date < '2026-12-08T00:00:00'"
queries=[
 ('recent-counts',{'$select':'count(*) as rows,count(issue_date) as issued,max(submitted_date) as latest_submitted,max(refresh_time) as source_refresh','$where':window,'$limit':1}),
 ('recent-commercial-scope-groups',{'$select':'permit_type,permit_sub_type,use_desc,count(*) as rows','$where':window,"$group":'permit_type,permit_sub_type,use_desc','$order':'rows DESC','$limit':100}),
 ('recent-unissued-types',{'$select':'permit_type,permit_sub_type,status_desc,count(*) as rows','$where':window+' AND issue_date IS NULL','$group':'permit_type,permit_sub_type,status_desc','$order':'rows DESC','$limit':100}),
]
result={'sourceKey':'us-ca-los-angeles-submitted-building','dataset':'gwh9-jnip','sourceDateField':'submitted_date','since':'2026-11-08','throughExclusive':'2026-12-08','publicationLicense':'NOT_SPECIFIED_IN_METADATA_REVIEW_REQUIRED','sourceActivated':False,'cloudWrites':0,'aggregates':{}}
for label,params in queries:
 body=fetch(label,base+'?'+urlencode(params))
 if body is None:result.update(status='STOPPED');break
 data=json.loads(body);result['aggregates'][label]=data
 print(json.dumps({'query':label,'groupRows':len(data),'values':data}),flush=True)
(ROOT/'.scratch/discovery-task-150/la-submitted-aggregate-review.json').write_text(json.dumps(result,indent=2))
