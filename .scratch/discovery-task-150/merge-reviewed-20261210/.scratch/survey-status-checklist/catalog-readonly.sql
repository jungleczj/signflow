-- OUR DESIGN / READ ONLY. Run in the SQL Editor of project
-- cqgahycxekkmjgowwldo. Returns catalog booleans and product-configuration
-- booleans only; it never reads or prints tenant rows, users, JWTs or secrets.
-- A false result is a stop signal, not authorization to patch production SQL.

with expected(name) as (
  values ('survey_templates'), ('survey_template_versions'),
         ('survey_template_items'), ('surveys'), ('survey_responses')
), actual as (
  select e.name, c.oid, c.relrowsecurity, c.relforcerowsecurity
  from expected e
  left join pg_catalog.pg_namespace n on n.nspname = 'app'
  left join pg_catalog.pg_class c on c.relnamespace = n.oid
    and c.relname = e.name and c.relkind in ('r', 'p')
), functions(signature) as (
  values
    ('api.read_project_survey_checklist(bigint)'),
    ('private.authenticated_read_project_survey_checklist(bigint)'),
    ('api.save_project_survey_check(bigint,text,boolean,bigint,text,text)'),
    ('private.authenticated_save_project_survey_check(bigint,text,boolean,bigint,text,text)')
), function_catalog as (
  select signature, pg_catalog.to_regprocedure(signature) as oid
  from functions
)
select
  (select count(*) = 5 from actual where oid is not null) as five_tables_present,
  (select count(*) = 5 from actual where relrowsecurity and relforcerowsecurity) as all_five_rls_forced,
  (select count(*) = 5 from actual where oid is not null
     and pg_catalog.has_table_privilege('authenticated', oid, 'SELECT')
     and not pg_catalog.has_table_privilege('authenticated', oid, 'INSERT')
     and not pg_catalog.has_table_privilege('authenticated', oid, 'UPDATE')
     and not pg_catalog.has_table_privilege('authenticated', oid, 'DELETE')
     and not pg_catalog.has_table_privilege('anon', oid, 'SELECT')
     and not pg_catalog.has_table_privilege('anon', oid, 'INSERT')
     and not pg_catalog.has_table_privilege('anon', oid, 'UPDATE')
     and not pg_catalog.has_table_privilege('anon', oid, 'DELETE')) as table_grants_exact,
  (select count(*) = 5 from pg_catalog.pg_policy p
     join actual a on a.oid = p.polrelid
     where p.polname in ('survey_templates_select', 'survey_template_versions_select',
       'survey_template_items_select', 'surveys_select', 'survey_responses_select')
       and p.polcmd = 'r'
       and p.polroles = array['authenticated'::regrole::oid]) as five_read_policies_present,
  (select count(*) = 4 from function_catalog where oid is not null
     and pg_catalog.has_function_privilege('authenticated', oid, 'EXECUTE')
     and not pg_catalog.has_function_privilege('anon', oid, 'EXECUTE')
     and not pg_catalog.has_function_privilege('service_role', oid, 'EXECUTE')) as four_rpc_grants_exact,
  (select count(*) = 2 from function_catalog f
     join pg_catalog.pg_proc p on p.oid = f.oid
     where f.signature like 'private.%' and p.prosecdef
       and 'search_path=' = any(p.proconfig)) as two_private_runtimes_locked,
  (select count(*) = 2 from function_catalog f
     join pg_catalog.pg_proc p on p.oid = f.oid
     where f.signature like 'api.%' and not p.prosecdef
       and 'search_path=' = any(p.proconfig)) as two_api_wrappers_invoker,
  (select count(*) = 11 from pg_catalog.pg_constraint c
     join actual a on a.oid = c.conrelid
     where c.contype = 'u' and c.conname in (
       'survey_templates_org_id_unique', 'survey_templates_org_key_unique',
       'survey_versions_identity_unique', 'survey_versions_org_id_unique',
       'survey_versions_number_unique', 'survey_items_version_identity_unique',
       'survey_items_key_unique', 'survey_items_position_unique',
       'surveys_project_template_unique', 'surveys_version_identity_unique',
       'survey_responses_item_unique')) as eleven_unique_guards_present,
  (select count(*) = 12 from pg_catalog.pg_constraint c
     join actual a on a.oid = c.conrelid where c.contype = 'f') as twelve_scope_fks_present,
  (select count(*) = 4 from pg_catalog.pg_trigger t
     join actual a on a.oid = t.tgrelid
     where not t.tgisinternal and t.tgenabled in ('O', 'A')
       and t.tgname in ('survey_template_identity_immutable',
         'survey_template_version_immutable', 'survey_template_item_immutable',
         'survey_instance_binding_immutable')) as four_immutable_guards_present,
  (pg_catalog.to_regclass('private.survey_checklist_registry') is not null) as private_registry_present,
  (pg_catalog.to_regclass('supabase_migrations.schema_migrations') is not null) as migration_history_present;

-- This file deliberately ends after the catalog-safe SELECT above. Do not
-- directly query private.survey_checklist_registry or
-- supabase_migrations.schema_migrations here: a missing relation makes the
-- entire pasted SQL Editor run fail with 42P01, even if another statement
-- checked to_regclass first. migration_history_present is only an existence
-- check; a false value does not prove checklist objects are absent.
