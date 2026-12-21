from pathlib import Path
import importlib.util,json
s=importlib.util.spec_from_file_location('chicago',Path('.scratch/discovery-task-150/fetch-chicago-identity.py'));m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
a=json.loads((m.OUT/'parsed-notices.local.json').read_text())['notices'];clauses=[]
for r in a:clauses.append("(street_number="+r['streetNumber']+" AND street_direction='"+r['direction']+"' AND street_name='"+r['street']+"')")
w="application_start_date >= '2026-11-07T00:00:00' AND application_start_date < '2026-12-07T00:00:00' AND ("+' OR '.join(sorted(set(clauses)))+')'
m.soda('notice-all-permit-types','ydr8-5enu',{'$select':'permit_type,count(*) as records','$where':w,'$group':'permit_type','$limit':'100'})
m.soda('notice-all-permit-rows','ydr8-5enu',{'$select':'permit_,permit_type,permit_status,work_type,application_start_date,issue_date,street_number,street_direction,street_name,work_description,latitude,longitude','$where':w,'$order':'application_start_date DESC','$limit':'100'})
