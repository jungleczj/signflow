set statement_timeout='20s';
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','capturedAt',statement_timestamp(),
 'checkpoints',coalesce((select jsonb_agg(to_jsonb(cp)||jsonb_build_object('durable_committed',exists(
   select 1 from private.discovery_scan_receipts q where q.scope_key=cp.scope_key
     and q.idempotency_key=cp.idempotency_key and q.command_hash=cp.command_hash and q.revision=cp.revision)))
   from private.discovery_scan_checkpoints cp where cp.source_id=335 and cp.region_id=37),'[]'::jsonb)) as snapshot;
