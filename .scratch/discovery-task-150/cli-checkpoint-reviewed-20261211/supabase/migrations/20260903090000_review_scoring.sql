-- source: supabase/schemas/22_review_scoring.sql
create table private.opportunity_score_policies (
  version text primary key,
  policy jsonb not null,
  created_at timestamptz not null default now(),
  constraint opportunity_score_policy_version_not_blank check (btrim(version) <> ''),
  constraint opportunity_score_policy_object check (jsonb_typeof(policy) = 'object')
);

insert into private.opportunity_score_policies (version, policy)
values (
  'phase1-v1',
  '{
    "intent":{"SIGN_PERMIT":40,"TENANT_IMPROVEMENT":25,"FUTURE_OPENING":25,"NEW_BUSINESS_REGISTRATION":12},
    "timing":{"days_7_45":20,"days_46_90":12,"older_than_90_days":2},
    "fit":{"industry":12,"multi_location":8,"service_radius":5,"maximum":20},
    "reachability":{"website_and_phone":6,"public_business_email":4,"maximum":10},
    "corroboration":{"single_source":4,"multiple_sources":10},
    "penalties":{"applicant_is_sign_company":30,"final_or_installed":20,"permanently_closed":50,"duplicate":100},
    "buckets":{"hot":75,"review":55,"nurture":35}
  }'::jsonb
);

