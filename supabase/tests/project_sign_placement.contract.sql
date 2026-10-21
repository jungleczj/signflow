begin;

select extensions.plan(20);

select extensions.has_function(
  'api', 'add_project_sign_with_placement',
  array[
    'bigint', 'bigint', 'text', 'text', 'text', 'boolean', 'text',
    'bigint', 'numeric', 'numeric', 'text', 'text', 'text'
  ],
  'PROJECT_SIGN_PLACEMENT_ADD_COMMAND_EXISTS'
);
select extensions.has_function(
  'api', 'upsert_project_sign_placement',
  array['bigint', 'bigint', 'bigint', 'bigint', 'numeric', 'numeric', 'text', 'text', 'text'],
  'PROJECT_SIGN_PLACEMENT_UPSERT_COMMAND_EXISTS'
);
select extensions.is(
  has_function_privilege(
    'anon',
    'api.add_project_sign_with_placement(bigint,bigint,text,text,text,boolean,text,bigint,numeric,numeric,text,text,text)',
    'EXECUTE'
  ),
  false,
  'PROJECT_SIGN_PLACEMENT_ADD_ANON_DENIED'
);
select extensions.is(
  has_function_privilege(
    'authenticated',
    'api.add_project_sign_with_placement(bigint,bigint,text,text,text,boolean,text,bigint,numeric,numeric,text,text,text)',
    'EXECUTE'
  ),
  true,
  'PROJECT_SIGN_PLACEMENT_ADD_AUTHENTICATED_ALLOWED'
);
select extensions.is(
  has_function_privilege(
    'anon',
    'api.upsert_project_sign_placement(bigint,bigint,bigint,bigint,numeric,numeric,text,text,text)',
    'EXECUTE'
  ),
  false,
  'PROJECT_SIGN_PLACEMENT_UPSERT_ANON_DENIED'
);
select extensions.is(
  has_function_privilege(
    'authenticated',
    'api.upsert_project_sign_placement(bigint,bigint,bigint,bigint,numeric,numeric,text,text,text)',
    'EXECUTE'
  ),
  true,
  'PROJECT_SIGN_PLACEMENT_UPSERT_AUTHENTICATED_ALLOWED'
);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  '52000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated', 'project-sign-placement@example.test', '',
  '{}'::jsonb, '{}'::jsonb, now(), now()
);

insert into app.organizations (name, slug)
values ('Project Sign Placement Contract', 'pgtap-project-sign-placement');

insert into app.organization_members (organization_id, user_id, role, status)
values (
  (select id from app.organizations where slug = 'pgtap-project-sign-placement'),
  '52000000-0000-0000-0000-000000000001',
  'owner',
  'active'
);

select set_config(
  'request.jwt.claim.sub',
  '52000000-0000-0000-0000-000000000001',
  true
);

select extensions.is(
  (
    select concat(project_id, ':', replayed)
    from api.create_project(
      jsonb_build_object(
        'organizationId', (
          select id::text from app.organizations where slug = 'pgtap-project-sign-placement'
        ),
        'actorUserId', '52000000-0000-0000-0000-000000000001',
        'idempotencyKey', 'project-sign-placement-create-1',
        'commandHash', 'sha256:project-sign-placement-create-1',
        'traceId', 'trace-project-sign-placement-create-1',
        'verticalKey', 'SIGNAGE',
        'origin', 'MANUAL',
        'originOpportunityId', null,
        'externalImportRef', null,
        'client', jsonb_build_object('name', 'Placement Client'),
        'project', jsonb_build_object('name', 'Placement Project', 'notes', ''),
        'site', jsonb_build_object(
          'addressLine1', '100 Congress Avenue',
          'city', 'Austin',
          'region', 'TX',
          'postalCode', '78701',
          'countryCode', 'US',
          'latitude', null,
          'longitude', null
        ),
        'contacts', '[]'::jsonb,
        'maps', jsonb_build_array(jsonb_build_object(
          'clientMapId', 'satellite',
          'type', 'SATELLITE',
          'label', 'Satellite',
          'assetHash', null
        )),
        'verticalPayload', jsonb_build_object(
          'surveyorUserIds', '[]'::jsonb,
          'surveyorRosterIds', '[]'::jsonb,
          'signs', '[]'::jsonb
        )
      )
    )
  ),
  (
    select concat(id, ':false')
    from app.projects
    where name = 'Placement Project'
  ),
  'PROJECT_SIGN_PLACEMENT_PROJECT_CREATED'
);

select extensions.is(
  (
    select concat(resulting_version, ':', replayed)
    from api.add_project_sign_with_placement(
      (select id from app.projects where name = 'Placement Project'),
      1,
      'West wall',
      '#C65A11',
      'WALL',
      true,
      'W',
      (select id from app.project_maps where label = 'Satellite'),
      0.25,
      0.75,
      'project-sign-placement-add-1',
      'sha256:project-sign-placement-add-1',
      'trace-project-sign-placement-add-1'
    )
  ),
  '2:false',
  'PROJECT_SIGN_PLACEMENT_ADD_APPLIES_ONCE'
);

