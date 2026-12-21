begin;

select extensions.plan(30);

select extensions.has_table('app', 'entity_match_candidates', 'ENTITY_CANDIDATES_TABLE_EXISTS');
select extensions.has_table('app', 'opportunity_score_versions', 'SCORE_VERSIONS_TABLE_EXISTS');
select extensions.has_table('app', 'entity_suppressions', 'SUPPRESSIONS_TABLE_EXISTS');
select extensions.has_table('app', 'opportunity_operation_events', 'OPERATION_AUDIT_TABLE_EXISTS');
select extensions.has_function(
  'private', 'apply_opportunity_operation',
  array['bigint','bigint','uuid','text','bigint','uuid','text','timestamp with time zone','text','text','text'],
  'OPERATION_FUNCTION_EXISTS'
);
select extensions.has_function(
  'private', 'suppress_opportunity',
  array['bigint','bigint','uuid','bigint','text','text','text','text'],
  'SUPPRESSION_FUNCTION_EXISTS'
);

select extensions.ok(
  (select relrowsecurity and relforcerowsecurity from pg_class where oid='app.entity_match_candidates'::regclass),
  'ENTITY_CANDIDATES_FORCE_RLS'
);
select extensions.ok(
  (select relrowsecurity and relforcerowsecurity from pg_class where oid='app.opportunity_score_versions'::regclass),
  'SCORE_VERSIONS_FORCE_RLS'
);
select extensions.ok(
  (select relrowsecurity and relforcerowsecurity from pg_class where oid='app.entity_suppressions'::regclass),
  'SUPPRESSIONS_FORCE_RLS'
);
select extensions.ok(
  (select relrowsecurity and relforcerowsecurity from pg_class where oid='app.opportunity_operation_events'::regclass),
  'OPERATION_EVENTS_FORCE_RLS'
);

select extensions.has_trigger(
  'app', 'opportunity_score_versions', 'opportunity_score_versions_immutable',
  'SCORE_VERSION_IMMUTABILITY_TRIGGER_EXISTS'
);
select extensions.has_trigger(
  'app', 'entity_suppressions', 'entity_suppressions_immutable',
  'SUPPRESSION_IMMUTABILITY_TRIGGER_EXISTS'
);
select extensions.is(
  (select count(*) from private.opportunity_score_policies where version = 'phase1-v1'),
  1::bigint,
  'PHASE1_SCORE_POLICY_INSTALLED'
);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  (
    '41000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'review-alpha@example.test', '',
    '{}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '42000000-0000-0000-0000-000000000002',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'review-beta@example.test', '',
    '{}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '43000000-0000-0000-0000-000000000003',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'review-disabled@example.test', '',
    '{}'::jsonb, '{}'::jsonb, now(), now()
  );

insert into app.organizations (name, slug)
values ('Review Alpha', 'pgtap-review-alpha'), ('Review Beta', 'pgtap-review-beta');

insert into app.organization_members (organization_id, user_id, role, status)
values
  (
    (select id from app.organizations where slug='pgtap-review-alpha'),
    '41000000-0000-0000-0000-000000000001', 'owner', 'active'
  ),
  (
    (select id from app.organizations where slug='pgtap-review-beta'),
    '42000000-0000-0000-0000-000000000002', 'owner', 'active'
  ),
  (
    (select id from app.organizations where slug='pgtap-review-alpha'),
    '43000000-0000-0000-0000-000000000003', 'viewer', 'disabled'
  );

insert into app.opportunities (organization_id, business_name)
values
  ((select id from app.organizations where slug='pgtap-review-alpha'), 'Review Assign'),
  ((select id from app.organizations where slug='pgtap-review-alpha'), 'Review Suppress'),
  ((select id from app.organizations where slug='pgtap-review-alpha'), 'Review Cycle A'),
  ((select id from app.organizations where slug='pgtap-review-alpha'), 'Review Cycle B'),
  ((select id from app.organizations where slug='pgtap-review-alpha'), 'Review Rejected'),
  ((select id from app.organizations where slug='pgtap-review-alpha'), 'Review Merged'),
  ((select id from app.organizations where slug='pgtap-review-beta'), 'Review Cross Tenant');

select extensions.is(
  (
    select concat(resulting_version, ':', case when replayed then 'true' else 'false' end)
    from private.apply_opportunity_operation(
      (select id from app.organizations where slug='pgtap-review-alpha'),
      (select id from app.opportunities where business_name='Review Assign'),
      '41000000-0000-0000-0000-000000000001', 'ASSIGN', 1,
      '41000000-0000-0000-0000-000000000001', null, null,
      'review-assign-1', 'sha256:review-assign-1', 'trace-review-assign-1'
    )
  ),
  '2:false',
  'ASSIGNMENT_APPLIES_ONCE'
);

