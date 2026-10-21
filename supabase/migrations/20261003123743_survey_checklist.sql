-- source: supabase/schemas/53_survey_checklist_domain.sql
-- OUR DESIGN: existing createProject only accepts SIGNAGE; no response backfill or Project.version mutation.
alter table app.projects add column vertical_key text not null default 'SIGNAGE' check (btrim(vertical_key) <> '');

create table app.survey_templates (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations(id) on delete restrict,
  template_key text not null check (btrim(template_key) <> ''),
  constraint survey_templates_org_id_unique unique (organization_id, id),
  constraint survey_templates_org_key_unique unique (organization_id, template_key)
);

create table app.survey_template_versions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations(id) on delete restrict,
  template_id bigint not null,
  version bigint not null check (version > 0),
  created_at timestamptz not null default now(),
  constraint survey_versions_identity_unique unique (organization_id, template_id, id),
  constraint survey_versions_org_id_unique unique (organization_id, id),
  constraint survey_versions_number_unique unique (organization_id, template_id, version),
  foreign key (organization_id, template_id) references app.survey_templates (organization_id, id) on delete restrict
);

create table app.survey_template_items (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations(id) on delete restrict,
  template_version_id bigint not null,
  item_key text not null check (btrim(item_key) <> ''),
  label text not null check (btrim(label) <> ''),
  answer_type text not null check (answer_type = 'CHECK'),
  position integer not null check (position > 0),
  constraint survey_items_version_identity_unique unique (organization_id, template_version_id, id),
  constraint survey_items_key_unique unique (organization_id, template_version_id, item_key),
  constraint survey_items_position_unique unique (organization_id, template_version_id, position),
  foreign key (organization_id, template_version_id) references app.survey_template_versions (organization_id, id) on delete restrict
);

create table app.surveys (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations(id) on delete restrict,
  project_id bigint not null,
  template_id bigint not null,
  template_version_id bigint not null,
  created_at timestamptz not null default now(),
  constraint surveys_project_template_unique unique (organization_id, project_id, template_id),
  constraint surveys_version_identity_unique unique (organization_id, id, template_version_id),
  foreign key (organization_id, project_id) references app.projects (organization_id, id) on delete restrict,
  foreign key (organization_id, template_id, template_version_id) references app.survey_template_versions (organization_id, template_id, id) on delete restrict
);

create table app.survey_responses (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations(id) on delete restrict,
  survey_id bigint not null,
  template_version_id bigint not null,
  item_id bigint not null,
  checked boolean not null,
  response_version bigint not null check (response_version > 0),
  actor_user_id uuid not null default auth.uid(),
  saved_at timestamptz not null default now(),
  constraint survey_responses_item_unique unique (organization_id, survey_id, item_id),
  foreign key (organization_id, survey_id, template_version_id) references app.surveys (organization_id, id, template_version_id) on delete restrict,
  foreign key (organization_id, template_version_id, item_id) references app.survey_template_items (organization_id, template_version_id, id) on delete restrict,
  foreign key (organization_id, actor_user_id) references app.organization_members (organization_id, user_id) on delete restrict
);

alter table app.survey_templates enable row level security;
alter table app.survey_templates force row level security;
revoke all on app.survey_templates from public, anon, authenticated, service_role;
grant select on app.survey_templates to authenticated;
create policy survey_templates_select on app.survey_templates for select to authenticated
using ((select private.has_active_membership(organization_id)));

alter table app.survey_template_versions enable row level security;
alter table app.survey_template_versions force row level security;
revoke all on app.survey_template_versions from public, anon, authenticated, service_role;
grant select on app.survey_template_versions to authenticated;
create policy survey_template_versions_select on app.survey_template_versions for select to authenticated
using ((select private.has_active_membership(organization_id)));

alter table app.survey_template_items enable row level security;
alter table app.survey_template_items force row level security;
revoke all on app.survey_template_items from public, anon, authenticated, service_role;
grant select on app.survey_template_items to authenticated;
create policy survey_template_items_select on app.survey_template_items for select to authenticated
using ((select private.has_active_membership(organization_id)));

alter table app.surveys enable row level security;
alter table app.surveys force row level security;
revoke all on app.surveys from public, anon, authenticated, service_role;
grant select on app.surveys to authenticated;
create policy surveys_select on app.surveys for select to authenticated
using ((select private.has_active_membership(organization_id)));

alter table app.survey_responses enable row level security;
alter table app.survey_responses force row level security;
revoke all on app.survey_responses from public, anon, authenticated, service_role;
grant select on app.survey_responses to authenticated;
create policy survey_responses_select on app.survey_responses for select to authenticated
using ((select private.has_active_membership(organization_id)));
-- Deploy-time product configuration; never supplied by a browser.
create table private.survey_checklist_registry (
  vertical_key text primary key,
  template_key text not null unique,
  version bigint not null check (version > 0),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) > 0)
);
revoke all on private.survey_checklist_registry from public, anon, authenticated, service_role;

