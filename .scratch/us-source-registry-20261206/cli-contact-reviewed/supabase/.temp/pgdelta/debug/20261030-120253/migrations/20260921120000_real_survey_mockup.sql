-- source: supabase/schemas/37_mockup_domain.sql
create table private.ai_model_registry (
  route_key text primary key,
  provider text not null,
  model_id text not null,
  purpose text not null,
  status text not null default 'PENDING_EVALUATION',
  evaluated_at timestamptz,
  unit_cost_micros bigint,
  request_limits jsonb not null default '{}'::jsonb,
  prompt_template text not null,
  output_schema jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint ai_model_registry_provider_check check (provider in ('BLACK_FOREST_LABS', 'GOOGLE')),
  constraint ai_model_registry_status_check check (status in ('PENDING_EVALUATION', 'APPROVED', 'DISABLED')),
  constraint ai_model_registry_cost_check check (unit_cost_micros is null or unit_cost_micros >= 0),
  constraint ai_model_registry_json_check check (jsonb_typeof(request_limits) = 'object' and jsonb_typeof(output_schema) = 'object')
);

insert into private.ai_model_registry (
  route_key, provider, model_id, purpose, status, prompt_template
) values
  ('image.cleanup.primary', 'BLACK_FOREST_LABS', 'flux-pro-1.0-fill', 'SIGN_REMOVAL', 'PENDING_EVALUATION',
   'Remove only the old sign inside the white mask. Reconstruct the underlying facade. Preserve every pixel outside the mask, including doors, windows, masonry lines and measurement references.'),
  ('image.cleanup.fallback', 'GOOGLE', 'gemini-3.1-flash-image', 'SIGN_REMOVAL', 'PENDING_EVALUATION',
   'Remove only the selected old sign. Keep everything else exactly unchanged, including doors, windows, masonry lines, lighting, perspective and measurement references.');

revoke all on private.ai_model_registry from public, anon, authenticated;

create table signage.photo_versions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  storage_object_name text not null,
  content_hash text not null,
  mime_type text not null,
  width_pixels integer not null,
  height_pixels integer not null,
  captured_at timestamptz,
  created_by_user_id uuid not null,
  idempotency_key text not null,
  command_hash text not null,
  created_at timestamptz not null default now(),
  constraint photo_versions_hash_check check (content_hash ~ '^[0-9a-f]{64}$'),
  constraint photo_versions_mime_check check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  constraint photo_versions_size_check check (width_pixels > 0 and height_pixels > 0),
  constraint photo_versions_storage_path_check check (
    storage_object_name = organization_id::text || '/project-assets/' || content_hash
  ),
  constraint photo_versions_idempotency_not_blank check (btrim(idempotency_key) <> ''),
  constraint photo_versions_command_hash_check check (command_hash ~ '^[0-9a-f]{64}$'),
  constraint photo_versions_org_id_unique unique (organization_id, id),
  constraint photo_versions_scope_id_unique unique (organization_id, project_id, sign_id, id),
  constraint photo_versions_content_unique unique (organization_id, project_id, sign_id, content_hash),
  constraint photo_versions_idempotency_unique unique (organization_id, idempotency_key),
  constraint photo_versions_sign_fk foreign key (organization_id, project_id, sign_id)
    references signage.signs (organization_id, project_id, id) on delete restrict,
  constraint photo_versions_creator_fk foreign key (organization_id, created_by_user_id)
    references app.organization_members (organization_id, user_id) on delete restrict
);

create table signage.measurement_versions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  photo_version_id bigint not null,
  start_x numeric(9, 8) not null,
  start_y numeric(9, 8) not null,
  end_x numeric(9, 8) not null,
  end_y numeric(9, 8) not null,
  image_width_pixels integer not null,
  image_height_pixels integer not null,
  real_length_inches numeric(12, 4) not null,
  pixels_per_inch numeric(18, 8) not null,
  verification_error_percent numeric(7, 4) not null,
  accuracy text not null,
  created_by_user_id uuid not null,
  idempotency_key text not null,
  command_hash text not null,
  created_at timestamptz not null default now(),
  constraint measurement_versions_points_check check (
    start_x between 0 and 1 and start_y between 0 and 1
    and end_x between 0 and 1 and end_y between 0 and 1
    and (start_x <> end_x or start_y <> end_y)
  ),
  constraint measurement_versions_values_check check (
    image_width_pixels > 0 and image_height_pixels > 0
    and real_length_inches > 0 and pixels_per_inch > 0
    and verification_error_percent >= 0
  ),
  constraint measurement_versions_accuracy_check check (
    accuracy in (
      'FIELD_CALIBRATED',
      'CALIBRATION_REVIEW_REQUIRED',
      'CALIBRATION_BLOCKED'
    )
  ),
  constraint measurement_versions_command_hash_check check (command_hash ~ '^[0-9a-f]{64}$'),
  constraint measurement_versions_org_id_unique unique (organization_id, id),
  constraint measurement_versions_scope_id_unique unique (organization_id, project_id, sign_id, id),
  constraint measurement_versions_idempotency_unique unique (organization_id, idempotency_key),
  constraint measurement_versions_photo_fk foreign key (
    organization_id, project_id, sign_id, photo_version_id
  ) references signage.photo_versions (organization_id, project_id, sign_id, id) on delete restrict,
  constraint measurement_versions_creator_fk foreign key (organization_id, created_by_user_id)
    references app.organization_members (organization_id, user_id) on delete restrict
);

