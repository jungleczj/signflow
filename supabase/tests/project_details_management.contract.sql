begin;

select extensions.plan(35);

select extensions.has_table(
  'signage', 'organization_surveyors',
  'PROJECT_DETAILS_SURVEYOR_ROSTER_TABLE_EXISTS'
);
select extensions.has_table(
  'private', 'organization_surveyor_audit_events',
  'PROJECT_DETAILS_SURVEYOR_AUDIT_TABLE_EXISTS'
);
select extensions.has_table(
  'private', 'organization_surveyor_idempotency',
  'PROJECT_DETAILS_SURVEYOR_IDEMPOTENCY_TABLE_EXISTS'
);
select extensions.has_column(
  'signage', 'project_surveyors', 'organization_surveyor_id',
  'PROJECT_DETAILS_ROSTER_ASSIGNMENT_COLUMN_EXISTS'
);
select extensions.ok(
  (select relrowsecurity from pg_class where oid = 'signage.organization_surveyors'::regclass),
  'PROJECT_DETAILS_SURVEYOR_ROSTER_RLS_ENABLED'
);
select extensions.ok(
  (select relforcerowsecurity from pg_class where oid = 'signage.organization_surveyors'::regclass),
  'PROJECT_DETAILS_SURVEYOR_ROSTER_RLS_FORCED'
);
select extensions.has_trigger(
  'private', 'organization_surveyor_audit_events',
  'organization_surveyor_audit_append_only',
  'PROJECT_DETAILS_SURVEYOR_AUDIT_APPEND_ONLY_TRIGGER_EXISTS'
);
select extensions.has_function(
  'api', 'organization_surveyors', array['uuid'],
  'PROJECT_DETAILS_SURVEYOR_PROJECTION_EXISTS'
);
select extensions.has_function(
  'api', 'add_organization_surveyor',
  array['bigint', 'uuid', 'text', 'text', 'text', 'text'],
  'PROJECT_DETAILS_SURVEYOR_ADD_COMMAND_EXISTS'
);
select extensions.has_function(
  'api', 'set_organization_surveyor_status',
  array['bigint', 'uuid', 'bigint', 'bigint', 'text', 'text', 'text', 'text'],
  'PROJECT_DETAILS_SURVEYOR_STATUS_COMMAND_EXISTS'
);
select extensions.has_function(
  'api', 'update_project_details',
  array['bigint', 'bigint', 'jsonb', 'text', 'text', 'text'],
  'PROJECT_DETAILS_UPDATE_COMMAND_EXISTS'
);
select extensions.has_function(
  'api', 'create_project', array['jsonb'],
  'PROJECT_DETAILS_CREATE_PROJECT_COMMAND_EXISTS'
);
select extensions.has_function(
  'private', 'project_workspace_without_roster', array['uuid', 'bigint'],
  'PROJECT_DETAILS_WORKSPACE_HELPER_IS_PRIVATE'
);
select extensions.hasnt_function(
  'api', 'project_workspace_without_roster', array['uuid', 'bigint'],
  'PROJECT_DETAILS_WORKSPACE_HELPER_IS_NOT_EXPOSED'
);
select extensions.ok(
  has_function_privilege(
    'authenticated',
    'private.project_workspace_without_roster(uuid,bigint)',
    'EXECUTE'
  ),
  'PROJECT_DETAILS_AUTHENTICATED_WRAPPER_CAN_EXECUTE_HELPER'
);
select extensions.is(
  has_function_privilege(
    'anon',
    'private.project_workspace_without_roster(uuid,bigint)',
    'EXECUTE'
  ),
  false,
  'PROJECT_DETAILS_ANON_CANNOT_EXECUTE_WORKSPACE_HELPER'
);
select extensions.is(
  has_function_privilege('anon', 'api.organization_surveyors(uuid)', 'EXECUTE'),
  false,
  'PROJECT_DETAILS_SURVEYOR_PROJECTION_ANON_DENIED'
);
select extensions.is(
  has_function_privilege(
    'anon',
    'api.add_organization_surveyor(bigint,uuid,text,text,text,text)',
    'EXECUTE'
  ),
  false,
  'PROJECT_DETAILS_SURVEYOR_ADD_ANON_DENIED'
);
select extensions.is(
  has_function_privilege('authenticated', 'api.organization_surveyors(uuid)', 'EXECUTE'),
  true,
  'PROJECT_DETAILS_SURVEYOR_PROJECTION_AUTHENTICATED_ALLOWED'
);
select extensions.is(
  has_function_privilege(
    'authenticated',
    'api.add_organization_surveyor(bigint,uuid,text,text,text,text)',
    'EXECUTE'
  ),
  true,
  'PROJECT_DETAILS_SURVEYOR_ADD_AUTHENTICATED_ALLOWED'
);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  '51000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'project-owner@example.test', '',
  '{}'::jsonb, '{}'::jsonb, now(), now()
);

