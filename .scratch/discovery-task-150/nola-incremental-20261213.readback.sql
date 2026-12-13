begin read only;
set local role service_role;
set local statement_timeout='15s';
set local time zone 'UTC';
select jsonb_build_object('observedAt',statement_timestamp(),
 'checkpoint',(select to_jsonb(cp)||jsonb_build_object('durable_committed',exists(
 select 1 from private.discovery_scan_receipts q where q.scope_key=cp.scope_key and q.revision=cp.revision
 and q.idempotency_key=cp.idempotency_key and q.command_hash=cp.command_hash))
 from private.discovery_scan_checkpoints cp where cp.source_id=335 and cp.region_id=37),
 'pages',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'rawHash',raw_hash,
 'validHash',raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex'))),'[]'::jsonb)
 from private.discovery_records where actor_key='system:task150:incremental-nola:20261213'),
 'receipts',(select count(*) from private.discovery_scan_receipts where actor_key='system:task150:incremental-nola:20261213'),
 'leads',(select count(*) from private.discovery_leads),
 'contacts',(select count(*) from private.discovery_contact_candidates where actor_key='system:task150:incremental-nola:20261213')) as review;
commit;
