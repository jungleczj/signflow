from pathlib import Path
import importlib.util
s=importlib.util.spec_from_file_location('nyc',Path('.scratch/discovery-task-150/fetch-nyc-v2.py'));m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
m.soda('sign-positive-control','nyis-y4yr',{'$select':'job__,bin__,pre_filing_date,job_status','occasion':'unused','$limit':'2'} if False else {'$select':'job__,bin__,pre_filing_date,job_status','$limit':'2'})
m.soda('legacy-positive-control','ic3t-wcy2',{'$select':'job__,bin__,job_type,pre__filing_date','$limit':'2'})
m.soda('mall-sign-legacy','nyis-y4yr',{'$select':'job__,doc__,bin__,street_name,house__,pre_filing_date,job_status,job_status_descrp,text_on_sign,job_description,dobrundate','$where':"bin__='1000059'",'$limit':'100'})
m.soda('mall-sign-now','w9ak-ipjd',{'$select':'job_filing_number,bin,filing_date,filing_status,work_on_floor,apt_condo_no_s,first_permit_date,job_description','$where':"bin='1000059' AND sign='YES'",'$limit':'100'})
m.soda('mall-sign-bis','ic3t-wcy2',{'$select':'job__,doc__,bin__,job_type,job_status,job_status_descrp,pre__filing_date,fully_permitted,job_description,other_description,dobrundate','$where':"bin__='1000059' AND (job_type='SG' OR upper(other_description) like '%SIGN%' OR upper(job_description) like '%SIGN%')",'$limit':'100'})
