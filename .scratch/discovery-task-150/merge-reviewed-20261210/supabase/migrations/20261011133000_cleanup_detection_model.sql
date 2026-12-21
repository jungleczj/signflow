-- source: supabase/schemas/63_cleanup_detection_model.sql
-- OUR DESIGN: forward correction for the pending detection candidate seeded by 62.
-- OBSERVED: the image-generation model does not support structured outputs;
-- gemini-3.8-flash supports image input and structured text output (Google docs).
-- This does NOT approve/evaluate a model, enable a worker, or make paid calls.
do $$
declare
  v_profile private.ai_model_registry%rowtype;
begin
  select * into v_profile from private.ai_model_registry
  where route_key = 'image.cleanup.detect' for update;
  if not found then
    raise exception 'CLEANUP_DETECTION_PROFILE_PREREQUISITE_REQUIRED';
  end if;
  -- Preserve independently configured models. Never silently rewrite an approved
  -- or disabled profile, even if it has the incompatible legacy model ID.
  if v_profile.model_id = 'gemini-3.1-flash-image' then
    if v_profile.provider <> 'GOOGLE'
      or v_profile.purpose <> 'SIGN_COMPONENT_DETECTION'
      or v_profile.status <> 'PENDING_EVALUATION' then
      raise exception 'CLEANUP_DETECTION_PROFILE_REVIEW_REQUIRED';
    end if;
    update private.ai_model_registry
    set model_id = 'gemini-3.8-flash',
        evaluated_at = null,
        unit_cost_micros = null,
        request_limits = '{}'::jsonb,
        updated_at = now()
    where route_key = 'image.cleanup.detect'
      and provider = 'GOOGLE'
      and purpose = 'SIGN_COMPONENT_DETECTION'
      and model_id = 'gemini-3.1-flash-image'
      and status = 'PENDING_EVALUATION';
  end if;
end;
$$;
