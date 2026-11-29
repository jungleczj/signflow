-- An explicitly returned low-confidence scene is a known result. The paid
-- request remains recorded; no caller may retry it or alter the source photo.
create function api.read_photo_scene_uncertain_outcome(p_photo_version_id bigint)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_photo signage.photo_versions%rowtype;
  v_root signage.photo_versions%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode = '42501', message = 'PHOTO_SCENE_ACCESS_DENIED';
  end if;
  select * into v_photo from signage.photo_versions where id = p_photo_version_id;
  if not found then
    raise exception using errcode = '23503', message = 'PHOTO_NOT_FOUND';
  end if;
  select * into v_root from signage.photo_versions
  where id = coalesce(v_photo.source_survey_photo_version_id, v_photo.id)
    and organization_id = v_photo.organization_id
    and project_id = v_photo.project_id
    and source_survey_photo_version_id is null;
  if not found then
    raise exception using errcode = '23503', message = 'PHOTO_ROOT_NOT_FOUND';
  end if;
  return v_root.source_scene is null
    and v_root.source_scene_claim_token is null
    and v_root.source_scene_call_started_at is not null
    and v_root.source_scene_error_code = 'PHOTO_SCENE_UNCERTAIN';
end;
$$;

revoke all on function api.read_photo_scene_uncertain_outcome(bigint)
from public, anon, authenticated;
grant execute on function api.read_photo_scene_uncertain_outcome(bigint)
to service_role;
