-- source: supabase/schemas/58_survey_photo_measurement_projection.sql
-- OUR DESIGN: retain calibrated legacy measurements only while their original
-- photo is still the current photo on the same Sign. New Survey events remain
-- pending independent calibration and must not masquerade as legacy versions.
create or replace function api.project_mockup_workspace(
  p_actor_user_id uuid, p_project_id bigint
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_legacy jsonb; v_survey jsonb; v_signs jsonb;
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  v_legacy := api.project_mockup_workspace_legacy(p_actor_user_id,p_project_id);
  v_survey := api.read_project_survey_photos(p_project_id);
  select coalesce(jsonb_agg(
    jsonb_set(jsonb_set(legacy_sign.value,'{photos}',
      coalesce(survey_sign.value->'photos','[]'::jsonb)),
      '{measurements}',
      -- The legacy ID is a real measurement_versions FK for Mockup commands.
      coalesce((select jsonb_agg(legacy_measurement.value order by legacy_measurement.ordinality)
        from jsonb_array_elements(coalesce(legacy_sign.value->'measurements','[]'::jsonb))
          with ordinality as legacy_measurement(value,ordinality)
        where exists (
          select 1
          from jsonb_array_elements(coalesce(survey_sign.value->'photos','[]'::jsonb))
            as current_photo(value)
          where current_photo.value->>'id' = legacy_measurement.value->>'photo_version_id'
            and current_photo.value->>'originalPhotoVersionId' = legacy_measurement.value->>'photo_version_id'
        )),'[]'::jsonb)
      ||
      -- Survey event IDs live in a different table and may overlap legacy IDs.
      -- Keep a distinct numeric display ID; the raw event ID remains available.
      coalesce((select jsonb_agg(
        event.value || jsonb_build_object(
          'id','9223372036854775808' || (event.value->>'id'),
          'surveyMeasurementEventId',event.value->>'id')
        order by photo.ordinality,event.ordinality)
        from jsonb_array_elements(coalesce(survey_sign.value->'photos','[]'::jsonb))
          with ordinality as photo(value,ordinality)
        cross join lateral jsonb_array_elements(coalesce(photo.value->'measurements','[]'::jsonb))
          with ordinality as event(value,ordinality)),'[]'::jsonb))
    order by legacy_sign.ordinality),'[]'::jsonb) into v_signs
  from jsonb_array_elements(v_legacy->'signs') with ordinality as legacy_sign(value,ordinality)
  left join lateral (
    select candidate.value
    from jsonb_array_elements(v_survey->'signs') as candidate(value)
    where candidate.value->>'id' = legacy_sign.value->>'id'
    limit 1
  ) as survey_sign on true;
  return jsonb_set(v_legacy,'{signs}',v_signs)
    || jsonb_build_object('surveyPhotoCounts',v_survey->'counts');
end;
$$;

revoke all on function api.project_mockup_workspace(uuid,bigint)
  from public, anon, service_role;
grant execute on function api.project_mockup_workspace(uuid,bigint)
  to authenticated;
