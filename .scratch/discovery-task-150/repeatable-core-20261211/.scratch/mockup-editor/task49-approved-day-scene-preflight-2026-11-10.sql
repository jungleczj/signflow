-- Read-only checks for cqgahycxekkmjgowwldo. No secrets or business writes.
select jsonb_build_object('functions',(
select jsonb_agg(to_jsonb(checks)) from (select n.nspname as schema_name,p.proname,
  pg_catalog.pg_get_function_identity_arguments(p.oid) as identity_arguments,
  p.prosecdef as security_definer,p.proconfig,
  position('mockup_artwork_is_active_for_photo' in pg_catalog.pg_get_functiondef(p.oid))>0 as active_artwork_guard,
  position('approvedDayScene' in pg_catalog.pg_get_functiondef(p.oid))>0 as approved_day_scene,
  has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
  has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute,
  has_function_privilege('service_role',p.oid,'EXECUTE') as service_execute
from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
where n.nspname='private' and p.proname in ('start_mockup_generation','claim_mockup_generation')) checks), 'photo',(
  select jsonb_build_object('id',id,'widthPixels',width_pixels,'heightPixels',height_pixels,'sourceHash',content_hash)
  from signage.photo_versions where project_id=11 and sign_id=24 and id=10
)) as approved_day_preflight;
