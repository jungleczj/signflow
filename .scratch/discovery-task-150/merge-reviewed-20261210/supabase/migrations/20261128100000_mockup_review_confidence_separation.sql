-- source: supabase/schemas/125_mockup_review_confidence_separation.sql
-- A six-check visual PASS describes the image; 0.95 is the separate early
-- publication threshold. Lower-confidence PASS candidates remain eligible
-- for best-of-three selection after bounded generation attempts.
do $review$
declare v_updated integer;
begin
  update private.ai_model_registry
  set prompt_template = replace(
        prompt_template,
        'Any FAIL or UNCERTAIN prevents an overall PASS. Overall PASS requires confidence at least 0.95.',
        'Any FAIL or UNCERTAIN prevents an overall PASS. Report PASS when all six visible checks pass, and report your calibrated confidence separately. A PASS may have confidence below 0.95; the application uses 0.95 only as an early-publication threshold and otherwise compares eligible PASS candidates after bounded attempts. Never turn a visible failure or uncertain check into PASS to raise confidence.'
      ),
      status = 'PENDING_EVALUATION',
      evaluated_at = null,
      updated_at = now()
  where route_key = 'image.mockup.visual_review'
    and provider = 'GOOGLE'
    and status in ('PENDING_EVALUATION', 'APPROVED')
    and prompt_template like '%Any FAIL or UNCERTAIN prevents an overall PASS. Overall PASS requires confidence at least 0.95.%';
  get diagnostics v_updated = row_count;
  if v_updated <> 1 then
    raise exception using errcode = 'P0001', message = 'MOCKUP_REVIEW_CONFIDENCE_BASELINE_MISMATCH';
  end if;
end;
$review$;
