-- source: supabase/schemas/180_mockup_progressive_preview.sql
-- One immutable pointer per attempt, separate from the reviewed pair and
-- the current published job. A failed NIGHT never makes DAY a saved result.
alter table signage.mockup_generation_attempts
  add column day_preview_hash text check (day_preview_hash ~ '^[0-9a-f]{64}$');

create function api.record_mockup_day_preview(
  p_job_id bigint, p_lease_token uuid, p_attempt_no integer, p_day_hash text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_job signage.mockup_generation_jobs%rowtype;
  v_hash text;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode='42501', message='MOCKUP_WORKER_DENIED';
  end if;
  if p_job_id is null or p_lease_token is null or p_attempt_no is null
    or p_attempt_no not between 1 and 3 or coalesce(p_day_hash,'') !~ '^[0-9a-f]{64}$' then
    raise exception using errcode='22023', message='MOCKUP_PREVIEW_INVALID';
  end if;
  select job.* into v_job from signage.mockup_generation_jobs as job
    where job.id = p_job_id and job.status = 'RUNNING' and job.lease_token = p_lease_token
      and exists (
        select 1 from app.organization_members as member
        join app.organizations as organization on organization.id = member.organization_id
        where member.organization_id = job.organization_id and member.user_id = job.actor_user_id
          and member.status = 'active' and organization.status = 'active'
      ) for update;
  if not found or not private.mockup_generation_source_is_current(
      v_job.organization_id,v_job.project_id,v_job.sign_id,v_job.photo_version_id,v_job.cleanup_version_id)
    or not private.mockup_artwork_is_active_for_photo(
      v_job.organization_id,v_job.project_id,v_job.sign_id,v_job.photo_version_id,v_job.artwork_version_id)
    or not exists (select 1 from storage.objects as object
      where object.bucket_id = 'project-assets'
        and object.name = v_job.organization_id::text || '/project-assets/' || p_day_hash)
  then raise exception using errcode='40001', message='MOCKUP_PREVIEW_STALE'; end if;

  select attempt.day_preview_hash into v_hash from signage.mockup_generation_attempts as attempt
    where attempt.organization_id = v_job.organization_id and attempt.project_id = v_job.project_id
      and attempt.sign_id = v_job.sign_id and attempt.photo_version_id = v_job.photo_version_id
      and attempt.job_id = p_job_id and attempt.attempt_no = p_attempt_no
      and attempt.lease_token = p_lease_token and attempt.state = 'CALL_STARTED'
    for update;
  if not found then raise exception using errcode='40001', message='MOCKUP_ATTEMPT_JOB_STALE'; end if;
  if v_hash = p_day_hash then return true; end if;
  if v_hash is not null then
    raise exception using errcode='23505', message='MOCKUP_ATTEMPT_IDEMPOTENCY_CONFLICT';
  end if;
  update signage.mockup_generation_attempts set day_preview_hash = p_day_hash
    where organization_id = v_job.organization_id and job_id = p_job_id
      and attempt_no = p_attempt_no and lease_token = p_lease_token
      and state = 'CALL_STARTED' and day_preview_hash is null;
  return found;
end;
$$;
revoke all on function api.record_mockup_day_preview(bigint,uuid,integer,text)
  from public, anon, authenticated;
grant execute on function api.record_mockup_day_preview(bigint,uuid,integer,text)
  to service_role;

-- Narrow, single-occurrence replacements preserve the installed composition,
-- ownership, prior-verdict, model budget, and publication checks.
do $progressive_preview$
declare
  v_patch record;
  v_function regprocedure;
  v_definition text;
begin
  for v_patch in select * from (values
    -- Only the idle time since the last confirmed ready_at counts. Preserve
    -- the separate upload and in-flight submission safeguards.
    ('private.start_mockup_generation(uuid,bigint,bigint,bigint,bigint,bigint,jsonb,text,text,text,text,text,text)',
$old$ready_at is not null and ready_at < now() - interval '30 minutes'$old$,
$new$ready_at is not null and ready_at <= now() - interval '5 minutes'$new$),
    ('private.read_mockup_generation(bigint,bigint,bigint,bigint)',
$old$v_job.ready_at is not null and v_job.ready_at < now() - interval '30 minutes'$old$,
$new$v_job.ready_at is not null and v_job.ready_at <= now() - interval '5 minutes'$new$),
    ('private.claim_mockup_generation(bigint)',
$old$v_job.ready_at is not null and v_job.ready_at < now() - interval '30 minutes'$old$,
$new$v_job.ready_at is not null and v_job.ready_at <= now() - interval '5 minutes'$new$),
    ('api.list_ready_mockup_generation(integer)',
$old$stale.ready_at is not null and stale.ready_at < now() - interval '30 minutes'$old$,
$new$stale.ready_at is not null and stale.ready_at <= now() - interval '5 minutes'$new$),
    ('api.list_ready_mockup_generation(integer)',
$old$job.ready_at >= now() - interval '30 minutes'$old$,
$new$job.ready_at > now() - interval '5 minutes'$new$),
    ('private.read_mockup_generation_preview(bigint,bigint)',
$old$  if not found then return null; end if;
  v_day_hash := v_attempt.day_result->>'hash';
  v_night_hash := v_attempt.night_result->>'hash';$old$,
$new$  if found then
    v_day_hash := v_attempt.day_result->>'hash';
    v_night_hash := v_attempt.night_result->>'hash';
  else
    select attempt.day_preview_hash into v_day_hash
    from signage.mockup_generation_attempts as attempt
    where attempt.organization_id = v_org and attempt.project_id = p_project_id
      and attempt.sign_id = v_job.sign_id and attempt.photo_version_id = v_job.photo_version_id
      and attempt.job_id = p_job_id and attempt.day_preview_hash is not null
      and attempt.state in ('CALL_STARTED','QA_FAILED')
    order by attempt.attempt_no asc limit 1;
    if not found then return null; end if;
    v_night_hash := null;
  end if;$new$),
    ('private.read_mockup_generation(bigint,bigint,bigint,bigint)',
$old$'errorCode', v_job.error_code$old$,
$new$'canResume', v_job.status = 'QUEUED' and v_job.actor_user_id = auth.uid()
      and v_job.ready_at <= now() - interval '5 seconds' and v_job.lease_token is null
      and v_job.ready_at > now() - interval '5 minutes'
      and not exists (select 1 from signage.mockup_generation_attempts as prior
        where prior.organization_id = v_org and prior.job_id = v_job.id and prior.state = 'CALL_STARTED'),
    'errorCode', v_job.error_code$new$),
    ('private.claim_mockup_generation(bigint)',
$old$  if v_job.ready_at is null then return null; end if;$old$,
$new$  if v_job.ready_at is null then return null; end if;
  if not exists (
    select 1 from app.organization_members as member
    join app.organizations as organization on organization.id = member.organization_id
    where member.organization_id = v_job.organization_id and member.user_id = v_job.actor_user_id
      and member.status = 'active' and organization.status = 'active'
  ) then
    update signage.mockup_generation_jobs set status='FAILED',
      error_code='MOCKUP_WORKER_DENIED', completed_at=now()
      where id=p_job_id and organization_id=v_job.organization_id and status='QUEUED';
    return null;
  end if;$new$),
    ('api.prepare_mockup_generation_attempt(bigint,uuid,text)',
$old$  elsif v_fallback_count = 0 then
    v_phase := 'FALLBACK';
    v_attempt_no := 4;
    for v_fallback in select value from jsonb_array_elements(
      coalesce(v_job.profile_snapshot->'fallbackProfiles','[]'::jsonb)) loop
      select * into v_selected from private.ai_model_registry
        where route_key=v_fallback->>'routeKey'
          and route_key like 'image.mockup.generate.fallback.%'
          and model_id=v_fallback->>'modelId'
          and provider='GOOGLE' and purpose='SIGN_MOCKUP'
          and status='APPROVED' and evaluated_at is not null
          and evaluated_at<=now() and unit_cost_micros is not null
          and request_limits->>'endpoint'=
            'https://generativelanguage.googleapis.com/v1beta/models/' || model_id || ':generateContent';
      exit when found;
    end loop;
    if v_selected.route_key is not null then v_profile := v_fallback; end if;
  end if;$old$,
$new$  else
    v_result := private.publish_best_mockup_generation_attempt(
      p_job_id,p_lease_token,p_trace_id);
    return v_result || jsonb_build_object('state','TERMINAL');
  end if;$new$),
    ('api.complete_mockup_generation_attempt(bigint,uuid,integer,jsonb,jsonb,jsonb,bigint,text)',
$old$  if v_attempt.phase='FALLBACK' or v_primary_count>=3 and v_verdict='PASS' then
    v_result:=private.publish_best_mockup_generation_attempt(
      p_job_id,p_lease_token,p_trace_id);
    return v_result || jsonb_build_object('replayed',false);
  end if;
  if v_primary_count>=3 then
    perform 1 from signage.mockup_generation_attempts as candidate
      where candidate.organization_id=v_job.organization_id
        and candidate.job_id=p_job_id and candidate.state='REVIEWED'
        and candidate.review->>'verdict'='PASS';
    if found then
      v_result:=private.publish_best_mockup_generation_attempt(
        p_job_id,p_lease_token,p_trace_id);
      return v_result || jsonb_build_object('replayed',false);
    end if;
  end if;$old$,
$new$  if v_attempt.phase='FALLBACK' or v_primary_count>=3 then
    v_result:=private.publish_best_mockup_generation_attempt(
      p_job_id,p_lease_token,p_trace_id);
    return v_result || jsonb_build_object('replayed',false);
  end if;$new$),
    ('api.complete_mockup_generation_attempt(bigint,uuid,integer,jsonb,jsonb,jsonb,bigint,text)',
$old$case when v_primary_count>=3 then 'TRY_EVALUATED_FALLBACK'
      else 'RETRY_PRIMARY' end$old$,
$new$'RETRY_PRIMARY'$new$),
    ('api.fail_mockup_generation_attempt(bigint,uuid,integer,text,bigint,text)',
$old$  if v_attempt.phase='FALLBACK' or v_primary_count>=3 and exists (
    select 1 from signage.mockup_generation_attempts as candidate
    where candidate.organization_id=v_job.organization_id
      and candidate.job_id=p_job_id and candidate.state='REVIEWED'
      and candidate.review->>'verdict'='PASS') then
    v_result:=private.publish_best_mockup_generation_attempt(
      p_job_id,p_lease_token,p_trace_id);
    return v_result || jsonb_build_object('replayed',false);
  end if;$old$,
$new$  if v_attempt.phase='FALLBACK' or v_primary_count>=3 then
    v_result:=private.publish_best_mockup_generation_attempt(
      p_job_id,p_lease_token,p_trace_id);
    return v_result || jsonb_build_object('replayed',false);
  end if;$new$),
    ('api.fail_mockup_generation_attempt(bigint,uuid,integer,text,bigint,text)',
$old$case when v_primary_count>=3 then 'TRY_EVALUATED_FALLBACK'
      else 'RETRY_PRIMARY' end$old$,
$new$'RETRY_PRIMARY'$new$),
    ('api.fail_mockup_generation_attempt(bigint,uuid,integer,text,bigint,text)',
$old$'MOCKUP_NIGHT_LIGHT_NOT_LOCALIZED',$old$,
$new$'MOCKUP_NIGHT_LIGHT_NOT_LOCALIZED','MOCKUP_NIGHT_BACKER_INVENTED',$new$)
  ) as edits(signature, old_text, new_text) loop
    v_function := pg_catalog.to_regprocedure(v_patch.signature);
    if v_function is null then
      raise exception 'MOCKUP_PREVIEW_MISSING_FUNCTION %', v_patch.signature;
    end if;
    v_definition := pg_catalog.pg_get_functiondef(v_function);
    if (length(v_definition) - length(replace(v_definition, v_patch.old_text, '')))
       / length(v_patch.old_text) <> 1 then
      raise exception 'MOCKUP_PREVIEW_ANCHOR_MISMATCH %', v_patch.signature;
    end if;
    execute replace(v_definition, v_patch.old_text, v_patch.new_text);
  end loop;
end;
$progressive_preview$;
