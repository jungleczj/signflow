-- source: supabase/schemas/133_mockup_rendered_elements_readback.sql
-- Report the actual published elements for a saved photo mockup. A card edit's
-- DAY cardLayers supersede its frozen initial Composition: an edit may replace
-- an older layer, so unioning both would report an element no longer rendered.
do $mockup_rendered_elements_readback$
declare
  v_function regprocedure;
  v_source text;
  v_definition text;
  v_anchor text;
  v_replacement text;
begin
  v_function := to_regprocedure('private.read_mockup_generation(bigint,bigint,bigint,bigint)');
  if v_function is null then
    raise exception using errcode='P0001',message='MOCKUP_RENDERED_READ_FUNCTION_MISSING';
  end if;
  select p.prosrc into v_source from pg_catalog.pg_proc as p
    where p.oid=v_function::oid;
  if v_source is null or md5(v_source) <> 'a154d9e95963728ba2e882bc83806014' then
    raise exception using errcode='P0001',message='MOCKUP_RENDERED_READ_BASELINE_MISMATCH';
  end if;
  v_definition := pg_catalog.pg_get_functiondef(v_function::oid);
  v_anchor := '''errorCode'', v_job.error_code';
  if (length(v_definition)-length(replace(v_definition,v_anchor,'')))
      / length(v_anchor) <> 1 then
    raise exception using errcode='P0001',message='MOCKUP_RENDERED_READ_ANCHOR_MISMATCH';
  end if;
  v_replacement := $rendered$
    'renderedArtworkVersionIds', case
      when v_job.status <> 'SUCCEEDED' then null
      when jsonb_typeof(v_job.day_result->'cardLayers') = 'array' then (
        select coalesce(jsonb_agg(distinct layer->>'artworkVersionId'
          order by layer->>'artworkVersionId'), '[]'::jsonb)
        from jsonb_array_elements(v_job.day_result->'cardLayers') as layer
        where layer->>'kind' = 'artwork'
          and jsonb_typeof(layer->'artworkVersionId') = 'string'
          and (layer->>'artworkVersionId') ~ '^[1-9][0-9]{0,18}$'
      )
      when jsonb_typeof(v_job.manifest#>'{spec,composition}') = 'object' then (
        select coalesce(jsonb_agg(distinct element->>'artworkVersionId'
          order by element->>'artworkVersionId'), '[]'::jsonb)
        from jsonb_array_elements(case
          when jsonb_typeof(v_job.manifest#>'{spec,composition,artworkElements}') = 'array'
            then v_job.manifest#>'{spec,composition,artworkElements}'
          else '[]'::jsonb end) as element
        where jsonb_typeof(element->'artworkVersionId') = 'string'
          and (element->>'artworkVersionId') ~ '^[1-9][0-9]{0,18}$'
      )
      else jsonb_build_array(v_job.artwork_version_id::text)
    end,
    'renderedTextLineIds', case
      when v_job.status <> 'SUCCEEDED' then null
      when jsonb_typeof(v_job.day_result->'cardLayers') = 'array' then (
        select coalesce(jsonb_agg(distinct layer->>'id'
          order by layer->>'id'), '[]'::jsonb)
        from jsonb_array_elements(v_job.day_result->'cardLayers') as layer
        where layer->>'kind' = 'text'
          and jsonb_typeof(layer->'id') = 'string'
          and (layer->>'id') ~ '^[A-Za-z0-9._:-]{1,100}$'
      )
      when jsonb_typeof(v_job.manifest#>'{spec,composition}') = 'object' then (
        select coalesce(jsonb_agg(distinct line->>'id'
          order by line->>'id'), '[]'::jsonb)
        from jsonb_array_elements(case
          when jsonb_typeof(v_job.manifest#>'{spec,composition,textLines}') = 'array'
            then v_job.manifest#>'{spec,composition,textLines}'
          else '[]'::jsonb end) as line
        where jsonb_typeof(line->'id') = 'string'
          and (line->>'id') ~ '^[A-Za-z0-9._:-]{1,100}$'
      )
      else '[]'::jsonb
    end,
    $rendered$ || v_anchor;
  execute replace(v_definition,v_anchor,v_replacement);
end;
$mockup_rendered_elements_readback$;
