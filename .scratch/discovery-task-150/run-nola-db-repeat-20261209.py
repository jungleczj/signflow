from pathlib import Path
from datetime import date
import sys,json
sys.path.insert(0,'scripts/contacts')
import run_discovery as runtime
registry=json.loads(Path('private/discovery-contact-review-20261205/task150-runtime-registry-194-20261209.json').read_text())['rows'][0]['registry']
# Only reduce the real HTTP transport ceiling to honor the cumulative research
# package budget. No source config, response, parser or reviewer is replaced.
OriginalTransport=runtime.PublicReadTransport
class CappedRealTransport(OriginalTransport):
 def __init__(self,directory,request_limit=12):super().__init__(directory,request_limit=min(request_limit,2))
runtime.PublicReadTransport=CappedRealTransport
raw=Path('private/discovery-contact-review-20261205/task150-nola-db-repeat-20261209');raw.mkdir(mode=0o700)
r=runtime.run_registry(registry,raw_directory=raw,since=date(2026,11,10),through=date(2026,12,10),region_key='US:LA:CITY:NEW_ORLEANS',mode='REVIEW')
r.update(recipeLoadedFromDatabase=True,realHttpTransport=True,additionalTransportBudgetCap=2,priorResearchPackageRequests=12,maximumCumulativePackageRequests=14)
Path('.scratch/discovery-task-150/nola-db-repeat-20261209.json').write_text(json.dumps(r,indent=2));print(json.dumps({k:r[k] for k in ['reads','allRegionsRunnable','cloudWrites','recipeLoadedFromDatabase','additionalTransportBudgetCap']}))
