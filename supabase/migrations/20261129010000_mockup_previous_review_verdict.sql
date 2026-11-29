-- source: supabase/schemas/132_mockup_previous_review_verdict.sql
-- Extend the frozen prior-review feedback without changing the attempt state
-- machine. The source hash pins the exact function installed by schema 128;
-- a different production body fails closed instead of silently replacing it.
do $previous_review_verdict$
declare
  v_function regprocedure;
  v_source text;
  v_definition text;
  v_anchor text;
  v_replacement text;
  v_matches integer;
begin
  v_function := to_regprocedure('api.prepare_mockup_generation_attempt(bigint,uuid,text)');
  if v_function is null then
    raise exception using errcode='P0001',
      message='MOCKUP_PREVIOUS_REVIEW_FUNCTION_MISSING';
  end if;
  select p.prosrc into v_source from pg_catalog.pg_proc as p
    where p.oid=v_function::oid;
  if v_source is null
    or md5(v_source) <> 'f82aa9434d11ece8753b44bbbb84b4a2' then
    raise exception using errcode='P0001',
      message='MOCKUP_PREVIOUS_REVIEW_VERDICT_BASELINE_MISMATCH';
  end if;
  v_definition := pg_get_functiondef(v_function::oid);
  v_anchor := '''checks'',attempt.review->''checks'',';
  v_matches := (length(v_definition)-length(replace(v_definition,v_anchor,'')))
    / length(v_anchor);
  if v_matches <> 1 then
    raise exception using errcode='P0001',
      message='MOCKUP_PREVIOUS_REVIEW_VERDICT_ANCHOR_MISMATCH';
  end if;
  v_replacement := v_anchor ||
    '''verdict'',attempt.review->''verdict'',' ||
    '''inputHash'',attempt.review->''inputHash'',' ||
    '''outputHash'',attempt.review->''outputHash'',' ||
    '''modelId'',attempt.review->''modelId'',' ||
    '''attemptNo'',attempt.attempt_no,';
  v_definition := replace(v_definition,v_anchor,v_replacement);
  -- A QA failure in the immediately preceding round must take precedence over
  -- a still older review. Only the adjacent attempt can steer this retry.
  v_anchor := 'and attempt.attempt_no<v_attempt_no';
  v_matches := (length(v_definition)-length(replace(v_definition,v_anchor,'')))
    / length(v_anchor);
  if v_matches <> 1 then
    raise exception using errcode='P0001',
      message='MOCKUP_PREVIOUS_REVIEW_ADJACENCY_ANCHOR_MISMATCH';
  end if;
  v_definition := replace(v_definition,v_anchor,
    'and attempt.attempt_no=v_attempt_no-1');
  -- The installed function has previousReview but lacks previousQaFailure.
  -- Restore that missing per-attempt feedback in this forward patch.
  v_anchor := '''attemptNo'',v_attempt_no,''phase'',v_phase,';
  v_matches := (length(v_definition)-length(replace(v_definition,v_anchor,'')))
    / length(v_anchor);
  if v_matches <> 1 or position('previousQaFailure' in v_definition) <> 0 then
    raise exception using errcode='P0001',
      message='MOCKUP_PREVIOUS_QA_FAILURE_ANCHOR_MISMATCH';
  end if;
  v_replacement := $qa$
    'previousQaFailure',(
      select attempt.error_code
      from signage.mockup_generation_attempts as attempt
      where attempt.organization_id=v_job.organization_id
        and attempt.job_id=p_job_id
        and attempt.attempt_no=v_attempt_no-1
        and attempt.state='QA_FAILED'
      limit 1
    ),
$qa$ || v_anchor;
  execute replace(v_definition,v_anchor,v_replacement);
end;
$previous_review_verdict$;
