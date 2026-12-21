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