insert into app.organizations (name, slug)
values ('Project Details Contract', 'pgtap-project-details');

insert into app.organization_members (organization_id, user_id, role, status)
values (
  (select id from app.organizations where slug = 'pgtap-project-details'),
  '51000000-0000-0000-0000-000000000001',
  'owner',
  'active'
);

select set_config(
  'request.jwt.claim.sub',
  '51000000-0000-0000-0000-000000000001',
  true
);

select extensions.is(
  (
    select concat(resulting_version, ':', replayed)
    from api.add_organization_surveyor(
      (select id from app.organizations where slug = 'pgtap-project-details'),
      '51000000-0000-0000-0000-000000000001',
      ' Field@Example.TEST ',
      'project-details-surveyor-add-1',
      'sha256:project-details-surveyor-add-1',
      'trace-project-details-surveyor-add-1'
    )
  ),
  '1:false',
  'PROJECT_DETAILS_SURVEYOR_ADD_APPLIES_ONCE'
);

select extensions.is(
  (
    select concat(resulting_version, ':', replayed)
    from api.add_organization_surveyor(
      (select id from app.organizations where slug = 'pgtap-project-details'),
      '51000000-0000-0000-0000-000000000001',
      ' Field@Example.TEST ',
      'project-details-surveyor-add-1',
      'sha256:project-details-surveyor-add-1',
      'trace-project-details-surveyor-add-1'
    )
  ),
  '1:true',
  'PROJECT_DETAILS_SURVEYOR_ADD_REPLAYED'
);

select extensions.is(
  (
    select normalized_email
    from signage.organization_surveyors
    where organization_id = (
      select id from app.organizations where slug = 'pgtap-project-details'
    )
  ),
  'field@example.test',
  'PROJECT_DETAILS_SURVEYOR_EMAIL_NORMALIZED'
);

select extensions.is(
  (
    select count(*)
    from private.organization_surveyor_audit_events
    where organization_id = (
      select id from app.organizations where slug = 'pgtap-project-details'
    )
      and action = 'SURVEYOR_ADDED'
  ),
  1::bigint,
  'PROJECT_DETAILS_SURVEYOR_ADD_HAS_ONE_AUDIT_EVENT'
);

select extensions.is(
  (
    select roster -> 0 ->> 'email'
    from (
      select api.organization_surveyors(
        '51000000-0000-0000-0000-000000000001'
      ) as roster
    ) as projected
  ),
  'field@example.test',
  'PROJECT_DETAILS_SURVEYOR_PROJECTION_RETURNS_ORGANIZATION_ROW'
);

