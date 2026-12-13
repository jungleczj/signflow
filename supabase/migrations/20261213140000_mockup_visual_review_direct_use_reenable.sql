-- source: supabase/schemas/192_mockup_visual_review_direct_use_reenable.sql
-- 190 re-approved the seven-check reviewer prompt by resetting the route to
-- PENDING_EVALUATION. The 2026-11-28 product-owner direct-use decision still
-- applies to this exact route, so restore status APPROVED without claiming a
-- fixed evaluation set was run. Also re-apply the evaluated_at waiver to the
-- functions 190 recreated with a hard null check.

do $visual_review_direct_use_reenable$
declare
  v_target record;
  v_function regprocedure;
  v_definition text;
  v_pattern text;
  v_replacement text;
  v_matches integer;
  v_updated integer;
begin
  for v_target in
    select * from (values
      ('private.mockup_ai_review_profile(bigint,uuid)', 'v_model'),
      ('private.complete_mockup_ai_review(bigint,uuid,jsonb,jsonb,jsonb,text)', 'v_model'),
      ('private.claim_existing_mockup_ai_review(bigint)', 'v_model'),
      ('api.prepare_mockup_generation_attempt(bigint,uuid,text)', 'v_review_model'),
      ('api.complete_mockup_generation_attempt(bigint,uuid,integer,jsonb,jsonb,jsonb,bigint,text)', 'v_model')
    ) as targets(signature, model_alias)
  loop
    v_function := to_regprocedure(v_target.signature);
    if v_function is null then
      raise exception using errcode = 'P0001',
        message = 'MOCKUP_REVIEW_DIRECT_USE_FUNCTION_MISSING';
    end if;
    v_definition := pg_get_functiondef(v_function::oid);
    if position('image.mockup.visual_review' in v_definition) = 0 then
      raise exception using errcode = 'P0001',
        message = 'MOCKUP_REVIEW_DIRECT_USE_ROUTE_MISMATCH';
    end if;
    v_pattern := format(
      'or[[:space:]]+%1$s[.]evaluated_at[[:space:]]+is[[:space:]]+null[[:space:]]+or[[:space:]]+%1$s[.]evaluated_at[[:space:]]*>[[:space:]]*now[(][)]',
      v_target.model_alias
    );
    select count(*) into v_matches
      from regexp_matches(v_definition, v_pattern, 'gi');
    if v_matches = 1 then
      v_replacement := format(
        'or (%1$s.evaluated_at is null and %1$s.request_limits->>''approval_basis'' is distinct from ''PRODUCT_OWNER_DIRECT_USE_2026_11_28'') or (%1$s.evaluated_at is not null and %1$s.evaluated_at > now())',
        v_target.model_alias
      );
      execute regexp_replace(v_definition, v_pattern, v_replacement, 'i');
    elsif v_matches <> 0 then
      raise exception using errcode = 'P0001',
        message = 'MOCKUP_REVIEW_DIRECT_USE_BASELINE_MISMATCH';
    elsif position('PRODUCT_OWNER_DIRECT_USE_2026_11_28' in v_definition) = 0 then
      raise exception using errcode = 'P0001',
        message = 'MOCKUP_REVIEW_DIRECT_USE_BASELINE_MISMATCH';
    end if;
  end loop;

  update private.ai_model_registry
    set status = 'APPROVED',
        evaluated_at = null,
        request_limits = coalesce(request_limits,'{}'::jsonb) ||
          jsonb_build_object('approval_basis','PRODUCT_OWNER_DIRECT_USE_2026_11_28'),
        updated_at = now()
    where route_key = 'image.mockup.visual_review'
      and provider = 'GOOGLE'
      and model_id = 'gemini-3.8-flash'
      and purpose = 'SIGN_MOCKUP_VISUAL_REVIEW'
      and status = 'PENDING_EVALUATION'
      and evaluated_at is null
      and prompt_template like '%all seven checks%';
  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    if not exists (
      select 1 from private.ai_model_registry
      where route_key = 'image.mockup.visual_review'
        and provider = 'GOOGLE'
        and model_id = 'gemini-3.8-flash'
        and purpose = 'SIGN_MOCKUP_VISUAL_REVIEW'
        and status = 'APPROVED'
        and evaluated_at is null
        and request_limits->>'approval_basis' = 'PRODUCT_OWNER_DIRECT_USE_2026_11_28'
        and prompt_template like '%all seven checks%'
    ) then
      raise exception using errcode = 'P0001',
        message = 'MOCKUP_REVIEW_DIRECT_USE_REGISTRY_MISMATCH';
    end if;
  elsif v_updated <> 1 then
    raise exception using errcode = 'P0001',
      message = 'MOCKUP_REVIEW_DIRECT_USE_REGISTRY_MISMATCH';
  end if;
end;
$visual_review_direct_use_reenable$;
