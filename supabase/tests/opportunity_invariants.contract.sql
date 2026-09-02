begin;

select extensions.plan(17);

select extensions.has_table('app', 'source_definitions');
select extensions.has_table('private', 'raw_source_snapshots');
select extensions.has_table('app', 'signals');
select extensions.has_table('app', 'opportunities');
select extensions.has_table('app', 'opportunity_signals');
select extensions.has_table('app', 'opportunity_review_events');

select extensions.col_not_null('app', 'signals', 'organization_id');
select extensions.col_not_null('app', 'signals', 'source_key');
select extensions.col_not_null('app', 'signals', 'source_record_id');
select extensions.col_not_null('app', 'signals', 'source_url');
select extensions.col_not_null('app', 'signals', 'observed_at');
select extensions.col_not_null('app', 'signals', 'raw_hash');
select extensions.col_not_null('app', 'signals', 'license_decision');

select extensions.has_index(
  'app',
  'signals',
  'signals_source_fact_unique'
);
select extensions.has_index(
  'app',
  'opportunity_review_events',
  'opportunity_review_events_idempotency_unique'
);
select extensions.has_trigger(
  'private',
  'raw_source_snapshots',
  'raw_source_snapshots_immutable'
);
select extensions.has_function(
  'private',
  'reject_raw_snapshot_mutation',
  array[]::text[]
);

select * from extensions.finish();
rollback;
