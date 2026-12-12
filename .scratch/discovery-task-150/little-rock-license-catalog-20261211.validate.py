"""Offline literal/scope/privacy checks of the exact generated DML; no IO network."""
import base64,json,re,stat
from hashlib import sha256
from pathlib import Path
from collections import Counter
W=Path('.scratch/discovery-task-150')
plan=json.loads((W/'little-rock-license-catalog-20261211.plan.json').read_text())
sql=Path(plan['sqlPath']).read_text()
assert plan['projectRef']=='cqgahycxekkmjgowwldo'
assert plan['organization']=='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
assert plan['sqlHash']=='sha256:'+sha256(sql.encode()).hexdigest()
assert "set local role service_role;" in sql and sql.rstrip().endswith('commit;')
assert not re.search(r'\b(?:update|delete|alter|drop|truncate|grant|revoke|create|reset)\b',sql,re.I)
counts=Counter(re.findall(r'^insert into private\.discovery_([a-z_]+)\(',sql,re.M))
assert dict(counts)==plan['counts']=={'source_catalog':1,'region_source_routes':1,'field_mappings':11,'records':1}
assert sql.count(' on conflict(')==14
assert "source_version<>1" in sql and 'LITTLE_ROCK_LICENSE_DUPLICATE_DATASET' in sql
assert "state_code='AR' and region_type='CITY'" in sql
assert 'GENDER' in sql and 'ETHNICITY' in sql  # Only omitted-column/header metadata.
mapping_lines=[line for line in sql.splitlines() if line.startswith('insert into private.discovery_field_mappings')]
assert len(mapping_lines)==11 and all(not any("'"+name+"'" in line for name in ['GENDER','ETHNICITY','LOCATION']) for line in mapping_lines)
assert all('application_date' not in line and 'applied_on' not in line for line in mapping_lines)
assert "'IDENTITY'" in sql and "'DISCOVERED'" in sql and "'REVIEW_REQUIRED'" in sql
assert '"autoRefresh":false' in sql and '"primaryPermitExemptionApplies":false' in sql
assert '"verificationMethodForSupplementedContacts":"EXTERNAL_MULTISOURCE"' in sql
assert '"originalCsvArchivedInDatabase":false' in sql and '"automaticExecutionEnabled":false' in sql
assert '"noBusinessHistory30DayCutoff":true' in sql
assert plan['parserHash']=='sha256:'+sha256(Path('scripts/contacts/little_rock_license_fields.py').read_bytes()).hexdigest()
csv=Path('private/discovery-contact-review-20261205/little-rock-license-csv-20261211/licenses.response').read_bytes()
assert csv.decode('utf-8-sig') not in sql and base64.b64encode(csv).decode() not in sql
report=json.loads((W/'little-rock-license-csv-20261211.json').read_text())
robot=next(x for x in report['requests'] if x['kind']=='robots')
body=Path('private/discovery-contact-review-20261205/little-rock-license-csv-20261211/robots.response').read_bytes()
assert base64.b64encode(body).decode() in sql and robot['rawHash'] in sql
assert '"httpStatus":200' in sql and '"captureOnly":true' in sql
assert '"datasetActivationAuthorized":false' in sql
assert len(body)==328 and 'sha256:'+sha256(body).hexdigest()==robot['rawHash']
readback=Path(plan['readbackPath']).read_text()
assert plan['readbackHash']=='sha256:'+sha256(readback.encode()).hexdigest()
assert readback.startswith('-- READ ONLY') and not re.search(r'\b(?:insert|update|delete)\b',readback,re.I)
for path in Path(plan['sqlPath']).parent.iterdir():
 if path.is_file():path.chmod(0o600)
assert stat.S_IMODE(Path(plan['sqlPath']).stat().st_mode)==0o600
out={'status':'PASS','scope':'OFFLINE_EXACT_SQL_NOT_SERVER_EXECUTION','counts':dict(counts),
 'sqlHash':plan['sqlHash'],'recordBody':'Exact robots only','csvRowsExcluded':True,
 'demographicMappingsExcluded':True,'contactPublication':False,'sourceActivation':False,'cloudWrites':0}
(W/'little-rock-license-catalog-20261211.validation.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps(out))
