begin;

select extensions.plan(16);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  '56000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'project-sign-business-delete@example.test', '',
  '{}'::jsonb, '{}'::jsonb, now(), now()
);
insert into app.organizations (name, slug)
values ('Sign Business Delete Contract', 'pgtap-sign-business-delete');
insert into app.organization_members (organization_id, user_id, role, status)
values (
  (select id from app.organizations where slug = 'pgtap-sign-business-delete'),
  '56000000-0000-0000-0000-000000000001', 'owner', 'active'
);
select set_config('request.jwt.claim.sub', '56000000-0000-0000-0000-000000000001', true);

select api.create_project(jsonb_build_object(
  'organizationId', (select id::text from app.organizations where slug = 'pgtap-sign-business-delete'),
  'actorUserId', '56000000-0000-0000-0000-000000000001',
  'idempotencyKey', 'sign-business-delete-create',
  'commandHash', 'sha256:sign-business-delete-create',
  'traceId', 'trace-sign-business-delete-create',
  'verticalKey', 'SIGNAGE', 'origin', 'MANUAL',
  'originOpportunityId', null, 'externalImportRef', null,
  'client', jsonb_build_object('name', 'Business Delete Client'),
  'project', jsonb_build_object('name', 'Business Delete Project', 'notes', ''),
  'site', jsonb_build_object(
    'addressLine1', '100 Congress Avenue', 'city', 'Austin',
    'region', 'TX', 'postalCode', '78701', 'countryCode', 'US',
    'latitude', null, 'longitude', null
  ),
  'contacts', '[]'::jsonb,
  'maps', jsonb_build_array(jsonb_build_object(
    'clientMapId', 'satellite', 'type', 'SATELLITE',
    'label', 'Satellite', 'assetHash', null
  )),
  'verticalPayload', jsonb_build_object(
    'surveyorUserIds', '[]'::jsonb,
    'surveyorRosterIds', '[]'::jsonb,
    'signs', '[]'::jsonb
  )
));

insert into signage.signs (
  organization_id, project_id, client_sign_id, name, color,
  pin_shape, border, pin_label
) select organization_id, id, 'selected', 'Selected Sign', '#DC2626',
  'WALL', true, 'S1' from app.projects where name = 'Business Delete Project';
insert into signage.signs (
  organization_id, project_id, client_sign_id, name, color,
  pin_shape, border, pin_label
) select organization_id, id, 'other', 'Other Sign', '#DC2626',
  'WALL', true, 'S2' from app.projects where name = 'Business Delete Project';

insert into signage.photo_versions (
  organization_id, project_id, sign_id, storage_object_name, content_hash,
  mime_type, width_pixels, height_pixels, created_by_user_id,
  idempotency_key, command_hash
) select sign.organization_id, sign.project_id, sign.id,
  sign.organization_id::text || '/project-assets/' || repeat('a', 64),
  repeat('a', 64), 'image/png', 1200, 800,
  '56000000-0000-0000-0000-000000000001',
  'sign-business-delete-photo', repeat('b', 64)
  from signage.signs as sign where sign.client_sign_id = 'selected';
insert into signage.artwork_versions (
  organization_id, project_id, sign_id, storage_object_name, content_hash,
  mime_type, width_pixels, height_pixels, created_by_user_id,
  idempotency_key, command_hash
) select sign.organization_id, sign.project_id, sign.id,
  sign.organization_id::text || '/project-assets/' || repeat('c', 64),
  repeat('c', 64), 'image/svg+xml', null, null,
  '56000000-0000-0000-0000-000000000001',
  'sign-business-delete-artwork', repeat('d', 64)
from signage.signs as sign where sign.client_sign_id = 'selected';
insert into signage.sign_spec_versions (
  organization_id, project_id, sign_id, sign_type, face_color,
  created_by_user_id, idempotency_key, command_hash
) select sign.organization_id, sign.project_id, sign.id,
  'CHANNEL_LETTER_FRONT_LIT', '#DC2626',
  '56000000-0000-0000-0000-000000000001',
  'sign-business-delete-spec', repeat('e', 64)
from signage.signs as sign where sign.client_sign_id = 'selected';
insert into signage.placement_versions (
  organization_id, project_id, sign_id, anchor_x, anchor_y, width_ratio,
  created_by_user_id, idempotency_key, command_hash
) select sign.organization_id, sign.project_id, sign.id, 0.5, 0.5, 0.3,
  '56000000-0000-0000-0000-000000000001',
  'sign-business-delete-placement', repeat('f', 64)
