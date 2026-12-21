-- Read-only, one result row. No identity, image, artwork, prompt or token.
with functions as (
  select p.proname, p.prosecdef, p.proconfig,
    pg_get_functiondef(p.oid) as definition,
    has_function_privilege('service_role', p.oid, 'EXECUTE') as service_exec,
    has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
    has_function_privilege('authenticated', p.oid, 'EXECUTE') as member_exec
  from pg_catalog.pg_proc as p
  join pg_catalog.pg_namespace as n on n.oid = p.pronamespace
  where n.nspname = 'private'
    and p.proname in ('start_mockup_generation', 'claim_mockup_generation')
), registry as (
  select route_key, status, evaluated_at, provider, purpose, model_id,
    request_limits->>'endpoint' as endpoint
  from private.ai_model_registry
  where route_key = 'image.mockup.generate'
)
select
  exists (select 1 from supabase_migrations.schema_migrations
    where version = '20261031013000') as target_migration_recorded,
  (select status from registry) as route_status,
  (select evaluated_at is not null from registry) as route_evaluated,
  coalesce((select provider = 'GOOGLE' and purpose = 'SIGN_MOCKUP'
    and model_id = 'gemini-nano-banana-2.1'
    and endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent'
    from registry), false) as candidate_route_identity_matches,
  coalesce((select position('status = ''PENDING_EVALUATION''' in definition) > 0
    from functions where proname = 'start_mockup_generation'), false)
    as start_allows_pending_candidate,
  coalesce((select position('status = ''PENDING_EVALUATION''' in definition) > 0
    from functions where proname = 'claim_mockup_generation'), false)
    as claim_allows_pending_candidate,
  coalesce((select position('https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent' in definition) > 0
    from functions where proname = 'start_mockup_generation'), false)
    as start_pins_endpoint,
  coalesce((select position('https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent' in definition) > 0
    from functions where proname = 'claim_mockup_generation'), false)
    as claim_pins_endpoint,
  coalesce((select prosecdef from functions
    where proname = 'start_mockup_generation'), false) as start_security_definer,
  coalesce((select prosecdef from functions
    where proname = 'claim_mockup_generation'), false) as claim_security_definer,
  coalesce((select coalesce(proconfig, '{}'::text[]) @> array['search_path=""']::text[]
    from functions where proname = 'start_mockup_generation'), false)
    as start_empty_search_path,
  coalesce((select coalesce(proconfig, '{}'::text[]) @> array['search_path=""']::text[]
    from functions where proname = 'claim_mockup_generation'), false)
    as claim_empty_search_path,
  coalesce((select service_exec and not anon_exec and not member_exec
    from functions where proname = 'start_mockup_generation'), false)
    as start_service_only,
  coalesce((select service_exec and not anon_exec and not member_exec
    from functions where proname = 'claim_mockup_generation'), false)
    as claim_service_only;
