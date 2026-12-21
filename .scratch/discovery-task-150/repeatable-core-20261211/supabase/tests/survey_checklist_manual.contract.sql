-- OUR DESIGN / UNVERIFIED: owner-only behavioral contract, NEVER run by an agent.
-- Even with ROLLBACK this executes real writes and consumes identity sequences.
-- Owner must approve the exact existing project/users first. No organizations,
-- Auth users, memberships, fixture projects or service-role sessions are created.
-- Run with psql -v project_id=<authorized existing project>
-- -v actor_id=<existing active allowed writer UUID>
-- -v viewer_id=<existing active viewer in project organization UUID>
-- -v inactive_id=<existing disabled member UUID>
-- -v other_project_id=<existing project outside actor's active memberships>
-- -v run_key=<owner-selected fresh opaque non-PII key> -f this-file
-- Do not print JWTs, user identities or project payloads into evidence/logs.
-- Required: migration applied by owner; database operator can SET ROLE authenticated.
\set ON_ERROR_STOP on
begin;
select set_config('checklist.project_id', :'project_id', true) as ignored \gset
select set_config('checklist.other_project_id', :'other_project_id', true) as ignored \gset
select set_config('checklist.actor_id', :'actor_id', true) as ignored \gset
select set_config('checklist.viewer_id', :'viewer_id', true) as ignored \gset
select set_config('checklist.inactive_id', :'inactive_id', true) as ignored \gset
select set_config('checklist.run_key', :'run_key', true) as ignored \gset
select set_config('request.jwt.claim.sub', :'actor_id', true) as ignored \gset
set local role authenticated;

do $$
declare
  p bigint := current_setting('checklist.project_id')::bigint;
  k text := current_setting('checklist.run_key');
  snapshot jsonb;
  first_result jsonb;
  next_result jsonb;
  replay jsonb;
  expected bigint;
  response_id bigint;
  survey_count bigint;
  project_version bigint;
