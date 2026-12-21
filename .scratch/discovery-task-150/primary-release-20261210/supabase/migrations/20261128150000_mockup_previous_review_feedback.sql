-- source: supabase/schemas/128_mockup_previous_review_feedback.sql
-- Carry the latest completed visual review into the next candidate request.
-- The patch is limited to the function body produced by 124 and the exact
-- owner-direct-use predicate from 126. Unknown function versions fail closed.
do $previous_review_feedback$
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
    or md5(v_source) <> 'f1e9440f436b0ad4ec1e36e8a20fc00d' then
    raise exception using errcode='P0001',
      message='MOCKUP_PREVIOUS_REVIEW_BASELINE_MISMATCH';
  end if;
  v_definition := pg_get_functiondef(v_function::oid);
  v_anchor := 'return jsonb_build_object(''state'',''READY'',''jobId'',p_job_id::text,';
  v_matches := (length(v_definition)-length(replace(v_definition,v_anchor,'')))
    / length(v_anchor);
  if v_matches <> 1 then
    raise exception using errcode='P0001',
      message='MOCKUP_PREVIOUS_REVIEW_READY_MISMATCH';
  end if;
  v_replacement := v_anchor || $feedback$
    'previousReview',(
      select jsonb_build_object(
        'checks',attempt.review->'checks',
        'confidence',attempt.review->'confidence')
      from signage.mockup_generation_attempts as attempt
      where attempt.organization_id=v_job.organization_id
        and attempt.job_id=p_job_id
        and attempt.attempt_no<v_attempt_no
        and attempt.state='REVIEWED'
      order by attempt.attempt_no desc limit 1
    ),
    'previousQaFailure',(
      select attempt.error_code
      from signage.mockup_generation_attempts as attempt
      where attempt.organization_id=v_job.organization_id
        and attempt.job_id=p_job_id
        and attempt.attempt_no=v_attempt_no-1
        and attempt.state='QA_FAILED'
      limit 1
    ),
$feedback$;
  execute replace(v_definition,v_anchor,v_replacement);
end;
$previous_review_feedback$;
