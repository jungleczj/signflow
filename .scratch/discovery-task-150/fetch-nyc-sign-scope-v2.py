"""Both officially linked sign scopes at five new storefront candidates.

BIN is building scope only, never automatic current-tenant equality.
"""
from pathlib import Path
import importlib.util
import json

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('nyc_review_fetch', ROOT / '.scratch/discovery-task-150/fetch-nyc-v2.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
rows = json.loads((module.BASE / 'initial-gc-cohort-rows.response').read_text())
jobs = {'B01493325-I1', 'M01495785-I1', 'M01475758-I1', 'B01488596-I1', 'B01488029-I1'}
candidates = [row for row in rows if row['job_filing_number'] in jobs]
assert len(candidates) == len(jobs)
bins = sorted({row['bin'] for row in candidates})
assert all(value.isdigit() and len(value) == 7 for value in bins)
quoted = ','.join("'" + value + "'" for value in bins)
where = 'bin__ in (' + quoted + ')'
module.soda('candidate-sign-legacy-count', 'nyis-y4yr', {
    '$select': 'bin__,count(*) as records', '$where': where, '$group': 'bin__', '$limit': '100',
})
module.soda('candidate-sign-legacy-rows', 'nyis-y4yr', {
    '$select': 'job__,doc__,borough,house__,street_name,bin__,job_status,job_status_descrp,pre_filing_date,fully_permitted,approved,sign_illumination,text_on_sign,job_description,dobrundate',
    '$where': where, '$order': 'pre_filing_date DESC,job__,doc__', '$limit': '100',
})
module.soda('candidate-sign-now-rows', 'w9ak-ipjd', {
    '$select': 'job_filing_number,filing_status,bin,house_no,street_name,borough,work_on_floor,apt_condo_no_s,filing_date,first_permit_date,signoff_date,sign,job_description',
    '$where': 'bin in (' + quoted + ") AND sign='YES'", '$order': 'filing_date DESC,job_filing_number', '$limit': '100',
})
module.soda('candidate-sign-bis-job-rows', 'ic3t-wcy2', {
    '$select': 'job__,doc__,bin__,borough,house__,street_name,job_type,job_status,job_status_descrp,pre__filing_date,fully_permitted,job_description,other_description,dobrundate',
    '$where': where + " AND (job_type='SG' OR upper(other_description) like '%SIGN%' OR upper(job_description) like '%SIGN%')",
    '$order': 'job__,doc__', '$limit': '100',
})
