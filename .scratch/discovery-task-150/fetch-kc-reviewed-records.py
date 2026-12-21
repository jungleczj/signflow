"""Official aggregate queries only; application date is not plan intake date."""
from pathlib import Path
import json,runpy,sys,urllib.parse
ROOT=Path(__file__).resolve().parents[2]
sys.argv=['reviewed-reader','kc']
scope=runpy.run_path(str(ROOT/'.scratch/discovery-task-150/fetch-portland-reports.py'),run_name='reviewed_reader')
fetch=scope['fetch']
def query(name,dataset,params):
    assert dataset in ('w8jz-wjgn','ntw8-aacc','6h9j-mu65') and int(params.get('$limit','100'))<=100
    return fetch(name,'/resource/'+dataset+'.json?'+urllib.parse.urlencode(params))
if __name__=='__main__':
    raw=query('old-cpd-date-range','ntw8-aacc',{'$select':'count(*) as records,max(applieddate) as latest_application,max(issueddate) as latest_issued','$where':"applieddate < '2026-12-08T00:00:00'",'$limit':'1'})
    if raw: print(json.dumps({'name':'old-cpd-date-range','aggregate':json.loads(raw)}))
    raw=query('issued-current-class-counts','w8jz-wjgn',{'$select':'permit_type,work_class,count(*) as records','$where':"application_date >= '2026-11-08T00:00:00' AND application_date < '2026-12-08T00:00:00'",'$group':'permit_type,work_class','$order':'records DESC','$limit':'100'})
    if raw: print(json.dumps({'name':'issued-current-class-counts','groupRows':len(json.loads(raw)),'scope':'first100 groups only; do not sum as full count'}))
    where="application_date >= '2026-11-08T00:00:00' AND application_date < '2026-12-08T00:00:00' AND permit_type='CPPU - Building (Commercial)' AND work_class in ('Renovation','Change of Occupancy','New')"
    raw=query('commercial-renovation-count','w8jz-wjgn',{'$select':'count(*) as records','$where':where,'$limit':'1'})
    if raw: print(json.dumps({'name':'commercial-renovation-count','aggregate':json.loads(raw)}))
    fields='permit_number,application_date,issue_date,finaled_date,expiration_date,project,permit_type,work_class,permit_status,main_parcel_number,main_address_line1,main_address_line2,ivr_number,district'
    raw=query('commercial-renovation-records','w8jz-wjgn',{'$select':fields,'$where':where,'$order':'application_date DESC,permit_number DESC','$limit':'100'})
    if raw: print(json.dumps({'name':'commercial-renovation-records','rows':len(json.loads(raw))}))