create function private.reject_survey_template_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = '55000', message = 'SURVEY_TEMPLATE_IMMUTABLE';
end;
$$;
revoke all on function private.reject_survey_template_mutation() from public, anon, authenticated, service_role;
create trigger survey_template_identity_immutable before update or delete on app.survey_templates
for each row execute function private.reject_survey_template_mutation();
create trigger survey_template_version_immutable before update or delete on app.survey_template_versions
for each row execute function private.reject_survey_template_mutation();
create trigger survey_template_item_immutable before update or delete on app.survey_template_items
for each row execute function private.reject_survey_template_mutation();
create trigger survey_instance_binding_immutable before update or delete on app.surveys
for each row execute function private.reject_survey_template_mutation();

-- source: supabase/schemas/54_survey_checklist_commands.sql
create function private.authenticated_read_project_survey_checklist(p_project_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_org bigint;
  v_role text;
  v_vertical text;
  v_config private.survey_checklist_registry%rowtype;
  v_survey app.surveys%rowtype;
  v_key text;
  v_version bigint;
  v_items jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  select project.organization_id, active.role, project.vertical_key into v_org, v_role, v_vertical
  from app.projects as project join api.active_memberships as active
    on active.organization_id = project.organization_id and active.user_id = auth.uid()
  where project.id = p_project_id and active.status = 'active';
  if not found then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;
  select config.* into v_config from private.survey_checklist_registry as config
  where config.vertical_key = v_vertical;
  if not found then
    raise exception using errcode = '22023', message = 'SURVEY_CHECKLIST_CONFIGURATION_REQUIRED';
  end if;
  -- One project may contain several survey templates; resolve this registered identity.
  select survey.* into v_survey from app.surveys as survey
  join app.survey_templates as template
    on template.organization_id = survey.organization_id and template.id = survey.template_id
  where survey.organization_id = v_org and survey.project_id = p_project_id
    and template.template_key = v_config.template_key;
  if found then
    select template.template_key, version.version into v_key, v_version
    from app.survey_templates as template join app.survey_template_versions as version
      on version.organization_id = template.organization_id and version.template_id = template.id
    where template.organization_id = v_org and template.id = v_survey.template_id
      and version.id = v_survey.template_version_id;
    select jsonb_agg(jsonb_build_object(
      'key', item.item_key, 'label', item.label, 'answerType', item.answer_type,
      'checked', coalesce(response.checked, false), 'answered', response.id is not null,
      'version', coalesce(response.response_version, 0), 'savedAt', response.saved_at
    ) order by item.position) into v_items
    from app.survey_template_items as item left join app.survey_responses as response
      on response.organization_id = item.organization_id and response.item_id = item.id
      and response.template_version_id = item.template_version_id and response.survey_id = v_survey.id
    where item.organization_id = v_org and item.template_version_id = v_survey.template_version_id;
  else
    v_key := v_config.template_key;
    v_version := v_config.version;
    select jsonb_agg(definition.value || jsonb_build_object(
      'checked', false, 'answered', false, 'version', 0, 'savedAt', null
    ) order by definition.ordinality) into v_items
    from jsonb_array_elements(v_config.items) with ordinality as definition(value, ordinality);
  end if;
  if v_items is null or jsonb_array_length(v_items) = 0 then
    raise exception using errcode = '22023', message = 'SURVEY_CHECKLIST_CONFIGURATION_REQUIRED';
  end if;
  return jsonb_build_object(
    'projectId', p_project_id::text, 'organizationId', v_org::text,
    'templateKey', v_key, 'templateVersion', v_version, 'items', v_items,
    'canEdit', v_role in ('owner', 'admin', 'sales', 'estimator', 'designer', 'surveyor')
  );
end;
$$;

create function private.authenticated_save_project_survey_check(
  p_project_id bigint, p_item_key text, p_checked boolean,
  p_expected_version bigint, p_idempotency_key text, p_trace_id text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_org bigint;
  v_role text;
  v_vertical text;
  v_config private.survey_checklist_registry%rowtype;
  v_stored private.idempotency_keys%rowtype;
  v_template bigint;
  v_version_id bigint;
  v_survey app.surveys%rowtype;
  v_item app.survey_template_items%rowtype;
  v_response app.survey_responses%rowtype;
  v_before jsonb;
  v_result jsonb;
  v_hash text;
begin
  if v_actor is null then
    raise exception using errcode = '42501', message = 'AUTHENTICATION_REQUIRED';
  end if;
  -- Resolve membership for this target project, never the user's first organization.
  select project.organization_id, active.role, project.vertical_key into v_org, v_role, v_vertical
  from app.projects as project join api.active_memberships as active
    on active.organization_id = project.organization_id and active.user_id = v_actor
  where project.id = p_project_id and active.status = 'active';
  if not found then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;
  -- Prevent concurrent membership revocation from overtaking this transaction.
  perform 1 from app.organization_members as member
  join app.organizations as organization on organization.id = member.organization_id
  where member.organization_id = v_org and member.user_id = v_actor
    and member.status = 'active' and organization.status = 'active'
    and member.role in ('owner', 'admin', 'sales', 'estimator', 'designer', 'surveyor')
  for share of member, organization;
  if not found or v_role not in ('owner', 'admin', 'sales', 'estimator', 'designer', 'surveyor') then
    raise exception using errcode = '42501', message = 'SURVEY_CHECKLIST_WRITE_FORBIDDEN';
  end if;
  if p_project_id is null or p_project_id < 1 or p_checked is null
    or p_expected_version is null or p_expected_version < 0
    or btrim(coalesce(p_item_key, '')) = '' or char_length(p_item_key) > 100
    or btrim(coalesce(p_idempotency_key, '')) = '' or char_length(p_idempotency_key) > 200
    or btrim(coalesce(p_trace_id, '')) = '' or char_length(p_trace_id) > 200 then
    raise exception using errcode = '22023', message = 'SURVEY_CHECKLIST_COMMAND_INVALID';
  end if;
  -- Canonical payload calculated inside the trusted runtime, not caller supplied.
  v_hash := jsonb_build_object('projectId', p_project_id::text, 'itemKey', p_item_key,
    'checked', p_checked, 'expectedVersion', p_expected_version)::text;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    v_org::text || ':SAVE_PROJECT_SURVEY_CHECK:' || p_idempotency_key, 0));
  select stored.* into v_stored from private.idempotency_keys as stored
  where stored.organization_id = v_org and stored.command_scope = 'SAVE_PROJECT_SURVEY_CHECK'
    and stored.idempotency_key = p_idempotency_key for update;
  if found then
    if v_stored.command_hash <> v_hash or v_stored.actor_user_id <> v_actor
      or v_stored.result_project_id <> p_project_id then
      raise exception using errcode = '23505', message = 'IDEMPOTENCY_CONFLICT';
    end if;
    return v_stored.result_payload || jsonb_build_object('replayed', true);
  end if;
  -- Serializes initialization without changing the project's independent version.
  select project.vertical_key into v_vertical from app.projects as project
  where project.organization_id = v_org and project.id = p_project_id for update;
  if not found then
    raise exception using errcode = '42501', message = 'PROJECT_ACCESS_DENIED';
  end if;
  select config.* into v_config from private.survey_checklist_registry as config
  where config.vertical_key = v_vertical;
  if not found or jsonb_array_length(v_config.items) = 0 then
    raise exception using errcode = '22023', message = 'SURVEY_CHECKLIST_CONFIGURATION_REQUIRED';
  end if;
  -- Preserve an existing instance's bound version, but never pick another template.
  select survey.* into v_survey from app.surveys as survey
  join app.survey_templates as template
    on template.organization_id = survey.organization_id and template.id = survey.template_id
  where survey.organization_id = v_org and survey.project_id = p_project_id
    and template.template_key = v_config.template_key for update of survey;
  if not found then
    if not exists (select 1 from jsonb_array_elements(v_config.items) as definition
      where definition ->> 'key' = p_item_key and definition ->> 'answerType' = 'CHECK') then
      raise exception using errcode = '22023', message = 'SURVEY_CHECKLIST_ITEM_INVALID';
    end if;
    -- Different projects in one organization can initialize the same template concurrently.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
      v_org::text || ':SURVEY_TEMPLATE:' || v_config.template_key, 0));
    insert into app.survey_templates (organization_id, template_key)
    values (v_org, v_config.template_key)
    on conflict on constraint survey_templates_org_key_unique do nothing;
    select template.id into v_template from app.survey_templates as template
    where template.organization_id = v_org and template.template_key = v_config.template_key;
    insert into app.survey_template_versions (organization_id, template_id, version)
    values (v_org, v_template, v_config.version)
    on conflict on constraint survey_versions_number_unique do nothing;
    select version.id into v_version_id from app.survey_template_versions as version
    where version.organization_id = v_org and version.template_id = v_template
      and version.version = v_config.version;
    insert into app.survey_template_items (
      organization_id, template_version_id, item_key, label, answer_type, position
    ) select v_org, v_version_id, definition.value ->> 'key', definition.value ->> 'label',
      definition.value ->> 'answerType', definition.ordinality::integer
    from jsonb_array_elements(v_config.items) with ordinality as definition(value, ordinality)
    on conflict on constraint survey_items_key_unique do nothing;
    insert into app.surveys (organization_id, project_id, template_id, template_version_id)
    values (v_org, p_project_id, v_template, v_version_id)
    on conflict on constraint surveys_project_template_unique do nothing;
    select survey.* into v_survey from app.surveys as survey
    where survey.organization_id = v_org and survey.project_id = p_project_id
      and survey.template_id = v_template for update;
  end if;
  select item.* into v_item from app.survey_template_items as item
  where item.organization_id = v_org and item.template_version_id = v_survey.template_version_id
    and item.item_key = p_item_key and item.answer_type = 'CHECK';
  if not found then
    raise exception using errcode = '22023', message = 'SURVEY_CHECKLIST_ITEM_INVALID';
  end if;
  select response.* into v_response from app.survey_responses as response
  where response.organization_id = v_org and response.survey_id = v_survey.id
    and response.item_id = v_item.id for update;
  if coalesce(v_response.response_version, 0) <> p_expected_version then
    raise exception using errcode = '40001', message = 'VERSION_CONFLICT';
  end if;
  v_before := jsonb_build_object('checked', coalesce(v_response.checked, false),
    'answered', v_response.id is not null, 'version', coalesce(v_response.response_version, 0));
  if v_response.id is null then
    insert into app.survey_responses (
      organization_id, survey_id, template_version_id, item_id, checked, response_version, actor_user_id, saved_at
    ) values (v_org, v_survey.id, v_survey.template_version_id, v_item.id, p_checked, 1, v_actor, now())
    returning * into v_response;
  else
    update app.survey_responses as response set checked = p_checked,
      response_version = response.response_version + 1, actor_user_id = v_actor, saved_at = now()
    where response.organization_id = v_org and response.id = v_response.id
    returning response.* into v_response;
  end if;
  v_result := jsonb_build_object('projectId', p_project_id::text, 'replayed', false,
    'item', jsonb_build_object('key', v_item.item_key, 'label', v_item.label,
      'answerType', v_item.answer_type, 'checked', v_response.checked, 'answered', true,
      'version', v_response.response_version, 'savedAt', v_response.saved_at));
  insert into private.project_audit_events (
    organization_id, project_id, actor_user_id, action, before_state, after_state, trace_id
  ) values (v_org, p_project_id, v_actor, 'SURVEY_CHECK_SAVED', v_before,
    v_result -> 'item', p_trace_id);
  insert into private.idempotency_keys (
    organization_id, command_scope, idempotency_key, command_hash, actor_user_id,
    result_project_id, result_payload, trace_id
  ) values (v_org, 'SAVE_PROJECT_SURVEY_CHECK', p_idempotency_key, v_hash, v_actor,
    p_project_id, v_result, p_trace_id);
  return v_result;
