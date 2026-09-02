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