from signage.signs as sign where sign.client_sign_id = 'selected';
insert into signage.sign_concept_versions (
  organization_id, project_id, sign_id, photo_version_id, artwork_version_id,
  sign_spec_version_id, placement_version_id, revision_kind, artwork_hash,
  accuracy, created_by_user_id, idempotency_key, command_hash
) select sign.organization_id, sign.project_id, sign.id, photo.id, artwork.id,
  spec.id, placement.id, 'CREATE', artwork.content_hash, 'VISUAL_ONLY',
  '56000000-0000-0000-0000-000000000001',
  'sign-business-delete-concept', repeat('1', 64)
from signage.signs as sign
join signage.photo_versions as photo on photo.sign_id = sign.id
join signage.artwork_versions as artwork on artwork.sign_id = sign.id
join signage.sign_spec_versions as spec on spec.sign_id = sign.id
join signage.placement_versions as placement on placement.sign_id = sign.id
where sign.client_sign_id = 'selected';
insert into signage.render_jobs (
  organization_id, project_id, sign_id, concept_version_id, status,
  provider_route_key, requested_by_user_id, idempotency_key, command_hash,
  started_at, completed_at
) select concept.organization_id, concept.project_id, concept.sign_id, concept.id,
  job.status, 'deterministic.composite',
  '56000000-0000-0000-0000-000000000001',
  job.idempotency_key, job.command_hash, now(), job.completed_at
from signage.sign_concept_versions as concept
cross join (values
  ('RUNNING', 'sign-business-delete-render-running', repeat('2', 64), null::timestamptz),
  ('SUCCEEDED', 'sign-business-delete-render-done', repeat('3', 64), now())
) as job(status, idempotency_key, command_hash, completed_at);

insert into app.project_stage_events (
  organization_id, project_id, milestone, actor_user_id, trace_id, metadata
) select organization_id, id, 'survey_complete',
  '56000000-0000-0000-0000-000000000001',
  'trace-sign-business-delete-survey',
  jsonb_build_object('measurementReference', 'Storefront width', 'conditions', 'Power available')
from app.projects where name = 'Business Delete Project';
insert into app.project_stage_events (
  organization_id, project_id, milestone, actor_user_id, trace_id, metadata
) select organization_id, id, 'concept_selected',
  '56000000-0000-0000-0000-000000000001',
  'trace-sign-business-delete-concept',
  jsonb_build_object('signId', (
    select sign.id::text from signage.signs as sign
    where sign.project_id = project.id and sign.client_sign_id = 'selected'
  ), 'conceptName', 'Selected concept', 'accuracy', 'FIELD_CALIBRATED', 'pricingReady', true)
from app.projects as project where project.name = 'Business Delete Project';
update app.projects set current_milestone = 'concept_selected'
where name = 'Business Delete Project';

select extensions.is(
  (select resulting_version from api.delete_project_sign(
    (select id from app.projects where name = 'Business Delete Project'),
    (select id from signage.signs where client_sign_id = 'other'),
    1, 'delete-unselected', 'hash-delete-unselected', 'trace-delete-unselected'
  )), 2::bigint, 'OTHER_SIGN_DELETED'
);
select extensions.is(
  (select current_milestone from app.projects where name = 'Business Delete Project'),
  'concept_selected', 'OTHER_SIGN_DELETE_DOES_NOT_DEMOTE_SELECTED_CONCEPT'
);

