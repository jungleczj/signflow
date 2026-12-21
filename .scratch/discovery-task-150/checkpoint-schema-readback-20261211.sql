set statement_timeout='20s';
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','checkedAt',statement_timestamp(),
 'migrationRecorded',exists(select 1 from supabase_migrations.schema_migrations where version='20261211032459'),
 'tables',(select jsonb_agg(jsonb_build_object('name',c.relname,'rls',c.relrowsecurity,'forceRls',c.relforcerowsecurity,
   'anonSelect',has_table_privilege('anon',c.oid,'SELECT'),'authenticatedSelect',has_table_privilege('authenticated',c.oid,'SELECT'),
   'serviceSelect',has_table_privilege('service_role',c.oid,'SELECT'),'serviceInsert',has_table_privilege('service_role',c.oid,'INSERT'),
   'serviceUpdate',has_table_privilege('service_role',c.oid,'UPDATE'),'serviceDelete',has_table_privilege('service_role',c.oid,'DELETE')) order by c.relname)
  from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='private'
   and c.relname in ('discovery_scan_checkpoints','discovery_scan_receipts')),
 'functions',(select jsonb_agg(jsonb_build_object('name',p.proname,'securityDefiner',p.prosecdef,
   'serviceExecute',has_function_privilege('service_role',p.oid,'EXECUTE')))
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private'
  and p.proname in ('guard_discovery_scan_checkpoint','guard_discovery_scan_receipt','require_discovery_checkpoint_receipt','discovery_application_response_rows')),
 'checkpoints',(select count(*) from private.discovery_scan_checkpoints),
 'receipts',(select count(*) from private.discovery_scan_receipts)) as proof;
