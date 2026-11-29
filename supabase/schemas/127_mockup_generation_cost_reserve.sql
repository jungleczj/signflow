-- Task 128: the reviewed-attempt workflow reserves a known per-call cost
-- before it sends any image. The original mockup route was registered with a
-- NULL cost, so every job ended without even creating attempt 1.
-- USD 0.50 per call is a conservative Registry estimate for Nano Banana 2.1;
-- it is not a statement of actual provider billing. Preserve all route policy.
-- Provider price reference, checked 2026-11-28:
-- https://ai.google.dev/gemini-api/docs/pricing
update private.ai_model_registry
set unit_cost_micros = 500000,
    updated_at = now()
where route_key = 'image.mockup.generate'
  and provider = 'GOOGLE'
  and model_id = 'gemini-nano-banana-2.1'
  and purpose = 'SIGN_MOCKUP'
  and status = 'PENDING_EVALUATION'
  and unit_cost_micros is null
  and request_limits->>'retry_group_max_cost_micros' = '8000000'
  and request_limits->>'endpoint' =
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-2.1:generateContent';
