"""Generate an exact read-only lookup for the six actual source/ID/body keys."""
from pathlib import Path
import sys,json,os
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash
from catalog_archive import sql_quote
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
plan=json.loads((D/'parent-site-plan-1220/plan.private.json').read_bytes());keys=[]
for i,e in enumerate(plan['entries']):
 if e['action']!='READY_MANIFEST' or not e['manifest']['binding'].get('originalSiteProof'):continue
 b=e['manifest']['binding'];p=D/'parent-site-actual-1220'/f'entry-{i+1:04d}'
 r=json.loads((p/'result.private.json').read_bytes());cmd,=r['archiveCommands'];raw=(p/cmd['captureReceipt']['rawFile']).read_bytes()
 assert _hash(raw)==cmd['rawHash']
 keys.append((b['leadId'],b['sourceId'],b['parentRecord']['recordId'],cmd['rawHash']))
assert len(keys)==6
values=','.join('('+','.join(sql_quote(v) for v in k)+')' for k in keys)
sql="""begin read only;
set local role service_role;
set local statement_timeout='20s';
set local time zone 'UTC';
with selected(lead_id,source_id,record_id,raw_hash) as (values """+values+""")
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo',
 'organization','NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE','observedAt',statement_timestamp(),
 'originals',coalesce(jsonb_agg(jsonb_build_object('leadId',k.lead_id,'record',to_jsonb(r),
  'receipts',coalesce((select jsonb_agg(to_jsonb(s) order by s.id) from private.discovery_contact_searches s
   where s.lead_id=k.lead_id and s.source_id=k.source_id and s.evidence_record_id=r.id),'[]'::jsonb))
  order by k.lead_id,r.id) filter(where r.id is not null),'[]'::jsonb)) as snapshot
from selected k left join private.discovery_records r
 on r.source_id=k.source_id and r.source_record_id=k.record_id and r.raw_hash=k.raw_hash;
commit;
"""
path=D/'parent-site-existing-1220.reviewed.sql';os.umask(0o077)
if path.exists():assert path.read_text()==sql
else:
 with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as h:h.write(sql)
print(json.dumps(dict(selectedKeys=6,sqlHash=_hash(sql.encode()),scope='READ_ONLY_ORIGINALS_AND_BOUND_RECEIPTS',cloudWrites=0)))
