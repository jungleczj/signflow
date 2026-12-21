"""Same parcel/address, all-date official scope; not just recent sign rows."""
from pathlib import Path
import json,runpy,sys,urllib.parse
ROOT=Path(__file__).resolve().parents[2]
sys.argv=['reviewed-reader','kc']
scope=runpy.run_path(str(ROOT/'.scratch/discovery-task-150/fetch-portland-reports.py'),run_name='reviewed_reader')
fetch=scope['fetch']
OUT=scope['OUT']
rows=json.loads((OUT/'commercial-renovation-records.response').read_text())
targets=[r for r in rows if r['permit_number'] in ('CPBC-2026-01230','CPBC-2026-01217')]
assert len(targets)==2
quote=lambda v:"'"+v.replace("'","''")+"'"
parcels=list(dict.fromkeys(r['main_parcel_number'] for r in targets if r.get('main_parcel_number')))
addresses=list(dict.fromkeys(r['main_address_line1'].lower() for r in targets))
where=(('main_parcel_number in ('+','.join(map(quote,parcels))+') OR ') if parcels else '')+'lower(main_address_line1) in ('+','.join(map(quote,addresses))+')'
def query(name,params):
    return fetch(name,'/resource/w8jz-wjgn.json?'+urllib.parse.urlencode(params))
if __name__=='__main__':
    fetch('data-terms','/terms')
    raw=query('two-storefront-all-date-count',{'$select':'count(*) as records','$where':where,'$limit':'1'})
    if not raw:raise SystemExit(0)
    count=int(json.loads(raw)[0]['records']);print(json.dumps({'scopeCount':count,'scope':'two parcels OR exact case-normalized published street addresses, all dates'}))
    if count>100:
        # Shared parcels include unrelated stores. Narrow to the relevant sign
        # types plus exact addresses instead of downloading the whole parcel.
        where='('+where+") AND (lower(permit_type) like '%sign%' OR lower(main_address_line1) in ("+','.join(map(quote,addresses))+'))'
        raw=query('two-storefront-sign-and-exact-address-count',{'$select':'count(*) as records','$where':where,'$limit':'1'})
        if not raw:raise SystemExit(0)
        count=int(json.loads(raw)[0]['records']);print(json.dumps({'narrowedScopeCount':count,'original135ScopeNotDownloaded':True}))
        if count>100:print(json.dumps({'outcome':'NARROWED_SCOPE_EXCEEDS_BUDGET_NOT_COMPLETE'}));raise SystemExit(0)
    fields='permit_number,application_date,issue_date,finaled_date,project,permit_type,work_class,permit_status,main_parcel_number,main_address_line1,main_address_line2,ivr_number'
    raw=query('two-storefront-sign-and-exact-address-records',{'$select':fields,'$where':where,'$order':'application_date DESC,permit_number DESC','$limit':'100'})
    if raw:
        records=json.loads(raw);assert len(records)==count
        print(json.dumps({'rows':len(records),'hasAnySignRows':sum('sign' in r.get('permit_type','').lower() for r in records),'notClaimingPendingCompleteness':True}))
