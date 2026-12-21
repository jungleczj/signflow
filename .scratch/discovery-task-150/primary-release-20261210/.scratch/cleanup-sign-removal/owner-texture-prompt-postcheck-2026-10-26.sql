-- Read-only postcheck for 20261026094500_cleanup_texture_continuity_prompt.sql.
-- Returns registry configuration and clause-presence booleans only. It does not
-- return prompt text, identities, secrets, customer data, or images.
select
  registry.route_key,
  registry.provider = 'GOOGLE' as provider_matches,
  registry.model_id = 'gemini-nano-banana-2.1' as model_matches,
  case when registry.route_key = 'image.cleanup.generate' then
    registry.prompt_template like '%remove every remaining sign part and shadow%'
  end as initial_remove_residual_goal_present,
  case when registry.route_key = 'image.cleanup.generate' then
    registry.prompt_template like '%repair the actual supporting surface or background%'
  end as initial_repair_surface_or_background_goal_present,
  case when registry.route_key = 'image.cleanup.generate' then
    registry.prompt_template like '%repair the edge seam so the boundary is invisible%'
  end as initial_repair_seam_goal_present,
  case registry.route_key
    when 'image.cleanup.generate' then
      registry.prompt_template like '%Complete all three cleanup goals in this single pass:%'
      and registry.prompt_template like '%missing original scene content%'
      and registry.prompt_template like '%brick or stone masonry, stucco, concrete%'
      and registry.prompt_template like '%wood, metal panels or cladding, glass and reflections%'
      and registry.prompt_template like '%a vehicle body, a pole or post, a fence, pavement%'
      and registry.prompt_template like '%an interior, sky, foliage%'
      and registry.prompt_template like '%patterns, reflections, transparency, grain, pores%'
      and registry.prompt_template like '%Match local scale, orientation, irregularity, color%'
      and registry.prompt_template like '%no smooth rectangle, blurred patch, repeated clone pattern%'
      and registry.prompt_template like '%halo, seam, tonal step, or shadow ghost%'
    when 'image.cleanup.refine' then
      registry.prompt_template like '%latest saved cleanup image%'
      and registry.prompt_template like '%surrounding original scene%'
      and registry.prompt_template like '%brick or stone masonry, stucco, concrete%'
      and registry.prompt_template like '%wood, metal panels or cladding, glass and reflections%'
      and registry.prompt_template like '%a vehicle body, a pole or post, a fence, pavement%'
      and registry.prompt_template like '%an interior, sky, foliage%'
      and registry.prompt_template like '%patterns, reflections, transparency, grain, pores%'
      and registry.prompt_template like '%Match local scale, orientation, irregularity, color%'
      and registry.prompt_template like '%REPAIR_TEXTURE restores the actual local material or background detail%'
      and registry.prompt_template like '%REPAIR_SEAM makes every boundary invisible%'
    else false
  end as scene_reconstruction_prompt_present,
  registry.prompt_template like '%Black pixels must remain unchanged.%' as protected_region_clause_present,
  registry.status,
  registry.evaluated_at is not null as evaluated,
  registry.updated_at
from private.ai_model_registry as registry
where registry.route_key in ('image.cleanup.generate', 'image.cleanup.refine')
order by registry.route_key;