select extensions.is(
  (
    select concat(project_id, ':', replayed)
    from api.create_project(
      jsonb_build_object(
        'organizationId', (
          select id::text from app.organizations where slug = 'pgtap-project-details'
        ),
        'actorUserId', '51000000-0000-0000-0000-000000000001',
        'idempotencyKey', 'project-details-create-1',
        'commandHash', 'sha256:project-details-create-1',
        'traceId', 'trace-project-details-create-1',
        'verticalKey', 'SIGNAGE',
        'origin', 'MANUAL',
        'originOpportunityId', null,
        'externalImportRef', null,
        'client', jsonb_build_object('name', 'Original Client'),
        'project', jsonb_build_object(
          'name', 'Project Details Contract Project',
          'notes', 'Original notes'
        ),
        'site', jsonb_build_object(
          'addressLine1', '100 Congress Avenue',
          'city', 'Austin',
          'region', 'TX',
          'postalCode', '78701',
          'countryCode', 'US',
          'latitude', null,
          'longitude', null
        ),
        'contacts', jsonb_build_array(
          jsonb_build_object(
            'name', 'Original Contact',
            'email', 'original@example.test',
            'phone', '(512) 555-0100',
            'role', 'PRIMARY'
          )
        ),
        'maps', '[]'::jsonb,
        'verticalPayload', jsonb_build_object(
          'surveyorUserIds', '[]'::jsonb,
          'surveyorRosterIds', jsonb_build_array((
            select id::text
            from signage.organization_surveyors
            where organization_id = (
              select id from app.organizations where slug = 'pgtap-project-details'
            )
          )),
          'signs', '[]'::jsonb
        )
      )
    )
  ),
  (
    select concat(id, ':false')
    from app.projects
    where name = 'Project Details Contract Project'
  ),
  'PROJECT_DETAILS_CREATE_PROJECT_PERSISTS'
);

select extensions.is(
  (
    select count(*)
    from signage.project_surveyors as assignment
    join app.projects as project
      on project.organization_id = assignment.organization_id
     and project.id = assignment.project_id
    where project.name = 'Project Details Contract Project'
      and assignment.organization_surveyor_id is not null
      and assignment.surveyor_user_id is null
      and assignment.removed_at is null
  ),
  1::bigint,
  'PROJECT_DETAILS_CREATE_PROJECT_ASSIGNS_ROSTER_SURVEYOR'
);

select extensions.is(
  (
    select workspace #>> '{surveyors,0,kind}'
    from (
      select api.project_workspace(
        '51000000-0000-0000-0000-000000000001',
        (select id from app.projects where name = 'Project Details Contract Project')
      ) as workspace
    ) as projected
  ),
  'ROSTER',
  'PROJECT_DETAILS_WORKSPACE_IDENTIFIES_ROSTER_SURVEYOR'
);

select extensions.is(
  (
    select concat(resulting_version, ':', replayed)
    from api.update_project_details(
      (select id from app.projects where name = 'Project Details Contract Project'),
      1,
      jsonb_build_object(
        'clientName', 'Updated Client',
        'site', jsonb_build_object(
          'addressLine1', '2200 Congress Avenue',
          'city', 'Austin',
          'region', 'TX',
          'postalCode', '78701',
          'countryCode', 'US',
          'latitude', null,
          'longitude', null
        ),
        'contacts', jsonb_build_array(
          jsonb_build_object(
            'id', null,
            'name', 'Updated Contact',
            'email', 'updated@example.test',
            'phone', '(512) 555-0199',
            'role', 'PRIMARY'
          )
        ),
        'surveyorRosterIds', jsonb_build_array((
          select id::text
          from signage.organization_surveyors
          where organization_id = (
            select id from app.organizations where slug = 'pgtap-project-details'
          )
        )),
        'notes', 'Updated project notes'
      ),
      'project-details-update-1',
      'sha256:project-details-update-1',
      'trace-project-details-update-1'
    )
  ),
  '2:false',
  'PROJECT_DETAILS_UPDATE_APPLIES_AT_EXPECTED_VERSION'
);

select extensions.is(
  (
    select concat(
      client.name, ':', location.address_line_1, ':', project.notes, ':',
      contact.name, ':', contact.phone
    )
    from app.projects as project
    join app.clients as client
      on client.organization_id = project.organization_id
     and client.id = project.client_id
    join app.project_sites as site
      on site.organization_id = project.organization_id
     and site.project_id = project.id
    join app.client_locations as location
      on location.organization_id = site.organization_id
     and location.id = site.client_location_id
    join app.project_contacts as link
      on link.organization_id = project.organization_id
     and link.project_id = project.id
     and link.role = 'PRIMARY'
     and link.removed_at is null
    join app.contacts as contact
      on contact.organization_id = link.organization_id
     and contact.id = link.contact_id
    where project.name = 'Project Details Contract Project'
  ),
  'Updated Client:2200 Congress Avenue:Updated project notes:Updated Contact:(512) 555-0199',
  'PROJECT_DETAILS_UPDATE_PERSISTS_ALL_EDITABLE_FIELDS'
);

