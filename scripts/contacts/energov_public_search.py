"""Anonymous EnerGov criteria/search contract; no credential or write endpoint.

Apply dates select records, not updates or issue dates. Returned applications
still need source semantics, storefront, sign scope and original-role review.
"""
from copy import deepcopy
from datetime import date,timedelta
from urllib.parse import urlsplit
import json
from run_discovery import ScanError

RULE='energov-public-search-contract-v1'
def check(ok,code):
 if not ok:raise ScanError('ENERGOV_SEARCH_'+code)

def payload(criteria,module,since,through,page=1,size=1):
 check(module in ('Permit','Plan') and type(since) is date and type(through) is date
   and timedelta(0)<through-since<=timedelta(days=31),'WINDOW')
 check(type(page) is int and 1<=page<=100 and type(size) is int and 1<=size<=100,'PAGE')
 check(isinstance(criteria,dict) and all(k in criteria for k in (
  'SearchModule','FilterModule','PermitCriteria','PlanCriteria','PageNumber','PageSize','SortBy','SortAscending')),'CRITERIA')
 model=deepcopy(criteria)
 for key in ('PermitCriteria','PlanCriteria'):
  c=model[key]
  check(isinstance(c,dict) and c.get('ContactId') is None and c.get('Address') is None
    and c.get('ParcelNumber') is None and c.get('Description') is None,'INITIAL_CRITERIA')
 check(model.get('Keyword') in (None,'') and not model.get('ExactMatch'),'KEYWORD')
 c=model[module+'Criteria']
 check(all(k in c for k in ('ApplyDateFrom','ApplyDateTo','PageNumber','PageSize','SortBy','SortAscending')),'APPLY_FIELDS')
 value=2 if module=='Permit' else 3
 c.update(ApplyDateFrom=since.isoformat()+'T00:00:00',
  ApplyDateTo=(through-timedelta(days=1)).isoformat()+'T23:59:59',PageNumber=page,PageSize=size,
  SortBy=module+'Number.keyword',SortAscending=True)
 # The published UI maps a Permit/Plan tab to All + its fixed FilterModule
 # before posting. Posting the tab's module directly is a different contract.
 for key in (module+'TypeId',module+'StatusId'):
  if key in c and c[key] is None:c[key]='none'
 model.update(SearchModule=1,FilterModule=value,PageNumber=page,PageSize=size,
  SortBy=c['SortBy'],SortAscending=True)
 return model

def validate_post(url,body):
 parsed=urlsplit(url)
 check(parsed.path.lower().endswith('/api/energov/search/search') and not parsed.query and not parsed.fragment and type(body) is bytes
   and 0<len(body)<=32000,'READONLY_ENDPOINT')
 try:model=json.loads(body)
 except (ValueError,UnicodeError):raise ScanError('ENERGOV_SEARCH_BODY') from None
 check(isinstance(model,dict) and model.get('SearchModule')==1 and model.get('FilterModule') in (2,3)
   and type(model.get('PageNumber')) is int and 1<=model['PageNumber']<=100
   and type(model.get('PageSize')) is int and 1<=model['PageSize']<=100,'BODY')
 module='Permit' if model['FilterModule']==2 else 'Plan'
 try:
  c=model[module+'Criteria']
  since=date.fromisoformat(c['ApplyDateFrom'].removesuffix('T00:00:00'))
  through=date.fromisoformat(c['ApplyDateTo'].removesuffix('T23:59:59'))+timedelta(days=1)
  check(c['ApplyDateFrom']==since.isoformat()+'T00:00:00'
   and c['ApplyDateTo']==(through-timedelta(days=1)).isoformat()+'T23:59:59','DATE_BODY')
  check(payload(model,module,since,through,model['PageNumber'],model['PageSize'])==model,'EXACT_PAYLOAD')
 except (KeyError,TypeError,ValueError,AttributeError):raise ScanError('ENERGOV_SEARCH_DATE_BODY') from None
 return model
