begin read only;
set local statement_timeout = '5s';
select jsonb_build_object(
  'opportunity_count', (select count(*) from app.opportunities),
  'signal_count', (select count(*) from app.signals),
  'recent_signal_count', (
    select count(*) from app.signals
    where effective_at >= now() - interval '30 days' and effective_at <= now()
  ),
  'latest_event_at', (select max(effective_at) from app.signals),
  'latest_observed_at', (select max(observed_at) from app.signals),
  'last_source_success_at', (select max(last_success_at) from app.source_health),
  'evidence_columns', (
    select jsonb_agg(column_name order by ordinal_position)
    from information_schema.columns
    where table_schema = 'api' and table_name = 'opportunity_evidence'
  ),
  'workspace_rpc_exists', to_regprocedure(
    'api.opportunity_workspace_page(uuid,integer,timestamp with time zone,bigint)'
  ) is not null
) as diagnostic;
commit;