create table signage.artwork_versions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  storage_object_name text not null,
  content_hash text not null,
  mime_type text not null,
  width_pixels integer,
  height_pixels integer,
  created_by_user_id uuid not null,
  idempotency_key text not null,
  command_hash text not null,
  created_at timestamptz not null default now(),
  constraint artwork_versions_hash_check check (content_hash ~ '^[0-9a-f]{64}$'),
  constraint artwork_versions_mime_check check (
    mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/svg+xml')
  ),
  constraint artwork_versions_dimensions_check check (
    (width_pixels is null and height_pixels is null)
    or (width_pixels > 0 and height_pixels > 0)
  ),
  constraint artwork_versions_storage_path_check check (
    storage_object_name = organization_id::text || '/project-assets/' || content_hash
  ),
  constraint artwork_versions_command_hash_check check (command_hash ~ '^[0-9a-f]{64}$'),
  constraint artwork_versions_org_id_unique unique (organization_id, id),
  constraint artwork_versions_scope_id_unique unique (organization_id, project_id, sign_id, id),
  constraint artwork_versions_content_unique unique (organization_id, project_id, sign_id, content_hash),
  constraint artwork_versions_idempotency_unique unique (organization_id, idempotency_key),
  constraint artwork_versions_sign_fk foreign key (organization_id, project_id, sign_id)
    references signage.signs (organization_id, project_id, id) on delete restrict,
  constraint artwork_versions_creator_fk foreign key (organization_id, created_by_user_id)
    references app.organization_members (organization_id, user_id) on delete restrict
);

create table signage.cleanup_versions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  photo_version_id bigint not null,
  remove_mask jsonb not null,
  keep_mask jsonb not null,
  clean_plate_storage_object_name text,
  clean_plate_hash text,
  status text not null,
  provider_route_key text not null,
  created_by_user_id uuid not null,
  idempotency_key text not null,
  command_hash text not null,
  created_at timestamptz not null default now(),
  constraint cleanup_versions_masks_check check (
    jsonb_typeof(remove_mask) = 'object' and jsonb_typeof(keep_mask) = 'object'
  ),
  constraint cleanup_versions_status_check check (
    status in ('QUEUED', 'RUNNING', 'QA_PENDING', 'SUCCEEDED', 'REJECTED', 'FAILED', 'CANCELLED')
  ),
  constraint cleanup_versions_output_check check (
    (status = 'SUCCEEDED' and clean_plate_hash ~ '^[0-9a-f]{64}$' and clean_plate_storage_object_name is not null)
    or (status <> 'SUCCEEDED' and clean_plate_hash is null and clean_plate_storage_object_name is null)
  ),
  constraint cleanup_versions_route_not_blank check (btrim(provider_route_key) <> ''),
  constraint cleanup_versions_command_hash_check check (command_hash ~ '^[0-9a-f]{64}$'),
  constraint cleanup_versions_org_id_unique unique (organization_id, id),
  constraint cleanup_versions_scope_id_unique unique (organization_id, project_id, sign_id, id),
  constraint cleanup_versions_idempotency_unique unique (organization_id, idempotency_key),
  constraint cleanup_versions_photo_fk foreign key (
    organization_id, project_id, sign_id, photo_version_id
  ) references signage.photo_versions (organization_id, project_id, sign_id, id) on delete restrict,
  constraint cleanup_versions_creator_fk foreign key (organization_id, created_by_user_id)
    references app.organization_members (organization_id, user_id) on delete restrict
);

