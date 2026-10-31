-- source: supabase/schemas/81_mockup_image_generation.sql
-- Task 22. Image mockup generation is a separate, versioned workflow from
-- Cleanup. The model route remains PENDING_EVALUATION until the fixed model
-- evaluation and Product Owner approval; page load never calls this route.
insert into private.ai_model_registry (
  route_key, provider, model_id, purpose, status, request_limits,
  prompt_template, output_schema
)
select 'image.mockup.generate', 'GOOGLE', source.model_id,
  'SIGN_MOCKUP', 'PENDING_EVALUATION',
  jsonb_build_object(
    'endpoint', 'https://generativelanguage.googleapis.com/v1beta/models/' || source.model_id || ':generateContent',
    'timeout_ms', 180000,
    'max_input_bytes', 37748736,
    'max_output_bytes', 16777216
  ),
  'mockup-sign-v1: server-side parameterized prompt from frozen SignSpec',
  '{}'::jsonb
from private.ai_model_registry as source
where source.route_key = 'image.cleanup.generate'
on conflict (route_key) do nothing;

create table signage.mockup_generation_jobs (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations(id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  photo_version_id bigint not null,
  cleanup_version_id bigint not null,
  artwork_version_id bigint not null,
  actor_user_id uuid not null,
  idempotency_key text not null,
  command_hash text not null,
  prompt_version text not null,
  manifest jsonb not null,
  day_prompt text not null,
  night_prompt text,
  status text not null default 'QUEUED',
  lease_token uuid,
  profile_snapshot jsonb,
  day_result jsonb,
  night_result jsonb,
  error_code text,
  trace_id text not null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  constraint mockup_gen_scope_unique unique (organization_id, project_id, sign_id, id),
  constraint mockup_gen_photo_job_unique unique (organization_id, project_id, sign_id, photo_version_id, id),
  constraint mockup_gen_photo_fk foreign key (organization_id, project_id, sign_id, photo_version_id)
    references signage.photo_versions(organization_id, project_id, sign_id, id) on delete restrict,
  constraint mockup_gen_cleanup_fk foreign key (organization_id, project_id, sign_id, cleanup_version_id)
    references signage.cleanup_versions(organization_id, project_id, sign_id, id) on delete restrict,
  constraint mockup_gen_artwork_fk foreign key (organization_id, artwork_version_id)
    references signage.artwork_versions(organization_id, id) on delete restrict,
  constraint mockup_gen_actor_fk foreign key (organization_id, actor_user_id)
    references app.organization_members(organization_id, user_id) on delete restrict,
  constraint mockup_gen_idempotency_unique unique (organization_id, idempotency_key),
  constraint mockup_gen_hash_check check (command_hash ~ '^[0-9a-f]{64}$'),
  constraint mockup_gen_status_check check (status in ('QUEUED','RUNNING','SUCCEEDED','FAILED','MANUAL_REVIEW')),
  constraint mockup_gen_manifest_check check (jsonb_typeof(manifest) = 'object'),
  constraint mockup_gen_prompt_check check (char_length(day_prompt) between 1 and 12000 and
    (night_prompt is null or char_length(night_prompt) between 1 and 12000)),
  constraint mockup_gen_key_check check (char_length(idempotency_key) between 1 and 200)
);

-- A different idempotency key must never start a second paid request for the
-- same photo while the first request is still active.
create unique index mockup_gen_one_active_photo_idx
  on signage.mockup_generation_jobs (organization_id,project_id,sign_id,photo_version_id)
  where status in ('QUEUED','RUNNING');

create table signage.mockup_generation_current (
  organization_id bigint not null,
  project_id bigint not null,
  sign_id bigint not null,
  photo_version_id bigint not null,
  job_id bigint not null,
  updated_at timestamptz not null default now(),
  primary key (organization_id, project_id, sign_id, photo_version_id),
  constraint mockup_gen_current_job_fk foreign key (organization_id, project_id, sign_id, photo_version_id, job_id)
    references signage.mockup_generation_jobs(organization_id, project_id, sign_id, photo_version_id, id) on delete restrict,
  constraint mockup_gen_current_photo_fk foreign key (organization_id, project_id, sign_id, photo_version_id)
    references signage.photo_versions(organization_id, project_id, sign_id, id) on delete restrict
);

alter table signage.mockup_generation_jobs enable row level security;
alter table signage.mockup_generation_jobs force row level security;
alter table signage.mockup_generation_current enable row level security;
alter table signage.mockup_generation_current force row level security;
create policy mockup_generation_jobs_select on signage.mockup_generation_jobs
  for select to authenticated using ((select private.has_active_membership(organization_id)));
create policy mockup_generation_current_select on signage.mockup_generation_current
  for select to authenticated using ((select private.has_active_membership(organization_id)));
revoke all on signage.mockup_generation_jobs from public, anon, authenticated;
revoke all on signage.mockup_generation_current from public, anon, authenticated;

create function private.start_mockup_generation(
  p_actor_user_id uuid, p_project_id bigint, p_sign_id bigint, p_photo_version_id bigint,
  p_cleanup_version_id bigint, p_artwork_version_id bigint,
  p_manifest jsonb, p_day_prompt text, p_night_prompt text,
  p_prompt_version text, p_idempotency_key text, p_command_hash text,
  p_trace_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_org bigint; v_actor uuid := p_actor_user_id;
  v_job signage.mockup_generation_jobs%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role'
  then raise exception using errcode = '42501', message = 'MOCKUP_START_DENIED'; end if;
  if v_actor is null then raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED'; end if;
  if p_project_id is null or p_sign_id is null or p_photo_version_id is null
    or p_cleanup_version_id is null or p_artwork_version_id is null
    or p_manifest is null or jsonb_typeof(p_manifest) <> 'object'
    or p_command_hash !~ '^[0-9a-f]{64}$'
    or char_length(coalesce(p_idempotency_key,'')) not between 1 and 200
    or char_length(coalesce(p_day_prompt,'')) not between 1 and 12000
    or (p_night_prompt is not null and char_length(p_night_prompt) not between 1 and 12000)
    or p_prompt_version <> 'mockup-sign-v1' or btrim(coalesce(p_trace_id,'')) = ''
  then raise exception using errcode = '22023', message = 'MOCKUP_COMMAND_INVALID'; end if;
  select project.organization_id into v_org from app.projects as project
    join app.organization_members as member on member.organization_id = project.organization_id
      and member.user_id = v_actor and member.status = 'active'
    join app.organizations as organization on organization.id = member.organization_id
      and organization.status = 'active'
    where project.id = p_project_id
      and member.role in ('owner','admin','sales','estimator','designer','surveyor')
    for share of member, organization;
  if not found then raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'mockup-photo:' || v_org || ':' || p_project_id || ':' || p_sign_id || ':' || p_photo_version_id, 0));
  -- A queued callback that never claimed the job could not have submitted a
  -- paid model request. Release it to a terminal state before idempotency and
  -- the one-active-photo index are checked.
  update signage.mockup_generation_jobs set status = 'FAILED',
    error_code = 'MOCKUP_QUEUE_EXPIRED', completed_at = now()
    where organization_id = v_org and project_id = p_project_id
      and sign_id = p_sign_id and photo_version_id = p_photo_version_id
      and status = 'QUEUED' and created_at < now() - interval '2 minutes';
  update signage.mockup_generation_jobs set status = 'MANUAL_REVIEW',
    error_code = 'MOCKUP_PAID_SUBMISSION_AMBIGUOUS', completed_at = now()
    where organization_id = v_org and project_id = p_project_id
      and sign_id = p_sign_id and photo_version_id = p_photo_version_id
      and status = 'RUNNING' and started_at < now() - interval '6 minutes';
  select * into v_job from signage.mockup_generation_jobs
    where organization_id = v_org and idempotency_key = p_idempotency_key;
  if found then
    if v_job.command_hash <> p_command_hash or v_job.actor_user_id <> v_actor
    then raise exception using errcode = '23505', message = 'MOCKUP_IDEMPOTENCY_CONFLICT'; end if;
    return jsonb_build_object('id', v_job.id::text, 'organizationId',v_org::text,
      'status', v_job.status, 'replayed', true);
  end if;
  -- An expired claimed request may have been charged or completed externally.
  -- A new key must not create another paid request until that result is
  -- reconciled by an operator.
  perform 1 from signage.mockup_generation_jobs where organization_id = v_org
    and project_id = p_project_id and sign_id = p_sign_id
    and photo_version_id = p_photo_version_id and status = 'MANUAL_REVIEW'
    and error_code = 'MOCKUP_PAID_SUBMISSION_AMBIGUOUS';
  if found then raise exception using errcode = '55000',
    message = 'MOCKUP_PREVIOUS_RESULT_UNCONFIRMED'; end if;
  perform 1 from signage.mockup_generation_jobs where organization_id = v_org
    and project_id = p_project_id and sign_id = p_sign_id
    and photo_version_id = p_photo_version_id and status in ('QUEUED','RUNNING');
  if found then raise exception using errcode = '23505', message = 'MOCKUP_JOB_ALREADY_RUNNING'; end if;
  perform 1 from signage.signs where organization_id = v_org and project_id = p_project_id
    and id = p_sign_id and deleted_at is null;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_SIGN_NOT_FOUND'; end if;
  perform 1 from signage.photo_versions where organization_id = v_org and project_id = p_project_id
    and sign_id = p_sign_id and id = p_photo_version_id;
  if not found or not private.cleanup_photo_is_current(v_org,p_project_id,p_sign_id,p_photo_version_id)
  then raise exception using errcode = '23514', message = 'MOCKUP_PHOTO_NOT_CURRENT'; end if;
  perform 1 from signage.cleanup_sessions where organization_id = v_org and project_id = p_project_id
    and sign_id = p_sign_id and baseline_photo_version_id = p_photo_version_id
    and active_cleanup_version_id = p_cleanup_version_id;
  if not found then raise exception using errcode = '23514', message = 'MOCKUP_CLEANUP_NOT_ACTIVE'; end if;
  perform 1 from signage.cleanup_versions where organization_id = v_org and project_id = p_project_id
    and sign_id = p_sign_id and photo_version_id = p_photo_version_id
    and id = p_cleanup_version_id and status = 'SUCCEEDED'
    and clean_plate_hash is not null;
  if not found then raise exception using errcode = '23514', message = 'MOCKUP_CLEAN_PLATE_REQUIRED'; end if;
  perform 1 from signage.artwork_versions where organization_id = v_org and project_id = p_project_id
    and id = p_artwork_version_id;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_ARTWORK_NOT_FOUND'; end if;
  perform 1 from private.ai_model_registry where route_key = 'image.mockup.generate'
    and provider = 'GOOGLE' and purpose = 'SIGN_MOCKUP'
    and status = 'APPROVED' and evaluated_at is not null;
  if not found then raise exception using errcode = '55000', message = 'MOCKUP_MODEL_NOT_APPROVED'; end if;
  insert into signage.mockup_generation_jobs (
    organization_id,project_id,sign_id,photo_version_id,cleanup_version_id,
    artwork_version_id,actor_user_id,idempotency_key,command_hash,prompt_version,
    manifest,day_prompt,night_prompt,trace_id
  ) values (
    v_org,p_project_id,p_sign_id,p_photo_version_id,p_cleanup_version_id,
    p_artwork_version_id,v_actor,p_idempotency_key,p_command_hash,p_prompt_version,
    p_manifest,p_day_prompt,p_night_prompt,p_trace_id
  ) returning * into v_job;
  return jsonb_build_object('id', v_job.id::text, 'organizationId',v_org::text,
    'status', v_job.status, 'replayed', false);
