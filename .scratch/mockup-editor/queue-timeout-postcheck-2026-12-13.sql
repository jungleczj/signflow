-- Run only after asserting the approved project ref. No customer identifiers,
-- claims or images are needed. Exercise only predicates from the installed SQL.
begin read only;
set local statement_timeout = '5s';
do $verify$
declare
  body text;
  expr text;
  routine regprocedure;
  observations boolean[];
begin
  foreach routine in array array[
    'private.start_mockup_generation(uuid,bigint,bigint,bigint,bigint,bigint,jsonb,text,text,text,text,text,text)'::regprocedure,
    'private.read_mockup_generation(bigint,bigint,bigint,bigint)'::regprocedure,
    'private.claim_mockup_generation(bigint)'::regprocedure,
    'api.list_ready_mockup_generation(integer)'::regprocedure
  ] loop
    select prosrc into strict body from pg_proc where oid = routine;
    expr := substring(body from $pattern$ready_at <= now\(\) - interval '5 minutes'$pattern$);
    if expr is null or position('30 minutes' in body)>0 then
      raise exception 'wrong ready expiry in %', routine;
    end if;
    execute 'select array_agg((' || expr || ') order by age_ms)
      from (select age_ms, now()-age_ms*interval ''1 millisecond'' as ready_at
        from unnest(array[299000,299999,300000,300001]) age_ms) t' into observations;
    if observations is distinct from array[false,false,true,true] then
      raise exception 'wrong five minute boundary in %', routine;
    end if;
  end loop;
  expr := substring(body from $pattern$ready_at > now\(\) - interval '5 minutes'$pattern$);
  if expr is null then raise exception 'wrong recovery window'; end if;
  execute 'select array_agg((' || expr || ') order by age_ms)
    from (select age_ms, now()-age_ms*interval ''1 millisecond'' as ready_at
      from unnest(array[299000,299999,300000,300001]) age_ms) t' into observations;
  if observations is distinct from array[true,true,false,false] then
    raise exception 'expired queue is dispatchable';
  end if;
  foreach routine in array array[
    'api.complete_mockup_generation_attempt(bigint,uuid,integer,jsonb,jsonb,jsonb,bigint,text)'::regprocedure,
    'api.fail_mockup_generation_attempt(bigint,uuid,integer,text,bigint,text)'::regprocedure
  ] loop
    select prosrc into strict body from pg_proc where oid=routine;
    expr := substring(body from $pattern$v_attempt\.phase='FALLBACK' or v_primary_count>=3$pattern$);
    if expr is null or position('TRY_EVALUATED_FALLBACK' in body)>0 or
       position(expr || ' then' || chr(10) || '    v_result:=private.publish_best_mockup_generation_attempt(' in body)=0 then
      raise exception 'unexpected selection branch in %', routine;
    end if;
    execute 'select array_agg((' || expr || ') order by v_primary_count)
      from (select ''PRIMARY'' as phase, generate_series(1,3) as v_primary_count) v_attempt' into observations;
    if observations is distinct from array[false,false,true] then
      raise exception 'wrong final round in %', routine;
    end if;
  end loop;
  begin
    perform api.record_mockup_day_preview(null,null,null,null);
    raise exception 'unexpected preview write without service role';
  exception when insufficient_privilege then
    if sqlerrm <> 'MOCKUP_WORKER_DENIED' then raise; end if;
  end;
  begin
    perform api.read_mockup_generation_preview(null,null);
    raise exception 'unexpected preview read without user';
  exception when insufficient_privilege then
    if sqlerrm <> 'AUTHENTICATION_REQUIRED' then raise; end if;
  end;
end;
$verify$;
select json_build_object('ready_expiry_paths',4,'dispatch_window',true,
 'terminal_paths',2,'denied_without_identity',2,'read_only',current_setting('transaction_read_only'));
commit;
