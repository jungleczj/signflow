-- Read-only postcheck for the direct full-image Cleanup rollout.
-- Returns no prompt text, image data, identity, token, or secret.
select
  to_regprocedure('api.apply_direct_cleanup_session_command(bigint,bigint,text,jsonb,text,text,text)') is not null
    as direct_command_ready,
  to_regprocedure('api.complete_direct_cleanup_job(bigint,uuid,jsonb,text)') is not null
    as direct_completion_ready,
  to_regprocedure('api.cleanup_job_correction_text(bigint,uuid)') is not null
    as correction_text_ready,
  to_regprocedure('api.claim_cleanup_job(bigint,text)') is not null
    as normal_claim_ready;

select
  route_key,
  provider,
  purpose,
  status,
  evaluated_at is not null as evaluated,
  prompt_template ilike '%Identify the primary business sign%' as identifies_sign_itself,
  prompt_template ilike '%remove the complete sign assembly%' as removes_complete_assembly,
  prompt_template ilike '%latest saved Cleanup image%' as refines_latest_saved_image,
  prompt_template not ilike '%binary repair mask%' as has_no_binary_mask_instruction,
  prompt_template not ilike '%white pixels%' as has_no_white_pixel_instruction
from private.ai_model_registry
where route_key in ('image.cleanup.generate','image.cleanup.refine')
order by route_key;
