"""Official identity channel, not proof of the next tenant or buyer."""
from pathlib import Path
import json
import runpy
import sys
ROOT=Path(__file__).resolve().parents[2]
sys.argv=[sys.argv[0],'la']
reader=runpy.run_path(str(ROOT/'.scratch/discovery-task-150/review-additional-city-sources.py'))
body=reader['fetch']('active-business-identity-metadata','https://data.lacity.org/api/views/6rrh-rzua')
assert body is not None
data=json.loads(body)
result={'id':data['id'],'name':data['name'],'licenseId':data.get('licenseId'),'lastRowUpdate':data.get('rowsUpdatedAt'),
 'fields':[{'field':column.get('fieldName'),'type':column.get('dataTypeName'),'description':column.get('description')} for column in data['columns'] if not column.get('fieldName','').startswith(':')]}
(ROOT/'.scratch/discovery-task-150/la-business-identity-metadata.json').write_text(json.dumps(result,indent=2));print(json.dumps(result))