create table signage.sign_spec_versions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  sign_type text not null,
  raceway boolean not null default false,
  face_color text not null,
  created_by_user_id uuid not null,
  idempotency_key text not null,
  command_hash text not null,
  created_at timestamptz not null default now(),
  constraint sign_spec_versions_type_check check (sign_type = 'CHANNEL_LETTER_FRONT_LIT'),
  constraint sign_spec_versions_color_check check (face_color ~ '^#[0-9A-F]{6}$'),
  constraint sign_spec_versions_command_hash_check check (command_hash ~ '^[0-9a-f]{64}$'),
  constraint sign_spec_versions_org_id_unique unique (organization_id, id),
  constraint sign_spec_versions_scope_id_unique unique (organization_id, project_id, sign_id, id),
  constraint sign_spec_versions_idempotency_unique unique (organization_id, idempotency_key),
  constraint sign_spec_versions_sign_fk foreign key (organization_id, project_id, sign_id)
    references signage.signs (organization_id, project_id, id) on delete restrict,
  constraint sign_spec_versions_creator_fk foreign key (organization_id, created_by_user_id)
    references app.organization_members (organization_id, user_id) on delete restrict
);

create table signage.placement_versions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  anchor_x numeric(9, 8) not null,
  anchor_y numeric(9, 8) not null,
  width_ratio numeric(9, 8) not null,
  width_inches numeric(12, 4),
  rotation_degrees numeric(8, 4) not null default 0,
  occlusion_mask jsonb not null default '{}'::jsonb,
  created_by_user_id uuid not null,
  idempotency_key text not null,
  command_hash text not null,
  created_at timestamptz not null default now(),
  constraint placement_versions_geometry_check check (
    anchor_x between 0 and 1 and anchor_y between 0 and 1
    and width_ratio > 0 and width_ratio <= 1
    and (width_inches is null or width_inches > 0)
    and rotation_degrees between -180 and 180
  ),
  constraint placement_versions_occlusion_check check (jsonb_typeof(occlusion_mask) = 'object'),
  constraint placement_versions_command_hash_check check (command_hash ~ '^[0-9a-f]{64}$'),
  constraint placement_versions_org_id_unique unique (organization_id, id),
  constraint placement_versions_scope_id_unique unique (organization_id, project_id, sign_id, id),
  constraint placement_versions_idempotency_unique unique (organization_id, idempotency_key),
  constraint placement_versions_sign_fk foreign key (organization_id, project_id, sign_id)
    references signage.signs (organization_id, project_id, id) on delete restrict,
  constraint placement_versions_creator_fk foreign key (organization_id, created_by_user_id)
    references app.organization_members (organization_id, user_id) on delete restrict
);

create table signage.sign_concept_versions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  photo_version_id bigint not null,
  artwork_version_id bigint not null,
  measurement_version_id bigint,
  cleanup_version_id bigint,
  sign_spec_version_id bigint not null,
  placement_version_id bigint not null,
  source_concept_version_id bigint,
  revision_kind text not null,
  artwork_hash text not null,
  accuracy text not null,
  visual_adjustments jsonb not null default '{"brightness":1,"shadow":0.45,"bloom":0.6}'::jsonb,
  created_by_user_id uuid not null,
  idempotency_key text not null,
  command_hash text not null,
  created_at timestamptz not null default now(),
  constraint sign_concept_versions_revision_check check (revision_kind in ('CREATE', 'EDIT', 'REFINE')),
  constraint sign_concept_versions_artwork_hash_check check (artwork_hash ~ '^[0-9a-f]{64}$'),
  constraint sign_concept_versions_accuracy_check check (
    accuracy in ('VISUAL_ONLY', 'FIELD_CALIBRATED', 'CALIBRATION_REVIEW_REQUIRED', 'CALIBRATION_BLOCKED')
  ),
  constraint sign_concept_versions_adjustments_check check (jsonb_typeof(visual_adjustments) = 'object'),
  constraint sign_concept_versions_command_hash_check check (command_hash ~ '^[0-9a-f]{64}$'),
  constraint sign_concept_versions_org_id_unique unique (organization_id, id),
  constraint sign_concept_versions_scope_id_unique unique (organization_id, project_id, sign_id, id),
  constraint sign_concept_versions_idempotency_unique unique (organization_id, idempotency_key),
  constraint sign_concept_versions_photo_fk foreign key (organization_id, project_id, sign_id, photo_version_id)
    references signage.photo_versions (organization_id, project_id, sign_id, id) on delete restrict,
  constraint sign_concept_versions_artwork_fk foreign key (organization_id, project_id, sign_id, artwork_version_id)
    references signage.artwork_versions (organization_id, project_id, sign_id, id) on delete restrict,
  constraint sign_concept_versions_measurement_fk foreign key (organization_id, project_id, sign_id, measurement_version_id)
    references signage.measurement_versions (organization_id, project_id, sign_id, id) on delete restrict,
  constraint sign_concept_versions_cleanup_fk foreign key (organization_id, project_id, sign_id, cleanup_version_id)
    references signage.cleanup_versions (organization_id, project_id, sign_id, id) on delete restrict,
  constraint sign_concept_versions_spec_fk foreign key (organization_id, project_id, sign_id, sign_spec_version_id)
    references signage.sign_spec_versions (organization_id, project_id, sign_id, id) on delete restrict,
  constraint sign_concept_versions_placement_fk foreign key (organization_id, project_id, sign_id, placement_version_id)
    references signage.placement_versions (organization_id, project_id, sign_id, id) on delete restrict,
  constraint sign_concept_versions_source_fk foreign key (organization_id, project_id, sign_id, source_concept_version_id)
    references signage.sign_concept_versions (organization_id, project_id, sign_id, id) on delete restrict,
  constraint sign_concept_versions_creator_fk foreign key (organization_id, created_by_user_id)
    references app.organization_members (organization_id, user_id) on delete restrict
);

