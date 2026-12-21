-- Shared-public research projection. Raw response snapshots remain immutable.
-- No tenant, public Data API, source activation or notification capability.
create table private.discovery_scan_checkpoints (
  scope_key text primary key check (scope_key ~ '^[a-f0-9]{64}$'),
  source_id bigint not null references private.discovery_source_catalog(id) on delete restrict,
  region_id bigint not null references private.discovery_regions(id) on delete restrict,
  stream text not null check (stream = 'APPLICATIONS'),
  revision bigint not null check (revision > 0),
  completed_through timestamptz not null,
  last_full_scan timestamptz not null,
  window_from date not null,
  window_through date not null,
  page_record_ids bigint[] not null,
  page_context jsonb not null check (jsonb_typeof(page_context) = 'array'
    and jsonb_array_length(page_context) between 1 and 60),
  candidate_lead_ids bigint[] not null default '{}'::bigint[],
  source_configuration_hash text not null check (source_configuration_hash ~ '^sha256:[a-f0-9]{64}$'),
  actor_key text not null check (actor_key ~ '^system:[A-Za-z0-9_.:-]+$'),
  idempotency_key text not null check (length(idempotency_key) between 1 and 180),
  command_hash text not null check (command_hash ~ '^sha256:[a-f0-9]{64}$'),
  organization_scope text not null check (organization_scope = 'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'),
  updated_at timestamptz not null default statement_timestamp(),
  unique (source_id, region_id, stream),
  check (last_full_scan <= completed_through and completed_through <= updated_at),
  check (window_from < window_through),
  check (cardinality(page_record_ids) between 1 and 60 and 0 < all(page_record_ids)
    and array_position(page_record_ids, null) is null),
  check (cardinality(candidate_lead_ids) between 0 and 50 and 0 < all(candidate_lead_ids)
    and array_position(candidate_lead_ids, null) is null)
);

-- Decode original response arrays for private binding guards, never a Data API.
create function private.discovery_application_response_rows(p_body text)
returns jsonb
language plpgsql immutable security invoker
set search_path = ''
as $$
declare data jsonb;
begin
  data := convert_from(decode(p_body,'base64'),'UTF8')::jsonb;
  if jsonb_typeof(data) = 'array' then
    return data;
  elsif jsonb_typeof(data->'features') = 'array' then
    return jsonb_path_query_array(data,'$.features[*].attributes');
  end if;
  raise exception 'CHECKPOINT_SOURCE_RESPONSE_SHAPE';
end;
$$;

create function private.guard_discovery_scan_checkpoint()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  s private.discovery_source_catalog%rowtype;
  r private.discovery_records%rowtype;
  region_key text;
  expected_scope text;
  v_id bigint;
  v_index integer := 0;
  context jsonb;
  body jsonb;
  response_rows jsonb;
  all_rows jsonb := '[]'::jsonb;
  parent_rows jsonb;
  old_row jsonb;
  current_row jsonb;
  row_matches integer;
  current_lead private.discovery_leads%rowtype;
  parent_source text;
  last_terminal boolean := false;
  terminal boolean;
  slice_day date;
  last_slice_day date;
  max_observed timestamptz;
