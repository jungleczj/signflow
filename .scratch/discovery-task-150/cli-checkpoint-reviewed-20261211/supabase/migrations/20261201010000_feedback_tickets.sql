-- source: supabase/schemas/136_feedback_tickets.sql
-- OUR DESIGN: persistent product-feedback tickets with private attachments.
-- Storage is intentionally private; the API uploads with a server secret and
-- callers never receive direct anonymous write access to the bucket.

create table app.feedback_tickets (
  id uuid primary key,
  actor_user_id uuid,
  contact_email text,
  feedback_type text not null check (feedback_type in ('Bug', 'Feature', 'Improvement')),
  priority text not null check (priority in ('Urgent', 'High', 'Medium', 'Low')),
  subject text not null check (char_length(btrim(subject)) between 1 and 100),
  description text not null check (char_length(btrim(description)) between 1 and 2000),
  notify_on_ship boolean not null default false,
  status text not null default 'OPEN' check (status in ('OPEN', 'TRIAGED', 'CLOSED')),
  context_json jsonb not null default '{}'::jsonb check (jsonb_typeof(context_json) = 'object'),
  attachments_json jsonb not null default '[]'::jsonb check (jsonb_typeof(attachments_json) = 'array'),
  idempotency_key text not null unique check (
    btrim(idempotency_key) <> '' and char_length(idempotency_key) <= 200
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.feedback_attachments (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  feedback_id uuid not null references app.feedback_tickets (id) on delete cascade,
  object_path text not null unique check (
    object_path ~ '^[0-9a-f-]{36}/[0-9a-f]{64}\.(png|jpg|jpeg|webp|pdf)$'
  ),
  file_name text not null check (
    char_length(btrim(file_name)) between 1 and 255 and file_name !~ '[[:cntrl:]]'
  ),
  content_type text not null check (
    content_type in ('image/png', 'image/jpeg', 'image/webp', 'application/pdf')
  ),
  byte_size bigint not null check (byte_size > 0 and byte_size <= 4194304),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

create index feedback_tickets_created_at_idx
on app.feedback_tickets (created_at desc);

create index feedback_tickets_status_created_at_idx
on app.feedback_tickets (status, created_at desc);

create index feedback_attachments_feedback_id_idx
on app.feedback_attachments (feedback_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'feedback-attachments',
  'feedback-attachments',
  false,
  4194304,
  array['image/png', 'image/jpeg', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

alter table app.feedback_tickets enable row level security;
alter table app.feedback_attachments enable row level security;

revoke all on app.feedback_tickets from public, anon, authenticated, service_role;
revoke all on app.feedback_attachments from public, anon, authenticated, service_role;

create function api.create_feedback_ticket(
  p_id uuid,
  p_actor_user_id uuid,
  p_contact_email text,
  p_feedback_type text,
  p_priority text,
  p_subject text,
  p_description text,
  p_notify_on_ship boolean,
  p_context_json jsonb,
  p_attachments jsonb,
  p_idempotency_key text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_existing app.feedback_tickets%rowtype;
  v_attachment jsonb;
  v_object_path text;
  v_file_name text;
  v_content_type text;
  v_extension text;
  v_sha256 text;
  v_byte_size bigint;
  v_total_bytes bigint := 0;
  v_contact_email text;
  v_created_at timestamptz;
begin
  if p_id is null
    or p_idempotency_key is null
    or btrim(p_idempotency_key) = ''
    or char_length(p_idempotency_key) > 200 then
    raise exception using errcode = '22023', message = 'FEEDBACK_IDENTITY_INVALID';
  end if;

  if p_feedback_type is null
    or p_feedback_type not in ('Bug', 'Feature', 'Improvement')
    or p_priority is null
    or p_priority not in ('Urgent', 'High', 'Medium', 'Low')
    or p_subject is null
    or char_length(btrim(p_subject)) not between 1 and 100
    or p_description is null
    or char_length(btrim(p_description)) not between 1 and 2000
    or p_notify_on_ship is null
    or p_context_json is null
    or jsonb_typeof(p_context_json) is distinct from 'object'
    or char_length(p_context_json::text) > 8000
    or p_attachments is null
    or jsonb_typeof(p_attachments) is distinct from 'array'
    or jsonb_array_length(p_attachments) > 3 then
    raise exception using errcode = '22023', message = 'FEEDBACK_INPUT_INVALID';
  end if;

  if p_notify_on_ship then
    if p_contact_email is null
      or char_length(p_contact_email) > 254
      or btrim(p_contact_email) !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
      raise exception using errcode = '22023', message = 'FEEDBACK_EMAIL_INVALID';
    end if;
    v_contact_email := lower(btrim(p_contact_email));
  else
    v_contact_email := null;
  end if;

  for v_attachment in select value from jsonb_array_elements(p_attachments)
  loop
    if not (v_attachment ?& array['objectPath', 'fileName', 'contentType', 'byteSize', 'sha256'])
      or (v_attachment->>'byteSize') !~ '^[0-9]{1,7}$' then
      raise exception using errcode = '22023', message = 'FEEDBACK_ATTACHMENT_INVALID';
    end if;

    v_object_path := v_attachment->>'objectPath';
    v_file_name := v_attachment->>'fileName';
    v_content_type := v_attachment->>'contentType';
    v_sha256 := v_attachment->>'sha256';
    v_byte_size := (v_attachment->>'byteSize')::bigint;

    v_extension := case v_content_type
      when 'image/png' then 'png'
      when 'image/jpeg' then 'jpg'
      when 'image/webp' then 'webp'
      when 'application/pdf' then 'pdf'
      else null
    end;

    if v_extension is null
      or v_sha256 !~ '^[0-9a-f]{64}$'
      or v_byte_size < 1
      or v_byte_size > 4194304
      or btrim(v_file_name) = ''
      or char_length(v_file_name) > 255
      or v_file_name ~ '[[:cntrl:]]' then
      raise exception using errcode = '22023', message = 'FEEDBACK_ATTACHMENT_INVALID';
    end if;

    if v_object_path is distinct from p_id::text || '/' || v_sha256 || '.' || v_extension then
      raise exception using errcode = '22023', message = 'FEEDBACK_ATTACHMENT_PATH_INVALID';
    end if;

    v_total_bytes := v_total_bytes + v_byte_size;
  end loop;

  if v_total_bytes > 4194304 then
    raise exception using errcode = '22023', message = 'FEEDBACK_ATTACHMENTS_TOO_LARGE';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(hashtext(p_idempotency_key));
  select ticket.* into v_existing
  from app.feedback_tickets as ticket
  where ticket.idempotency_key = p_idempotency_key;

  if found then
    if v_existing.id is distinct from p_id
      or v_existing.actor_user_id is distinct from p_actor_user_id
      or v_existing.contact_email is distinct from v_contact_email
      or v_existing.feedback_type is distinct from p_feedback_type
      or v_existing.priority is distinct from p_priority
      or v_existing.subject is distinct from p_subject
      or v_existing.description is distinct from p_description
      or v_existing.notify_on_ship is distinct from p_notify_on_ship
      or v_existing.context_json is distinct from p_context_json
      or v_existing.attachments_json is distinct from p_attachments then
      raise exception using errcode = '23505', message = 'FEEDBACK_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object(
      'ticketId', v_existing.id::text,
      'saved', false,
      'createdAt', v_existing.created_at
    );
  end if;

  insert into app.feedback_tickets (
    id, actor_user_id, contact_email, feedback_type, priority, subject,
    description, notify_on_ship, context_json, attachments_json, idempotency_key
  ) values (
    p_id, p_actor_user_id, v_contact_email, p_feedback_type, p_priority, p_subject,
    p_description, p_notify_on_ship, p_context_json, p_attachments, p_idempotency_key
  )
  returning created_at into v_created_at;

  for v_attachment in select value from jsonb_array_elements(p_attachments)
  loop
    insert into app.feedback_attachments (
      feedback_id, object_path, file_name, content_type, byte_size, sha256
    ) values (
      p_id,
      v_attachment->>'objectPath',
      v_attachment->>'fileName',
      v_attachment->>'contentType',
      (v_attachment->>'byteSize')::bigint,
      v_attachment->>'sha256'
    );
  end loop;

  return jsonb_build_object(
    'ticketId', p_id::text,
    'saved', true,
    'createdAt', v_created_at
  );
end;
$$;

create function api.read_feedback_ticket(p_ticket_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_ticket app.feedback_tickets%rowtype;
  v_attachments jsonb;
begin
  if p_ticket_id is null then
    raise exception using errcode = '22023', message = 'FEEDBACK_TICKET_ID_INVALID';
  end if;

  select ticket.* into v_ticket
  from app.feedback_tickets as ticket
  where ticket.id = p_ticket_id;
  if not found then return null; end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', attachment.id::text,
        'objectPath', attachment.object_path,
        'fileName', attachment.file_name,
        'contentType', attachment.content_type,
        'byteSize', attachment.byte_size,
        'sha256', attachment.sha256,
        'createdAt', attachment.created_at
      )
      order by attachment.created_at, attachment.id
    ),
    '[]'::jsonb
  )
  into v_attachments
  from app.feedback_attachments as attachment
  where attachment.feedback_id = p_ticket_id;

  return jsonb_build_object(
    'ticketId', v_ticket.id::text,
    'actorUserId', v_ticket.actor_user_id,
    'contactEmail', v_ticket.contact_email,
    'type', v_ticket.feedback_type,
    'priority', v_ticket.priority,
    'subject', v_ticket.subject,
    'description', v_ticket.description,
    'notifyOnShip', v_ticket.notify_on_ship,
    'status', v_ticket.status,
    'context', v_ticket.context_json,
    'attachments', v_attachments,
    'idempotencyKey', v_ticket.idempotency_key,
    'createdAt', v_ticket.created_at,
    'updatedAt', v_ticket.updated_at
  );
end;
$$;

revoke all on function api.create_feedback_ticket(uuid, uuid, text, text, text, text, text, boolean, jsonb, jsonb, text) from public, anon, authenticated, service_role;
revoke all on function api.read_feedback_ticket(uuid) from public, anon, authenticated, service_role;
grant execute on function api.create_feedback_ticket(uuid, uuid, text, text, text, text, text, boolean, jsonb, jsonb, text) to service_role;
grant execute on function api.read_feedback_ticket(uuid) to service_role;