select extensions.is(
  (
    select concat(version, ':', assignee_user_id, ':', (
      select count(*) from app.opportunity_operation_events where idempotency_key='review-assign-1'
    ))
    from app.opportunities where business_name='Review Assign'
  ),
  '2:41000000-0000-0000-0000-000000000001:1',
  'ASSIGNMENT_STATE_AND_AUDIT_PERSIST'
);

select extensions.is(
  (
    select concat(resulting_version, ':', case when replayed then 'true' else 'false' end)
    from private.apply_opportunity_operation(
      (select id from app.organizations where slug='pgtap-review-alpha'),
      (select id from app.opportunities where business_name='Review Assign'),
      '41000000-0000-0000-0000-000000000001', 'ASSIGN', 1,
      '41000000-0000-0000-0000-000000000001', null, null,
      'review-assign-1', 'sha256:review-assign-1', 'trace-review-assign-1'
    )
  ),
  '2:true',
  'ASSIGNMENT_REPLAY_HAS_NO_SECOND_EFFECT'
);

select extensions.throws_like(
  $$select * from private.apply_opportunity_operation(
    (select id from app.organizations where slug='pgtap-review-alpha'),
    (select id from app.opportunities where business_name='Review Assign'),
    '41000000-0000-0000-0000-000000000001', 'ASSIGN', 1,
    '41000000-0000-0000-0000-000000000001', null, null,
    'review-assign-1', 'sha256:changed', 'trace-review-assign-conflict'
  )$$,
  '%IDEMPOTENCY_CONFLICT%',
  'ASSIGNMENT_IDEMPOTENCY_CONFLICT_REJECTED'
);

select extensions.throws_like(
  $$select * from private.apply_opportunity_operation(
    (select id from app.organizations where slug='pgtap-review-alpha'),
    (select id from app.opportunities where business_name='Review Assign'),
    '41000000-0000-0000-0000-000000000001', 'ASSIGN', 1,
    '41000000-0000-0000-0000-000000000001', null, null,
    'review-assign-stale', 'sha256:review-assign-stale', 'trace-review-assign-stale'
  )$$,
  '%VERSION_CONFLICT%',
  'ASSIGNMENT_STALE_VERSION_REJECTED'
);

select extensions.throws_like(
  $$select * from private.apply_opportunity_operation(
    (select id from app.organizations where slug='pgtap-review-alpha'),
    (select id from app.opportunities where business_name='Review Assign'),
    '41000000-0000-0000-0000-000000000001', 'ASSIGN', 2,
    '43000000-0000-0000-0000-000000000003', null, null,
    'review-assign-disabled', 'sha256:review-assign-disabled', 'trace-review-assign-disabled'
  )$$,
  '%ASSIGNMENT_INVALID%',
  'DISABLED_ASSIGNEE_REJECTED'
);

select extensions.is(
  (
    select concat(resulting_version, ':', case when replayed then 'true' else 'false' end)
    from private.apply_opportunity_operation(
      (select id from app.organizations where slug='pgtap-review-alpha'),
      (select id from app.opportunities where business_name='Review Assign'),
      '41000000-0000-0000-0000-000000000001', 'SET_NEXT_ACTION', 2,
      null, 'Call property manager', '2026-09-04T15:00:00Z',
      'review-next-1', 'sha256:review-next-1', 'trace-review-next-1'
    )
  ),
  '3:false',
  'NEXT_ACTION_APPLIES_WITH_VERSION_INCREMENT'
);

select extensions.is(
  (
    select concat(resulting_version, ':', case when replayed then 'true' else 'false' end)
    from private.suppress_opportunity(
      (select id from app.organizations where slug='pgtap-review-alpha'),
      (select id from app.opportunities where business_name='Review Suppress'),
      '41000000-0000-0000-0000-000000000001', 1,
      'Public record belongs to an existing customer',
      'review-suppress-1', 'sha256:review-suppress-1', 'trace-review-suppress-1'
    )
  ),
  '2:false',
  'SUPPRESSION_APPLIES_ONCE'
);

select extensions.is(
  (
    with replay as (
      select * from private.suppress_opportunity(
        (select id from app.organizations where slug='pgtap-review-alpha'),
        (select id from app.opportunities where business_name='Review Suppress'),
        '41000000-0000-0000-0000-000000000001', 1,
        'Public record belongs to an existing customer',
        'review-suppress-1', 'sha256:review-suppress-1', 'trace-review-suppress-1'
      )
    )
    select concat(resulting_version, ':', case when replayed then 'true' else 'false' end, ':', (
      select count(*) from app.entity_suppressions where idempotency_key='review-suppress-1'
    ), ':', (
      select count(*) from app.opportunity_review_events where idempotency_key='review-suppress-1'
    )) from replay
  ),
  '2:true:1:1',
  'SUPPRESSION_REPLAY_HAS_ONE_SUPPRESSION_AND_AUDIT'
);