end;
$$;
revoke all on function private.start_mockup_generation(uuid,bigint,bigint,bigint,bigint,bigint,jsonb,text,text,text,text,text,text)
  from public, anon, authenticated;
grant execute on function private.start_mockup_generation(uuid,bigint,bigint,bigint,bigint,bigint,jsonb,text,text,text,text,text,text)
  to service_role;
create function api.start_mockup_generation(
  p_actor_user_id uuid, p_project_id bigint, p_sign_id bigint, p_photo_version_id bigint,
  p_cleanup_version_id bigint, p_artwork_version_id bigint,
  p_manifest jsonb, p_day_prompt text, p_night_prompt text,
  p_prompt_version text, p_idempotency_key text, p_command_hash text,
  p_trace_id text
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.start_mockup_generation(p_actor_user_id,p_project_id,p_sign_id,p_photo_version_id,
    p_cleanup_version_id,p_artwork_version_id,p_manifest,p_day_prompt,p_night_prompt,
    p_prompt_version,p_idempotency_key,p_command_hash,p_trace_id)
$$;
revoke all on function api.start_mockup_generation(uuid,bigint,bigint,bigint,bigint,bigint,jsonb,text,text,text,text,text,text)
  from public, anon, authenticated;
grant execute on function api.start_mockup_generation(uuid,bigint,bigint,bigint,bigint,bigint,jsonb,text,text,text,text,text,text)
  to service_role;

create function private.read_mockup_generation(
  p_project_id bigint, p_job_id bigint, p_sign_id bigint, p_photo_version_id bigint
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_org bigint; v_job signage.mockup_generation_jobs%rowtype;
begin
  if auth.uid() is null then raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED'; end if;
  select organization_id into v_org from app.projects where id = p_project_id
    and private.has_active_membership(organization_id);
  if not found then raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED'; end if;
  if p_job_id is not null then
    select * into v_job from signage.mockup_generation_jobs where organization_id = v_org
      and project_id = p_project_id and id = p_job_id for update;
    if v_job.status = 'QUEUED' and v_job.created_at < now() - interval '2 minutes' then
      update signage.mockup_generation_jobs set status = 'FAILED',
        error_code = 'MOCKUP_QUEUE_EXPIRED', completed_at = now()
        where id = v_job.id returning * into v_job;
    end if;
    if v_job.status = 'RUNNING' and v_job.started_at < now() - interval '6 minutes' then
      update signage.mockup_generation_jobs set status = 'MANUAL_REVIEW',
        error_code = 'MOCKUP_PAID_SUBMISSION_AMBIGUOUS', completed_at = now()
        where id = v_job.id returning * into v_job;
    end if;
  elsif p_sign_id is not null and p_photo_version_id is not null then
    select job.* into v_job from signage.mockup_generation_current as current
      join signage.mockup_generation_jobs as job on job.organization_id = current.organization_id
        and job.id = current.job_id
      join signage.cleanup_sessions as session on session.organization_id = job.organization_id
        and session.project_id = job.project_id and session.sign_id = job.sign_id
        and session.baseline_photo_version_id = job.photo_version_id
        and session.active_cleanup_version_id = job.cleanup_version_id
      where current.organization_id = v_org and current.project_id = p_project_id
        and current.sign_id = p_sign_id and current.photo_version_id = p_photo_version_id;
  end if;
  if v_job.id is null then return null; end if;
  return jsonb_build_object('id',v_job.id::text,'organizationId',v_org::text,
    'cleanupVersionId',v_job.cleanup_version_id::text,
    'status',v_job.status,
    'dayHash',v_job.day_result->>'hash','nightHash',v_job.night_result->>'hash',
    'errorCode',v_job.error_code);
end;
$$;
revoke all on function private.read_mockup_generation(bigint,bigint,bigint,bigint)
  from public, anon, service_role;
grant execute on function private.read_mockup_generation(bigint,bigint,bigint,bigint)
  to authenticated;
create function api.read_mockup_generation(
  p_project_id bigint, p_job_id bigint, p_sign_id bigint, p_photo_version_id bigint
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.read_mockup_generation(p_project_id,p_job_id,p_sign_id,p_photo_version_id)
$$;
revoke all on function api.read_mockup_generation(bigint,bigint,bigint,bigint)
  from public, anon, service_role;
grant execute on function api.read_mockup_generation(bigint,bigint,bigint,bigint)
  to authenticated;

create function private.claim_mockup_generation(p_job_id bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_job signage.mockup_generation_jobs%rowtype;
  v_cleanup signage.cleanup_versions%rowtype;
  v_artwork signage.artwork_versions%rowtype;
  v_registry private.ai_model_registry%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role'
  then raise exception using errcode = '42501', message = 'MOCKUP_WORKER_DENIED'; end if;
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id for update;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_JOB_NOT_FOUND'; end if;
  if v_job.status = 'RUNNING' and v_job.started_at < now() - interval '6 minutes' then
    update signage.mockup_generation_jobs set status = 'MANUAL_REVIEW',
      error_code = 'MOCKUP_PAID_SUBMISSION_AMBIGUOUS', completed_at = now()
      where id = p_job_id;
    return null;
  end if;
  if v_job.status = 'QUEUED' and v_job.created_at < now() - interval '2 minutes' then
    update signage.mockup_generation_jobs set status = 'FAILED',
      error_code = 'MOCKUP_QUEUE_EXPIRED', completed_at = now()
      where id = p_job_id;
    return null;
  end if;
  if v_job.status <> 'QUEUED' then return null; end if;
  select * into v_cleanup from signage.cleanup_versions where organization_id = v_job.organization_id
    and id = v_job.cleanup_version_id and status = 'SUCCEEDED';
  select * into v_artwork from signage.artwork_versions where organization_id = v_job.organization_id
    and id = v_job.artwork_version_id;
  if v_cleanup.id is null or v_artwork.id is null
  then raise exception using errcode = '23514', message = 'MOCKUP_SOURCE_STALE'; end if;
  if not private.cleanup_photo_is_current(v_job.organization_id,v_job.project_id,
    v_job.sign_id,v_job.photo_version_id) or not exists (
      select 1 from signage.cleanup_sessions as session
      where session.organization_id = v_job.organization_id
        and session.project_id = v_job.project_id and session.sign_id = v_job.sign_id
        and session.baseline_photo_version_id = v_job.photo_version_id
        and session.active_cleanup_version_id = v_job.cleanup_version_id
    ) then
    update signage.mockup_generation_jobs set status = 'FAILED',
      error_code = 'MOCKUP_SOURCE_STALE', completed_at = now()
      where id = p_job_id;
    return null;
  end if;
  select * into v_registry from private.ai_model_registry where route_key = 'image.mockup.generate'
    and provider = 'GOOGLE' and purpose = 'SIGN_MOCKUP'
    and status = 'APPROVED' and evaluated_at is not null;
  if not found then raise exception using errcode = '55000', message = 'MOCKUP_MODEL_NOT_APPROVED'; end if;
  update signage.mockup_generation_jobs set status = 'RUNNING',
    lease_token = gen_random_uuid(), started_at = now(),
    profile_snapshot = jsonb_build_object('routeKey',v_registry.route_key,
      'provider',v_registry.provider,'modelId',v_registry.model_id,
      'status',v_registry.status,'evaluatedAt',v_registry.evaluated_at,
      'endpoint',v_registry.request_limits->>'endpoint',
      'timeoutMs',(v_registry.request_limits->>'timeout_ms')::integer,
      'maxInputBytes',(v_registry.request_limits->>'max_input_bytes')::integer,
      'maxOutputBytes',(v_registry.request_limits->>'max_output_bytes')::integer,
      'unitCostMicros',v_registry.unit_cost_micros)
    where id = p_job_id returning * into v_job;
  return jsonb_build_object('jobId',v_job.id::text,'leaseToken',v_job.lease_token::text,
    'organizationId',v_job.organization_id::text,'projectId',v_job.project_id::text,
    'signId',v_job.sign_id::text,'photoVersionId',v_job.photo_version_id::text,
    'cleanupVersionId',v_job.cleanup_version_id::text,
    'artworkVersionId',v_job.artwork_version_id::text,
    'cleanPlate',jsonb_build_object('path',v_cleanup.clean_plate_storage_object_name,
      'hash',v_cleanup.clean_plate_hash,'mimeType','image/png'),
    'artwork',jsonb_build_object('path',v_artwork.storage_object_name,
      'hash',v_artwork.content_hash,'mimeType',v_artwork.mime_type),
    'spec',v_job.manifest->'spec','placement',v_job.manifest->'placement',
    'dayPrompt',v_job.day_prompt,'nightPrompt',v_job.night_prompt,
    'profile',v_job.profile_snapshot);
end;
$$;
revoke all on function private.claim_mockup_generation(bigint) from public, anon, authenticated;
grant execute on function private.claim_mockup_generation(bigint) to service_role;
create function api.claim_mockup_generation(p_job_id bigint)
returns jsonb language sql security invoker set search_path = '' as $$
  select private.claim_mockup_generation(p_job_id)
$$;
revoke all on function api.claim_mockup_generation(bigint) from public, anon, authenticated;
grant execute on function api.claim_mockup_generation(bigint) to service_role;

create function private.complete_mockup_generation(
  p_job_id bigint, p_lease_token uuid, p_status text,
  p_day jsonb, p_night jsonb, p_error_code text, p_trace_id text
) returns void language plpgsql security definer set search_path = '' as $$
declare v_job signage.mockup_generation_jobs%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role'
  then raise exception using errcode = '42501', message = 'MOCKUP_WORKER_DENIED'; end if;
  select * into v_job from signage.mockup_generation_jobs where id = p_job_id for update;
  if not found then raise exception using errcode = '23503', message = 'MOCKUP_JOB_NOT_FOUND'; end if;
  if p_status is null or p_status not in ('SUCCEEDED','FAILED','MANUAL_REVIEW')
    or (p_status = 'SUCCEEDED' and
      (p_day is null or jsonb_typeof(p_day) <> 'object'
        or coalesce(p_day->>'hash','') !~ '^[0-9a-f]{64}$'
        or coalesce(p_day->>'path','') <> (v_job.organization_id::text || '/project-assets/' || (p_day->>'hash'))
        or coalesce(p_day->>'mimeType','') <> 'image/png'
        or coalesce(p_day->>'widthPixels','') !~ '^[1-9][0-9]*$'
        or coalesce(p_day->>'heightPixels','') !~ '^[1-9][0-9]*$'
        or (p_night is not null and
          (jsonb_typeof(p_night) <> 'object'
            or coalesce(p_night->>'hash','') !~ '^[0-9a-f]{64}$'
            or coalesce(p_night->>'path','') <> (v_job.organization_id::text || '/project-assets/' || (p_night->>'hash'))
            or coalesce(p_night->>'mimeType','') <> 'image/png'
            or coalesce(p_night->>'widthPixels','') !~ '^[1-9][0-9]*$'
            or coalesce(p_night->>'heightPixels','') !~ '^[1-9][0-9]*$'))))
  then raise exception using errcode = '22023', message = 'MOCKUP_RESULT_INVALID'; end if;
  if v_job.status = p_status and v_job.lease_token = p_lease_token
    and v_job.day_result is not distinct from p_day
    and v_job.night_result is not distinct from p_night then return; end if;
  if v_job.status <> 'RUNNING' or v_job.lease_token <> p_lease_token
  then raise exception using errcode = '40001', message = 'MOCKUP_JOB_STALE'; end if;
  if p_status = 'SUCCEEDED' and ((v_job.night_prompt is null) <> (p_night is null))
  then raise exception using errcode = '22023', message = 'MOCKUP_NIGHT_RESULT_INVALID'; end if;
  if p_status = 'SUCCEEDED' and not exists (
    select 1 from signage.cleanup_sessions as session
    where session.organization_id = v_job.organization_id
      and session.project_id = v_job.project_id and session.sign_id = v_job.sign_id
      and session.baseline_photo_version_id = v_job.photo_version_id
      and session.active_cleanup_version_id = v_job.cleanup_version_id
  ) then
    raise exception using errcode = '23514', message = 'MOCKUP_SOURCE_STALE';
  end if;
  update signage.mockup_generation_jobs set status = p_status, day_result = p_day,
    night_result = p_night, error_code = p_error_code,
    completed_at = now(), trace_id = p_trace_id where id = p_job_id;
  if p_status = 'SUCCEEDED' then
    insert into signage.mockup_generation_current (
      organization_id,project_id,sign_id,photo_version_id,job_id
    ) values (
      v_job.organization_id,v_job.project_id,v_job.sign_id,v_job.photo_version_id,v_job.id
    ) on conflict (organization_id,project_id,sign_id,photo_version_id)
      do update set job_id = excluded.job_id, updated_at = now()
      where signage.mockup_generation_current.job_id < excluded.job_id;
  end if;
end;
$$;
revoke all on function private.complete_mockup_generation(bigint,uuid,text,jsonb,jsonb,text,text)
  from public, anon, authenticated;
grant execute on function private.complete_mockup_generation(bigint,uuid,text,jsonb,jsonb,text,text)
  to service_role;
create function api.complete_mockup_generation(
  p_job_id bigint, p_lease_token uuid, p_status text,
  p_day jsonb, p_night jsonb, p_error_code text, p_trace_id text
) returns void language sql security invoker set search_path = '' as $$
  select private.complete_mockup_generation(p_job_id,p_lease_token,p_status,
    p_day,p_night,p_error_code,p_trace_id)
$$;
revoke all on function api.complete_mockup_generation(bigint,uuid,text,jsonb,jsonb,text,text)
  from public, anon, authenticated;
grant execute on function api.complete_mockup_generation(bigint,uuid,text,jsonb,jsonb,text,text)
  to service_role;