create table signage.render_jobs (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  concept_version_id bigint not null,
  status text not null default 'QUEUED',
  provider_route_key text not null,
  requested_by_user_id uuid not null,
  idempotency_key text not null,
  command_hash text not null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  constraint render_jobs_status_check check (
    status in ('QUEUED', 'RUNNING', 'QA_PENDING', 'SUCCEEDED', 'REJECTED', 'FAILED', 'CANCELLED')
  ),
  constraint render_jobs_route_not_blank check (btrim(provider_route_key) <> ''),
  constraint render_jobs_timestamps_check check (
    (started_at is null or started_at >= created_at)
    and (completed_at is null or (started_at is not null and completed_at >= started_at))
  ),
  constraint render_jobs_command_hash_check check (command_hash ~ '^[0-9a-f]{64}$'),
  constraint render_jobs_org_id_unique unique (organization_id, id),
  constraint render_jobs_scope_id_unique unique (organization_id, project_id, sign_id, id),
  constraint render_jobs_idempotency_unique unique (organization_id, idempotency_key),
  constraint render_jobs_concept_fk foreign key (organization_id, project_id, sign_id, concept_version_id)
    references signage.sign_concept_versions (organization_id, project_id, sign_id, id) on delete restrict,
  constraint render_jobs_requester_fk foreign key (organization_id, requested_by_user_id)
    references app.organization_members (organization_id, user_id) on delete restrict
);

create table signage.render_assets (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  render_job_id bigint not null,
  concept_version_id bigint not null,
  asset_kind text not null,
  storage_object_name text not null,
  content_hash text not null,
  mime_type text not null,
  created_at timestamptz not null default now(),
  constraint render_assets_kind_check check (asset_kind in ('BEFORE', 'DAY', 'NIGHT', 'DIMENSIONS')),
  constraint render_assets_hash_check check (content_hash ~ '^[0-9a-f]{64}$'),
  constraint render_assets_mime_check check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/svg+xml')),
  constraint render_assets_storage_path_check check (
    storage_object_name = organization_id::text || '/project-assets/' || content_hash
  ),
  constraint render_assets_org_id_unique unique (organization_id, id),
  constraint render_assets_job_kind_unique unique (organization_id, render_job_id, asset_kind),
  constraint render_assets_job_fk foreign key (organization_id, project_id, sign_id, render_job_id)
    references signage.render_jobs (organization_id, project_id, sign_id, id) on delete restrict,
  constraint render_assets_concept_fk foreign key (organization_id, project_id, sign_id, concept_version_id)
    references signage.sign_concept_versions (organization_id, project_id, sign_id, id) on delete restrict
);

create table signage.concept_decisions (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  project_id bigint not null,
  sign_id bigint not null,
  concept_version_id bigint not null,
  decision text not null,
  actor_user_id uuid not null,
  note text not null default '',
  idempotency_key text not null,
  command_hash text not null,
  decided_at timestamptz not null default now(),
  constraint concept_decisions_decision_check check (decision in ('ACCEPTED', 'REVISE')),
  constraint concept_decisions_command_hash_check check (command_hash ~ '^[0-9a-f]{64}$'),
  constraint concept_decisions_org_id_unique unique (organization_id, id),
  constraint concept_decisions_concept_unique unique (organization_id, concept_version_id),
  constraint concept_decisions_idempotency_unique unique (organization_id, idempotency_key),
  constraint concept_decisions_concept_fk foreign key (organization_id, project_id, sign_id, concept_version_id)
    references signage.sign_concept_versions (organization_id, project_id, sign_id, id) on delete restrict,
  constraint concept_decisions_actor_fk foreign key (organization_id, actor_user_id)
    references app.organization_members (organization_id, user_id) on delete restrict
);

