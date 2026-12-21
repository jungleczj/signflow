begin;

select extensions.plan(12);

select extensions.has_schema('app');
select extensions.has_schema('private');
select extensions.has_extension('postgis');
select extensions.has_table('app', 'profiles', 'IDENTITY_PROFILES_TABLE_EXISTS');
select extensions.has_table('app', 'organizations', 'IDENTITY_ORGANIZATIONS_TABLE_EXISTS');
select extensions.has_table('app', 'organization_members', 'IDENTITY_MEMBERSHIPS_TABLE_EXISTS');
select extensions.col_is_pk('app', 'profiles', 'id', 'IDENTITY_PROFILES_ID_PRIMARY_KEY');
select extensions.col_is_pk('app', 'organizations', 'id', 'IDENTITY_ORGANIZATIONS_ID_PRIMARY_KEY');
select extensions.col_is_pk('app', 'organization_members', 'id', 'IDENTITY_MEMBERSHIPS_ID_PRIMARY_KEY');
select extensions.has_index(
  'app',
  'organization_members',
  'organization_members_user_status_org_idx',
  'IDENTITY_MEMBERSHIP_LOOKUP_INDEX_EXISTS'
);
select extensions.has_function(
  'private', 'has_active_membership', array['bigint'],
  'IDENTITY_ACTIVE_MEMBERSHIP_FUNCTION_EXISTS'
);
select extensions.has_function(
  'private',
  'has_organization_role',
  array['bigint', 'text[]'],
  'IDENTITY_ORGANIZATION_ROLE_FUNCTION_EXISTS'
);

select * from extensions.finish();
rollback;