begin
  if tg_op = 'DELETE' then
    raise exception 'CHECKPOINT_DELETE_FORBIDDEN';
  end if;
  if tg_op = 'UPDATE' then
    if new.idempotency_key = old.idempotency_key then
      if new.command_hash is distinct from old.command_hash then
        raise exception 'CHECKPOINT_IDEMPOTENCY_DRIFT';
      end if;
      raise exception 'CHECKPOINT_REPLAY_REQUIRES_EXISTING_RECEIPT';
    end if;
    if row(new.scope_key,new.source_id,new.region_id,new.stream,new.source_configuration_hash,new.organization_scope)
      is distinct from row(old.scope_key,old.source_id,old.region_id,old.stream,old.source_configuration_hash,old.organization_scope) then
      raise exception 'CHECKPOINT_SCOPE_IMMUTABLE';
    end if;
    if new.revision <> old.revision + 1 then
      raise exception 'CHECKPOINT_REVISION_REQUIRED';
    end if;
    if new.completed_through < old.completed_through or new.last_full_scan < old.last_full_scan then
      raise exception 'CHECKPOINT_REGRESSION';
    end if;
  elsif new.revision <> 1 then
    raise exception 'CHECKPOINT_REVISION_REQUIRED';
  end if;
  if new.completed_through > clock_timestamp() or new.updated_at > clock_timestamp()
    or new.window_through > (new.completed_through at time zone 'UTC')::date + 1 then
    raise exception 'CHECKPOINT_FUTURE_BOUNDARY';
  end if;
  if exists(select 1 from private.discovery_scan_receipts q where q.idempotency_key=new.idempotency_key) then
    raise exception 'CHECKPOINT_REPLAY_REQUIRES_EXISTING_RECEIPT';
  end if;
  -- These two reference tables are immutable and service_role has no UPDATE
  -- ACL on them. Row-lock SELECT would wrongly require that extra privilege.
  select * into strict s from private.discovery_source_catalog where id=new.source_id;
  if s.source_kind <> 'APPLICATION' or s.status not in ('VERIFIED','ACTIVE')
    or s.permission_status not in ('PUBLIC_READ','APPROVED')
    or s.api_endpoint is null or s.api_endpoint !~ '^https://'
    or s.configuration #>> '{scanRecipe,stream}' is distinct from 'APPLICATIONS'
    or exists (select 1 from private.discovery_source_catalog z
      where z.source_key=s.source_key and z.source_version>s.source_version)
    or new.source_configuration_hash is distinct from 'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex') then
    raise exception 'CHECKPOINT_SOURCE_NOT_CURRENT';
  end if;
  select x.region_key into strict region_key from private.discovery_regions x where x.id=new.region_id for share;
  expected_scope := encode(sha256(convert_to(format(
    '{"region_key":%s,"source_key":%s,"source_version":%s,"stream":%s}',
    to_json(region_key)::text,to_json(s.source_key)::text,s.source_version,to_json(new.stream)::text),'UTF8')),'hex');
  if new.scope_key is distinct from expected_scope then
    raise exception 'CHECKPOINT_SCOPE_KEY_MISMATCH';
  end if;
  perform 1 from private.discovery_region_source_routes where source_id=s.id
    and region_id=new.region_id and purpose='DISCOVER' for share;
  if not found then
    raise exception 'CHECKPOINT_DISCOVERY_ROUTE_REQUIRED';
  end if;
  if cardinality(new.page_record_ids) <> (select count(distinct x) from unnest(new.page_record_ids) x)
    or cardinality(new.candidate_lead_ids) <> (select count(distinct x) from unnest(new.candidate_lead_ids) x)
    or jsonb_array_length(new.page_context) <> cardinality(new.page_record_ids) then
    raise exception 'CHECKPOINT_DUPLICATE_BINDING';
  end if;
  foreach v_id in array new.page_record_ids loop
    v_index := v_index + 1;
    context := new.page_context->(v_index-1);
    select * into strict r from private.discovery_records where id=v_id;
    if r.source_id <> s.id or r.permission_status not in ('PUBLIC_READ','APPROVED')
      or r.observed_at > new.completed_through
      or r.raw_payload->>'kind' is distinct from 'DISCOVERY_APPLICATION_PAGE_V1'
      or r.raw_payload->>'scopeKey' is distinct from new.scope_key
      or r.raw_payload->>'sourceKey' is distinct from s.source_key
      or r.raw_payload->>'sourceVersion' is distinct from s.source_version::text
      or r.raw_payload->>'regionKey' is distinct from region_key
      or r.raw_payload->>'stream' is distinct from new.stream
      or context->>'recordId' is distinct from v_id::text
      or context->>'pageIndex' is distinct from v_index::text
      or context->>'windowFrom' is distinct from new.window_from::text
      or context->>'windowThrough' is distinct from new.window_through::text
      or (context->>'observedAt')::timestamptz < r.observed_at
      or (context->>'observedAt')::timestamptz > new.completed_through
      or context->>'observedAt' is null
      or r.raw_payload->>'sourceConfigurationHash' is distinct from new.source_configuration_hash
      or r.raw_payload->>'httpStatus' is distinct from '200'
      or r.raw_payload->>'method' is distinct from 'GET'
      or r.raw_payload->>'queryHash' is distinct from 'sha256:'||encode(sha256(convert_to(r.source_url,'UTF8')),'hex')
      or left(r.source_url,length(s.api_endpoint)+1) is distinct from s.api_endpoint||'?'
      or r.raw_hash is distinct from 'sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex') then
      raise exception 'CHECKPOINT_PAGE_BINDING';
    end if;
    max_observed := greatest(max_observed,(context->>'observedAt')::timestamptz);
    body := convert_from(decode(r.raw_payload->>'body','base64'),'UTF8')::jsonb;
    response_rows := private.discovery_application_response_rows(r.raw_payload->>'body');
    if exists(select 1 from jsonb_array_elements(response_rows) x where jsonb_typeof(x) <> 'object')
      or jsonb_array_length(response_rows) > 100 then
      raise exception 'CHECKPOINT_PAGE_RESPONSE_SHAPE';
    end if;
    all_rows := all_rows || response_rows;
    terminal := jsonb_array_length(response_rows) < 100
      and coalesce((body->>'exceededTransferLimit')::boolean,false) = false;
    if s.configuration #>> '{scanRecipe,dateSliceDays}' = '1' then
      slice_day := (context->>'sliceSince')::date;
      if slice_day is null or (context->>'sliceThrough')::date is distinct from slice_day+1
        or slice_day < new.window_from or slice_day >= new.window_through
        or (v_index=1 and slice_day<>new.window_from)
        or (last_slice_day is not null and (slice_day<last_slice_day or slice_day>last_slice_day+1
          or (slice_day=last_slice_day and last_terminal)
          or (slice_day>last_slice_day and not last_terminal)))
        or r.raw_payload->>'requestWindowFrom' is distinct from slice_day::text
        or r.raw_payload->>'requestWindowThrough' is distinct from (slice_day+1)::text then
        raise exception 'CHECKPOINT_PAGE_SEQUENCE';
      end if;
      last_slice_day := slice_day;
    elsif (v_index>1 and last_terminal)
      or r.raw_payload->>'requestWindowFrom' is distinct from new.window_from::text
      or r.raw_payload->>'requestWindowThrough' is distinct from new.window_through::text then
      raise exception 'CHECKPOINT_PAGE_SEQUENCE';
    end if;
    last_terminal := terminal;
  end loop;
  if not last_terminal or max_observed is distinct from new.completed_through
    or (s.configuration #>> '{scanRecipe,dateSliceDays}' = '1' and last_slice_day+1<>new.window_through) then
    raise exception 'CHECKPOINT_TERMINAL_PAGE_REQUIRED';
  end if;
  foreach v_id in array new.candidate_lead_ids loop
    select * into strict current_lead from private.discovery_leads where id=v_id for share;
    select * into strict r from private.discovery_records where id=current_lead.renovation_record_id;
    select source_key into strict parent_source from private.discovery_source_catalog where id=r.source_id;
    if current_lead.region_id <> new.region_id or parent_source is distinct from s.source_key
      or current_lead.applied_on is distinct from r.applied_on
      or current_lead.applied_on < new.window_from or current_lead.applied_on >= new.window_through
      or current_lead.qualification_version is distinct from s.configuration->>'candidateRule' then
      raise exception 'CHECKPOINT_CANDIDATE_BINDING';
    end if;
    parent_rows := private.discovery_application_response_rows(r.raw_payload->>'body');
    select count(*),jsonb_agg(x)->0 into row_matches,old_row from jsonb_array_elements(parent_rows) x
      where x->>(s.configuration #>> '{scanRecipe,idField}') = r.source_record_id;
    if row_matches<>1 then
      raise exception 'CHECKPOINT_CANDIDATE_BINDING';
    end if;
    select count(*),jsonb_agg(x)->0 into row_matches,current_row from jsonb_array_elements(all_rows) x
      where x->>(s.configuration #>> '{scanRecipe,idField}') = r.source_record_id;
    if row_matches<>1 or old_row is distinct from current_row then
      raise exception 'CHECKPOINT_CANDIDATE_BINDING';
    end if;
  end loop;
  return new;
end;
$$;

create trigger discovery_scan_checkpoint_guard
before insert or update or delete on private.discovery_scan_checkpoints
for each row execute function private.guard_discovery_scan_checkpoint();

alter table private.discovery_scan_checkpoints enable row level security;
alter table private.discovery_scan_checkpoints force row level security;
revoke all on table private.discovery_scan_checkpoints from public, anon, authenticated;
grant select, insert, update on private.discovery_scan_checkpoints to service_role;
revoke all on function private.guard_discovery_scan_checkpoint() from public, anon, authenticated;
grant execute on function private.guard_discovery_scan_checkpoint() to service_role;
revoke all on function private.discovery_application_response_rows(text) from public, anon, authenticated;
grant execute on function private.discovery_application_response_rows(text) to service_role;

-- Historical command keys must survive later checkpoint revisions. These safe
-- receipts contain only IDs, scan dates and page contexts, never contact values.
create table private.discovery_scan_receipts (
  idempotency_key text primary key check (length(idempotency_key) between 1 and 180),
  scope_key text not null references private.discovery_scan_checkpoints(scope_key) on delete restrict,
  revision bigint not null check (revision>0),
  command_hash text not null check (command_hash ~ '^sha256:[a-f0-9]{64}$'),
  actor_key text not null check (actor_key ~ '^system:[A-Za-z0-9_.:-]+$'),
  organization_scope text not null check (organization_scope = 'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'),
  receipt jsonb not null check (jsonb_typeof(receipt)='object' and pg_column_size(receipt)<=64000),
  created_at timestamptz not null default statement_timestamp()
);
create index discovery_scan_receipts_scope_revision_idx on private.discovery_scan_receipts(scope_key,revision);

create function private.guard_discovery_scan_receipt()
returns trigger language plpgsql security invoker
set search_path = ''
as $$
declare cp private.discovery_scan_checkpoints%rowtype;
begin
  if tg_op <> 'INSERT' then
    raise exception 'CHECKPOINT_RECEIPT_IMMUTABLE';
  end if;
  select * into strict cp from private.discovery_scan_checkpoints where scope_key=new.scope_key for share;
  if new.revision<>cp.revision or new.command_hash is distinct from cp.command_hash
    or new.actor_key is distinct from cp.actor_key or new.idempotency_key is distinct from cp.idempotency_key
    or new.organization_scope is distinct from cp.organization_scope
    or new.receipt->>'scopeKey' is distinct from cp.scope_key
    or new.receipt->>'revision' is distinct from cp.revision::text
    or (new.receipt->>'completedThrough')::timestamptz is distinct from cp.completed_through
    or new.receipt->'rawIds' is distinct from to_jsonb(cp.page_record_ids)
    or new.receipt->'leadIds' is distinct from to_jsonb(cp.candidate_lead_ids)
    or new.receipt->'pageContexts' is distinct from cp.page_context
    or new.receipt->>'checkpointDelta' is distinct from '1'
    or jsonb_typeof(new.receipt->'checkpointDelta') is distinct from 'number'
    or jsonb_typeof(new.receipt->'rawDelta') is distinct from 'number'
    or (new.receipt->>'rawDelta')::integer not between 0 and cardinality(cp.page_record_ids)
    or new.created_at > clock_timestamp()
    or new.receipt-'scopeKey'-'revision'-'rawDelta'-'checkpointDelta'-'completedThrough'-'rawIds'-'leadIds'-'pageContexts' <> '{}'::jsonb then
    raise exception 'CHECKPOINT_RECEIPT_BINDING';
  end if;
  return new;
end;
$$;
create trigger discovery_scan_receipt_guard before insert or update or delete on private.discovery_scan_receipts
for each row execute function private.guard_discovery_scan_receipt();
alter table private.discovery_scan_receipts enable row level security;
alter table private.discovery_scan_receipts force row level security;
revoke all on table private.discovery_scan_receipts from public, anon, authenticated;
grant select, insert on private.discovery_scan_receipts to service_role;
revoke all on function private.guard_discovery_scan_receipt() from public, anon, authenticated;
grant execute on function private.guard_discovery_scan_receipt() to service_role;

-- An acknowledged checkpoint can never commit without its immutable receipt.
create function private.require_discovery_checkpoint_receipt()
returns trigger language plpgsql security invoker
set search_path = ''
as $$
begin
  perform 1 from private.discovery_scan_receipts q where q.idempotency_key=new.idempotency_key
    and q.scope_key=new.scope_key and q.revision=new.revision and q.command_hash=new.command_hash
    and q.actor_key=new.actor_key and q.organization_scope=new.organization_scope;
  if not found then
    raise exception 'CHECKPOINT_RECEIPT_REQUIRED';
  end if;
  return null;
end;
$$;
create constraint trigger discovery_checkpoint_receipt_required
after insert or update on private.discovery_scan_checkpoints
deferrable initially deferred
for each row execute function private.require_discovery_checkpoint_receipt();
revoke all on function private.require_discovery_checkpoint_receipt() from public, anon, authenticated;
grant execute on function private.require_discovery_checkpoint_receipt() to service_role;
