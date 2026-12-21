create table app.opportunity_review_events (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  opportunity_id bigint not null,
  actor_user_id uuid not null,
  action text not null,
  from_stage text not null,
  to_stage text not null,
  expected_version bigint not null,
  resulting_version bigint not null,
  merge_target_opportunity_id bigint,
  reason text,
  idempotency_key text not null,
  command_hash text not null,
  trace_id text not null,
  occurred_at timestamptz not null default now(),
  constraint opportunity_review_events_action_check check (
    action in ('START_REVIEW', 'CONFIRM', 'REJECT', 'MERGE', 'SUPPRESS')
  ),
  constraint opportunity_review_events_from_stage_check check (
    from_stage in ('NEW', 'REVIEW', 'CONFIRMED', 'REJECTED', 'MERGED', 'SUPPRESSED')
  ),
  constraint opportunity_review_events_to_stage_check check (
    to_stage in ('NEW', 'REVIEW', 'CONFIRMED', 'REJECTED', 'MERGED', 'SUPPRESSED')
  ),
  constraint opportunity_review_events_version_check check (
    expected_version > 0 and resulting_version = expected_version + 1
  ),
  constraint opportunity_review_events_idempotency_not_blank check (
    btrim(idempotency_key) <> ''
  ),
  constraint opportunity_review_events_command_hash_not_blank check (
    btrim(command_hash) <> ''
  ),
  constraint opportunity_review_events_trace_not_blank check (btrim(trace_id) <> ''),
  constraint opportunity_review_events_merge_target_check check (
    (action = 'MERGE' and merge_target_opportunity_id is not null)
    or (action <> 'MERGE' and merge_target_opportunity_id is null)
  ),
  constraint opportunity_review_events_idempotency_unique unique (
    organization_id,
    idempotency_key
  ),
  constraint opportunity_review_events_opportunity_fk foreign key (
    organization_id,
    opportunity_id
  ) references app.opportunities (organization_id, id) on delete restrict,
  constraint opportunity_review_events_actor_membership_fk foreign key (
    organization_id,
    actor_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict,
  constraint opportunity_review_events_merge_target_fk foreign key (
    organization_id,
    merge_target_opportunity_id
  ) references app.opportunities (organization_id, id) on delete restrict
);

create index opportunity_review_events_opportunity_time_idx
on app.opportunity_review_events (organization_id, opportunity_id, occurred_at desc, id desc);

create index opportunity_review_events_actor_user_id_idx
on app.opportunity_review_events (actor_user_id);

create index opportunity_review_events_org_merge_target_idx
on app.opportunity_review_events (organization_id, merge_target_opportunity_id)
where merge_target_opportunity_id is not null;

alter table app.opportunity_review_events enable row level security;
alter table app.opportunity_review_events force row level security;

create policy opportunity_review_events_select
on app.opportunity_review_events
for select
to authenticated
using ((select private.has_active_membership(organization_id)));

create trigger opportunity_review_events_active_actor
before insert or update of organization_id, actor_user_id on app.opportunity_review_events
for each row execute function private.enforce_active_membership_reference('actor_user_id');

create function private.apply_opportunity_review(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_actor_user_id uuid,
  p_action text,
  p_expected_version bigint,
  p_merge_target_opportunity_id bigint,
  p_reason text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (
  resulting_stage text,
  resulting_version bigint,
  replayed boolean
)
language plpgsql
set search_path = ''
as $$
declare
  v_current_stage text;
  v_current_version bigint;
  v_next_stage text;
  v_stored_hash text;
  v_stored_stage text;
  v_stored_version bigint;
  v_stored_opportunity_id bigint;
  v_stored_actor_user_id uuid;
  v_stored_action text;
  v_stored_expected_version bigint;
  v_stored_merge_target_opportunity_id bigint;
begin
  if p_expected_version < 1 then
    raise exception using errcode = '22023', message = 'EXPECTED_VERSION_INVALID';
  end if;
  if btrim(coalesce(p_idempotency_key, '')) = ''
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = '' then
    raise exception using errcode = '22023', message = 'REVIEW_COMMAND_INVALID';
  end if;
  if not exists (
    select 1
    from app.organization_members as membership
    where membership.organization_id = p_organization_id
      and membership.user_id = p_actor_user_id
      and membership.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;

  select opportunity.stage, opportunity.version
  into v_current_stage, v_current_version
  from app.opportunities as opportunity
  where opportunity.organization_id = p_organization_id
    and opportunity.id = p_opportunity_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'OPPORTUNITY_NOT_FOUND';
  end if;

  select
    event.command_hash,
    event.to_stage,
    event.resulting_version,
    event.opportunity_id,
    event.actor_user_id,
    event.action,
    event.expected_version,
    event.merge_target_opportunity_id
  into
    v_stored_hash,
    v_stored_stage,
    v_stored_version,
    v_stored_opportunity_id,
    v_stored_actor_user_id,
    v_stored_action,
    v_stored_expected_version,
    v_stored_merge_target_opportunity_id
  from app.opportunity_review_events as event
  where event.organization_id = p_organization_id
    and event.idempotency_key = p_idempotency_key;

  if found then
    if v_stored_hash <> p_command_hash
       or v_stored_opportunity_id <> p_opportunity_id
       or v_stored_actor_user_id <> p_actor_user_id
       or v_stored_action <> p_action
       or v_stored_expected_version <> p_expected_version
       or v_stored_merge_target_opportunity_id is distinct from p_merge_target_opportunity_id then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return query select v_stored_stage, v_stored_version, true;
    return;
  end if;

  if v_current_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'VERSION_CONFLICT';
  end if;

  v_next_stage := case p_action
    when 'START_REVIEW' then 'REVIEW'
    when 'CONFIRM' then 'CONFIRMED'
    when 'REJECT' then 'REJECTED'
    when 'MERGE' then 'MERGED'
    when 'SUPPRESS' then 'SUPPRESSED'
    else null
  end;

  if v_next_stage is null then
    raise exception using errcode = '22023', message = 'REVIEW_ACTION_INVALID';
  end if;

  if not (
    (v_current_stage = 'NEW' and v_next_stage in ('REVIEW', 'REJECTED', 'SUPPRESSED'))
    or (v_current_stage = 'REVIEW' and v_next_stage in ('CONFIRMED', 'REJECTED', 'MERGED', 'SUPPRESSED'))
    or (v_current_stage = 'CONFIRMED' and v_next_stage = 'SUPPRESSED')
  ) then
    raise exception using errcode = '23514', message = 'ILLEGAL_TRANSITION';
  end if;

  if p_action = 'MERGE' then
    if p_merge_target_opportunity_id is null
       or p_merge_target_opportunity_id = p_opportunity_id
       or not exists (
         select 1
         from app.opportunities as target
         where target.organization_id = p_organization_id
           and target.id = p_merge_target_opportunity_id
       ) then
      raise exception using errcode = '23503', message = 'MERGE_TARGET_INVALID';
    end if;
  elsif p_merge_target_opportunity_id is not null then
    raise exception using errcode = '22023', message = 'MERGE_TARGET_NOT_ALLOWED';
  end if;

  update app.opportunities as opportunity
  set stage = v_next_stage,
      merged_into_opportunity_id = p_merge_target_opportunity_id,
      version = opportunity.version + 1,
      updated_at = now()
  where opportunity.organization_id = p_organization_id
    and opportunity.id = p_opportunity_id
    and opportunity.version = p_expected_version;

  if not found then
    raise exception using errcode = '40001', message = 'VERSION_CONFLICT';
  end if;

  insert into app.opportunity_review_events (
    organization_id, opportunity_id, actor_user_id, action, from_stage,
    to_stage, expected_version, resulting_version,
    merge_target_opportunity_id, reason, idempotency_key, command_hash, trace_id
  ) values (
    p_organization_id, p_opportunity_id, p_actor_user_id, p_action,
    v_current_stage, v_next_stage, p_expected_version, p_expected_version + 1,
    p_merge_target_opportunity_id, p_reason, p_idempotency_key,
    p_command_hash, p_trace_id
  );

  return query select v_next_stage, p_expected_version + 1, false;
end;
$$;

revoke all on function private.apply_opportunity_review(
  bigint, bigint, uuid, text, bigint, bigint, text, text, text, text
) from public, anon, authenticated;

grant execute on function private.apply_opportunity_review(
  bigint, bigint, uuid, text, bigint, bigint, text, text, text, text
) to service_role;
