-- Postgres parses `text || jsonb ->> key` as `(text || jsonb) ->> key`.
-- Keep the reviewed DAY/NIGHT object path comparison explicitly grouped.
do $patch$
declare
  v_signature text;
  v_definition text;
  v_day_old constant text := $$|| p_day->>'hash'$$;
  v_night_old constant text := $$|| p_night->>'hash'$$;
begin
  foreach v_signature in array array[
    'api.complete_mockup_generation_attempt(bigint,uuid,integer,jsonb,jsonb,jsonb,bigint,text)',
    'private.complete_mockup_ai_review(bigint,uuid,jsonb,jsonb,jsonb,text)'
  ] loop
    v_definition := pg_catalog.pg_get_functiondef(v_signature::regprocedure);
    if (length(v_definition) - length(replace(v_definition,v_day_old,''))) / length(v_day_old) <> 1
      or (length(v_definition) - length(replace(v_definition,v_night_old,''))) / length(v_night_old) <> 1 then
      raise exception using errcode='55000',message='MOCKUP_REVIEW_PATH_BASELINE_MISMATCH';
    end if;
    v_definition := replace(v_definition,v_day_old,$$|| (p_day->>'hash')$$);
    v_definition := replace(v_definition,v_night_old,$$|| (p_night->>'hash')$$);
    execute v_definition;
  end loop;
end;
$patch$;