select extensions.is(
  (select resulting_version from api.delete_project_sign(
    (select id from app.projects where name = 'Business Delete Project'),
    (select id from signage.signs where client_sign_id = 'selected'),
    2, 'delete-selected', 'hash-delete-selected', 'trace-delete-selected'
  )), 3::bigint, 'SURVEY_SIGN_WITH_PHOTO_DELETED'
);
select extensions.is(
  (select current_milestone from app.projects where name = 'Business Delete Project'),
  'survey_complete', 'DELETED_SELECTED_CONCEPT_DEMOTES_WORKFLOW'
);
select extensions.is(
  (select status from signage.render_jobs
   where idempotency_key = 'sign-business-delete-render-running'),
  'CANCELLED', 'DELETED_SIGN_INFLIGHT_RENDER_CANCELLED'
);
select extensions.is(
  (select status from signage.render_jobs
   where idempotency_key = 'sign-business-delete-render-done'),
  'SUCCEEDED', 'DELETED_SIGN_TERMINAL_RENDER_PRESERVED'
);
select extensions.is(
  (select count(*)::integer from signage.photo_versions as photo
   join signage.signs as sign on sign.id = photo.sign_id
   where sign.client_sign_id = 'selected'),
  1, 'IMMUTABLE_SURVEY_PHOTO_PRESERVED'
);
select extensions.is(
  (select jsonb_array_length(api.project_workspace(
    '56000000-0000-0000-0000-000000000001',
    (select id from app.projects where name = 'Business Delete Project')
  ) -> 'signs')),
  0, 'PROJECT_MAP_HIDES_DELETED_SIGNS'
);
select extensions.is(
  (select jsonb_array_length(api.project_mockup_workspace(
    '56000000-0000-0000-0000-000000000001',
    (select id from app.projects where name = 'Business Delete Project')
  ) -> 'signs')),
  0, 'EDIT_SURVEY_HIDES_DELETED_SIGN_AND_PHOTO'
);
select extensions.throws_ok($$
  select * from api.advance_project_workflow(
    (select id from app.projects where name = 'Business Delete Project'),
    3, 'PUBLISH_PROPOSAL', '{"priceCents":125000,"published":true}'::jsonb,
    'publish-deleted-concept', 'hash-publish-deleted-concept', 'trace-publish-deleted-concept'
  )
$$, '23514', 'PROPOSAL_ARTIFACT_INVALID', 'DELETED_CONCEPT_CANNOT_PUBLISH_PROPOSAL');
select extensions.throws_ok($$
  insert into signage.photo_versions (
    organization_id, project_id, sign_id, storage_object_name, content_hash,
    mime_type, width_pixels, height_pixels, created_by_user_id,
    idempotency_key, command_hash
  ) select organization_id, project_id, id,
    organization_id::text || '/project-assets/' || repeat('c', 64),
    repeat('c', 64), 'image/png', 1200, 800,
    '56000000-0000-0000-0000-000000000001',
    'sign-business-delete-late-photo', repeat('d', 64)
  from signage.signs where client_sign_id = 'selected'
$$, '23503', 'PROJECT_SIGN_NOT_ACTIVE', 'DELETED_SIGN_REJECTS_NEW_SURVEY_EVIDENCE');
select extensions.throws_ok($$
  delete from signage.signs where client_sign_id = 'selected'
$$, '55000', 'PROJECT_SIGN_PHYSICAL_DELETE_FORBIDDEN', 'IMMUTABLE_SIGN_HISTORY_CANNOT_BE_ERASED');
select extensions.is(
  (select concat(resulting_version, ':', replayed) from api.delete_project_sign(
    (select id from app.projects where name = 'Business Delete Project'),
    (select id from signage.signs where client_sign_id = 'selected'),
    2, 'delete-selected', 'hash-delete-selected', 'trace-delete-selected'
  )), '3:true', 'DELETION_REPLAY_IS_IDEMPOTENT'
);

insert into signage.signs (
  organization_id, project_id, client_sign_id, name, color,
  pin_shape, border, pin_label
) select organization_id, id, 'legacy', 'Legacy Sign', '#DC2626',
  'WALL', true, 'S3' from app.projects where name = 'Business Delete Project';
insert into app.project_stage_events (
  organization_id, project_id, milestone, actor_user_id, trace_id, metadata
) select organization_id, id, 'concept_selected',
  '56000000-0000-0000-0000-000000000001',
  'trace-sign-business-delete-legacy-concept',
  jsonb_build_object('conceptName', 'Legacy concept without Sign ID')
from app.projects where name = 'Business Delete Project';
update app.projects set current_milestone = 'concept_selected'
where name = 'Business Delete Project';
select extensions.is(
  (select resulting_version from api.delete_project_sign(
    (select id from app.projects where name = 'Business Delete Project'),
    (select id from signage.signs where client_sign_id = 'legacy'),
    3, 'delete-legacy', 'hash-delete-legacy', 'trace-delete-legacy'
  )), 4::bigint, 'LEGACY_CONCEPT_SIGN_DELETED'
);
select extensions.is(
  (select current_milestone from app.projects where name = 'Business Delete Project'),
  'survey_complete', 'SIGN_ID_LESS_LEGACY_CONCEPT_DEMOTED_CONSERVATIVELY'
);

insert into signage.signs (
  organization_id, project_id, client_sign_id, name, color,
  pin_shape, border, pin_label
) select organization_id, id, 'published', 'Published Sign', '#DC2626',
  'WALL', true, 'S4' from app.projects where name = 'Business Delete Project';
insert into app.project_stage_events (
  organization_id, project_id, milestone, actor_user_id, trace_id, metadata
) select organization_id, id, 'proposal_published',
  '56000000-0000-0000-0000-000000000001',
  'trace-sign-business-delete-published', '{}'::jsonb
from app.projects where name = 'Business Delete Project';
update app.projects set current_milestone = 'proposal_published'
where name = 'Business Delete Project';
select extensions.throws_ok($$
  select * from api.delete_project_sign(
    (select id from app.projects where name = 'Business Delete Project'),
    (select id from signage.signs where client_sign_id = 'published'),
    4, 'delete-published', 'hash-delete-published', 'trace-delete-published'
  )
$$, '23514', 'PROJECT_SIGN_DELETE_PUBLISHED_FORBIDDEN', 'PUBLISHED_PROPOSAL_BLOCKS_SIGN_DELETE');

select * from extensions.finish();
rollback;