select extensions.is(
  (
    select concat(resulting_version, ':', replayed)
    from api.add_project_sign_with_placement(
      (select id from app.projects where name = 'Placement Project'),
      1,
      'West wall',
      '#C65A11',
      'WALL',
      true,
      'W',
      (select id from app.project_maps where label = 'Satellite'),
      0.25,
      0.75,
      'project-sign-placement-add-1',
      'sha256:project-sign-placement-add-1',
      'trace-project-sign-placement-add-1'
    )
  ),
  '2:true',
  'PROJECT_SIGN_PLACEMENT_ADD_REPLAYS_WITHOUT_DUPLICATION'
);

select extensions.is(
  (select count(*) from signage.signs where name = 'West wall'),
  1::bigint,
  'PROJECT_SIGN_PLACEMENT_ADD_CREATES_ONE_SIGN'
);
select extensions.is(
  (
    select count(*)
    from signage.sign_map_pins as pin
    join signage.signs as sign on sign.organization_id = pin.organization_id and sign.id = pin.sign_id
    where sign.name = 'West wall'
  ),
  1::bigint,
  'PROJECT_SIGN_PLACEMENT_ADD_CREATES_ONE_PIN'
);
select extensions.is(
  (
    select jsonb_array_length(workspace -> 'signs')
    from (
      select api.project_workspace(
        '52000000-0000-0000-0000-000000000001',
        (select id from app.projects where name = 'Placement Project')
      ) as workspace
    ) as projected
  ),
  1,
  'PROJECT_SIGN_PLACEMENT_WORKSPACE_RETURNS_SAVED_SIGN'
);

select set_config(
  'signflow.project_sign_pin_id_before_move',
  (select pin.id::text from signage.sign_map_pins as pin
   join signage.signs as sign on sign.organization_id = pin.organization_id and sign.id = pin.sign_id
   where sign.name = 'West wall'),
  true
);

select extensions.is(
  (
    select concat(resulting_version, ':', replayed)
    from api.upsert_project_sign_placement(
      (select id from app.projects where name = 'Placement Project'),
      (select id from signage.signs where name = 'West wall'),
      (select id from app.project_maps where label = 'Satellite'),
      2,
      0.40,
      0.60,
      'project-sign-placement-move-1',
      'sha256:project-sign-placement-move-1',
      'trace-project-sign-placement-move-1'
    )
  ),
  '3:false',
  'PROJECT_SIGN_PLACEMENT_MOVE_APPLIES_ONCE'
);
select extensions.is(
  (
    select count(*)
    from signage.sign_map_pins as pin
    join signage.signs as sign on sign.organization_id = pin.organization_id and sign.id = pin.sign_id
    where sign.name = 'West wall'
  ),
  1::bigint,
  'PROJECT_SIGN_PLACEMENT_MOVE_UPDATES_WITHOUT_DUPLICATION'
);
select extensions.is(
  (
    select pin.id::text
    from signage.sign_map_pins as pin
    join signage.signs as sign on sign.organization_id = pin.organization_id and sign.id = pin.sign_id
    where sign.name = 'West wall'
  ),
  current_setting('signflow.project_sign_pin_id_before_move'),
  'PROJECT_SIGN_PLACEMENT_MOVE_RETAINS_ORIGINAL_PIN_ROW'
);
select extensions.is(
  (
    select concat(pin.x, ':', pin.y)
    from signage.sign_map_pins as pin
    join signage.signs as sign on sign.organization_id = pin.organization_id and sign.id = pin.sign_id
    where sign.name = 'West wall'
  ),
  '0.4000000:0.6000000',
  'PROJECT_SIGN_PLACEMENT_MOVE_PERSISTS_COORDINATES'
);

select extensions.is(
  (
    select concat(resulting_version, ':', replayed)
    from api.add_project_sign_with_placement(
      (select id from app.projects where name = 'Placement Project'),
      3,
      'South monument',
      '#2563EB',
      'MONUMENT',
      true,
      'S',
      (select id from app.project_maps where label = 'Satellite'),
      0.65,
      0.35,
      'project-sign-placement-add-2',
      'sha256:project-sign-placement-add-2',
      'trace-project-sign-placement-add-2'
    )
  ),
  '4:false',
  'PROJECT_SIGN_PLACEMENT_SECOND_SIGN_PERSISTS'
);
select extensions.is(
  (select count(*) from signage.signs where project_id = (select id from app.projects where name = 'Placement Project')),
  2::bigint,
  'PROJECT_SIGN_PLACEMENT_ALL_SIGNS_REMAIN'
);
select extensions.is(
  (
    select count(*)
    from signage.sign_map_pins
    where project_id = (select id from app.projects where name = 'Placement Project')
  ),
  2::bigint,
  'PROJECT_SIGN_PLACEMENT_ALL_PINS_REMAIN'
);
select extensions.is(
  (
    select count(*)
    from private.project_audit_events
    where project_id = (select id from app.projects where name = 'Placement Project')
      and action in ('SIGN_ADDED', 'SIGN_PLACEMENT_UPDATED')
  ),
  3::bigint,
  'PROJECT_SIGN_PLACEMENT_WRITES_AUDIT_EVENTS'
);

select * from extensions.finish();
rollback;
