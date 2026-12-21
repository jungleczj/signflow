-- Product Owner decision on 2026-11-28: use the configured Gemini visual
-- reviewer directly. This is an explicit approval waiver, not a claim that
-- the current prompt passed a fixed evaluation set. Keep evaluated_at NULL.
-- Only the exact visual-review route receives this exception; all six visual
-- checks, model identity, endpoint, cost and job evidence gates remain intact.
do $owner_direct_use$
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
      'or[[:space:]]+%s[.]evaluated_at[[:space:]]+is[[:space:]]+null[[:space:]]+or[[:space:]]+%s[.]evaluated_at[[:space:]]*>[[:space:]]*now[(][)]',
      v_target.model_alias, v_target.model_alias
    );
    select count(*) into v_matches
      from regexp_matches(v_definition, v_pattern, 'gi');
    if v_matches <> 1 then
      raise exception using errcode = 'P0001',
        message = 'MOCKUP_REVIEW_DIRECT_USE_BASELINE_MISMATCH';
    end if;
    v_replacement := format(
      'or (%1$s.evaluated_at is null and %1$s.request_limits->>''approval_basis'' is distinct from ''PRODUCT_OWNER_DIRECT_USE_2026_11_28'') or (%1$s.evaluated_at is not null and %1$s.evaluated_at > now())',
      v_target.model_alias
    );
    execute regexp_replace(v_definition, v_pattern, v_replacement, 'i');
  end loop;

  update private.ai_model_registry
    set status = 'APPROVED',
        evaluated_at = null,
        request_limits = request_limits || jsonb_build_object(
          'approval_basis', 'PRODUCT_OWNER_DIRECT_USE_2026_11_28'
        ),
        updated_at = now()
    where route_key = 'image.mockup.visual_review'
      and provider = 'GOOGLE'
      and model_id = 'gemini-3.8-flash'
      and purpose = 'SIGN_MOCKUP_VISUAL_REVIEW'
      and status = 'PENDING_EVALUATION'
      and evaluated_at is null
      and prompt_template like '%Any FAIL or UNCERTAIN prevents an overall PASS. Report PASS when all six visible checks pass%';
  get diagnostics v_updated = row_count;
  if v_updated <> 1 then
    raise exception using errcode = 'P0001',
      message = 'MOCKUP_REVIEW_DIRECT_USE_REGISTRY_MISMATCH';
  end if;
end;
$owner_direct_use$;
