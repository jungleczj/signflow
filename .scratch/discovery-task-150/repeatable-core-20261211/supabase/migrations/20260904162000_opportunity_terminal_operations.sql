-- source: supabase/schemas/24_opportunity_terminal_operations.sql
create or replace function private.apply_opportunity_operation(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_actor_user_id uuid,
  p_operation text,
  p_expected_version bigint,
  p_assignee_user_id uuid,
  p_next_action text,
  p_next_action_due_at timestamptz,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_version bigint, replayed boolean)
language plpgsql set search_path = '' as $$
declare
  v_current_stage text;
  v_current_version bigint;
  v_stored app.opportunity_operation_events%rowtype;
begin
  if p_expected_version < 1
     or btrim(coalesce(p_idempotency_key, '')) = ''
     or btrim(coalesce(p_command_hash, '')) = ''
     or btrim(coalesce(p_trace_id, '')) = '' then
    raise exception using errcode = '22023', message = 'OPERATION_COMMAND_INVALID';
  end if;
  if not exists (
    select 1 from app.organization_members
    where organization_id = p_organization_id
      and user_id = p_actor_user_id
      and status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;

  select * into v_stored
  from app.opportunity_operation_events
  where organization_id = p_organization_id
    and idempotency_key = p_idempotency_key;
  if found then
    if v_stored.command_hash <> p_command_hash
       or v_stored.opportunity_id <> p_opportunity_id
       or v_stored.actor_user_id <> p_actor_user_id
       or v_stored.operation <> p_operation
       or v_stored.expected_version <> p_expected_version
       or v_stored.assignee_user_id is distinct from p_assignee_user_id
       or v_stored.next_action is distinct from p_next_action
       or v_stored.next_action_due_at is distinct from p_next_action_due_at then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return query select v_stored.resulting_version, true;
    return;
  end if;

  select stage, version into v_current_stage, v_current_version
  from app.opportunities
  where organization_id = p_organization_id
    and id = p_opportunity_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'OPPORTUNITY_NOT_FOUND';
  end if;
  if v_current_version <> p_expected_version then
    raise exception using errcode = '40001', message = 'VERSION_CONFLICT';
  end if;
  if v_current_stage not in ('NEW', 'REVIEW', 'CONFIRMED') then
    raise exception using errcode = '23514', message = 'OPPORTUNITY_TERMINAL';
  end if;
  if exists (
    select 1 from app.entity_suppressions
    where organization_id = p_organization_id
      and entity_kind = 'OPPORTUNITY'
      and entity_key = p_opportunity_id::text
  ) then
    raise exception using errcode = '55000', message = 'SUPPRESSION_ACTIVE';
  end if;

  if p_operation = 'ASSIGN' then
    if p_assignee_user_id is null
       or p_next_action is not null
       or p_next_action_due_at is not null
       or not exists (
         select 1 from app.organization_members
         where organization_id = p_organization_id
           and user_id = p_assignee_user_id
           and status = 'active'
       ) then
      raise exception using errcode = '22023', message = 'ASSIGNMENT_INVALID';
    end if;
    update app.opportunities
    set assignee_user_id = p_assignee_user_id,
        version = version + 1,
        updated_at = now()
    where organization_id = p_organization_id
      and id = p_opportunity_id;
  elsif p_operation = 'SET_NEXT_ACTION' then
    if p_assignee_user_id is not null
       or btrim(coalesce(p_next_action, '')) = ''
       or p_next_action_due_at is null then
      raise exception using errcode = '22023', message = 'NEXT_ACTION_INVALID';
    end if;
    update app.opportunities
    set next_action = p_next_action,
        next_action_due_at = p_next_action_due_at,
        version = version + 1,
        updated_at = now()
    where organization_id = p_organization_id
      and id = p_opportunity_id;
  else
    raise exception using errcode = '22023', message = 'OPERATION_INVALID';
  end if;

  insert into app.opportunity_operation_events (
    organization_id,
    opportunity_id,
    actor_user_id,
    operation,
    expected_version,
    resulting_version,
    assignee_user_id,
    next_action,
    next_action_due_at,
    idempotency_key,
    command_hash,
    trace_id
  ) values (
    p_organization_id,
    p_opportunity_id,
    p_actor_user_id,
    p_operation,
    p_expected_version,
    p_expected_version + 1,
    p_assignee_user_id,
    p_next_action,
    p_next_action_due_at,
    p_idempotency_key,
    p_command_hash,
    p_trace_id
  );
  return query select p_expected_version + 1, false;
end;
$$;
