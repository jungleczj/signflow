-- Product Owner / database owner only, via the linked SignFlow SQL Editor.
-- Fix the effective source label for Sign 3; keep the original classifier output.
-- Apply only after visually confirming twilight or artificial-light dominance.
begin isolation level read committed;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
-- The existing metadata trigger admits this write class with service_role claims.
set local request.jwt.claims = '{"role":"service_role"}';

do $$
declare
  target signage.photo_versions%rowtype;
  locked_photo_id bigint;
  affected integer;
  effective jsonb;
begin
  select * into strict target from signage.photo_versions
    where id = 1 and project_id = 11 and sign_id = 31
    for update;

  if target.source_survey_photo_version_id is not null
    or target.source_scene is distinct from 'DAY'
    or target.source_scene_confidence is distinct from 0.8800
    or target.source_scene_override is not null
    or not exists (
      select 1 from signage.photo_versions p
      where p.id = 17 and p.project_id = target.project_id
        and p.organization_id = target.organization_id and p.sign_id = 31
        and p.source_survey_photo_version_id = target.id
    )
    or exists (
      select 1 from signage.photo_versions p
      where p.source_survey_photo_version_id = target.id
        and (p.organization_id, p.project_id, p.sign_id)
          is distinct from (target.organization_id, target.project_id, target.sign_id)
    )
  then raise exception 'Sign 3 impact or source label changed; verify again before correcting'; end if;

  -- Use the same transaction lock as Mockup start, claim and publication.
  -- Try instead of waiting in case an app transaction already holds a photo lock.
  for locked_photo_id in
    select p.id from signage.photo_versions p
    where p.id = target.id or p.source_survey_photo_version_id = target.id
    order by p.id
  loop
    if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended(
      'mockup-photo:' || target.organization_id || ':' || target.project_id || ':'
      || target.sign_id || ':' || locked_photo_id, 0
    )) then
      raise exception 'A Sign 3 photo is busy; retry the correction after the active request finishes';
    end if;
  end loop;

  if exists (
      select 1 from signage.mockup_generation_jobs j
      where j.organization_id = target.organization_id and j.project_id = target.project_id
        and j.sign_id = 31 and j.status in ('QUEUED', 'RUNNING')
    )
    or exists (
      select 1 from signage.mockup_generation_current g
      join signage.photo_versions p on p.id = g.photo_version_id
      where g.organization_id = target.organization_id and g.project_id = target.project_id
        and g.sign_id = 31 and (p.id = target.id or p.source_survey_photo_version_id = target.id)
    )
  then raise exception 'Sign 3 impact or source label changed; verify again before correcting'; end if;

  update signage.photo_versions
     set source_scene_override = 'NIGHT',
         source_scene_override_reason = 'Sign 3 visual source review: exterior facade is dominated by illuminated fixtures at dusk.',
         source_scene_override_at = now()
   where id = target.id and project_id = target.project_id
     and organization_id = target.organization_id and sign_id = target.sign_id
     and source_scene = 'DAY' and source_scene_override is null;
  get diagnostics affected = row_count;
  if affected <> 1 then raise exception 'Expected one scene metadata correction'; end if;

  effective := api.photo_scene_context(17);
  if (effective->>'photoVersionId') is distinct from '1'
    or (effective->>'state') is distinct from 'CLASSIFIED'
    or (effective->>'scene') is distinct from 'NIGHT'
  then raise exception 'Sign 3 did not read back as NIGHT; the label correction was rolled back'; end if;
end;
$$;

select api.photo_scene_context(17) as effective_scene;
commit;
