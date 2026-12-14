-- Read only the three exact already-archived original keys, directly to private output.
begin read only;
set local role service_role;
set local statement_timeout='20s';
set local time zone 'UTC';
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo',
 'organization','NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE','capturedAt',statement_timestamp(),
 'originals',coalesce(jsonb_agg(jsonb_build_object('leadId',l.id,'record',to_jsonb(r),
  'receipts',coalesce((select jsonb_agg(to_jsonb(s) order by s.id) from private.discovery_contact_searches s
    where s.evidence_record_id=r.id and s.lead_id=l.id and s.source_id=345),'[]'::jsonb)) order by l.id,r.id),'[]'::jsonb)) as snapshot
from private.discovery_records r join private.discovery_records p on p.source_record_id=r.source_record_id
join private.discovery_leads l on l.renovation_record_id=p.id
where r.source_id=345 and l.id in (39,40,50) and r.raw_hash in
 ('sha256:0db43b02e3c2fecdf3b179bc4a2e44f6fa39e0701eba4b809ebbb961390808bc',
  'sha256:04a85cc6e8cac6536fb112a3dbc04b6c8c5e802993277e6784df680d4eed0c14',
  'sha256:1b0160bc4a95021ea3a323d8356c0dee433fe3625a1ad5c747158a381f162911');
commit;