end;
$$;

create function api.read_project_survey_checklist(p_project_id bigint)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.authenticated_read_project_survey_checklist(p_project_id);
$$;
create function api.save_project_survey_check(
  p_project_id bigint, p_item_key text, p_checked boolean,
  p_expected_version bigint, p_idempotency_key text, p_trace_id text
) returns jsonb language sql security invoker set search_path = '' as $$
  select private.authenticated_save_project_survey_check(
    p_project_id, p_item_key, p_checked, p_expected_version, p_idempotency_key, p_trace_id);
$$;

revoke all on function api.read_project_survey_checklist(bigint) from public, anon, service_role;
grant execute on function api.read_project_survey_checklist(bigint) to authenticated;
revoke all on function private.authenticated_read_project_survey_checklist(bigint) from public, anon, service_role;
grant execute on function private.authenticated_read_project_survey_checklist(bigint) to authenticated;
revoke all on function api.save_project_survey_check(bigint, text, boolean, bigint, text, text) from public, anon, service_role;
grant execute on function api.save_project_survey_check(bigint, text, boolean, bigint, text, text) to authenticated;
revoke all on function private.authenticated_save_project_survey_check(bigint, text, boolean, bigint, text, text) from public, anon, service_role;
grant execute on function private.authenticated_save_project_survey_check(bigint, text, boolean, bigint, text, text) to authenticated;

-- source: supabase/schemas/55_signage_pm_template.sql
-- OUR DESIGN: approved product defaults; configuration only, no tenant responses.
insert into private.survey_checklist_registry (vertical_key, template_key, version, items)
values ('SIGNAGE', 'signage.pm.default', 1, '[
  {"key":"facade_type","label":"Check facade type","answerType":"CHECK"},
  {"key":"power_source","label":"Power Source","answerType":"CHECK"},
  {"key":"width","label":"Width","answerType":"CHECK"}
]'::jsonb);
