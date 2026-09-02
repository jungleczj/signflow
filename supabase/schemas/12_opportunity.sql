create table app.opportunities (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  business_name text not null,
  stage text not null default 'NEW',
  assignee_user_id uuid,
  next_action text,
  next_action_due_at timestamptz,
  merged_into_opportunity_id bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  constraint opportunities_business_name_not_blank check (btrim(business_name) <> ''),
  constraint opportunities_stage_check check (
    stage in ('NEW', 'REVIEW', 'CONFIRMED', 'REJECTED', 'MERGED', 'SUPPRESSED')
  ),
  constraint opportunities_version_positive check (version > 0),
  constraint opportunities_org_id_unique unique (organization_id, id),
  constraint opportunities_merged_target_check check (
    (stage = 'MERGED' and merged_into_opportunity_id is not null)
    or (stage <> 'MERGED' and merged_into_opportunity_id is null)
  ),
  constraint opportunities_no_self_merge check (merged_into_opportunity_id is distinct from id),
  constraint opportunities_assignee_membership_fk foreign key (
    organization_id,
    assignee_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict,
  constraint opportunities_merged_into_fk foreign key (
    organization_id,
    merged_into_opportunity_id
  ) references app.opportunities (organization_id, id) on delete restrict
);

create index opportunities_org_stage_updated_idx
on app.opportunities (organization_id, stage, updated_at desc, id desc);

create index opportunities_assignee_user_id_idx
on app.opportunities (assignee_user_id)
where assignee_user_id is not null;

create index opportunities_org_merged_into_idx
on app.opportunities (organization_id, merged_into_opportunity_id)
where merged_into_opportunity_id is not null;

create table app.opportunity_signals (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  opportunity_id bigint not null,
  signal_id bigint not null,
  linked_by_user_id uuid not null,
  linked_at timestamptz not null default now(),
  constraint opportunity_signals_unique unique (organization_id, opportunity_id, signal_id),
  constraint opportunity_signals_opportunity_fk foreign key (
    organization_id,
    opportunity_id
  ) references app.opportunities (organization_id, id) on delete restrict,
  constraint opportunity_signals_signal_fk foreign key (
    organization_id,
    signal_id
  ) references app.signals (organization_id, id) on delete restrict,
  constraint opportunity_signals_linked_by_membership_fk foreign key (
    organization_id,
    linked_by_user_id
  ) references app.organization_members (organization_id, user_id) on delete restrict
);

create function private.enforce_active_membership_reference()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  v_user_id := nullif(to_jsonb(new) ->> tg_argv[0], '')::uuid;
  if v_user_id is null then
    return new;
  end if;
  if not exists (
    select 1
    from app.organization_members as membership
    where membership.organization_id = new.organization_id
      and membership.user_id = v_user_id
      and membership.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_active_membership_reference()
from public, anon, authenticated;

create trigger opportunities_active_assignee
before insert or update of organization_id, assignee_user_id on app.opportunities
for each row execute function private.enforce_active_membership_reference('assignee_user_id');

create trigger opportunity_signals_active_linker
before insert or update of organization_id, linked_by_user_id on app.opportunity_signals
for each row execute function private.enforce_active_membership_reference('linked_by_user_id');

create index opportunity_signals_org_opportunity_idx
on app.opportunity_signals (organization_id, opportunity_id);

create index opportunity_signals_org_signal_idx
on app.opportunity_signals (organization_id, signal_id);

alter table app.opportunities enable row level security;
alter table app.opportunities force row level security;
alter table app.opportunity_signals enable row level security;
alter table app.opportunity_signals force row level security;

create policy opportunities_select
on app.opportunities
for select
to authenticated
using ((select private.has_active_membership(organization_id)));

create policy opportunity_signals_select
on app.opportunity_signals
for select
to authenticated
using ((select private.has_active_membership(organization_id)));
