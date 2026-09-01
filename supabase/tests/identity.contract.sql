begin;

select extensions.plan(12);

select extensions.has_schema('app');
select extensions.has_schema('private');
select extensions.has_extension('postgis');
select extensions.has_table('app', 'profiles');
select extensions.has_table('app', 'organizations');
select extensions.has_table('app', 'organization_members');
select extensions.col_is_pk('app', 'profiles', 'id');
select extensions.col_is_pk('app', 'organizations', 'id');
select extensions.col_is_pk('app', 'organization_members', 'id');
select extensions.has_index(
  'app',
  'organization_members',
  'organization_members_user_status_org_idx'
);
select extensions.has_function('private', 'has_active_membership', array['bigint']);
select extensions.has_function(
  'private',
  'has_organization_role',
  array['bigint', 'text[]']
);

select * from extensions.finish();
rollback;
