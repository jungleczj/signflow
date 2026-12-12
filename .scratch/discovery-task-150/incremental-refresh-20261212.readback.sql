set time zone 'UTC';
set statement_timeout='20s';
with cohort as (
 select l.id,l.lead_key,l.region_id,g.region_key,l.identity_status,l.address,l.unit,l.sign_check_status,l.supplier_selection,l.applied_on,l.sign_check_evidence,
 r.id as parent_id,r.raw_hash,r.source_id,r.source_record_id,s.source_key,s.source_version,
 r.applied_on=l.applied_on and r.address=l.address and r.unit is not distinct from l.unit and l.field_record_id=r.id and l.address_record_id=r.id
 and 'sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex')=r.raw_hash
 and r.permission_status=s.permission_status and r.permission_url=s.permission_url and s.permission_status='PUBLIC_READ' and r.actor_key=l.actor_key
 and not exists (select 1 from private.discovery_source_catalog later where later.source_key=s.source_key and later.source_version>s.source_version) as proven
 from private.discovery_leads l join private.discovery_records r on r.id=l.renovation_record_id
 join private.discovery_regions g on g.id=l.region_id join private.discovery_source_catalog s on s.id=r.source_id
 where l.actor_key='system:task150-refresh-20261212' and ((l.id between 43 and 49 and l.region_id=11 and r.source_id=332)
 or (l.id=50 and l.region_id=65 and r.source_id=345))
)
select jsonb_build_object('leads',(select jsonb_agg(to_jsonb(c) order by id) from cohort c),
'leadCount',(select count(*) from private.discovery_leads),
'contactCount',(select count(*) from private.discovery_contact_candidates),
'cohortContacts',(select count(*) from private.discovery_contact_candidates where lead_id in(select id from cohort)),
'checkpoint',(select to_jsonb(cp)||jsonb_build_object('durable_committed',exists(select 1 from private.discovery_scan_receipts q
 where q.scope_key=cp.scope_key and q.idempotency_key=cp.idempotency_key and q.command_hash=cp.command_hash and q.revision=cp.revision))
 from private.discovery_scan_checkpoints cp where source_id=335 and region_id=37 and stream='APPLICATIONS'),
'capturedAt',statement_timestamp()) as result;
