from pathlib import Path
import importlib.util
s=importlib.util.spec_from_file_location('chicago',Path('.scratch/discovery-task-150/fetch-chicago-identity.py'));m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
w="(address like '111 S WACKER DR%' OR address like '1145 S DELANO CT%') AND license_start_date >= '2024-01-01T00:00:00'"
m.soda('two-address-license-count','r5kz-chrr',{'$select':'count(*) as records','$where':w,'$limit':'1'})
m.soda('two-address-license-rows','r5kz-chrr',{'$select':'account_number,site_number,legal_name,doing_business_as_name,address,city,state,zip_code,license_description,application_type,application_created_date,date_issued,license_start_date,expiration_date,license_status,license_number','$where':w,'$order':'license_start_date DESC,license_number DESC','$limit':'100'})
w="((street_number=111 AND street_direction='S' AND street_name like 'WACKER%') OR (street_number=1145 AND street_direction='S' AND street_name like 'DELANO%')) AND upper(permit_type) like '%SIGN%'"
m.soda('two-address-issued-sign-count','ydr8-5enu',{'$select':'count(*) as records','$where':w,'$limit':'1'})
m.soda('two-address-issued-sign-rows','ydr8-5enu',{'$select':'permit_,permit_type,permit_status,application_start_date,issue_date,street_number,street_direction,street_name,work_description,latitude,longitude','$where':w,'$order':'application_start_date DESC','$limit':'100'})