create function private.reject_mockup_version_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = '55000', message = 'MOCKUP_VERSION_IMMUTABLE';
end;
$$;

revoke all on function private.reject_mockup_version_mutation() from public, anon, authenticated;

create trigger photo_versions_immutable before update or delete on signage.photo_versions
for each row execute function private.reject_mockup_version_mutation();
create trigger measurement_versions_immutable before update or delete on signage.measurement_versions
for each row execute function private.reject_mockup_version_mutation();
create trigger artwork_versions_immutable before update or delete on signage.artwork_versions
for each row execute function private.reject_mockup_version_mutation();
create trigger sign_spec_versions_immutable before update or delete on signage.sign_spec_versions
for each row execute function private.reject_mockup_version_mutation();
create trigger placement_versions_immutable before update or delete on signage.placement_versions
for each row execute function private.reject_mockup_version_mutation();
create trigger sign_concept_versions_immutable before update or delete on signage.sign_concept_versions
for each row execute function private.reject_mockup_version_mutation();
create trigger render_assets_immutable before update or delete on signage.render_assets
for each row execute function private.reject_mockup_version_mutation();
create trigger concept_decisions_immutable before update or delete on signage.concept_decisions
for each row execute function private.reject_mockup_version_mutation();

alter table signage.photo_versions enable row level security;
alter table signage.photo_versions force row level security;
alter table signage.measurement_versions enable row level security;
alter table signage.measurement_versions force row level security;
alter table signage.artwork_versions enable row level security;
alter table signage.artwork_versions force row level security;
alter table signage.cleanup_versions enable row level security;
alter table signage.cleanup_versions force row level security;
alter table signage.sign_spec_versions enable row level security;
alter table signage.sign_spec_versions force row level security;
alter table signage.placement_versions enable row level security;
alter table signage.placement_versions force row level security;
alter table signage.sign_concept_versions enable row level security;
alter table signage.sign_concept_versions force row level security;
alter table signage.render_jobs enable row level security;
alter table signage.render_jobs force row level security;
alter table signage.render_assets enable row level security;
alter table signage.render_assets force row level security;
alter table signage.concept_decisions enable row level security;
alter table signage.concept_decisions force row level security;

create policy photo_versions_select on signage.photo_versions for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy measurement_versions_select on signage.measurement_versions for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy artwork_versions_select on signage.artwork_versions for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy cleanup_versions_select on signage.cleanup_versions for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy sign_spec_versions_select on signage.sign_spec_versions for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy placement_versions_select on signage.placement_versions for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy sign_concept_versions_select on signage.sign_concept_versions for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy render_jobs_select on signage.render_jobs for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy render_assets_select on signage.render_assets for select to authenticated
using ((select private.has_active_membership(organization_id)));
create policy concept_decisions_select on signage.concept_decisions for select to authenticated
using ((select private.has_active_membership(organization_id)));

create policy project_assets_select
on storage.objects
for select
to authenticated
using (
  bucket_id = 'project-assets'
  and pg_catalog.array_length(storage.foldername(name), 1) = 2
  and (storage.foldername(name))[1] ~ '^[1-9][0-9]*$'
  and (storage.foldername(name))[2] = 'project-assets'
  and storage.filename(name) ~ '^[0-9a-f]{64}$'
  and private.has_active_membership(
    case when (storage.foldername(name))[1] ~ '^[1-9][0-9]*$'
      then ((storage.foldername(name))[1])::bigint else null end
  )
);

create policy project_assets_insert
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'project-assets'
  and pg_catalog.array_length(storage.foldername(name), 1) = 2
  and (storage.foldername(name))[1] ~ '^[1-9][0-9]*$'
  and (storage.foldername(name))[2] = 'project-assets'
  and storage.filename(name) ~ '^[0-9a-f]{64}$'
  and private.has_active_membership(
    case when (storage.foldername(name))[1] ~ '^[1-9][0-9]*$'
      then ((storage.foldername(name))[1])::bigint else null end
  )
);