begin
  select count(*) into survey_count from app.surveys where project_id = p;
  select version into project_version from app.projects where id = p;
  snapshot := api.read_project_survey_checklist(p);
  if (select count(*) from app.surveys where project_id = p) <> survey_count then
    raise exception 'CONTRACT: GET wrote a survey';
  end if;
  if snapshot ->> 'templateKey' <> 'signage.pm.default'
     or (snapshot ->> 'templateVersion')::bigint <> 1
     or jsonb_array_length(snapshot -> 'items') <> 3 then
    raise exception 'CONTRACT: approved defaults mismatch';
  end if;
  select (item ->> 'version')::bigint into expected
  from jsonb_array_elements(snapshot -> 'items') item where item ->> 'key' = 'facade_type';
  first_result := api.save_project_survey_check(p, 'facade_type', true, expected, k || ':true', k);
  select response.id into response_id from app.survey_responses response
    join app.surveys survey on survey.organization_id = response.organization_id and survey.id = response.survey_id
    join app.survey_template_items item on item.organization_id = response.organization_id and item.id = response.item_id
  where survey.project_id = p and item.item_key = 'facade_type';
  replay := api.save_project_survey_check(p, 'facade_type', true, expected, k || ':true', k);
  if replay -> 'item' <> first_result -> 'item' or replay ->> 'replayed' <> 'true' then
    raise exception 'CONTRACT: identical request did not replay';
  end if;
  begin
    perform api.save_project_survey_check(p, 'facade_type', false, expected, k || ':true', k);
    raise exception 'CONTRACT: conflicting payload accepted';
  exception when unique_violation then
    if sqlerrm <> 'IDEMPOTENCY_CONFLICT' then raise; end if;
  end;
  begin
    perform api.save_project_survey_check(p, 'facade_type', false, expected, k || ':stale', k);
    raise exception 'CONTRACT: stale response version accepted';
  exception when serialization_failure then
    if sqlerrm <> 'VERSION_CONFLICT' then raise; end if;
  end;
  next_result := api.save_project_survey_check(p, 'facade_type', false,
    (first_result #>> '{item,version}')::bigint, k || ':false', k);
  if next_result #>> '{item,checked}' <> 'false'
     or (next_result #>> '{item,version}')::bigint <> expected + 2
     or not exists (select 1 from app.survey_responses where id = response_id and checked = false) then
    raise exception 'CONTRACT: TRUE→FALSE failed to preserve response ID/version';
  end if;
  if (select version from app.projects where id = p) <> project_version then
    raise exception 'CONTRACT: checklist changed Project.version';
  end if;
  if (api.read_project_survey_checklist(p) #>> '{items,0,checked}') <> 'false' then
    raise exception 'CONTRACT: authoritative reread mismatch';
  end if;
  begin
    perform api.read_project_survey_checklist(current_setting('checklist.other_project_id')::bigint);
    raise exception 'CONTRACT: cross-tenant read accepted';
  exception when insufficient_privilege then
    if sqlerrm <> 'PROJECT_ACCESS_DENIED' then raise; end if;
  end;
  begin
    perform api.save_project_survey_check(current_setting('checklist.other_project_id')::bigint,
      'facade_type', true, 0, k || ':cross', k);
    raise exception 'CONTRACT: cross-tenant write accepted';
  exception when insufficient_privilege then
    if sqlerrm <> 'PROJECT_ACCESS_DENIED' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', current_setting('checklist.viewer_id'), true);
  if (api.read_project_survey_checklist(p) ->> 'canEdit') <> 'false' then
    raise exception 'CONTRACT: viewer advertised edit';
  end if;
  begin
    perform api.save_project_survey_check(p, 'facade_type', true, expected + 2, k || ':viewer', k);
    raise exception 'CONTRACT: viewer write accepted';
  exception when insufficient_privilege then
    if sqlerrm <> 'SURVEY_CHECKLIST_WRITE_FORBIDDEN' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', current_setting('checklist.inactive_id'), true);
  begin
    perform api.read_project_survey_checklist(p);
    raise exception 'CONTRACT: disabled membership read accepted';
  exception when insufficient_privilege then
    if sqlerrm <> 'PROJECT_ACCESS_DENIED' then raise; end if;
  end;
  begin
    perform api.save_project_survey_check(p, 'facade_type', true, expected + 2, k || ':inactive', k);
    raise exception 'CONTRACT: disabled membership write accepted';
  exception when insufficient_privilege then
    if sqlerrm <> 'PROJECT_ACCESS_DENIED' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', current_setting('checklist.actor_id'), true);
end;
$$;
reset role;

do $$
declare
  table_name text;
  signature text;
  survey_row app.surveys%rowtype;
begin
  foreach table_name in array array['survey_templates', 'survey_template_versions', 'survey_template_items', 'surveys', 'survey_responses'] loop
    if not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'app' and c.relname = table_name and c.relrowsecurity and c.relforcerowsecurity)
      or has_table_privilege('authenticated', 'app.' || table_name, 'INSERT,UPDATE,DELETE') then
      raise exception 'CONTRACT: RLS/direct-write grants failed';
    end if;
  end loop;
  foreach signature in array array[
    'api.read_project_survey_checklist(bigint)',
    'private.authenticated_read_project_survey_checklist(bigint)',
    'api.save_project_survey_check(bigint,text,boolean,bigint,text,text)',
    'private.authenticated_save_project_survey_check(bigint,text,boolean,bigint,text,text)'
  ] loop
    if not has_function_privilege('authenticated', signature, 'EXECUTE')
      or has_function_privilege('anon', signature, 'EXECUTE')
      or has_function_privilege('service_role', signature, 'EXECUTE') then
      raise exception 'CONTRACT: precise runtime/wrapper grant mismatch';
    end if;
  end loop;
  select * into survey_row from app.surveys where project_id = current_setting('checklist.project_id')::bigint;
  begin
    update app.survey_template_versions set version = version + 1
    where organization_id = survey_row.organization_id and id = survey_row.template_version_id;
    raise exception 'CONTRACT: published template version mutable';
  exception when object_not_in_prerequisite_state then
    if sqlerrm <> 'SURVEY_TEMPLATE_IMMUTABLE' then raise; end if;
  end;
  begin
    update app.survey_template_items set label = 'prohibited mutation'
    where organization_id = survey_row.organization_id and template_version_id = survey_row.template_version_id;
    raise exception 'CONTRACT: published template items mutable';
  exception when object_not_in_prerequisite_state then
    if sqlerrm <> 'SURVEY_TEMPLATE_IMMUTABLE' then raise; end if;
  end;
end;
$$;
rollback;

-- Additional OWNER-ONLY concurrent initialization protocol (UNVERIFIED until run):
-- Choose an existing authorized project whose checklist is unanswered; GET must
-- confirm all versions=0. Two owner-controlled sessions use the SAME approved
-- active actor and project; SET LOCAL ROLE authenticated and jwt.claim.sub.
-- Session A BEGIN; save facade_type TRUE expected0 with fresh key; hold transaction.
-- Session B BEGIN; save power_source TRUE expected0 with another fresh key.
-- B must block on the project lock. Owner COMMIT A, then B succeeds; COMMIT B.
-- Verify exactly one survey for organization/project/template, one template version,
-- three items, distinct response items. Repeat on TWO existing projects in the same
-- organization with previously uninitialized default template to exercise shared
-- template initialization lock. No synthetic project or template fixtures allowed.
-- Concurrency COMMIT writes remain real authorized project data; capture scoped
-- counts only and restore checkbox states via new save commands if owner requests.
--
-- Composite FK wrong-version protocol (UNVERIFIED if no existing alternate version):
-- Owner identifies existing survey and item from another immutable template version
-- in the SAME organization. Scoped attempt to insert a response using that item and
-- the survey's bound version must raise foreign_key_violation; use a savepoint and
-- rollback only that attempted insert. Cross-organization item must also be denied.
-- Do not create template fixture versions only to manufacture passing evidence.
-- Roll forward only: if owner deployment/behavior fails, append corrected schema
-- and a NEW migration, review, dry-run, manually apply; never edit deployed history.
