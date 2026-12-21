-- source: supabase/schemas/134_mockup_composition_reviewed_attempts.sql
-- Let frozen multi-element and card-update jobs use the same bounded image
-- generation and AI review attempts as single-element jobs. Card updates must
-- still point at the current accepted parent before any paid provider call.
-- The installed function body is pinned so a concurrent change fails closed.
create function private.require_mockup_composition_result_layers(
  p_manifest jsonb,p_artwork_version_id bigint,p_result jsonb
) returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_composition jsonb := p_manifest#>'{spec,composition}';
  v_layers jsonb := p_result->'cardLayers';
  v_layer jsonb;
  v_element jsonb;
  v_expected_count integer;
  v_matches integer;
  v_width numeric;
  v_height numeric;
begin
  -- A card update stores all inherited layers as well as its one new text
  -- line. Its parent and newly added layer are checked by the existing card
  -- completion contract, so the initial-composition count cannot apply here.
  if v_composition is null or p_manifest ? 'cardUpdate' then return; end if;
  if jsonb_typeof(v_composition) <> 'object'
    or jsonb_typeof(v_composition->'textLines') <> 'array'
    or jsonb_typeof(v_composition->'artworkElements') <> 'array'
    or jsonb_typeof(v_layers) <> 'array'
    or coalesce(p_result->>'widthPixels','') !~ '^[1-9][0-9]{0,6}$'
    or coalesce(p_result->>'heightPixels','') !~ '^[1-9][0-9]{0,6}$' then
    raise exception using errcode='22023',
      message='MOCKUP_COMPOSITION_RESULT_LAYERS_INVALID';
  end if;
  v_expected_count := jsonb_array_length(v_composition->'textLines')
    + jsonb_array_length(v_composition->'artworkElements');
  if v_expected_count < 1 or v_expected_count > 40
    or jsonb_array_length(v_layers) <> v_expected_count then
    raise exception using errcode='22023',
      message='MOCKUP_COMPOSITION_RESULT_LAYERS_INVALID';
  end if;
  v_width := (p_result->>'widthPixels')::numeric;
  v_height := (p_result->>'heightPixels')::numeric;
  for v_layer in select value from jsonb_array_elements(v_layers) loop
    if jsonb_typeof(v_layer) <> 'object'
      or coalesce(v_layer->>'kind','') not in ('text','artwork')
      or coalesce(v_layer->>'id','') !~ '^[A-Za-z0-9._:-]{1,100}$'
      or coalesce(v_layer->>'artworkVersionId','') !~ '^[1-9][0-9]{0,18}$'
      or jsonb_typeof(v_layer->'region') <> 'object'
      or coalesce(v_layer#>>'{region,left}','') !~ '^(0|[1-9][0-9]{0,6})$'
      or coalesce(v_layer#>>'{region,top}','') !~ '^(0|[1-9][0-9]{0,6})$'
      or coalesce(v_layer#>>'{region,width}','') !~ '^[1-9][0-9]{0,6}$'
      or coalesce(v_layer#>>'{region,height}','') !~ '^[1-9][0-9]{0,6}$' then
      raise exception using errcode='22023',
        message='MOCKUP_COMPOSITION_RESULT_LAYERS_INVALID';
    end if;
    if (v_layer#>>'{region,left}')::numeric
        + (v_layer#>>'{region,width}')::numeric > v_width
      or (v_layer#>>'{region,top}')::numeric
        + (v_layer#>>'{region,height}')::numeric > v_height then
      raise exception using errcode='22023',
        message='MOCKUP_COMPOSITION_RESULT_LAYERS_INVALID';
    end if;
  end loop;
  for v_element in select value from
    jsonb_array_elements(v_composition->'textLines') loop
    select count(*) into v_matches from jsonb_array_elements(v_layers) as layer(value)
      where layer.value->>'kind'='text'
        and layer.value->>'id'=v_element->>'id'
        and layer.value->>'artworkVersionId'=p_artwork_version_id::text;
    if v_matches <> 1 then
      raise exception using errcode='22023',
        message='MOCKUP_COMPOSITION_RESULT_LAYERS_INVALID';
    end if;
  end loop;
  for v_element in select value from
    jsonb_array_elements(v_composition->'artworkElements') loop
    select count(*) into v_matches from jsonb_array_elements(v_layers) as layer(value)
      where layer.value->>'kind'='artwork'
        and layer.value->>'id'=v_element->>'artworkVersionId'
        and layer.value->>'artworkVersionId'=v_element->>'artworkVersionId';
    if v_matches <> 1 then
      raise exception using errcode='22023',
        message='MOCKUP_COMPOSITION_RESULT_LAYERS_INVALID';
    end if;
  end loop;
end;
$$;
revoke all on function private.require_mockup_composition_result_layers(jsonb,bigint,jsonb)
  from public,anon,authenticated,service_role;

do $composition_reviewed_attempts$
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
      message='MOCKUP_COMPOSITION_ATTEMPT_FUNCTION_MISSING';
  end if;
  select p.prosrc into v_source from pg_catalog.pg_proc as p
    where p.oid=v_function::oid;
  if v_source is null
    or md5(v_source) <> 'c9829cd816344add528efc7e6f1808dc' then
    raise exception using errcode='P0001',
      message='MOCKUP_COMPOSITION_ATTEMPT_BASELINE_MISMATCH';
  end if;
  v_definition := pg_get_functiondef(v_function::oid);
  v_anchor := $anchor$if v_job.manifest ? 'cardUpdate'
    or coalesce(v_job.manifest->'spec' ? 'composition',false) then
    raise exception using errcode='55000',message='MOCKUP_ATTEMPT_UNSUPPORTED';
  end if;$anchor$;
  v_matches := (length(v_definition)-length(replace(v_definition,v_anchor,'')))
    / length(v_anchor);
  if v_matches <> 1 then
    raise exception using errcode='P0001',
      message='MOCKUP_COMPOSITION_ATTEMPT_ANCHOR_MISMATCH';
  end if;
  v_replacement := $replacement$if coalesce(v_job.manifest->'spec' ? 'composition',false) then
    -- The composite Artwork was already frozen by the preparation endpoint.
    -- Match its content hash to this job's tenant-scoped Artwork version.
    perform 1 from signage.artwork_versions as artwork
      where artwork.organization_id=v_job.organization_id
        and artwork.project_id=v_job.project_id
        and artwork.sign_id=v_job.sign_id
        and artwork.id=v_job.artwork_version_id
        and artwork.content_hash=v_job.manifest#>>'{spec,composition,artworkHash}';
    if not found then
      raise exception using errcode='40001',
        message='MOCKUP_COMPOSITION_ARTWORK_STALE';
    end if;
  end if;
  if v_job.manifest ? 'cardUpdate' then
    -- Guard the frozen current parent and DAY/NIGHT mode again at each retry.
    -- This is the same private contract used at job claim and publication.
    perform private.require_mockup_card_parent(
      v_job.organization_id,v_job.project_id,v_job.sign_id,
      v_job.photo_version_id,v_job.cleanup_version_id,
      v_job.manifest->'cardUpdate',v_job.night_prompt is not null);
  end if;$replacement$;
  execute replace(v_definition,v_anchor,v_replacement);
end;
$composition_reviewed_attempts$;

-- A selected composition candidate must carry every frozen text/Artwork
-- identity and a bounded, in-frame layer region in both render modes.
do $composition_publish_layers$
declare
  v_function regprocedure;
  v_source text;
  v_definition text;
  v_anchor text;
  v_replacement text;
  v_matches integer;
begin
  v_function := to_regprocedure('private.publish_best_mockup_generation_attempt(bigint,uuid,text)');
  if v_function is null then
    raise exception using errcode='P0001',
      message='MOCKUP_COMPOSITION_PUBLISH_FUNCTION_MISSING';
  end if;
  select p.prosrc into v_source from pg_catalog.pg_proc as p
    where p.oid=v_function::oid;
  if v_source is null
    or md5(v_source) <> 'b8c58029c6705f55c286f680b5fb1cc0' then
    raise exception using errcode='P0001',
      message='MOCKUP_COMPOSITION_PUBLISH_BASELINE_MISMATCH';
  end if;
  v_definition := pg_get_functiondef(v_function::oid);
  v_anchor := $anchor$perform private.complete_mockup_generation(
    p_job_id,p_lease_token,'SUCCEEDED',v_best.day_result,v_best.night_result,$anchor$;
  v_matches := (length(v_definition)-length(replace(v_definition,v_anchor,'')))
    / length(v_anchor);
  if v_matches <> 1 then
    raise exception using errcode='P0001',
      message='MOCKUP_COMPOSITION_PUBLISH_ANCHOR_MISMATCH';
  end if;
  v_replacement := $replacement$perform private.require_mockup_composition_result_layers(
    v_job.manifest,v_job.artwork_version_id,v_best.day_result);
  if v_best.night_result is not null then
    perform private.require_mockup_composition_result_layers(
      v_job.manifest,v_job.artwork_version_id,v_best.night_result);
  end if;
  perform private.complete_mockup_generation(
    p_job_id,p_lease_token,'SUCCEEDED',v_best.day_result,v_best.night_result,$replacement$;
  execute replace(v_definition,v_anchor,v_replacement);
end;
$composition_publish_layers$;
