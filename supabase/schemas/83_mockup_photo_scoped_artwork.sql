-- Newly photo-scoped assets cannot be used to start a mockup for another photo.
create function private.enforce_mockup_artwork_photo_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from signage.photo_artwork_assignments as assignment
    where assignment.organization_id = new.organization_id
      and assignment.project_id = new.project_id
      and assignment.sign_id = new.sign_id
      and assignment.artwork_version_id = new.artwork_version_id
  ) and not exists (
    select 1 from signage.photo_artwork_assignments as assignment
    where assignment.organization_id = new.organization_id
      and assignment.project_id = new.project_id
      and assignment.sign_id = new.sign_id
      and assignment.photo_version_id = new.photo_version_id
      and assignment.artwork_version_id = new.artwork_version_id
  ) then
    raise exception using errcode = '23514', message = 'MOCKUP_ARTWORK_PHOTO_MISMATCH';
  end if;
  return new;
end;
$$;
revoke all on function private.enforce_mockup_artwork_photo_scope()
  from public, anon, authenticated, service_role;

create trigger mockup_generation_artwork_photo_scope
  before insert on signage.mockup_generation_jobs
  for each row execute function private.enforce_mockup_artwork_photo_scope();
create trigger sign_concept_artwork_photo_scope
  before insert on signage.sign_concept_versions
  for each row execute function private.enforce_mockup_artwork_photo_scope();