create table app.entity_match_candidates (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  left_signal_id bigint not null,
  right_signal_id bigint not null,
  confidence_bps integer not null,
  reasons jsonb not null,
  decision text not null default 'PENDING',
  decided_by_user_id uuid,
  decision_reason text,
  decided_at timestamptz,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  constraint entity_match_candidates_confidence_check check (confidence_bps between 0 and 10000),
  constraint entity_match_candidates_reasons_array check (jsonb_typeof(reasons) = 'array'),
  constraint entity_match_candidates_decision_check check (
    decision in ('PENDING', 'SAME_ENTITY', 'DIFFERENT_ENTITY')
  ),
  constraint entity_match_candidates_canonical_pair check (left_signal_id < right_signal_id),
  constraint entity_match_candidates_decision_fields_check check (
    (decision = 'PENDING' and decided_by_user_id is null and decision_reason is null and decided_at is null)
    or (
      decision <> 'PENDING'
      and decided_by_user_id is not null
      and btrim(coalesce(decision_reason, '')) <> ''
      and decided_at is not null
    )
  ),
  constraint entity_match_candidates_pair_unique unique (
    organization_id, left_signal_id, right_signal_id
  ),
  constraint entity_match_candidates_left_signal_fk foreign key (
    organization_id, left_signal_id
  ) references app.signals (organization_id, id) on delete restrict,
  constraint entity_match_candidates_right_signal_fk foreign key (
    organization_id, right_signal_id
  ) references app.signals (organization_id, id) on delete restrict,
  constraint entity_match_candidates_decider_fk foreign key (
    organization_id, decided_by_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

create table app.opportunity_score_versions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  opportunity_id bigint not null,
  policy_version text not null references private.opportunity_score_policies (version) on delete restrict,
  intent_score integer not null,
  timing_score integer not null,
  fit_score integer not null,
  reachability_score integer not null,
  corroboration_score integer not null,
  penalty_score integer not null,
  total_score integer not null,
  bucket text not null,
  input_signal_ids bigint[] not null,
  input_hash text not null,
  calculated_at timestamptz not null default now(),
  constraint opportunity_score_components_check check (
    intent_score between 0 and 40
    and timing_score between 0 and 20
    and fit_score between 0 and 20
    and reachability_score between 0 and 10
    and corroboration_score between 0 and 10
    and penalty_score >= 0
  ),
  constraint opportunity_score_total_check check (
    total_score = greatest(
      0,
      least(100, intent_score + timing_score + fit_score + reachability_score + corroboration_score - penalty_score)
    )
  ),
  constraint opportunity_score_bucket_check check (
    (total_score >= 75 and bucket = 'HOT')
    or (total_score between 55 and 74 and bucket = 'REVIEW')
    or (total_score between 35 and 54 and bucket = 'NURTURE')
    or (total_score between 0 and 34 and bucket = 'ARCHIVE')
  ),
  constraint opportunity_score_inputs_nonempty check (cardinality(input_signal_ids) > 0),
  constraint opportunity_score_input_hash_not_blank check (btrim(input_hash) <> ''),
  constraint opportunity_score_version_unique unique (
    organization_id, opportunity_id, policy_version, input_hash
  ),
  constraint opportunity_score_opportunity_fk foreign key (
    organization_id, opportunity_id
  ) references app.opportunities (organization_id, id) on delete restrict
);

create table app.entity_suppressions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  entity_kind text not null,
  entity_key text not null,
  actor_user_id uuid not null,
  reason text not null,
  idempotency_key text not null,
  command_hash text not null,
  trace_id text not null,
  resulting_version bigint,
  suppressed_at timestamptz not null default now(),
  constraint entity_suppressions_kind_check check (
    entity_kind in ('OPPORTUNITY', 'BUSINESS_ENTITY', 'CONTACT', 'DOMAIN', 'PHONE', 'EMAIL')
  ),
  constraint entity_suppressions_key_not_blank check (btrim(entity_key) <> ''),
  constraint entity_suppressions_reason_not_blank check (btrim(reason) <> ''),
  constraint entity_suppressions_idempotency_not_blank check (btrim(idempotency_key) <> ''),
  constraint entity_suppressions_hash_not_blank check (btrim(command_hash) <> ''),
  constraint entity_suppressions_trace_not_blank check (btrim(trace_id) <> ''),
  constraint entity_suppressions_entity_unique unique (organization_id, entity_kind, entity_key),
  constraint entity_suppressions_idempotency_unique unique (organization_id, idempotency_key),
  constraint entity_suppressions_actor_fk foreign key (
    organization_id, actor_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

create table app.opportunity_operation_events (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  opportunity_id bigint not null,
  actor_user_id uuid not null,
  operation text not null,
  expected_version bigint not null,
  resulting_version bigint not null,
  assignee_user_id uuid,
  next_action text,
  next_action_due_at timestamptz,
  idempotency_key text not null,
  command_hash text not null,
  trace_id text not null,
  occurred_at timestamptz not null default now(),
  constraint opportunity_operation_check check (operation in ('ASSIGN', 'SET_NEXT_ACTION')),
  constraint opportunity_operation_version_check check (
    expected_version > 0 and resulting_version = expected_version + 1
  ),
  constraint opportunity_operation_payload_check check (
    (operation = 'ASSIGN' and assignee_user_id is not null and next_action is null and next_action_due_at is null)
    or (
      operation = 'SET_NEXT_ACTION'
      and assignee_user_id is null
      and btrim(coalesce(next_action, '')) <> ''
      and next_action_due_at is not null
    )
  ),
  constraint opportunity_operation_idempotency_unique unique (organization_id, idempotency_key),
  constraint opportunity_operation_opportunity_fk foreign key (
    organization_id, opportunity_id
  ) references app.opportunities (organization_id, id) on delete restrict,
  constraint opportunity_operation_actor_fk foreign key (
    organization_id, actor_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict,
  constraint opportunity_operation_assignee_fk foreign key (
    organization_id, assignee_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

alter table app.opportunity_review_events add constraint opportunity_review_reason_required check (
  action not in ('REJECT', 'MERGE', 'SUPPRESS') or btrim(coalesce(reason, '')) <> ''
);

create function private.reject_score_version_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '55000', message = 'SCORE_VERSION_IMMUTABLE';
end;
$$;

create function private.reject_suppression_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '55000', message = 'SUPPRESSION_IMMUTABLE';
end;
$$;

create trigger opportunity_score_versions_immutable
before update or delete on app.opportunity_score_versions
for each row execute function private.reject_score_version_mutation();

create trigger entity_suppressions_immutable
before update or delete on app.entity_suppressions
for each row execute function private.reject_suppression_mutation();

create trigger entity_match_candidates_active_decider
before insert or update of organization_id, decided_by_user_id on app.entity_match_candidates
for each row execute function private.enforce_active_membership_reference('decided_by_user_id');

create trigger entity_suppressions_active_actor
before insert on app.entity_suppressions
for each row execute function private.enforce_active_membership_reference('actor_user_id');

create trigger opportunity_operation_events_active_actor
before insert on app.opportunity_operation_events
for each row execute function private.enforce_active_membership_reference('actor_user_id');

create function private.reject_opportunity_merge_cycle()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.merged_into_opportunity_id is null then return new; end if;
  if exists (
    with recursive chain as (
      select target.id, target.merged_into_opportunity_id
      from app.opportunities as target
      where target.organization_id = new.organization_id
        and target.id = new.merged_into_opportunity_id
      union
      select target.id, target.merged_into_opportunity_id
      from app.opportunities as target
      join chain on target.id = chain.merged_into_opportunity_id
      where target.organization_id = new.organization_id
    )
    select 1 from chain where id = new.id
  ) then
    raise exception using errcode = '23514', message = 'MERGE_CYCLE_REJECTED';
  end if;
  return new;
end;
$$;

create trigger opportunities_merge_cycle
before update of merged_into_opportunity_id on app.opportunities
for each row execute function private.reject_opportunity_merge_cycle();

create function private.apply_opportunity_operation(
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
    where organization_id=p_organization_id and user_id=p_actor_user_id and status='active'
  ) then raise exception using errcode='42501', message='ACTIVE_MEMBERSHIP_REQUIRED'; end if;

  select * into v_stored from app.opportunity_operation_events
  where organization_id=p_organization_id and idempotency_key=p_idempotency_key;
  if found then
    if v_stored.command_hash <> p_command_hash
       or v_stored.opportunity_id <> p_opportunity_id
       or v_stored.actor_user_id <> p_actor_user_id
       or v_stored.operation <> p_operation
       or v_stored.expected_version <> p_expected_version
       or v_stored.assignee_user_id is distinct from p_assignee_user_id
       or v_stored.next_action is distinct from p_next_action
       or v_stored.next_action_due_at is distinct from p_next_action_due_at then
      raise exception using errcode='23505', message='IDEMPOTENCY_CONFLICT';
    end if;
    return query select v_stored.resulting_version, true;
    return;
  end if;

  select version into v_current_version from app.opportunities
  where organization_id=p_organization_id and id=p_opportunity_id for update;
  if not found then raise exception using errcode='P0002', message='OPPORTUNITY_NOT_FOUND'; end if;
  if v_current_version <> p_expected_version then
    raise exception using errcode='40001', message='VERSION_CONFLICT';
  end if;
  if exists (
    select 1 from app.entity_suppressions
    where organization_id=p_organization_id
      and entity_kind='OPPORTUNITY' and entity_key=p_opportunity_id::text
  ) then raise exception using errcode='55000', message='SUPPRESSION_ACTIVE'; end if;

  if p_operation = 'ASSIGN' then
    if p_assignee_user_id is null or p_next_action is not null or p_next_action_due_at is not null
       or not exists (
         select 1 from app.organization_members
         where organization_id=p_organization_id and user_id=p_assignee_user_id and status='active'
       ) then raise exception using errcode='22023', message='ASSIGNMENT_INVALID'; end if;
    update app.opportunities set assignee_user_id=p_assignee_user_id,
      version=version+1, updated_at=now()
    where organization_id=p_organization_id and id=p_opportunity_id;
  elsif p_operation = 'SET_NEXT_ACTION' then
    if p_assignee_user_id is not null or btrim(coalesce(p_next_action,''))=''
       or p_next_action_due_at is null then
      raise exception using errcode='22023', message='NEXT_ACTION_INVALID';
    end if;
    update app.opportunities set next_action=p_next_action,
      next_action_due_at=p_next_action_due_at, version=version+1, updated_at=now()
    where organization_id=p_organization_id and id=p_opportunity_id;
  else raise exception using errcode='22023', message='OPERATION_INVALID';
  end if;

  insert into app.opportunity_operation_events (
    organization_id, opportunity_id, actor_user_id, operation,
    expected_version, resulting_version, assignee_user_id, next_action,
    next_action_due_at, idempotency_key, command_hash, trace_id
  ) values (
    p_organization_id, p_opportunity_id, p_actor_user_id, p_operation,
    p_expected_version, p_expected_version+1, p_assignee_user_id, p_next_action,
    p_next_action_due_at, p_idempotency_key, p_command_hash, p_trace_id
  );
  return query select p_expected_version+1, false;
end;
$$;

create function private.suppress_opportunity(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_actor_user_id uuid,
  p_expected_version bigint,
  p_reason text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_version bigint, replayed boolean)
language plpgsql set search_path = '' as $$
declare
  v_current_stage text;
  v_current_version bigint;
  v_stored app.entity_suppressions%rowtype;
begin
  if p_expected_version < 1 or btrim(coalesce(p_reason,''))=''
     or btrim(coalesce(p_idempotency_key,''))=''
     or btrim(coalesce(p_command_hash,''))=''
     or btrim(coalesce(p_trace_id,''))='' then
    raise exception using errcode='22023', message='SUPPRESSION_COMMAND_INVALID';
  end if;
  if not exists (
    select 1 from app.organization_members
    where organization_id=p_organization_id and user_id=p_actor_user_id and status='active'
  ) then raise exception using errcode='42501', message='ACTIVE_MEMBERSHIP_REQUIRED'; end if;

  select * into v_stored from app.entity_suppressions
  where organization_id=p_organization_id and idempotency_key=p_idempotency_key;
  if found then
    if v_stored.command_hash <> p_command_hash
       or v_stored.entity_kind <> 'OPPORTUNITY'
       or v_stored.entity_key <> p_opportunity_id::text
       or v_stored.actor_user_id <> p_actor_user_id
       or v_stored.reason <> p_reason then
      raise exception using errcode='23505', message='IDEMPOTENCY_CONFLICT';
    end if;
    return query select v_stored.resulting_version, true;
    return;
  end if;

  select stage, version into v_current_stage, v_current_version
  from app.opportunities
  where organization_id=p_organization_id and id=p_opportunity_id for update;
  if not found then raise exception using errcode='P0002', message='OPPORTUNITY_NOT_FOUND'; end if;
  if v_current_version <> p_expected_version then
    raise exception using errcode='40001', message='VERSION_CONFLICT';
  end if;
  if v_current_stage not in ('NEW','REVIEW','CONFIRMED') then
    raise exception using errcode='23514', message='ILLEGAL_TRANSITION';
  end if;

  insert into app.entity_suppressions (
    organization_id, entity_kind, entity_key, actor_user_id, reason,
    idempotency_key, command_hash, trace_id, resulting_version
  ) values (
    p_organization_id, 'OPPORTUNITY', p_opportunity_id::text,
    p_actor_user_id, p_reason, p_idempotency_key, p_command_hash,
    p_trace_id, p_expected_version+1
  );
  update app.opportunities set stage='SUPPRESSED', version=version+1, updated_at=now()
  where organization_id=p_organization_id and id=p_opportunity_id;
  insert into app.opportunity_review_events (
    organization_id, opportunity_id, actor_user_id, action, from_stage,
    to_stage, expected_version, resulting_version, reason,
    idempotency_key, command_hash, trace_id
  ) values (
    p_organization_id, p_opportunity_id, p_actor_user_id, 'SUPPRESS',
    v_current_stage, 'SUPPRESSED', p_expected_version, p_expected_version+1,
    p_reason, p_idempotency_key, p_command_hash, p_trace_id
  );
  return query select p_expected_version+1, false;
end;
$$;

alter table app.entity_match_candidates enable row level security;
alter table app.entity_match_candidates force row level security;
alter table app.opportunity_score_versions enable row level security;
alter table app.opportunity_score_versions force row level security;
alter table app.entity_suppressions enable row level security;
alter table app.entity_suppressions force row level security;
alter table app.opportunity_operation_events enable row level security;
alter table app.opportunity_operation_events force row level security;

create policy entity_match_candidates_select on app.entity_match_candidates
for select to authenticated using ((select private.has_active_membership(organization_id)));
create policy opportunity_score_versions_select on app.opportunity_score_versions
for select to authenticated using ((select private.has_active_membership(organization_id)));
create policy entity_suppressions_select on app.entity_suppressions
for select to authenticated using ((select private.has_active_membership(organization_id)));
create policy opportunity_operation_events_select on app.opportunity_operation_events
for select to authenticated using ((select private.has_active_membership(organization_id)));

revoke all on function private.reject_score_version_mutation() from public, anon, authenticated;
revoke all on function private.reject_suppression_mutation() from public, anon, authenticated;
revoke all on function private.reject_opportunity_merge_cycle() from public, anon, authenticated;
revoke all on function private.apply_opportunity_operation(
  bigint,bigint,uuid,text,bigint,uuid,text,timestamptz,text,text,text
) from public, anon, authenticated;
revoke all on function private.suppress_opportunity(
  bigint,bigint,uuid,bigint,text,text,text,text
) from public, anon, authenticated;
grant execute on function private.apply_opportunity_operation(
  bigint,bigint,uuid,text,bigint,uuid,text,timestamptz,text,text,text
) to service_role;
grant execute on function private.suppress_opportunity(
  bigint,bigint,uuid,bigint,text,text,text,text
) to service_role;

-- source: supabase/schemas/92_review_scoring_grants.sql
revoke all on table app.entity_match_candidates from anon, authenticated;
revoke all on table app.opportunity_score_versions from anon, authenticated;
revoke all on table app.entity_suppressions from anon, authenticated;
revoke all on table app.opportunity_operation_events from anon, authenticated;

grant select on table app.entity_match_candidates to authenticated;
grant select on table app.opportunity_score_versions to authenticated;
grant select on table app.entity_suppressions to authenticated;
grant select on table app.opportunity_operation_events to authenticated;