select extensions.is(
  (
    select concat(resulting_version, ':', replayed)
    from api.update_project_details(
      (select id from app.projects where name = 'Project Details Contract Project'),
      1,
      jsonb_build_object(
        'clientName', 'Updated Client',
        'site', jsonb_build_object(
          'addressLine1', '2200 Congress Avenue',
          'city', 'Austin',
          'region', 'TX',
          'postalCode', '78701',
          'countryCode', 'US',
          'latitude', null,
          'longitude', null
        ),
        'contacts', jsonb_build_array(
          jsonb_build_object(
            'id', null,
            'name', 'Updated Contact',
            'email', 'updated@example.test',
            'phone', '(512) 555-0199',
            'role', 'PRIMARY'
          )
        ),
        'surveyorRosterIds', jsonb_build_array((
          select id::text
          from signage.organization_surveyors
          where organization_id = (
            select id from app.organizations where slug = 'pgtap-project-details'
          )
        )),
        'notes', 'Updated project notes'
      ),
      'project-details-update-1',
      'sha256:project-details-update-1',
      'trace-project-details-update-1'
    )
  ),
  '2:true',
  'PROJECT_DETAILS_UPDATE_REPLAY_HAS_NO_SECOND_EFFECT'
);

select extensions.is(
  (
    select count(*)
    from private.project_outbox_messages as message
    join app.projects as project
      on project.organization_id = message.organization_id
     and project.id = message.project_id
    where project.name = 'Project Details Contract Project'
      and message.topic = 'project.details.updated'
  ),
  1::bigint,
  'PROJECT_DETAILS_UPDATE_EMITS_ONE_OUTBOX_MESSAGE'
);

select extensions.is(
  (
    select concat(status, ':', resulting_version, ':', replayed)
    from api.set_organization_surveyor_status(
      (select id from app.organizations where slug = 'pgtap-project-details'),
      '51000000-0000-0000-0000-000000000001',
      (
        select id from signage.organization_surveyors
        where organization_id = (
          select id from app.organizations where slug = 'pgtap-project-details'
        )
      ),
      1,
      'disabled',
      'project-details-surveyor-disable-1',
      'sha256:project-details-surveyor-disable-1',
      'trace-project-details-surveyor-disable-1'
    )
  ),
  'disabled:2:false',
  'PROJECT_DETAILS_SURVEYOR_DISABLE_IS_VERSIONED'
);

select extensions.throws_like(
  $$
    select *
    from api.update_project_details(
      (select id from app.projects where name = 'Project Details Contract Project'),
      2,
      jsonb_build_object(
        'clientName', 'Updated Client',
        'site', jsonb_build_object(
          'addressLine1', '2200 Congress Avenue',
          'city', 'Austin',
          'region', 'TX',
          'postalCode', '78701',
          'countryCode', 'US',
          'latitude', null,
          'longitude', null
        ),
        'contacts', '[]'::jsonb,
        'surveyorRosterIds', jsonb_build_array((
          select id::text
          from signage.organization_surveyors
          where organization_id = (
            select id from app.organizations where slug = 'pgtap-project-details'
          )
        )),
        'notes', 'Should not apply'
      ),
      'project-details-update-disabled-surveyor',
      'sha256:project-details-update-disabled-surveyor',
      'trace-project-details-update-disabled-surveyor'
    )
  $$,
  '%PROJECT_SURVEYOR_ACCESS_DENIED%',
  'PROJECT_DETAILS_DISABLED_SURVEYOR_CANNOT_BE_ASSIGNED'
);

select extensions.throws_like(
  $$
    update private.organization_surveyor_audit_events
    set trace_id = 'mutated'
    where organization_id = (
      select id from app.organizations where slug = 'pgtap-project-details'
    )
  $$,
  '%ORGANIZATION_SURVEYOR_AUDIT_APPEND_ONLY%',
  'PROJECT_DETAILS_SURVEYOR_AUDIT_CANNOT_BE_MUTATED'
);

select * from extensions.finish();
rollback;
