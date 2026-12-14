-- source: supabase/schemas/200_mockup_three_automatic_refinements.sql
-- A generation may automatically refine at most three times. Derive the count
-- from immutable server-created parent links, not browser state or client input.
-- Manual refinement is a separate paid action and never resets the free chain.
create or replace function private.mockup_auto_refinement_available(p_job_id bigint,p_actor_user_id uuid)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare j signage.mockup_generation_jobs%rowtype;
 cursor_job signage.mockup_generation_jobs%rowtype;
 parent_job signage.mockup_generation_jobs%rowtype;
 refinements integer:=0;
begin
 select * into j from signage.mockup_generation_jobs where id=p_job_id;
 if not found then return false;end if;
 cursor_job:=j;
 while cursor_job.manifest ? 'refinement' loop
  if cursor_job.manifest#>>'{refinement,trigger}' is distinct from 'AUTOMATIC'
   or coalesce(cursor_job.manifest#>>'{refinement,parentJobId}','') !~ '^[1-9][0-9]{0,17}$'
   or refinements>=3 then return false;end if;
  refinements:=refinements+1;
  select * into parent_job from signage.mockup_generation_jobs
   where id=(cursor_job.manifest#>>'{refinement,parentJobId}')::bigint
    and id<cursor_job.id and organization_id=j.organization_id
    and project_id=j.project_id and sign_id=j.sign_id and photo_version_id=j.photo_version_id
    and cleanup_version_id is not distinct from j.cleanup_version_id
    and actor_user_id=j.actor_user_id;
  if not found then return false;end if;
  cursor_job:=parent_job;
 end loop;
 return coalesce(refinements<3 and cursor_job.manifest->>'deliveryPolicy'='BROWSER_REFINE_V1'
  and cursor_job.cancellation_request is null
  and j.actor_user_id=p_actor_user_id and j.status in ('SUCCEEDED','MANUAL_REVIEW')
  and (j.day_result is not null or j.night_result is not null)
  and j.cancellation_request is null
  and private.mockup_generation_source_is_current(j.organization_id,j.project_id,j.sign_id,j.photo_version_id,j.cleanup_version_id)
  and private.mockup_artwork_is_active_for_photo(j.organization_id,j.project_id,j.sign_id,j.photo_version_id,j.artwork_version_id)
  and private.mockup_refinement_required(j.id)<>jsonb_build_object('day',false,'night',false)
  and not exists(select 1 from signage.mockup_generation_jobs newer where newer.organization_id=j.organization_id
   and newer.project_id=j.project_id and newer.sign_id=j.sign_id and newer.photo_version_id=j.photo_version_id and newer.id>j.id),false);
end;
$$;
revoke all on function private.mockup_auto_refinement_available(bigint,uuid) from public,anon,authenticated,service_role;
