-- Read-only postcheck for migration 20261026170000.
-- Returns no prompt text, image data, identity, token, or secret.
select
  registry.route_key,
  registry.purpose,
  registry.status,
  registry.prompt_template ilike '%front light, backlight, halo, neon or LED bloom%'
    as removes_sign_light_sources,
  registry.prompt_template ilike '%light spill, coloured or colored light cast%'
    as removes_spill_and_color_cast,
  registry.prompt_template ilike '%full visible extent%'
    as removes_complete_light_field,
  registry.prompt_template ilike '%as if the sign and its illumination had never been present%'
    as reconstructs_unlit_scene,
  registry.prompt_template ilike '%nearby unlit or least-affected reference areas%'
    as uses_unaffected_material_reference,
  registry.prompt_template ilike '%complete sign-light influence field%'
    as identifies_complete_influence_field,
  registry.prompt_template ilike '%completely unaffected reference areas outside the complete sign-light influence field%'
    and registry.prompt_template ilike '%same material and the same physical plane%'
    as uses_unaffected_same_plane_reference,
  registry.prompt_template ilike '%white balance, exposure, brightness, contrast, saturation, black and white levels, local dynamic range, reflectance and specular response, texture, noise, and sharpness%'
    as matches_photometric_and_texture_properties,
  registry.prompt_template ilike '%preserve the time of day, exposure, and every unrelated light source%'
    as preserves_unrelated_lighting,
  registry.prompt_template ilike '%no dark patch, bright patch, desaturated patch, hue shift%'
    as forbids_lighting_patch,
  registry.prompt_template ilike '%final full-frame self-check%'
    and registry.prompt_template ilike '%If any sign-related light, physical residue, or visible transition remains%'
    and registry.prompt_template ilike '%correct it before returning%'
    as requires_final_self_correction,
  case
    when registry.route_key = 'image.cleanup.generate'
      then registry.prompt_template ilike '%remove both the physical assembly and every directly sign-caused illumination effect%'
    when registry.route_key = 'image.cleanup.refine'
      then registry.prompt_template ilike '%REMOVE_RESIDUAL%sign-caused illumination%'
        and registry.prompt_template ilike '%REPAIR_TEXTURE%remaining ambient light%'
        and registry.prompt_template ilike '%REPAIR_SEAM%lighting boundary%'
    else false
  end as route_specific_contract_ready
from private.ai_model_registry as registry
where registry.provider = 'GOOGLE'
  and registry.route_key in ('image.cleanup.generate','image.cleanup.refine')
order by registry.route_key;
