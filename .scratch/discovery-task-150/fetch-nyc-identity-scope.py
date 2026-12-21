"""Official business identity scope after DOB storefront triage; max 4 GETs.

No owner/applicant fields; public business phones remain in ignored raw files.
An existing same-building establishment is not the new permit's tenant.
"""
from pathlib import Path
import importlib.util
import json

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('nyc_fetch', ROOT / '.scratch/discovery-task-150/fetch-nyc-v2.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
module.BASE = ROOT / 'private/discovery-contact-review-20261205/task150-nyc-identity'
module.BASE.mkdir(mode=0o700, exist_ok=True)
module.MANIFEST = module.BASE / 'requests.json'
module.MAX = 4
metadata = module.fetch('restaurant-inspections-metadata', 'https://data.cityofnewyork.us/api/views/43nn-pn8j.json')
if metadata:
    fields = {column['fieldName'] for column in json.loads(metadata)['columns']}
    assert {'camis','dba','boro','building','street','zipcode','phone','inspection_date'} <= fields
    where = "(building='5801' AND boro='Brooklyn' AND street='5 AVENUE') OR (building='200' AND boro='Manhattan' AND street='VESEY STREET')"
    module.soda('two-candidate-businesses', '43nn-pn8j', {
        '$select': 'camis,dba,boro,building,street,zipcode,phone,max(inspection_date) as latest_inspection',
        '$where': where, '$group': 'camis,dba,boro,building,street,zipcode,phone',
        '$order': 'building,camis', '$limit': '100',
    })