select extensions.throws_like(
  $$select * from private.apply_opportunity_operation(
    (select id from app.organizations where slug='pgtap-review-alpha'),
    (select id from app.opportunities where business_name='Review Suppress'),
    '41000000-0000-0000-0000-000000000001', 'SET_NEXT_ACTION', 2,
    null, 'Should not run', '2026-09-04T15:00:00Z',
    'review-suppressed-next', 'sha256:review-suppressed-next', 'trace-review-suppressed-next'
  )$$,
  '%SUPPRESSION_ACTIVE%',
  'SUPPRESSION_BLOCKS_FOLLOW_UP_OPERATION'
);

update app.opportunities
set stage = 'REJECTED'
where business_name = 'Review Rejected';

select extensions.throws_like(
  $$select * from private.apply_opportunity_operation(
    (select id from app.organizations where slug='pgtap-review-alpha'),
    (select id from app.opportunities where business_name='Review Rejected'),
    '41000000-0000-0000-0000-000000000001', 'ASSIGN', 1,
    '41000000-0000-0000-0000-000000000001', null, null,
    'review-terminal-assign', 'sha256:review-terminal-assign', 'trace-review-terminal-assign'
  )$$,
  '%OPPORTUNITY_TERMINAL%',
  'REJECTED_OPPORTUNITY_ASSIGNMENT_REJECTED'
);

update app.opportunities
set stage = 'MERGED',
    merged_into_opportunity_id = (
      select id from app.opportunities where business_name = 'Review Cycle B'
    )
where business_name = 'Review Merged';

select extensions.throws_like(
  $$select * from private.apply_opportunity_operation(
    (select id from app.organizations where slug='pgtap-review-alpha'),
    (select id from app.opportunities where business_name='Review Merged'),
    '41000000-0000-0000-0000-000000000001', 'SET_NEXT_ACTION', 1,
    null, 'Should not run', '2026-09-04T15:00:00Z',
    'review-terminal-next', 'sha256:review-terminal-next', 'trace-review-terminal-next'
  )$$,
  '%OPPORTUNITY_TERMINAL%',
  'MERGED_OPPORTUNITY_NEXT_ACTION_REJECTED'
);

insert into app.opportunity_score_versions (
  organization_id, opportunity_id, policy_version, intent_score, timing_score,
  fit_score, reachability_score, corroboration_score, penalty_score, total_score,
  bucket, input_signal_ids, input_hash
)
values (
  (select id from app.organizations where slug='pgtap-review-alpha'),
  (select id from app.opportunities where business_name='Review Assign'),
  'phase1-v1', 40, 20, 15, 6, 10, 3, 88, 'HOT', array[1::bigint], 'sha256:review-score-1'
);

select extensions.throws_like(
  $$update app.opportunity_score_versions set total_score=87 where input_hash='sha256:review-score-1'$$,
  '%SCORE_VERSION_IMMUTABLE%',
  'SCORE_VERSION_UPDATE_REJECTED'
);

select extensions.throws_like(
  $$delete from app.entity_suppressions where idempotency_key='review-suppress-1'$$,
  '%SUPPRESSION_IMMUTABLE%',
  'SUPPRESSION_DELETE_REJECTED'
);

select extensions.throws_like(
  $$select * from private.apply_opportunity_operation(
    (select id from app.organizations where slug='pgtap-review-alpha'),
    (select id from app.opportunities where business_name='Review Cross Tenant'),
    '41000000-0000-0000-0000-000000000001', 'ASSIGN', 1,
    '41000000-0000-0000-0000-000000000001', null, null,
    'review-cross-tenant', 'sha256:review-cross-tenant', 'trace-review-cross-tenant'
  )$$,
  '%OPPORTUNITY_NOT_FOUND%',
  'CROSS_TENANT_OPERATION_REJECTED'
);

update app.opportunities
set stage='MERGED', merged_into_opportunity_id=(
  select id from app.opportunities where business_name='Review Cycle B'
)
where business_name='Review Cycle A';

select extensions.throws_like(
  $$update app.opportunities
    set stage='MERGED', merged_into_opportunity_id=(
      select id from app.opportunities where business_name='Review Cycle A'
    )
    where business_name='Review Cycle B'$$,
  '%MERGE_CYCLE_REJECTED%',
  'MERGE_CYCLE_REJECTED'
);

select extensions.throws_like(
  $$insert into app.opportunity_review_events (
    organization_id, opportunity_id, actor_user_id, action, from_stage, to_stage,
    expected_version, resulting_version, reason, idempotency_key, command_hash, trace_id
  ) values (
    (select id from app.organizations where slug='pgtap-review-alpha'),
    (select id from app.opportunities where business_name='Review Assign'),
    '41000000-0000-0000-0000-000000000001', 'REJECT', 'NEW', 'REJECTED',
    1, 2, null, 'review-reason-required', 'sha256:review-reason-required', 'trace-review-reason-required'
  )$$,
  '%opportunity_review_reason_required%',
  'REJECT_REASON_REQUIRED'
);

select * from extensions.finish();
rollback;
