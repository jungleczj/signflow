-- PRODUCT OWNER / AUTHORIZED DATABASE OPERATOR ONLY.
-- The development agent must not execute this file against the cloud project.
-- Apply the reviewed forward migrations first, in the order documented in
-- cloud-migration-runbook.md. This statement creates only the private Storage
-- bucket required by those migrations' existing RLS policies.

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'project-assets',
  'project-assets',
  false,
  12582912,
  array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']::text[]
)
on conflict (id) do nothing;
