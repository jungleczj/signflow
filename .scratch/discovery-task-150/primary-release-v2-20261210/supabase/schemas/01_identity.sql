create table app.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_not_blank check (
    display_name is null or btrim(display_name) <> ''
  ),
  constraint profiles_status_check check (status in ('active', 'disabled'))
);

create table app.organizations (
  id bigint generated always as identity primary key,
  name text not null,
  slug text not null,
  timezone text not null default 'UTC',
  currency text not null default 'USD',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  constraint organizations_name_not_blank check (btrim(name) <> ''),
  constraint organizations_slug_format check (
    slug = lower(slug)
    and slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
  ),
  constraint organizations_currency_iso check (currency ~ '^[A-Z]{3}$'),
  constraint organizations_status_check check (status in ('active', 'disabled')),
  constraint organizations_version_positive check (version > 0),
  constraint organizations_slug_unique unique (slug)
);

create table app.organization_members (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete restrict,
  role text not null,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  constraint organization_members_role_check check (
    role in ('owner', 'admin', 'sales', 'estimator', 'designer', 'surveyor', 'viewer')
  ),
  constraint organization_members_status_check check (status in ('active', 'disabled')),
  constraint organization_members_version_positive check (version > 0),
  constraint organization_members_org_user_unique unique (organization_id, user_id)
);

create index organization_members_user_status_org_idx
on app.organization_members (user_id, status, organization_id);

create index organization_members_organization_id_idx
on app.organization_members (organization_id);

alter table app.profiles enable row level security;
alter table app.profiles force row level security;
alter table app.organizations enable row level security;
alter table app.organizations force row level security;
alter table app.organization_members enable row level security;
alter table app.organization_members force row level security;
