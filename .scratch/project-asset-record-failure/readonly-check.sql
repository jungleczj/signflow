-- Read-only, catalog-only check for cqgahycxekkmjgowwldo. No customer data.
select
  has_function_privilege('authenticated', 'api.apply_mockup_command(bigint,bigint,text,jsonb,text,text,text)', 'EXECUTE') as api_execute,
  has_function_privilege('authenticated', 'private.authenticated_apply_mockup_command(bigint,bigint,text,jsonb,text,text,text)', 'EXECUTE') as runtime_execute,
  has_schema_privilege('authenticated','private','USAGE') as private_usage,
  has_function_privilege('anon', 'private.authenticated_apply_mockup_command(bigint,bigint,text,jsonb,text,text,text)', 'EXECUTE') as anonymous_runtime_execute,
  has_function_privilege('service_role', 'private.authenticated_apply_mockup_command(bigint,bigint,text,jsonb,text,text,text)', 'EXECUTE') as service_role_runtime_execute,
  (select not prosecdef from pg_proc where oid='api.apply_mockup_command(bigint,bigint,text,jsonb,text,text,text)'::regprocedure) as api_is_invoker,
  (select strpos(prosrc, 'private.authenticated_apply_mockup_command') > 0 from pg_proc where oid='api.apply_mockup_command(bigint,bigint,text,jsonb,text,text,text)'::regprocedure) as api_calls_runtime;
