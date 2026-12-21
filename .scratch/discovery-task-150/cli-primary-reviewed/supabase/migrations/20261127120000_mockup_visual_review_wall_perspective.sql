-- source: supabase/schemas/122_mockup_visual_review_wall_perspective.sql
-- A flat placement guide cannot be the exact rendered silhouette on an oblique
-- facade. Review the wall-projected sign before any automatic publication.
-- Changing the reviewer prompt invalidates its previous evaluation.
do $review$
declare v_updated integer;
begin
  update private.ai_model_registry
  set prompt_template = replace(
        replace(
          prompt_template,
          '- sceneConsistency: Preserve the camera, wall texture, seams, doors, windows, fixtures, neighboring signs and all non-target objects.',
          '- sceneConsistency: Preserve the camera, wall texture, seams, doors, windows, fixtures, neighboring signs and all non-target objects. On an oblique wall, the installed sign must follow the visible facade vanishing directions and foreshortening: every baseline, letter face, return and mounting contact must share the local wall plane. A front-facing flat sign pasted onto a slanted wall, or a sign floating without wall contact, is FAIL. Treat PLACEMENT_REFERENCE as a flat position and approximate size guide, not an already perspective-correct silhouette. DAY and NIGHT must share the same projected sign geometry.'
        ),
        '- returnAppearance: Face and Return must remain distinct fabricated surfaces with their selected colors and plausible depth. Do not treat a broad recolored face as a Return.',
        '- returnAppearance: Face and Return must remain distinct fabricated surfaces with their selected colors and plausible depth along the local wall normal. Sidewalls and contact shadows must follow the same facade perspective as the sign face. Do not treat a broad recolored face or screen-space outline as a Return.'
      ),
      status = 'PENDING_EVALUATION',
      evaluated_at = null
  where route_key = 'image.mockup.visual_review'
    and provider = 'GOOGLE'
    and status in ('PENDING_EVALUATION', 'APPROVED')
    and prompt_template like '%- sceneConsistency: Preserve the camera, wall texture, seams, doors, windows, fixtures, neighboring signs and all non-target objects.%'
    and prompt_template like '%- returnAppearance: Face and Return must remain distinct fabricated surfaces with their selected colors and plausible depth.%';
  get diagnostics v_updated = row_count;
  if v_updated <> 1 then
    raise exception using errcode = 'P0001', message = 'MOCKUP_REVIEW_PROMPT_BASELINE_MISMATCH';
  end if;
end;
$review$;
