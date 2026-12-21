from pathlib import Path
import importlib.util
s=importlib.util.spec_from_file_location('nyc',Path('.scratch/discovery-task-150/fetch-nyc-v2.py'));m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
fields='job_filing_number,filing_status,house_no,street_name,borough,work_on_floor,apt_condo_no_s,filing_date,first_permit_date,approved_date,signoff_date,sign,job_type,job_description,general_construction_work_type_,latitude,longitude,postcode,bin,block,lot'
for key in ['B01493325-I1','M01454872-I1']:
 m.soda('exact-'+key,'w9ak-ipjd',{'$select':fields,'$where':"job_filing_number='"+key+"'",'$limit':'1'})
